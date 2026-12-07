"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";
import { adminGetTransactions } from "@/features/admin/admin-api";
import type { AdminPaymentTransactionsResponse } from "@/features/admin/types";
import { formatVnd } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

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
          <h1>{tx("Giao dịch & COD", "Transactions & COD")}</h1>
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
          <option value="COD">COD</option>
          <option value="BANK_TRANSFER">BANK_TRANSFER</option>
          <option value="EWALLET">EWALLET</option>
          <option value="CARD">CARD</option>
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
          <option value="PENDING">PENDING</option>
          <option value="SUCCEEDED">SUCCEEDED</option>
          <option value="FAILED">FAILED</option>
          <option value="EXPIRED">EXPIRED</option>
          <option value="COD_PENDING">COD_PENDING</option>
          <option value="COD_COLLECTED">COD_COLLECTED</option>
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
                  <th>{tx("Phương thức", "Method")}</th>
                  <th>{tx("Cổng thanh toán", "Provider")}</th>
                  <th>{tx("Số tiền", "Amount")}</th>
                  <th>{tx("Trạng thái", "Status")}</th>
                  <th>{tx("Thời gian", "Timestamp")}</th>
                  <th>{tx("Chi tiết", "Details")}</th>
                </tr>
              </thead>
              <tbody>
                {!data || data.items.length === 0 ? (
                  <tr>
                    <td colSpan={8}>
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
                      <td>{item.method}</td>
                      <td>{item.provider ?? "COD"}</td>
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
                          className={`admin-badge ${
                            item.status === "SUCCEEDED" || item.status === "COD_COLLECTED"
                              ? "admin-badge-active"
                              : item.status === "FAILED" || item.status === "EXPIRED"
                                ? "admin-badge-suspended"
                                : "admin-badge-pending"
                          }`}
                        >
                          {item.status}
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
