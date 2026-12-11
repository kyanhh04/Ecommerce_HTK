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

import React from "react";
import { respondShopDispute } from "@/features/order/data";
import type { OrderDisputeSummary } from "@/features/order/types";
import { formatVND } from "@/lib/format";
import type { SupportedLocale } from "@/lib/i18n/client";

interface SellerComplaintsTabProps {
  shopId: string;
  locale: SupportedLocale;
  disputes: OrderDisputeSummary[];
  disputeNoteById: Record<string, string>;
  respondingDisputeId: string | null;
  onChangeNote: (disputeId: string, note: string) => void;
  onSetRespondingId: (disputeId: string | null) => void;
  onDisputeUpdated: (disputeId: string, updated: Partial<OrderDisputeSummary>) => void;
  showToast: (msg: string) => void;
  tx: (vi: string, en: string) => string;
}

export function SellerComplaintsTab({
  shopId,
  locale,
  disputes,
  disputeNoteById,
  respondingDisputeId,
  onChangeNote,
  onSetRespondingId,
  onDisputeUpdated,
  showToast,
  tx,
}: SellerComplaintsTabProps) {
  const handleDecision = async (
    disputeId: string,
    decision: "AGREE" | "REJECT",
  ) => {
    onSetRespondingId(disputeId);
    try {
      const updated = await respondShopDispute(shopId, disputeId, {
        decision,
        note: disputeNoteById[disputeId]?.trim() || undefined,
      });
      onDisputeUpdated(disputeId, updated);
      showToast(
        decision === "AGREE"
          ? tx("Đã đồng ý hoàn tiền cho khách.", "Refund approved.")
          : tx(
              "Đã từ chối và chuyển Admin phân xử.",
              "Rejected; escalated to Admin.",
            ),
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Không thể phản hồi khiếu nại.", "Failed to respond."),
      );
    } finally {
      onSetRespondingId(null);
    }
  };

  return (
    <main className="sc-page">
      <div className="sc-page-header">
        <div>
          <h1 className="sc-h1">
            {tx("Khiếu nại & Yêu cầu hoàn tiền", "Return & Refund Disputes")}
          </h1>
          <p className="sc-subtitle">
            {tx(
              "Shop có 48 giờ để đồng ý hoàn tiền hoặc từ chối (chuyển Admin phân xử).",
              "You have 48h to agree to refund or reject (escalating to Admin arbitration).",
            )}
          </p>
        </div>
      </div>

      {disputes.length === 0 ? (
        <div className="sc-card" style={{ padding: 24, color: "#71717a" }}>
          {tx("Chưa có khiếu nại nào từ khách hàng.", "No buyer disputes yet.")}
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          {disputes.map((d) => (
            <section
              className="sc-card"
              key={d.id}
              style={{
                padding: 18,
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
                <strong style={{ fontSize: 14.5 }}>
                  {tx("Đơn", "Order")} #{d.shopOrderId.slice(0, 8)} ·{" "}
                  <span
                    style={{
                      color: "#e5482d",
                      fontVariantNumeric: "tabular-nums",
                    }}
                  >
                    {formatVND(d.order?.shopTotalVnd ?? 0)}
                  </span>
                </strong>
                <span
                  style={{
                    padding: "2px 10px",
                    borderRadius: 999,
                    background: "#f6f6f7",
                    border: "1px solid #e4e4e7",
                    fontSize: 12,
                    fontWeight: 600,
                  }}
                >
                  {d.status}
                </span>
              </div>
              <div style={{ fontSize: 13.5 }}>
                <strong>{tx("Lý do:", "Reason:")}</strong> {d.reason}
              </div>
              <div style={{ fontSize: 13.5, color: "#3f3f46" }}>
                {d.description}
              </div>
              {d.evidenceUrls?.length > 0 && (
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {d.evidenceUrls.map((url, idx) => (
                    <a
                      href={url}
                      key={`${url}-${idx}`}
                      rel="noreferrer"
                      style={{
                        fontSize: 12.5,
                        color: "#18181b",
                        border: "1px solid #e4e4e7",
                        borderRadius: 4,
                        padding: "3px 8px",
                        textDecoration: "none",
                      }}
                      target="_blank"
                    >
                      {tx(`Bằng chứng ${idx + 1}`, `Evidence ${idx + 1}`)}
                    </a>
                  ))}
                </div>
              )}
              <div style={{ fontSize: 12.5, color: "#71717a" }}>
                {tx("Hạn phản hồi 48h:", "48h Deadline:")}{" "}
                {new Date(d.sellerDeadlineAt).toLocaleString(
                  locale === "en" ? "en-US" : "vi-VN",
                )}
              </div>

              {d.status === "OPEN" ? (
                <div
                  style={{
                    display: "flex",
                    gap: 8,
                    flexWrap: "wrap",
                    alignItems: "center",
                  }}
                >
                  <input
                    className="sc-input"
                    onChange={(e) => onChangeNote(d.id, e.target.value)}
                    placeholder={tx(
                      "Nhập ghi chú phản hồi cho khách & Admin...",
                      "Enter response note...",
                    )}
                    style={{ flex: 1, minWidth: 220 }}
                    type="text"
                    value={disputeNoteById[d.id] ?? ""}
                  />
                  <button
                    className="sc-btn-primary"
                    disabled={respondingDisputeId === d.id}
                    onClick={() => void handleDecision(d.id, "AGREE")}
                    type="button"
                  >
                    {tx("Đồng ý hoàn tiền", "Agree Refund")}
                  </button>
                  <button
                    className="sc-btn-outline"
                    disabled={respondingDisputeId === d.id}
                    onClick={() => void handleDecision(d.id, "REJECT")}
                    type="button"
                  >
                    {tx("Từ chối (chuyển Admin)", "Reject (Escalate)")}
                  </button>
                </div>
              ) : (
                <div style={{ fontSize: 13, color: "#71717a" }}>
                  {d.sellerNote ? `${tx("Shop ghi chú:", "Shop note:")} ${d.sellerNote}` : ""}
                  {d.adminNote ? ` · ${tx("Admin:", "Admin:")} ${d.adminNote}` : ""}
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
