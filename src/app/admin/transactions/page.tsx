"use client";

import Link from "next/link";
import React, { useCallback, useEffect, useState } from "react";
import { adminGetTransactions } from "@/features/admin/admin-api";
import type { AdminPaymentTransactionsResponse } from "@/features/admin/types";
import { formatVnd } from "@/lib/format";

export default function AdminTransactionsPage() {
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
      setError(
        err instanceof Error ? err.message : "Không thể tải danh sách giao dịch.",
      );
    } finally {
      setLoading(false);
    }
  }, [page, methodFilter, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;

  return (
    <main className="admin-users-page">
      <header className="admin-page-header">
        <div>
          <h1>Giao dịch &amp; COD</h1>
          <p>Theo dõi tất cả giao dịch thanh toán và thu hộ COD trên hệ thống.</p>
        </div>
        <button
          className="admin-btn admin-btn-secondary"
          disabled={loading}
          onClick={() => void load()}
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

      {data && (
        <section className="admin-dashboard-stats" style={{ marginBottom: 16 }}>
          <article className="admin-dashboard-stat">
            <h2>Tổng giao dịch</h2>
            <p>{data.total}</p>
          </article>
          <article className="admin-dashboard-stat">
            <h2>Tổng giá trị giao dịch</h2>
            <p>{formatVnd(data.totalAmountVnd)}</p>
          </article>
          <article className="admin-dashboard-stat">
            <h2>Tổng đã hoàn tiền</h2>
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
          style={{ minHeight: 36, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
          value={methodFilter}
        >
          <option value="">Tất cả phương thức</option>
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
          style={{ minHeight: 36, padding: "0 10px", border: "1px solid #cbd5e1", borderRadius: 6 }}
          value={statusFilter}
        >
          <option value="">Tất cả trạng thái</option>
          <option value="PENDING">PENDING</option>
          <option value="SUCCEEDED">SUCCEEDED</option>
          <option value="FAILED">FAILED</option>
          <option value="EXPIRED">EXPIRED</option>
          <option value="COD_PENDING">COD_PENDING</option>
          <option value="COD_COLLECTED">COD_COLLECTED</option>
        </select>
      </div>

      {loading ? (
        <p>Đang tải danh sách giao dịch...</p>
      ) : (
        <>
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Mã giao dịch</th>
                  <th>Checkout ID</th>
                  <th>Phương thức</th>
                  <th>Cổng thanh toán</th>
                  <th>Số tiền</th>
                  <th>Trạng thái</th>
                  <th>Thời gian</th>
                  <th>Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {!data || data.items.length === 0 ? (
                  <tr>
                    <td colSpan={8}>Không có giao dịch nào phù hợp.</td>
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
                            Hoàn: {formatVnd(item.refundedAmountVnd)}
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
                        {new Date(item.createdAt).toLocaleString("vi-VN")}
                      </td>
                      <td>
                        <Link
                          className="admin-btn admin-btn-secondary"
                          href={`/admin/transactions/${item.id}`}
                        >
                          Xem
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
              Trước
            </button>
            <span style={{ fontSize: 13 }}>
              Trang {page} / {totalPages}
            </span>
            <button
              className="admin-btn admin-btn-secondary"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              type="button"
            >
              Sau
            </button>
          </div>
        </>
      )}
    </main>
  );
}
