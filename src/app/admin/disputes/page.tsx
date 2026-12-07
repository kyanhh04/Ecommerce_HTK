/*
 * Copyright (c) 2026 MyCompany LLC
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *     http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

"use client";

import React, { useCallback, useEffect, useState } from "react";
import { listAdminDisputes, resolveAdminDispute } from "@/features/order/data";
import type { OrderDisputeSummary } from "@/features/order/types";
import { formatVnd } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

export default function AdminDisputesPage() {
  const { tx } = useI18n();
  const [disputes, setDisputes] = useState<OrderDisputeSummary[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadDisputes = useCallback(
    async (status: string) => {
      setLoading(true);
      setError(null);
      try {
        const res = await listAdminDisputes(status || undefined);
        setDisputes(res.items ?? []);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : tx("Không thể tải danh sách khiếu nại.", "Unable to load disputes.");
        setError(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
      }
    },
    [tx],
  );

  useEffect(() => {
    let active = true;
    const run = async () => {
      await Promise.resolve();
      if (active) {
        await loadDisputes(statusFilter);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [loadDisputes, statusFilter]);

  const handleResolve = async (
    disputeId: string,
    decision: "REFUND_BUYER" | "RELEASE_TO_SHOP",
  ) => {
    setBusyId(disputeId);
    setError(null);
    try {
      const updated = await resolveAdminDispute(disputeId, {
        decision,
        note: notes[disputeId]?.trim() || undefined,
      });
      setDisputes((prev) =>
        prev.map((d) => (d.id === disputeId ? { ...d, ...updated } : d)),
      );
      toast.success(
        decision === "REFUND_BUYER"
          ? tx(
              "Đã phán quyết hoàn tiền cho khách hàng.",
              "Resolved: refunded the buyer.",
            )
          : tx(
              "Đã phán quyết giải ngân cho gian hàng.",
              "Resolved: released funds to the shop.",
            ),
      );
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Không thể phán quyết khiếu nại.", "Unable to resolve dispute."),
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <main style={{ padding: 24, maxWidth: 1120 }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
          marginBottom: 20,
        }}
      >
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 600, margin: 0, color: "#18181b" }}>
            {tx("Phân xử khiếu nại 3 bên", "3-Party Dispute Arbitration")}
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: 13.5, color: "#71717a" }}>
            {tx(
              "Kiểm tra bằng chứng từ Khách hàng và phản hồi của Shop để phán quyết hoàn tiền hoặc giải ngân.",
              "Review customer evidence and shop responses to decide between refunding the buyer or releasing funds to the shop.",
            )}
          </p>
        </div>
        <select
          aria-label={tx("Lọc trạng thái khiếu nại", "Filter dispute status")}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{
            minHeight: 40,
            padding: "6px 12px",
            borderRadius: 4,
            border: "1px solid #e4e4e7",
            background: "#ffffff",
            fontSize: 13.5,
          }}
          value={statusFilter}
        >
          <option value="">{tx("Tất cả khiếu nại", "All disputes")}</option>
          <option value="SELLER_REJECTED">
            {tx("Shop từ chối (Chờ Admin)", "Seller rejected (Awaiting Admin)")}
          </option>
          <option value="OPEN">
            {tx("Mới mở (Trong 48h của Shop)", "Open (Within Shop's 48h window)")}
          </option>
          <option value="ADMIN_REFUND_BUYER">
            {tx("Đã hoàn tiền Khách", "Refunded Buyer")}
          </option>
          <option value="ADMIN_RELEASE_TO_SHOP">
            {tx("Đã giải ngân cho Shop", "Released to Shop")}
          </option>
        </select>
      </div>

      {error && (
        <div
          style={{
            padding: 12,
            border: "1px solid #e5482d",
            borderRadius: 4,
            color: "#e5482d",
            marginBottom: 16,
            fontSize: 13.5,
          }}
        >
          {error}
        </div>
      )}

      {loading ? (
        <div
          style={{
            padding: 24,
            background: "#f6f6f7",
            borderRadius: 4,
            color: "#71717a",
          }}
        >
          {tx("Đang tải danh sách khiếu nại...", "Loading disputes...")}
        </div>
      ) : disputes.length === 0 ? (
        <div
          style={{
            padding: 24,
            border: "1px solid #e4e4e7",
            borderRadius: 4,
            color: "#71717a",
          }}
        >
          {tx("Chưa có khiếu nại nào phù hợp.", "No matching disputes yet.")}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {disputes.map((d) => {
            const canResolve = d.status === "OPEN" || d.status === "SELLER_REJECTED";
            return (
              <section
                key={d.id}
                style={{
                  border: "1px solid #e4e4e7",
                  borderRadius: 4,
                  padding: 16,
                  background: "#ffffff",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: 14, fontWeight: 600, color: "#18181b" }}>
                    {tx("Đơn", "Order")} #{d.shopOrderId.slice(0, 8)} ·{" "}
                    {d.order?.shopName || d.shopId.slice(0, 8)} ·{" "}
                    <span style={{ color: "#e5482d", fontVariantNumeric: "tabular-nums" }}>
                      {formatVnd(d.order?.shopTotalVnd ?? 0)}
                    </span>
                  </div>
                  <span
                    style={{
                      padding: "2px 10px",
                      borderRadius: 999,
                      background: "#f6f6f7",
                      border: "1px solid #e4e4e7",
                      fontSize: 12,
                      fontWeight: 600,
                      color: "#18181b",
                    }}
                  >
                    {d.status}
                  </span>
                </div>

                <div style={{ fontSize: 13.5 }}>
                  <strong>{tx("Lý do:", "Reason:")}</strong> {d.reason}
                </div>
                <div style={{ fontSize: 13.5, color: "#3f3f46" }}>{d.description}</div>

                {d.evidenceUrls?.length > 0 && (
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    {d.evidenceUrls.map((url, idx) => (
                      <a
                        href={url}
                        key={`${url}-${idx}`}
                        rel="noreferrer"
                        style={{
                          padding: "4px 8px",
                          border: "1px solid #e4e4e7",
                          borderRadius: 4,
                          fontSize: 12.5,
                          color: "#18181b",
                          textDecoration: "none",
                        }}
                        target="_blank"
                      >
                        {tx("Bằng chứng", "Evidence")} {idx + 1}
                      </a>
                    ))}
                  </div>
                )}

                {d.sellerNote && (
                  <div
                    style={{
                      padding: 10,
                      background: "#f6f6f7",
                      borderRadius: 4,
                      fontSize: 13,
                    }}
                  >
                    <strong>
                      {tx("Phản hồi của Shop", "Shop response")} ({d.sellerDecision}):
                    </strong>{" "}
                    {d.sellerNote}
                  </div>
                )}

                {canResolve ? (
                  <div
                    style={{
                      display: "flex",
                      gap: 10,
                      flexWrap: "wrap",
                      alignItems: "center",
                      marginTop: 4,
                    }}
                  >
                    <input
                      onChange={(e) =>
                        setNotes((prev) => ({ ...prev, [d.id]: e.target.value }))
                      }
                      placeholder={tx(
                        "Ghi chú phán quyết của Admin...",
                        "Admin resolution note...",
                      )}
                      style={{
                        flex: 1,
                        minWidth: 220,
                        minHeight: 40,
                        padding: "0 10px",
                        border: "1px solid #e4e4e7",
                        borderRadius: 4,
                        fontSize: 13.5,
                      }}
                      type="text"
                      value={notes[d.id] ?? ""}
                    />
                    <button
                      disabled={busyId === d.id}
                      onClick={() => void handleResolve(d.id, "REFUND_BUYER")}
                      style={{
                        minHeight: 40,
                        padding: "0 14px",
                        borderRadius: 4,
                        border: "none",
                        background: "#e5482d",
                        color: "#ffffff",
                        fontWeight: 600,
                        fontSize: 13.5,
                        cursor: busyId === d.id ? "wait" : "pointer",
                      }}
                      type="button"
                    >
                      {tx("Hoàn tiền cho Khách", "Refund Buyer")}
                    </button>
                    <button
                      disabled={busyId === d.id}
                      onClick={() => void handleResolve(d.id, "RELEASE_TO_SHOP")}
                      style={{
                        minHeight: 40,
                        padding: "0 14px",
                        borderRadius: 4,
                        border: "1px solid #18181b",
                        background: "#ffffff",
                        color: "#18181b",
                        fontWeight: 600,
                        fontSize: 13.5,
                        cursor: busyId === d.id ? "wait" : "pointer",
                      }}
                      type="button"
                    >
                      {tx("Giải ngân cho Shop", "Release to Shop")}
                    </button>
                  </div>
                ) : (
                  <div style={{ fontSize: 13, color: "#71717a" }}>
                    {tx("Phán quyết:", "Decision:")}{" "}
                    {d.adminDecision || d.sellerDecision || d.status}
                    {d.adminNote ? ` · ${d.adminNote}` : ""}
                    {d.refundedAmountVnd > 0
                      ? ` · ${tx("Đã hoàn", "Refunded")} ${formatVnd(d.refundedAmountVnd)}`
                      : ""}
                    {d.pointsClawedBack > 0
                      ? ` · ${tx("Thu hồi", "Clawed back")} ${d.pointsClawedBack} ${tx("điểm", "pts")}`
                      : ""}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
    </main>
  );
}
