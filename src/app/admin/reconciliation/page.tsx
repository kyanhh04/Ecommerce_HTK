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

  const [kind, setKind] = useState<"CARRIER" | "PROVIDER" | "TREASURY" | "SHOP">("PROVIDER");
  const [provider, setProvider] = useState("SIMULATOR");
  const [sourceAccountKey, setSourceAccountKey] = useState("sim-provider");
  const [bankAccountKey, setBankAccountKey] = useState("htk-settlement-bank-local");
  const [reference, setReference] = useState("");
  const [amountVnd, setAmountVnd] = useState("");
  const [evidenceRef, setEvidenceRef] = useState("admin-reconciliation-ui");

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
          bankAccountKey,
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

  const handleCreateReceipt = async (e: FormEvent) => {
    e.preventDefault();
    setBusyKey("create-receipt");
    try {
      const res = await adminCreateSettlementReceipt({
        kind,
        provider: provider.trim(),
        sourceAccountKey: sourceAccountKey.trim(),
        bankAccountKey: bankAccountKey.trim(),
        reference: reference.trim(),
        amountVnd: Number(amountVnd) || 0,
        evidenceRef: evidenceRef.trim(),
        receivedAt: new Date().toISOString(),
      });
      toast.success(
        tx(
          `Đã tạo chứng từ tiền về: ${res.receiptId}`,
          `Created settlement receipt: ${res.receiptId}`,
        ),
      );
      setReference("");
      setAmountVnd("");
      await loadAll();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Tạo chứng từ tiền về thất bại.", "Failed to create receipt."),
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <main className="admin-users-page">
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
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button
          className={`admin-btn ${tab === "POSITIONS" ? "admin-btn-primary" : "admin-btn-secondary"}`}
          onClick={() => setTab("POSITIONS")}
          type="button"
        >
          {tx("Vị thế đối soát", "Settlement Positions")} ({positions.length})
        </button>
        <button
          className={`admin-btn ${tab === "RECEIPTS" ? "admin-btn-primary" : "admin-btn-secondary"}`}
          onClick={() => setTab("RECEIPTS")}
          type="button"
        >
          {tx("Chứng từ tiền về", "Incoming Receipts")} ({receipts.length})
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
            <p>{tx("Đang tải vị thế đối soát...", "Loading settlement positions...")}</p>
          ) : (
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
          <form
            onSubmit={handleCreateReceipt}
            style={{
              background: "#ffffff",
              border: "1px solid #e2e8f0",
              borderRadius: 8,
              padding: 16,
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))",
              gap: 10,
            }}
          >
            <select
              onChange={(e) =>
                setKind(
                  e.target.value as "CARRIER" | "PROVIDER" | "TREASURY" | "SHOP",
                )
              }
              style={{
                minHeight: 36,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              value={kind}
            >
              <option value="PROVIDER">PROVIDER</option>
              <option value="CARRIER">CARRIER</option>
              <option value="TREASURY">TREASURY</option>
              <option value="SHOP">SHOP</option>
            </select>
            <input
              onChange={(e) => setProvider(e.target.value)}
              placeholder={tx("Provider (vd SIMULATOR)", "Provider (e.g. SIMULATOR)")}
              required
              style={{
                minHeight: 36,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              type="text"
              value={provider}
            />
            <input
              onChange={(e) => setSourceAccountKey(e.target.value)}
              placeholder="Source account key"
              required
              style={{
                minHeight: 36,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              type="text"
              value={sourceAccountKey}
            />
            <input
              onChange={(e) => setBankAccountKey(e.target.value)}
              placeholder="Bank account key"
              required
              style={{
                minHeight: 36,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              type="text"
              value={bankAccountKey}
            />
            <input
              onChange={(e) => setReference(e.target.value)}
              placeholder={tx("Mã tham chiếu ngân hàng", "Bank reference code")}
              required
              style={{
                minHeight: 36,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              type="text"
              value={reference}
            />
            <input
              min={1}
              onChange={(e) => setAmountVnd(e.target.value)}
              placeholder={tx("Số tiền (VNĐ)", "Amount (VND)")}
              required
              style={{
                minHeight: 36,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              type="number"
              value={amountVnd}
            />
            <input
              onChange={(e) => setEvidenceRef(e.target.value)}
              placeholder={tx("Link/mã chứng từ", "Evidence URL / reference")}
              required
              style={{
                minHeight: 36,
                padding: "0 10px",
                border: "1px solid #cbd5e1",
                borderRadius: 6,
              }}
              type="text"
              value={evidenceRef}
            />
            <button
              className="admin-btn admin-btn-primary"
              disabled={busyKey === "create-receipt"}
              type="submit"
            >
              {busyKey === "create-receipt"
                ? tx("Đang lưu...", "Saving...")
                : tx("+ Tạo chứng từ", "+ Create receipt")}
            </button>
          </form>

          <div className="admin-table-wrap">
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
                        {r.kind} · {r.provider}
                      </td>
                      <td>{r.reference}</td>
                      <td>{formatVnd(r.amountVnd)}</td>
                      <td>{formatVnd(r.allocatedVnd)}</td>
                      <td style={{ fontSize: 12 }}>
                        {new Date(r.receivedAt).toLocaleString(
                          locale === "en" ? "en-US" : "vi-VN",
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </main>
  );
}
