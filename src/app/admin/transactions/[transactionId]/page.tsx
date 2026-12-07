"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import React, { useEffect, useState } from "react";
import { adminGetTransactionDetail } from "@/features/admin/admin-api";
import type { AdminPaymentTransaction } from "@/features/admin/types";
import { formatVnd } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

export default function AdminTransactionDetailPage() {
  const { locale, tx } = useI18n();
  const params = useParams<{ transactionId: string }>();
  const transactionId = params?.transactionId ?? "";
  const [transaction, setTransaction] = useState<AdminPaymentTransaction | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!transactionId) return;
    let active = true;
    Promise.resolve()
      .then(() => {
        if (active) setLoading(true);
        return adminGetTransactionDetail(transactionId);
      })
      .then((res) => {
        if (active) {
          setTransaction(res);
          setError(null);
        }
      })
      .catch((err) => {
        if (active) {
          const msg =
            err instanceof Error
              ? err.message
              : tx(
                  "Không thể tải chi tiết giao dịch.",
                  "Unable to load transaction details.",
                );
          setError(msg);
          toast.error(msg);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [transactionId, tx]);

  const dateLocale = locale === "en" ? "en-US" : "vi-VN";

  return (
    <main className="admin-users-page">
      <div style={{ marginBottom: 12 }}>
        <Link className="admin-btn admin-btn-secondary" href="/admin/transactions">
          {tx("← Quay lại giao dịch", "← Back to transactions")}
        </Link>
      </div>
      <header className="admin-page-header">
        <div>
          <h1>{tx("Chi tiết giao dịch", "Transaction Details")}</h1>
          <p style={{ fontFamily: "monospace", fontSize: 13 }}>{transactionId}</p>
        </div>
      </header>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
        </div>
      )}

      {loading ? (
        <p>{tx("Đang tải chi tiết giao dịch...", "Loading transaction details...")}</p>
      ) : transaction ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <section className="admin-card" style={{ padding: 18 }}>
            <h2 style={{ fontSize: 16, marginTop: 0 }}>
              {tx("Thông tin thanh toán", "Payment Information")}
            </h2>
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
                <span style={{ fontFamily: "monospace" }}>{transaction.checkoutId}</span>
              </div>
              <div>
                <strong>{tx("Phương thức:", "Method:")}</strong> {transaction.method}
              </div>
              <div>
                <strong>{tx("Cổng:", "Provider:")}</strong> {transaction.provider ?? "COD"}
              </div>
              <div>
                <strong>{tx("Trạng thái:", "Status:")}</strong> {transaction.status}
              </div>
              <div>
                <strong>{tx("Số tiền:", "Amount:")}</strong>{" "}
                {formatVnd(transaction.amountVnd)}
              </div>
              <div>
                <strong>{tx("Đã hoàn:", "Refunded:")}</strong>{" "}
                {formatVnd(transaction.refundedAmountVnd)}
              </div>
              <div>
                <strong>Provider Txn ID:</strong> {transaction.providerTxnId ?? "—"}
              </div>
              <div>
                <strong>{tx("Tạo lúc:", "Created at:")}</strong>{" "}
                {new Date(transaction.createdAt).toLocaleString(dateLocale)}
              </div>
            </div>
          </section>

          <section className="admin-card" style={{ padding: 18 }}>
            <h2 style={{ fontSize: 16, marginTop: 0 }}>
              {tx("Thu hộ COD", "COD Collections")} ({transaction.collections?.length ?? 0})
            </h2>
            {!transaction.collections || transaction.collections.length === 0 ? (
              <p style={{ fontSize: 13, color: "#64748b" }}>
                {tx("Chưa có bản ghi thu hộ COD.", "No COD collection records yet.")}
              </p>
            ) : (
              <ul style={{ fontSize: 13, margin: 0, paddingLeft: 18 }}>
                {transaction.collections.map((c) => (
                  <li key={c.id}>
                    {tx("Đơn shop", "Shop order")} {c.shopOrderId}:{" "}
                    {formatVnd(c.amountVnd)} (
                    {new Date(c.collectedAt).toLocaleString(dateLocale)})
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="admin-card" style={{ padding: 18 }}>
            <h2 style={{ fontSize: 16, marginTop: 0 }}>
              {tx("Hoàn tiền", "Refunds")} ({transaction.refunds?.length ?? 0})
            </h2>
            {!transaction.refunds || transaction.refunds.length === 0 ? (
              <p style={{ fontSize: 13, color: "#64748b" }}>
                {tx("Chưa có yêu cầu hoàn tiền.", "No refund requests yet.")}
              </p>
            ) : (
              <ul style={{ fontSize: 13, margin: 0, paddingLeft: 18 }}>
                {transaction.refunds.map((r) => (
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
