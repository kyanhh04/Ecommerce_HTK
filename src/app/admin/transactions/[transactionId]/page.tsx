"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useEffect, useState } from "react";
import { adminGetTransactionDetail } from "@/features/admin/admin-api";
import type { AdminPaymentTransaction } from "@/features/admin/types";
import { formatVnd } from "@/lib/format";

export default function AdminTransactionDetailPage() {
  const params = useParams<{ transactionId: string }>();
  const transactionId = params?.transactionId ?? "";
  const [tx, setTx] = useState<AdminPaymentTransaction | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!transactionId) return;
    let active = true;
    setLoading(true);
    adminGetTransactionDetail(transactionId)
      .then((res) => {
        if (active) {
          setTx(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Không thể tải chi tiết giao dịch.",
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [transactionId]);

  return (
    <main className="admin-users-page">
      <div style={{ marginBottom: 12 }}>
        <Link className="admin-btn admin-btn-secondary" href="/admin/transactions">
          ← Quay lại giao dịch
        </Link>
      </div>
      <header className="admin-page-header">
        <div>
          <h1>Chi tiết giao dịch</h1>
          <p style={{ fontFamily: "monospace", fontSize: 13 }}>{transactionId}</p>
        </div>
      </header>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
        </div>
      )}

      {loading ? (
        <p>Đang tải chi tiết giao dịch...</p>
      ) : tx ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="admin-card" style={{ padding: 18 }}>
            <h2 style={{ fontSize: 16, marginTop: 0 }}>Thông tin thanh toán</h2>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                gap: 12,
                fontSize: 14,
              }}
            >
              <div>
                <strong>Checkout ID:</strong>{" "}
                <span style={{ fontFamily: "monospace" }}>{tx.checkoutId}</span>
              </div>
              <div>
                <strong>Phương thức:</strong> {tx.method}
              </div>
              <div>
                <strong>Cổng:</strong> {tx.provider ?? "COD"}
              </div>
              <div>
                <strong>Trạng thái:</strong> {tx.status}
              </div>
              <div>
                <strong>Số tiền:</strong> {formatVnd(tx.amountVnd)}
              </div>
              <div>
                <strong>Đã hoàn:</strong> {formatVnd(tx.refundedAmountVnd)}
              </div>
              <div>
                <strong>Provider Txn ID:</strong> {tx.providerTxnId ?? "—"}
              </div>
              <div>
                <strong>Tạo lúc:</strong>{" "}
                {new Date(tx.createdAt).toLocaleString("vi-VN")}
              </div>
            </div>
          </section>

          <section className="admin-card" style={{ padding: 18 }}>
            <h2 style={{ fontSize: 16, marginTop: 0 }}>
              Thu hộ COD ({tx.collections?.length ?? 0})
            </h2>
            {!tx.collections || tx.collections.length === 0 ? (
              <p style={{ fontSize: 13, color: "#64748b" }}>
                Chưa có bản ghi thu hộ COD.
              </p>
            ) : (
              <ul style={{ fontSize: 13, margin: 0, paddingLeft: 18 }}>
                {tx.collections.map((c) => (
                  <li key={c.id}>
                    Đơn shop {c.shopOrderId}: {formatVnd(c.amountVnd)} (
                    {new Date(c.collectedAt).toLocaleString("vi-VN")})
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="admin-card" style={{ padding: 18 }}>
            <h2 style={{ fontSize: 16, marginTop: 0 }}>
              Hoàn tiền ({tx.refunds?.length ?? 0})
            </h2>
            {!tx.refunds || tx.refunds.length === 0 ? (
              <p style={{ fontSize: 13, color: "#64748b" }}>
                Chưa có yêu cầu hoàn tiền.
              </p>
            ) : (
              <ul style={{ fontSize: 13, margin: 0, paddingLeft: 18 }}>
                {tx.refunds.map((r) => (
                  <li key={r.id}>
                    {formatVnd(r.amountVnd)} · {r.status} · {r.reason}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      ) : null}
    </main>
  );
}
