"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";
import { adminGetTransactions } from "@/features/admin/admin-api";
import type { AdminPaymentTransactionsResponse } from "@/features/admin/types";
import { formatVnd } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

function getPaymentMethodDisplay(
  method: string,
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

function getStatusLabel(
  status: string,
  tx: (vi: string, en: string) => string,
): string {
  switch (status.toUpperCase()) {
    case "PENDING":
      return tx("Chờ thanh toán", "Pending");
    case "SUCCEEDED":
      return tx("Đã thanh toán", "Paid");
    case "FAILED":
      return tx("Thất bại", "Failed");
    case "EXPIRED":
      return tx("Hết hạn", "Expired");
    case "COD_PENDING":
      return tx("Chờ thu hộ COD", "Awaiting COD");
    case "COD_COLLECTED":
      return tx("Đã thu hộ COD", "COD collected");
    default:
      return status;
  }
}

export default function AdminTransactionsPage() {
  const { locale, tx } = useI18n();
  const [data, setData] = useState<AdminPaymentTransactionsResponse | null>(null);
  const [page, setPage] = useState(1);
  const [methodFilter, setMethodFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminGetTransactions({
        page,
        pageSize: 20,
        method: methodFilter || undefined,
        status: statusFilter || undefined,
      });
      setData(res);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : tx("Không thể tải danh sách giao dịch.", "Unable to load transactions.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [page, methodFilter, statusFilter, tx]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void load();
    });
    return () => {
      active = false;
    };
  }, [load]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <main className="admin-users-page">
      <header className="admin-page-header">
        <div>
          <h1>{tx("Quản lý giao dịch", "Transaction Management")}</h1>
          <p>
            {tx(
              "Theo dõi tất cả giao dịch thanh toán và thu hộ COD trên hệ thống.",
              "Track all payment transactions and COD collections across the platform.",
            )}
          </p>
        </div>
      </header>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
        </div>
      )}

      {data && (
        <section className="admin-dashboard-stats" style={{ marginBottom: 16 }}>
          <article className="admin-dashboard-stat">
            <h2>{tx("Tổng giao dịch", "Total transactions")}</h2>
            <p>{data.total}</p>
          </article>
          <article className="admin-dashboard-stat">
            <h2>{tx("Tổng giá trị giao dịch", "Gross transaction volume")}</h2>
            <p>{formatVnd(data.totalAmountVnd)}</p>
          </article>
          <article className="admin-dashboard-stat">
            <h2>{tx("Tổng đã hoàn tiền", "Total refunded")}</h2>
            <p>{formatVnd(data.totalRefundedVnd)}</p>
          </article>
        </section>
      )}

      <div style={{ display: "flex", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
        <select
          onChange={(e) => {
            setMethodFilter(e.target.value);
            setPage(1);
          }}
          style={{
            minHeight: 36,
            padding: "0 10px",
            border: "1px solid #cbd5e1",
            borderRadius: 6,
          }}
          value={methodFilter}
        >
          <option value="">{tx("Tất cả phương thức", "All methods")}</option>
          <option value="COD">{tx("Thanh toán khi nhận hàng (COD)", "Cash on Delivery (COD)")}</option>
          <option value="BANK_TRANSFER">{tx("Chuyển khoản ngân hàng", "Bank transfer")}</option>
          <option value="EWALLET">{tx("Ví điện tử", "E-wallet")}</option>
          <option value="CARD">{tx("Thẻ ngân hàng", "Bank card")}</option>
        </select>
        <select
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          style={{
            minHeight: 36,
            padding: "0 10px",
            border: "1px solid #cbd5e1",
            borderRadius: 6,
          }}
          value={statusFilter}
        >
          <option value="">{tx("Tất cả trạng thái", "All statuses")}</option>
          <option value="PENDING">{tx("Chờ thanh toán", "Pending")}</option>
          <option value="SUCCEEDED">{tx("Đã thanh toán", "Paid")}</option>
          <option value="FAILED">{tx("Thất bại", "Failed")}</option>
          <option value="EXPIRED">{tx("Hết hạn", "Expired")}</option>
          <option value="COD_PENDING">{tx("Chờ thu hộ COD", "Awaiting COD")}</option>
          <option value="COD_COLLECTED">{tx("Đã thu hộ COD", "COD collected")}</option>
        </select>
      </div>

      {loading ? (
        <p>{tx("Đang tải danh sách giao dịch...", "Loading transactions...")}</p>
      ) : (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>{tx("Mã giao dịch", "Transaction ID")}</th>
                  <th>Checkout ID</th>
                  <th>{tx("Phương thức thanh toán", "Payment method")}</th>
                  <th>{tx("Số tiền", "Amount")}</th>
                  <th>{tx("Trạng thái", "Status")}</th>
                  <th>{tx("Thời gian", "Timestamp")}</th>
                  <th>{tx("Chi tiết", "Details")}</th>
                </tr>
              </thead>
              <tbody>
                {!data || data.items.length === 0 ? (
                  <tr>
                    <td colSpan={7}>
                      {tx("Không có giao dịch nào phù hợp.", "No matching transactions.")}
                    </td>
                  </tr>
                ) : (
                  data.items.map((item) => (
                    <tr key={item.id}>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                        {item.id.slice(0, 8)}...
                      </td>
                      <td style={{ fontFamily: "monospace", fontSize: 12 }}>
                        {item.checkoutId.slice(0, 8)}...
                      </td>
                      <td>{getPaymentMethodDisplay(item.method, item.provider, tx)}</td>
                      <td>
                        <strong>{formatVnd(item.amountVnd)}</strong>
                        {item.refundedAmountVnd > 0 && (
                          <div style={{ fontSize: 12, color: "#dc2626" }}>
                            {tx("Hoàn:", "Refunded:")} {formatVnd(item.refundedAmountVnd)}
                          </div>
                        )}
                      </td>
                      <td>
                        <span
                          className={`admin-badge ${item.status === "SUCCEEDED" || item.status === "COD_COLLECTED"
                              ? "admin-badge-active"
                              : item.status === "FAILED" || item.status === "EXPIRED"
                                ? "admin-badge-suspended"
                                : "admin-badge-pending"
                            }`}
                        >
                          {getStatusLabel(item.status, tx)}
                        </span>
                      </td>
                      <td style={{ fontSize: 12 }}>
                        {new Date(item.createdAt).toLocaleString(
                          locale === "en" ? "en-US" : "vi-VN",
                        )}
                      </td>
                      <td>
                        <Link
                          className="admin-btn admin-btn-secondary"
                          href={`/admin/transactions/${item.id}`}
                        >
                          {tx("Xem", "View")}
                        </Link>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          <div style={{ display: "flex", gap: 8, marginTop: 14, alignItems: "center" }}>
            <button
              className="admin-btn admin-btn-secondary"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              type="button"
            >
              {tx("Trước", "Previous")}
            </button>
            <span style={{ fontSize: 13 }}>
              {tx("Trang", "Page")} {page} / {totalPages}
            </span>
            <button
              className="admin-btn admin-btn-secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              type="button"
            >
              {tx("Sau", "Next")}
            </button>
          </div>
        </>
      )}
    </main>
  );
}
