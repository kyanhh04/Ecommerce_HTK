"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useCallback, useEffect, useState } from "react";
import { adminGetTransactionDetail } from "@/features/admin/admin-api";
import type { AdminPaymentTransaction } from "@/features/admin/types";
import { formatVnd } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

function getPaymentMethodDisplay(
  method: AdminPaymentTransaction["method"],
  provider: string | null | undefined,
  tx: (vi: string, en: string) => string,
): string {
  const m = method.toUpperCase();
  const p = (provider ?? "").toUpperCase();
  if (m === "COD") {
    return tx("Thanh toán khi nhận hàng (COD)", "Cash on Delivery (COD)");
  }
  if (m === "BANK_TRANSFER") {
    if (p === "BANK_VIETQR" || p === "VIETQR" || !p) {
      return tx("Chuyển khoản ngân hàng (VietQR)", "Bank transfer (VietQR)");
    }
    return `${tx("Chuyển khoản ngân hàng", "Bank transfer")} (${provider})`;
  }
  if (m === "EWALLET") {
    if (p === "MOMO") return tx("Ví điện tử MoMo", "MoMo E-wallet");
    if (p === "VNPAY") return tx("Ví điện tử VNPay", "VNPay E-wallet");
    return p
      ? `${tx("Ví điện tử", "E-wallet")} (${provider})`
      : tx("Ví điện tử", "E-wallet");
  }
  if (m === "CARD") {
    if (p === "VNPAY") return tx("Thẻ ngân hàng (VNPay)", "Bank card (VNPay)");
    return p
      ? `${tx("Thẻ ngân hàng", "Bank card")} (${provider})`
      : tx("Thẻ ngân hàng", "Bank card");
  }
  return p ? `${method} (${provider})` : method;
}

function getStatusMeta(
  status: string,
  tx: (vi: string, en: string) => string,
): { label: string; badgeClass: string } {
  switch (status.toUpperCase()) {
    case "SUCCEEDED":
    case "PAID":
    case "COMPLETED":
    case "SETTLED":
    case "COD_COLLECTED":
      return {
        label:
          status.toUpperCase() === "COD_COLLECTED"
            ? tx("Đã thu hộ COD", "COD collected")
            : tx("Đã thanh toán", "Paid"),
        badgeClass: "admin-badge admin-badge-active",
      };
    case "COD_PENDING":
      return {
        label: tx("Chờ thu hộ COD", "Awaiting COD collection"),
        badgeClass: "admin-badge admin-badge-pending",
      };
    case "PENDING":
    case "PROCESSING":
      return {
        label: tx("Đang chờ thanh toán", "Pending payment"),
        badgeClass: "admin-badge admin-badge-pending",
      };
    case "PARTIALLY_REFUNDED":
      return {
        label: tx("Hoàn tiền một phần", "Partially refunded"),
        badgeClass: "admin-badge admin-badge-pending",
      };
    case "REFUNDED":
      return {
        label: tx("Đã hoàn tiền", "Refunded"),
        badgeClass: "admin-badge admin-badge-suspended",
      };
    case "FAILED":
    case "EXPIRED":
    case "CANCELLED":
      return {
        label:
          status.toUpperCase() === "EXPIRED"
            ? tx("Hết hạn thanh toán", "Expired")
            : status.toUpperCase() === "CANCELLED"
              ? tx("Đã hủy", "Cancelled")
              : tx("Thanh toán thất bại", "Failed"),
        badgeClass: "admin-badge admin-badge-banned",
      };
    default:
      return {
        label: status,
        badgeClass: "admin-badge",
      };
  }
}

function getSettlementStateMeta(
  state: string,
  tx: (vi: string, en: string) => string,
): { label: string; badgeClass: string } {
  switch (state.toUpperCase()) {
    case "SETTLED":
    case "PAID":
    case "CLOSED":
      return {
        label: tx("Đã đối soát", "Settled"),
        badgeClass: "admin-badge admin-badge-active",
      };
    case "READY":
    case "ELIGIBLE":
    case "PARTIALLY_SETTLED":
      return {
        label: tx("Chờ giải ngân", "Ready for payout"),
        badgeClass: "admin-badge admin-badge-pending",
      };
    case "HOLD":
    case "ON_HOLD":
    case "DISPUTED":
      return {
        label: tx("Tạm giữ đối soát", "On hold"),
        badgeClass: "admin-badge admin-badge-banned",
      };
    case "PENDING":
    case "OPEN":
    default:
      return {
        label: tx("Đang theo dõi", "Tracking"),
        badgeClass: "admin-badge",
      };
  }
}

export default function AdminTransactionDetailPage() {
  const { locale, tx } = useI18n();
  const params = useParams<{ transactionId: string }>();
  const transactionId = params?.transactionId ?? "";
  const [transaction, setTransaction] = useState<AdminPaymentTransaction | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadDetail = useCallback(async () => {
    if (!transactionId) return;
    setLoading(true);
    setError(null);
    try {
      const res = await adminGetTransactionDetail(transactionId);
      setTransaction(res);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : tx(
              "Không thể tải chi tiết giao dịch.",
              "Unable to load transaction details.",
            );
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [transactionId, tx]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadDetail();
    });
    return () => {
      active = false;
    };
  }, [loadDetail]);

  const dateLocale = locale === "en" ? "en-US" : "vi-VN";
  const formatDate = (iso?: string | null) =>
    iso ? new Date(iso).toLocaleString(dateLocale) : "—";

  const statusMeta = transaction
    ? getStatusMeta(transaction.status, tx)
    : null;
  const collectedTotalVnd =
    transaction?.collections?.reduce((sum, item) => sum + item.amountVnd, 0) ??
    0;
  const netAmountVnd = transaction
    ? Math.max(0, transaction.amountVnd - transaction.refundedAmountVnd)
    : 0;
  const settlements = transaction?.settlements ?? [];
  const collections = transaction?.collections ?? [];
  const refunds = transaction?.refunds ?? [];

  return (
    <main className="admin-users-page">
      <div style={{ marginBottom: 12 }}>
        <Link className="admin-btn admin-btn-secondary" href="/admin/transactions">
          {tx("← Quay lại giao dịch", "← Back to transactions")}
        </Link>
      </div>

      <header className="admin-page-header">
        <div>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: 10,
              flexWrap: "wrap",
            }}
          >
            <h1 style={{ margin: 0 }}>
              {tx("Chi tiết giao dịch", "Transaction Details")}
            </h1>
            {statusMeta && (
              <span className={statusMeta.badgeClass}>{statusMeta.label}</span>
            )}
          </div>
          <p style={{ marginTop: 6 }}>
            {tx(
              "Theo dõi trạng thái thanh toán, đối soát gian hàng, thu hộ COD và lịch sử hoàn tiền.",
              "Track payment status, shop settlement positions, COD collections, and refund history.",
            )}
          </p>
        </div>
      </header>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
          <button
            className="admin-btn admin-btn-secondary"
            onClick={() => void loadDetail()}
            style={{ marginTop: 8 }}
            type="button"
          >
            {tx("Thử lại", "Retry")}
          </button>
        </div>
      )}

      {loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div
            className="admin-card"
            style={{ height: 112, background: "#f6f6f7" }}
          />
          <div
            className="admin-card"
            style={{ height: 160, background: "#f6f6f7" }}
          />
        </div>
      ) : transaction ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="admin-dashboard-stats">
            <article className="admin-dashboard-stat">
              <h2>{tx("Giá trị giao dịch", "Transaction amount")}</h2>
              <p style={{ fontVariantNumeric: "tabular-nums" }}>
                {formatVnd(transaction.amountVnd)}
              </p>
            </article>
            <article className="admin-dashboard-stat">
              <h2>
                {transaction.method === "COD"
                  ? tx("Đã thu hộ COD", "COD collected")
                  : tx("Thực thu sau hoàn", "Net collected")}
              </h2>
              <p style={{ fontVariantNumeric: "tabular-nums" }}>
                {formatVnd(
                  transaction.method === "COD"
                    ? collectedTotalVnd
                    : netAmountVnd,
                )}
              </p>
            </article>
            <article className="admin-dashboard-stat">
              <h2>{tx("Tổng đã hoàn tiền", "Total refunded")}</h2>
              <p style={{ fontVariantNumeric: "tabular-nums" }}>
                {formatVnd(transaction.refundedAmountVnd)}
              </p>
            </article>
          </section>

          <section className="admin-card" style={{ padding: 18 }}>
            <h2 style={{ fontSize: 16, marginTop: 0, marginBottom: 14 }}>
              {tx("Thông tin thanh toán", "Payment Information")}
            </h2>
            <dl className="admin-detail-grid" style={{ margin: 0 }}>
              <div>
                <dt>{tx("Phương thức thanh toán", "Payment method")}</dt>
                <dd>
                  {getPaymentMethodDisplay(
                    transaction.method,
                    transaction.provider,
                    tx,
                  )}
                </dd>
              </div>
              <div>
                <dt>{tx("Trạng thái", "Status")}</dt>
                <dd>
                  {statusMeta && (
                    <span className={statusMeta.badgeClass}>
                      {statusMeta.label}
                    </span>
                  )}
                </dd>
              </div>
              {transaction.providerTxnId && (
                <div>
                  <dt>{tx("Mã giao dịch cổng", "Provider Txn ID")}</dt>
                  <dd>{transaction.providerTxnId}</dd>
                </div>
              )}
              {transaction.providerReference && (
                <div>
                  <dt>{tx("Mã tham chiếu", "Provider reference")}</dt>
                  <dd>{transaction.providerReference}</dd>
                </div>
              )}
              <div>
                <dt>{tx("Thời gian tạo", "Created at")}</dt>
                <dd>{formatDate(transaction.createdAt)}</dd>
              </div>
              <div>
                <dt>{tx("Cập nhật gần nhất", "Last updated")}</dt>
                <dd>{formatDate(transaction.updatedAt)}</dd>
              </div>
              {transaction.expiresAt && (
                <div>
                  <dt>{tx("Hết hạn thanh toán", "Payment expires at")}</dt>
                  <dd>{formatDate(transaction.expiresAt)}</dd>
                </div>
              )}
            </dl>
          </section>

          <section className="admin-card" style={{ padding: 18 }}>
            <h2 style={{ fontSize: 16, marginTop: 0, marginBottom: 12 }}>
              {tx("Đối soát gian hàng", "Shop Settlements")} (
              {settlements.length})
            </h2>
            {settlements.length === 0 ? (
              <p style={{ fontSize: 13, color: "#71717a", margin: 0 }}>
                {tx(
                  "Chưa phát sinh bản ghi đối soát gian hàng cho giao dịch này.",
                  "No shop settlement records have been generated for this transaction yet.",
                )}
              </p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{tx("Gian hàng", "Shop")}</th>
                      <th>{tx("Trạng thái", "Status")}</th>
                      <th>{tx("Khách trả", "Buyer payable")}</th>
                      <th>{tx("Trợ giá sàn", "Platform subsidy")}</th>
                      <th>{tx("Phí vận chuyển", "Carrier fee")}</th>
                      <th>{tx("Đã trả shop", "Seller paid")}</th>
                      <th>{tx("Còn phải trả", "Seller due")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {settlements.map((s) => {
                      const stateMeta = getSettlementStateMeta(s.state, tx);
                      return (
                        <tr key={`${s.shopOrderId}-${s.version}`}>
                          <td>
                            <Link
                              href={`/admin/shops/${s.shopId}`}
                              style={{ fontWeight: 500 }}
                            >
                              {tx("Xem gian hàng", "View shop")}
                            </Link>
                          </td>
                          <td>
                            <div
                              style={{
                                display: "flex",
                                gap: 6,
                                flexWrap: "wrap",
                                alignItems: "center",
                              }}
                            >
                              <span className={stateMeta.badgeClass}>
                                {stateMeta.label}
                              </span>
                              {s.manualHold && (
                                <span className="admin-badge admin-badge-banned">
                                  {tx("Đang giữ tiền", "Manual hold")}
                                </span>
                              )}
                              {s.deliveryEligible && (
                                <span className="admin-badge admin-badge-active">
                                  {tx("Đủ điều kiện", "Eligible")}
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ fontVariantNumeric: "tabular-nums" }}>
                            {s.buyerPayableVnd !== undefined
                              ? formatVnd(s.buyerPayableVnd)
                              : "—"}
                          </td>
                          <td style={{ fontVariantNumeric: "tabular-nums" }}>
                            {formatVnd(s.platformSubsidyVnd)}
                          </td>
                          <td style={{ fontVariantNumeric: "tabular-nums" }}>
                            {formatVnd(s.carrierFeeVnd)}
                          </td>
                          <td style={{ fontVariantNumeric: "tabular-nums" }}>
                            {formatVnd(s.sellerPaidVnd)}
                          </td>
                          <td style={{ fontVariantNumeric: "tabular-nums" }}>
                            {s.sellerDueVnd !== undefined
                              ? formatVnd(s.sellerDueVnd)
                              : "—"}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {transaction.method === "COD" && (
            <section className="admin-card" style={{ padding: 18 }}>
              <h2 style={{ fontSize: 16, marginTop: 0, marginBottom: 12 }}>
                {tx("Thu hộ COD", "COD Collections")} ({collections.length})
              </h2>
              {collections.length === 0 ? (
                <p style={{ fontSize: 13, color: "#71717a", margin: 0 }}>
                  {tx(
                    "Đơn COD chưa hoàn tất giao hàng — bản ghi thu hộ sẽ tự động cập nhật khi shipper xác nhận thu tiền từ khách.",
                    "COD delivery is still in progress — collection records appear once the courier confirms cash receipt.",
                  )}
                </p>
              ) : (
                <div className="admin-table-wrap">
                  <table className="admin-table">
                    <thead>
                      <tr>
                        <th>{tx("Lần thu hộ", "Record")}</th>
                        <th>{tx("Số tiền đã thu", "Amount collected")}</th>
                        <th>{tx("Thời gian thu hộ", "Collected at")}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {collections.map((c, idx) => (
                        <tr key={c.id}>
                          <td>#{idx + 1}</td>
                          <td style={{ fontVariantNumeric: "tabular-nums" }}>
                            {formatVnd(c.amountVnd)}
                          </td>
                          <td>{formatDate(c.collectedAt)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          )}

          <section className="admin-card" style={{ padding: 18 }}>
            <h2 style={{ fontSize: 16, marginTop: 0, marginBottom: 12 }}>
              {tx("Hoàn tiền", "Refunds")} ({refunds.length})
            </h2>
            {refunds.length === 0 ? (
              <p style={{ fontSize: 13, color: "#71717a", margin: 0 }}>
                {tx(
                  "Chưa có yêu cầu hoàn tiền nào cho giao dịch này.",
                  "No refund requests have been submitted for this transaction.",
                )}
              </p>
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table">
                  <thead>
                    <tr>
                      <th>{tx("Số tiền hoàn", "Refund amount")}</th>
                      <th>{tx("Trạng thái", "Status")}</th>
                      <th>{tx("Lý do", "Reason")}</th>
                      <th>{tx("Thời gian tạo", "Created at")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {refunds.map((r) => {
                      const refundMeta = getStatusMeta(r.status, tx);
                      return (
                        <tr key={r.id}>
                          <td style={{ fontVariantNumeric: "tabular-nums" }}>
                            {formatVnd(r.amountVnd)}
                          </td>
                          <td>
                            <span className={refundMeta.badgeClass}>
                              {refundMeta.label}
                            </span>
                          </td>
                          <td>{r.reason || "—"}</td>
                          <td>{formatDate(r.createdAt)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="admin-card" style={{ padding: 24, textAlign: "center" }}>
          <p style={{ margin: 0, color: "#71717a" }}>
            {tx(
              "Không tìm thấy thông tin giao dịch.",
              "Transaction details not found.",
            )}
          </p>
        </div>
      )}
    </main>
  );
}
