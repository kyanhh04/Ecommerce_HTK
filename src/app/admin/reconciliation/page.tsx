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

export default function AdminReconciliationPage() {
  const [tab, setTab] = useState<"POSITIONS" | "RECEIPTS">("POSITIONS");
  const [positions, setPositions] = useState<AdminSettlementPosition[]>([]);
  const [receipts, setReceipts] = useState<AdminSettlementReceipt[]>([]);
  const [stateFilter, setStateFilter] = useState("");
  const [lookupId, setLookupId] = useState("");
  const [inspected, setInspected] = useState<AdminSettlementPosition | null>(null);
  const [loading, setLoading] = useState(true);
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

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
      setError(
        err instanceof Error
          ? err.message
          : "Không thể tải dữ liệu đối soát tài chính.",
      );
    } finally {
      setLoading(false);
    }
  }, [stateFilter]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleLookup = async (e: FormEvent) => {
    e.preventDefault();
    if (!lookupId.trim()) return;
    setError(null);
    setMessage(null);
    try {
      const pos = await adminGetSettlementShopOrder(lookupId.trim());
      setInspected(pos);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Không tìm thấy vị thế đối soát cho shopOrderId này.",
      );
      setInspected(null);
    }
  };

  const handlePositionAction = async (
    pos: AdminSettlementPosition,
    action: "hold" | "approve-payout" | "record-payout" | "reconcile",
  ) => {
    setError(null);
    setMessage(null);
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
          reason: pos.manualHold ? "Mở giữ tiền từ admin" : "Giữ tiền kiểm tra",
        };
      } else if (action === "record-payout") {
        const detailed = await adminGetSettlementShopOrder(pos.shopOrderId);
        const amount = detailed.sellerDueVnd ?? 0;
        body = {
          expectedVersion: detailed.version,
          bankAccountKey,
          reference: `PAY-${pos.shopOrderId.slice(0, 8)}-${Date.now()}`,
          amountVnd: amount,
          evidenceRef: "admin-payout-ui",
        };
      }
      await adminSettlementShopOrderAction(pos.shopOrderId, action, body);
      setMessage(`Đã thực hiện ${action} cho đơn shop ${pos.shopOrderId.slice(0, 8)}.`);
      await loadAll();
      if (inspected?.shopOrderId === pos.shopOrderId) {
        const fresh = await adminGetSettlementShopOrder(pos.shopOrderId).catch(
          () => null,
        );
        setInspected(fresh);
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : `Thao tác ${action} thất bại.`,
      );
    } finally {
      setBusyKey(null);
    }
  };

  const handleCreateReceipt = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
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
      setMessage(`Đã tạo chứng từ tiền về: ${res.receiptId}`);
      setReference("");
      setAmountVnd("");
      await loadAll();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Tạo chứng từ tiền về thất bại.",
      );
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <main className="admin-users-page">
      <header className="admin-page-header">
        <div>
          <h1>Đối soát tài chính</h1>
          <p>
            Quản lý vị thế đối soát đơn hàng, duyệt giải ngân cho Shop và chứng từ tiền về.
          </p>
        </div>
        <button
          className="admin-btn admin-btn-secondary"
          disabled={loading}
          onClick={() => void loadAll()}
          type="button"
        >
          Làm mới
        </button>
      </header>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
        </div>
      )}
      {message && (
        <div
          style={{
            padding: "10px 14px",
            marginBottom: 14,
            borderRadius: 6,
            background: "#dcfce7",
            color: "#166534",
            fontSize: 14,
          }}
          role="status"
        >
          {message}
        </div>
      )}

      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button
          className={`admin-btn ${tab === "POSITIONS" ? "admin-btn-primary" : "admin-btn-secondary"}`}
          onClick={() => setTab("POSITIONS")}
          type="button"
        >
          Vị thế đối soát ({positions.length})
        </button>
        <button
          className={`admin-btn ${tab === "RECEIPTS" ? "admin-btn-primary" : "admin-btn-secondary"}`}
          onClick={() => setTab("RECEIPTS")}
          type="button"
        >
          Chứng từ tiền về ({receipts.length})
        </button>
      </div>

      {tab === "POSITIONS" ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
            <select
              onChange={(e) => setStateFilter(e.target.value)}
              style={{ minHeight: 36, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              value={stateFilter}
            >
              <option value="">Tất cả trạng thái</option>
              <option value="OPEN">OPEN</option>
              <option value="APPROVED">APPROVED</option>
              <option value="PAID">PAID</option>
            </select>
            <form onSubmit={handleLookup} style={{ display: "flex", gap: 8 }}>
              <input
                onChange={(e) => setLookupId(e.target.value)}
                placeholder="Tra cứu theo Shop Order UUID..."
                style={{ minHeight: 36, width: 290, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
                type="text"
                value={lookupId}
              />
              <button className="admin-btn admin-btn-secondary" type="submit">
                Tra cứu
              </button>
            </form>
          </div>

          {inspected && (
            <section className="admin-card" style={{ padding: 14 }}>
              <strong>Kết quả tra cứu đơn {inspected.shopOrderId}:</strong>{" "}
              Trạng thái <b>{inspected.state}</b> · Kênh {inspected.channel} · Đã nhận{" "}
              {formatVnd(inspected.grossReceivedVnd)} · Cần trả shop{" "}
              {formatVnd(inspected.sellerDueVnd ?? 0)} ·{" "}
              {inspected.manualHold ? "Đang giữ tiền" : "Không giữ tiền"}
            </section>
          )}

          {loading ? (
            <p>Đang tải vị thế đối soát...</p>
          ) : (
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>Shop Order</th>
                    <th>Kênh</th>
                    <th>Buyer / Đã nhận</th>
                    <th>Phí vận chuyển / Đã chi Shop</th>
                    <th>Trạng thái</th>
                    <th>Thao tác</th>
                  </tr>
                </thead>
                <tbody>
                  {positions.length === 0 ? (
                    <tr>
                      <td colSpan={6}>Chưa có vị thế đối soát nào.</td>
                    </tr>
                  ) : (
                    positions.map((p) => (
                      <tr key={p.shopOrderId}>
                        <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                          {p.shopOrderId.slice(0, 8)}... (v{p.version})
                        </td>
                        <td>{p.channel}</td>
                        <td>
                          Thu hộ: {formatVnd(p.buyerPayableVnd ?? 0)} / Nhận:{" "}
                          {formatVnd(p.grossReceivedVnd)}
                        </td>
                        <td>
                          Ship: {formatVnd(p.carrierFeeVnd)} · Trả shop:{" "}
                          {formatVnd(p.sellerPaidVnd)}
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
                              {p.manualHold ? "Bỏ giữ" : "Giữ tiền"}
                            </button>
                            <button
                              className="admin-btn admin-btn-secondary"
                              disabled={busyKey !== null}
                              onClick={() => void handlePositionAction(p, "reconcile")}
                              type="button"
                            >
                              Đối soát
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
                                Duyệt chi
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
                                Đã chi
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
              style={{ minHeight: 36, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              value={kind}
            >
              <option value="PROVIDER">PROVIDER</option>
              <option value="CARRIER">CARRIER</option>
              <option value="TREASURY">TREASURY</option>
              <option value="SHOP">SHOP</option>
            </select>
            <input
              onChange={(e) => setProvider(e.target.value)}
              placeholder="Provider (vd SIMULATOR)"
              required
              style={{ minHeight: 36, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              type="text"
              value={provider}
            />
            <input
              onChange={(e) => setSourceAccountKey(e.target.value)}
              placeholder="Source account key"
              required
              style={{ minHeight: 36, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              type="text"
              value={sourceAccountKey}
            />
            <input
              onChange={(e) => setBankAccountKey(e.target.value)}
              placeholder="Bank account key"
              required
              style={{ minHeight: 36, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              type="text"
              value={bankAccountKey}
            />
            <input
              onChange={(e) => setReference(e.target.value)}
              placeholder="Mã tham chiếu ngân hàng"
              required
              style={{ minHeight: 36, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              type="text"
              value={reference}
            />
            <input
              min={1}
              onChange={(e) => setAmountVnd(e.target.value)}
              placeholder="Số tiền (VNĐ)"
              required
              style={{ minHeight: 36, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              type="number"
              value={amountVnd}
            />
            <input
              onChange={(e) => setEvidenceRef(e.target.value)}
              placeholder="Link/mã chứng từ"
              required
              style={{ minHeight: 36, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
              type="text"
              value={evidenceRef}
            />
            <button
              className="admin-btn admin-btn-primary"
              disabled={busyKey === "create-receipt"}
              type="submit"
            >
              {busyKey === "create-receipt" ? "Đang lưu..." : "+ Tạo chứng từ"}
            </button>
          </form>

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Mã chứng từ</th>
                  <th>Loại / Nguồn</th>
                  <th>Tham chiếu</th>
                  <th>Số tiền</th>
                  <th>Đã phân bổ</th>
                  <th>Ngày nhận</th>
                </tr>
              </thead>
              <tbody>
                {receipts.length === 0 ? (
                  <tr>
                    <td colSpan={6}>Chưa có chứng từ tiền về nào.</td>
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
                        {new Date(r.receivedAt).toLocaleString("vi-VN")}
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
