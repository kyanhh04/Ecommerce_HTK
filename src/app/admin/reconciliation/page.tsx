"use client";

import React, { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  adminCreateSettlementReceipt,
  adminGetSettlementPositions,
  adminGetSettlementReceipts,
  adminGetSettlementShopOrder,
  adminSettlementShopOrderAction,
} from "@/features/admin/admin-api";
import type {
  AdminSettlementPosition,
  AdminSettlementReceipt,
} from "@/features/admin/types";
import { formatVnd } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

type ReceiptKind = Parameters<typeof adminCreateSettlementReceipt>[0]["kind"];

const defaultBankAccountKey = "htk-settlement-bank-local";

function buildPayoutReference(shopOrderId: string): string {
  return `PAY-${shopOrderId.slice(0, 8)}-${Date.now()}`;
}

export default function AdminReconciliationPage() {
  const { locale, tx } = useI18n();
  const [tab, setTab] = useState<"POSITIONS" | "RECEIPTS">("POSITIONS");
  const [positions, setPositions] = useState<AdminSettlementPosition[]>([]);
  const [receipts, setReceipts] = useState<AdminSettlementReceipt[]>([]);
  const [stateFilter, setStateFilter] = useState("");
  const [lookupId, setLookupId] = useState("");
  const [inspected, setInspected] = useState<AdminSettlementPosition | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [kind, setKind] = useState<ReceiptKind>("PROVIDER");
  const [provider, setProvider] = useState("");
  const [sourceAccountKey, setSourceAccountKey] = useState("");
  const [bankAccountKey, setBankAccountKey] = useState("");
  const [reference, setReference] = useState("");
  const [amountVnd, setAmountVnd] = useState("");
  const [receivedAt, setReceivedAt] = useState("");
  const [evidenceRef, setEvidenceRef] = useState("");
  const [statementRow, setStatementRow] = useState("");
  const [statementError, setStatementError] = useState("");
  const [receiptError, setReceiptError] = useState("");

  const kindLabels: Record<ReceiptKind, string> = {
    PROVIDER: tx("Cổng thanh toán", "Payment provider"),
    CARRIER: tx("Hãng vận chuyển", "Carrier"),
    TREASURY: tx("Ngân quỹ sàn", "Platform treasury"),
    SHOP: tx("Cửa hàng", "Shop"),
  };
  const receiptSources = new Map<string, AdminSettlementReceipt>();
  for (const receipt of receipts) {
    if (receipt.kind !== kind) continue;
    const key = JSON.stringify([receipt.provider, receipt.sourceAccountKey, receipt.bankAccountKey]);
    receiptSources.set(key, receipt);
  }
  const sourceKey = JSON.stringify([provider, sourceAccountKey, bankAccountKey]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [posRes, recRes] = await Promise.all([
        adminGetSettlementPositions({
          page: 1,
          pageSize: 30,
          state: stateFilter || undefined,
        }),
        adminGetSettlementReceipts(1, 30),
      ]);
      setPositions(posRes.items ?? []);
      setReceipts(recRes.items ?? []);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : tx(
              "Không thể tải dữ liệu đối soát tài chính.",
              "Unable to load financial reconciliation data.",
            );
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [stateFilter, tx]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadAll();
    });
    return () => {
      active = false;
    };
  }, [loadAll]);

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    if (!lookupId.trim()) return;
    try {
      const pos = await adminGetSettlementShopOrder(lookupId.trim());
      setInspected(pos);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx(
              "Không tìm thấy vị thế đối soát cho shopOrderId này.",
              "No settlement position found for this shopOrderId.",
            ),
      );
      setInspected(null);
    }
  };

  const handlePositionAction = async (
    pos: AdminSettlementPosition,
    action: "hold" | "approve-payout" | "record-payout" | "reconcile",
  ) => {
    setBusyKey(`${pos.shopOrderId}:${action}`);
    try {
      let body: Record<string, unknown> = {
        expectedVersion: pos.version,
        evidenceRef: "admin-reconciliation-ui",
      };
      if (action === "hold") {
        body = {
          expectedVersion: pos.version,
          hold: !pos.manualHold,
          reason: pos.manualHold
            ? tx("Mở giữ tiền từ admin", "Released payout hold by admin")
            : tx("Giữ tiền kiểm tra", "Held for review"),
        };
      } else if (action === "record-payout") {
        const detailed = await adminGetSettlementShopOrder(pos.shopOrderId);
        const amount = detailed.sellerDueVnd ?? 0;
        body = {
          expectedVersion: detailed.version,
          bankAccountKey: bankAccountKey.trim() || defaultBankAccountKey,
          reference: buildPayoutReference(pos.shopOrderId),
          amountVnd: amount,
          evidenceRef: "admin-payout-ui",
        };
      }
      await adminSettlementShopOrderAction(pos.shopOrderId, action, body);
      toast.success(
        tx(
          `Đã thực hiện ${action} cho đơn shop ${pos.shopOrderId.slice(0, 8)}.`,
          `Executed ${action} for shop order ${pos.shopOrderId.slice(0, 8)}.`,
        ),
      );
      await loadAll();
      if (inspected?.shopOrderId === pos.shopOrderId) {
        const fresh = await adminGetSettlementShopOrder(pos.shopOrderId).catch(
          () => null,
        );
        setInspected(fresh);
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx(`Thao tác ${action} thất bại.`, `Action ${action} failed.`),
      );
    } finally {
      setBusyKey(null);
    }
  };

  const fillStatementRow = () => {
    const columns = statementRow.trim().split("\t").map((column) => column.trim());
    const [bankReference, amount, dateTime] = columns;
    const normalizedDate = dateTime?.replace(" ", "T");
    const parsedDate = new Date(`${normalizedDate}:00Z`);
    if (
      columns.length !== 3 ||
      !bankReference ||
      /[\r\n]/.test(statementRow.trim()) ||
      !/^\d+$/.test(amount) ||
      !Number.isSafeInteger(Number(amount)) ||
      Number(amount) <= 0 ||
      !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(normalizedDate ?? "") ||
      !Number.isFinite(parsedDate.getTime()) ||
      parsedDate.toISOString().slice(0, 16) !== normalizedDate
    ) {
      setStatementError(tx(
        "Dán đúng một dòng gồm mã giao dịch, số tiền nguyên dương và ngày giờ dạng YYYY-MM-DD HH:mm.",
        "Paste one row with a reference, a positive whole amount, and a YYYY-MM-DD HH:mm timestamp.",
      ));
      return;
    }
    setReference(bankReference);
    setAmountVnd(amount);
    setReceivedAt(normalizedDate);
    setStatementRow("");
    setStatementError("");
    setReceiptError("");
  };

  const handleCreateReceipt = async (e: FormEvent) => {
    e.preventDefault();
    if (busyKey !== null) return;
    setReceiptError("");
    const amount = Number(amountVnd);
    const receivedDate = new Date(`${receivedAt}:00+07:00`);
    if (!provider.trim() || !sourceAccountKey.trim() || !bankAccountKey.trim() ||
        !reference.trim() || !evidenceRef.trim() || !Number.isSafeInteger(amount) ||
        amount <= 0 || !Number.isFinite(receivedDate.getTime())) {
      setReceiptError(tx(
        "Điền đủ thông tin và nhập số tiền nguyên dương.",
        "Complete all fields and enter a positive whole amount.",
      ));
      return;
    }
    setBusyKey("create-receipt");
    try {
      const res = await adminCreateSettlementReceipt({
        kind,
        provider: provider.trim(),
        sourceAccountKey: sourceAccountKey.trim(),
        bankAccountKey: bankAccountKey.trim(),
        reference: reference.trim(),
        amountVnd: amount,
        evidenceRef: evidenceRef.trim(),
        receivedAt: receivedDate.toISOString(),
      });
      toast.success(
        tx(
          `Đã tạo chứng từ tiền về: ${res.receiptId}`,
          `Created settlement receipt: ${res.receiptId}`,
        ),
      );
      setReference("");
      setAmountVnd("");
      setReceivedAt("");
      setEvidenceRef("");
      await loadAll();
    } catch (err) {
      setReceiptError(
        err instanceof Error
          ? err.message
          : tx("Tạo chứng từ tiền về thất bại.", "Failed to create receipt."),
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <main className="admin-users-page admin-reconciliation">
      <header className="admin-page-header">
        <div>
          <h1>{tx("Đối soát tài chính", "Financial Reconciliation")}</h1>
          <p>
            {tx(
              "Quản lý vị thế đối soát đơn hàng, duyệt giải ngân cho Shop và chứng từ tiền về.",
              "Manage order settlement positions, approve shop payouts, and record incoming receipts.",
            )}
          </p>
        </div>
      </header>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
          <button className="admin-btn admin-btn-secondary" onClick={() => void loadAll()} type="button">
            {tx("Thử lại", "Retry")}
          </button>
        </div>
      )}

      <div className="admin-reconciliation-tabs" role="group" aria-label={tx("Chế độ đối soát", "Reconciliation view")}>
        <button
          aria-pressed={tab === "POSITIONS"}
          className="admin-btn"
          onClick={() => setTab("POSITIONS")}
          type="button"
        >
          {tx("Vị thế đối soát", "Settlement positions")}{!loading && !error && ` (${positions.length})`}
        </button>
        <button
          aria-pressed={tab === "RECEIPTS"}
          className="admin-btn"
          onClick={() => setTab("RECEIPTS")}
          type="button"
        >
          {tx("Chứng từ tiền về", "Incoming receipts")}{!loading && !error && ` (${receipts.length})`}
        </button>
      </div>

      {tab === "POSITIONS" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <select
              onChange={(e) => setStateFilter(e.target.value)}
              style={{
                minHeight: 36,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              value={stateFilter}
            >
              <option value="">{tx("Tất cả trạng thái", "All statuses")}</option>
              <option value="OPEN">OPEN</option>
              <option value="APPROVED">APPROVED</option>
              <option value="PAID">PAID</option>
            </select>
            <form onSubmit={handleLookup} style={{ display: "flex", gap: 8 }}>
              <input
                onChange={(e) => setLookupId(e.target.value)}
                placeholder={tx(
                  "Tra cứu theo Shop Order UUID...",
                  "Lookup by Shop Order UUID...",
                )}
                style={{
                  minHeight: 36,
                  width: 290,
                  padding: "0 10px",
                  border: "1px solid #cbd5e1",
                  borderRadius: 6,
                }}
                type="text"
                value={lookupId}
              />
              <button className="admin-btn admin-btn-secondary" type="submit">
                {tx("Tra cứu", "Lookup")}
              </button>
            </form>
          </div>

          {inspected && (
            <section className="admin-card" style={{ padding: 14 }}>
              <strong>
                {tx("Kết quả tra cứu đơn", "Lookup result for order")}{" "}
                {inspected.shopOrderId}:
              </strong>{" "}
              {tx("Trạng thái", "State")} <b>{inspected.state}</b> ·{" "}
              {tx("Kênh", "Channel")} {inspected.channel} ·{" "}
              {tx("Đã nhận", "Received")} {formatVnd(inspected.grossReceivedVnd)} ·{" "}
              {tx("Cần trả shop", "Due to shop")}{" "}
              {formatVnd(inspected.sellerDueVnd ?? 0)} ·{" "}
              {inspected.manualHold
                ? tx("Đang giữ tiền", "On hold")
                : tx("Không giữ tiền", "No hold")}
            </section>
          )}

          {loading ? (
            <div className="admin-reconciliation-loading" role="status">
              {tx("Đang tải vị thế đối soát...", "Loading settlement positions...")}
            </div>
          ) : !error && (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Shop Order</th>
                    <th>{tx("Kênh", "Channel")}</th>
                    <th>{tx("Buyer / Đã nhận", "Buyer / Received")}</th>
                    <th>{tx("Phí vận chuyển / Đã chi Shop", "Shipping / Paid to Shop")}</th>
                    <th>{tx("Trạng thái", "Status")}</th>
                    <th>{tx("Thao tác", "Actions")}</th>
                  </tr>
                </thead>
                <tbody>
                  {positions.length === 0 ? (
                    <tr>
                      <td colSpan={6}>
                        {tx(
                          "Chưa có vị thế đối soát nào.",
                          "No settlement positions yet.",
                        )}
                      </td>
                    </tr>
                  ) : (
                    positions.map((p) => (
                      <tr key={p.shopOrderId}>
                        <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                          {p.shopOrderId.slice(0, 8)}... (v{p.version})
                        </td>
                        <td>{p.channel}</td>
                        <td>
                          {tx("Thu hộ:", "Payable:")} {formatVnd(p.buyerPayableVnd ?? 0)} /{" "}
                          {tx("Nhận:", "Received:")} {formatVnd(p.grossReceivedVnd)}
                        </td>
                        <td>
                          Ship: {formatVnd(p.carrierFeeVnd)} ·{" "}
                          {tx("Trả shop:", "Paid shop:")} {formatVnd(p.sellerPaidVnd)}
                        </td>
                        <td>
                          <span
                            className={`admin-badge ${
                              p.manualHold
                                ? "admin-badge-suspended"
                                : p.state === "PAID"
                                  ? "admin-badge-active"
                                  : "admin-badge-pending"
                            }`}
                          >
                            {p.manualHold ? `${p.state} (HOLD)` : p.state}
                          </span>
                        </td>
                        <td>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            <button
                              className="admin-btn admin-btn-secondary"
                              disabled={busyKey !== null}
                              onClick={() => void handlePositionAction(p, "hold")}
                              type="button"
                            >
                              {p.manualHold
                                ? tx("Bỏ giữ", "Release hold")
                                : tx("Giữ tiền", "Hold")}
                            </button>
                            <button
                              className="admin-btn admin-btn-secondary"
                              disabled={busyKey !== null}
                              onClick={() => void handlePositionAction(p, "reconcile")}
                              type="button"
                            >
                              {tx("Đối soát", "Reconcile")}
                            </button>
                            {p.state === "OPEN" && !p.manualHold && (
                              <button
                                className="admin-btn admin-btn-primary"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void handlePositionAction(p, "approve-payout")
                                }
                                type="button"
                              >
                                {tx("Duyệt chi", "Approve payout")}
                              </button>
                            )}
                            {p.state === "APPROVED" && !p.manualHold && (
                              <button
                                className="admin-btn admin-btn-primary"
                                disabled={busyKey !== null}
                                onClick={() =>
                                  void handlePositionAction(p, "record-payout")
                                }
                                type="button"
                              >
                                {tx("Đã chi", "Record payout")}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <form className="admin-reconciliation-receipt" onSubmit={handleCreateReceipt}>
            <h2>{tx("Ghi nhận tiền về", "Record incoming funds")}</h2>
            <fieldset disabled={busyKey !== null}>
              <legend>{tx("Giao dịch trên sao kê", "Bank statement transaction")}</legend>
              <details className="admin-reconciliation-paste">
                <summary>{tx("Điền nhanh từ sao kê", "Fill from a statement")}</summary>
                <label>
                  {tx("Dòng sao kê", "Statement row")}
                  <textarea
                    aria-describedby="receipt-paste-help"
                    onChange={(e) => {
                      setStatementRow(e.target.value);
                      setStatementError("");
                    }}
                    rows={2}
                    value={statementRow}
                  />
                </label>
                <p id="receipt-paste-help">
                  {tx(
                    "Sao chép 3 ô trên Excel theo thứ tự: mã giao dịch, số tiền (chỉ chữ số), ngày giờ (YYYY-MM-DD HH:mm, UTC+7).",
                    "Copy three Excel cells in order: reference, amount (digits only), date and time (YYYY-MM-DD HH:mm, UTC+7).",
                  )}
                </p>
                {statementError && <p className="admin-reconciliation-error" role="alert">{statementError}</p>}
                <button className="admin-btn admin-btn-secondary" onClick={fillStatementRow} type="button">
                  {tx("Điền thông tin", "Fill transaction details")}
                </button>
              </details>
              <div className="admin-reconciliation-grid">
                <label>
                  {tx("Mã giao dịch ngân hàng", "Bank transaction reference")}
                  <input required value={reference} onChange={(e) => setReference(e.target.value)} />
                </label>
                <label>
                  {tx("Số tiền nhận (VNĐ)", "Amount received (VND)")}
                  <input required min={1} step={1} type="number" inputMode="numeric" value={amountVnd} onChange={(e) => setAmountVnd(e.target.value)} />
                </label>
                <label>
                  {tx("Ngày giờ nhận (UTC+7)", "Received date and time (UTC+7)")}
                  <input required type="datetime-local" value={receivedAt} onChange={(e) => setReceivedAt(e.target.value)} />
                </label>
                <label>
                  {tx("Mã hoặc link chứng từ", "Evidence reference or link")}
                  <input required value={evidenceRef} onChange={(e) => setEvidenceRef(e.target.value)} />
                </label>
              </div>
            </fieldset>
            <fieldset disabled={busyKey !== null}>
              <legend>{tx("Nguồn tiền và tài khoản nhận", "Source and receiving account")}</legend>
              <div className="admin-reconciliation-grid">
                <label>
                  {tx("Loại nguồn", "Source type")}
                  <select value={kind} onChange={(e) => {
                    setKind(e.target.value as ReceiptKind);
                    setProvider("");
                    setSourceAccountKey("");
                  }}>
                    {Object.entries(kindLabels).map(([value, label]) => (
                      <option key={value} value={value}>{label}</option>
                    ))}
                  </select>
                </label>
                {receiptSources.size > 0 && (
                  <label className="admin-reconciliation-source">
                    {tx("Dùng lại nguồn từ chứng từ gần đây", "Reuse a source from recent receipts")}
                    <select value={receiptSources.has(sourceKey) ? sourceKey : ""} onChange={(e) => {
                      const receipt = receiptSources.get(e.target.value);
                      if (!receipt) return;
                      setProvider(receipt.provider);
                      setSourceAccountKey(receipt.sourceAccountKey);
                      setBankAccountKey(receipt.bankAccountKey);
                    }}>
                      <option value="" disabled>{tx("Chọn để điền tài khoản", "Select to fill account details")}</option>
                      {Array.from(receiptSources, ([key, receipt]) => (
                        <option key={key} value={key}>
                          {receipt.provider} · {receipt.sourceAccountKey} → {receipt.bankAccountKey}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label>
                  {tx("Mã đơn vị chuyển tiền", "Sender code")}
                  <input required value={provider} onChange={(e) => setProvider(e.target.value)} />
                </label>
                <label>
                  {tx("Mã tài khoản nguồn", "Source account key")}
                  <input required value={sourceAccountKey} onChange={(e) => setSourceAccountKey(e.target.value)} />
                </label>
                <label>
                  {tx("Mã tài khoản nhận", "Receiving account key")}
                  <input required value={bankAccountKey} onChange={(e) => setBankAccountKey(e.target.value)} />
                </label>
              </div>
            </fieldset>
            {receiptError && <p className="admin-reconciliation-error" role="alert">{receiptError}</p>}
            <div>
              <button className="admin-btn admin-btn-primary" disabled={busyKey !== null} type="submit">
                {busyKey === "create-receipt"
                  ? tx("Đang lưu...", "Saving...")
                  : tx("Lưu chứng từ tiền về", "Save incoming receipt")}
              </button>
            </div>
          </form>

          {loading ? (
            <div className="admin-reconciliation-loading" role="status">
              {tx("Đang tải chứng từ tiền về...", "Loading incoming receipts...")}
            </div>
          ) : !error && (
          <div className="admin-table-wrap" tabIndex={0} role="region" aria-label={tx("Danh sách chứng từ tiền về", "Incoming receipts list")}>
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{tx("Mã chứng từ", "Receipt ID")}</th>
                  <th>{tx("Loại / Nguồn", "Kind / Source")}</th>
                  <th>{tx("Tham chiếu", "Reference")}</th>
                  <th>{tx("Số tiền", "Amount")}</th>
                  <th>{tx("Đã phân bổ", "Allocated")}</th>
                  <th>{tx("Ngày nhận", "Received at")}</th>
                </tr>
              </thead>
              <tbody>
                {receipts.length === 0 ? (
                  <tr>
                    <td colSpan={6}>
                      {tx(
                        "Chưa có chứng từ tiền về nào.",
                        "No incoming receipts yet.",
                      )}
                    </td>
                  </tr>
                ) : (
                  receipts.map((r) => (
                    <tr key={r.id}>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                        {r.id.slice(0, 8)}...
                      </td>
                      <td>
                        {kindLabels[r.kind as ReceiptKind] ?? r.kind} · {r.provider}
                      </td>
                      <td>{r.reference}</td>
                      <td>{formatVnd(r.amountVnd)}</td>
                      <td>{formatVnd(r.allocatedVnd)}</td>
                      <td style={{ fontSize: 12 }}>
                        {new Date(r.receivedAt).toLocaleString(
                          locale === "en" ? "en-US" : "vi-VN",
                          { timeZone: "Asia/Ho_Chi_Minh" },
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
          )}
        </div>
      )}
    </main>
  );
}
