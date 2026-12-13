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

import React, { useState } from "react";
import { EvidenceGallery } from "@/components/evidence-gallery";
import { respondShopDispute } from "@/features/order/data";
import type { OrderDisputeSummary } from "@/features/order/types";
import { uploadMedia } from "@/lib/api/media";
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
  const [evidenceById, setEvidenceById] = useState<Record<string, string[]>>({});
  const [urlDraftById, setUrlDraftById] = useState<Record<string, string>>({});
  const [uploadingId, setUploadingId] = useState<string | null>(null);

  const handleUploadEvidence = async (disputeId: string, file: File) => {
    setUploadingId(disputeId);
    try {
      const uploaded = await uploadMedia(file, "dispute-evidence");
      if (uploaded?.url) {
        setEvidenceById((prev) => ({
          ...prev,
          [disputeId]: [...(prev[disputeId] ?? []), uploaded.url].slice(0, 8),
        }));
      }
    } catch {
      showToast(
        tx("Không thể tải tệp bằng chứng lên.", "Unable to upload evidence file."),
      );
    } finally {
      setUploadingId(null);
    }
  };

  const handleDecision = async (
    disputeId: string,
    decision: "AGREE" | "REJECT",
  ) => {
    const trimmedNote = disputeNoteById[disputeId]?.trim() ?? "";
    const evidenceUrls = evidenceById[disputeId] ?? [];

    if (decision === "REJECT" && (!trimmedNote || evidenceUrls.length === 0)) {
      showToast(
        tx(
          "Khi từ chối hoàn tiền, vui lòng nhập lý do giải trình và đính kèm ít nhất 1 ảnh/video bằng chứng.",
          "To reject, enter an explanation and attach at least 1 photo/video evidence.",
        ),
      );
      return;
    }

    onSetRespondingId(disputeId);
    try {
      const updated = await respondShopDispute(shopId, disputeId, {
        decision,
        note: trimmedNote || undefined,
        evidenceUrls: evidenceUrls.length > 0 ? evidenceUrls : undefined,
      });
      onDisputeUpdated(disputeId, updated);
      setEvidenceById((prev) => {
        const next = { ...prev };
        delete next[disputeId];
        return next;
      });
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
              {d.order?.items && d.order.items.length > 0 && (
                <div style={{ fontSize: 13, color: "#475569" }}>
                  {d.order.items
                    .map(
                      (item) =>
                        `${item.productName}${item.variantName ? ` (${item.variantName})` : ""} × ${item.quantity}`,
                    )
                    .join(" · ")}
                </div>
              )}
              <div style={{ fontSize: 13.5 }}>
                <strong>{tx("Lý do:", "Reason:")}</strong> {d.reason}
              </div>
              <div style={{ fontSize: 13.5, color: "#3f3f46" }}>
                {d.description}
              </div>
              {d.evidenceUrls?.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <div style={{ fontSize: 12.5, fontWeight: 600, color: "#475569" }}>
                    {tx("Bằng chứng Khách hàng:", "Buyer evidence:")}
                  </div>
                  <EvidenceGallery urls={d.evidenceUrls} />
                </div>
              )}
              <div style={{ fontSize: 12.5, color: "#71717a" }}>
                {tx("Hạn phản hồi 48h:", "48h Deadline:")}{" "}
                {new Date(d.sellerDeadlineAt).toLocaleString(
                  locale === "en" ? "en-US" : "vi-VN",
                )}
              </div>

              {d.status === "OPEN" ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                    <div style={{ fontSize: 12.5, fontWeight: 600, color: "#0f172a" }}>
                      {tx(
                        "Bằng chứng phản biện của Shop (bắt buộc nếu từ chối):",
                        "Shop counter-evidence (required if rejecting):",
                      )}
                    </div>
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                      <input
                        accept="image/*,video/*"
                        disabled={uploadingId === d.id || (evidenceById[d.id]?.length ?? 0) >= 8}
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (file) void handleUploadEvidence(d.id, file);
                        }}
                        type="file"
                      />
                      <input
                        className="sc-input"
                        onChange={(e) =>
                          setUrlDraftById((prev) => ({ ...prev, [d.id]: e.target.value }))
                        }
                        placeholder={tx("Hoặc dán URL ảnh/video đóng gói...", "Or paste evidence URL...")}
                        style={{ flex: 1, minWidth: 200 }}
                        type="url"
                        value={urlDraftById[d.id] ?? ""}
                      />
                      <button
                        className="sc-btn-outline"
                        disabled={(evidenceById[d.id]?.length ?? 0) >= 8}
                        onClick={() => {
                          const trimmed = (urlDraftById[d.id] ?? "").trim();
                          if (!trimmed) return;
                          setEvidenceById((prev) => ({
                            ...prev,
                            [d.id]: [...(prev[d.id] ?? []), trimmed].slice(0, 8),
                          }));
                          setUrlDraftById((prev) => ({ ...prev, [d.id]: "" }));
                        }}
                        type="button"
                      >
                        {tx("Thêm URL", "Add URL")}
                      </button>
                    </div>
                    {(evidenceById[d.id]?.length ?? 0) > 0 && (
                      <EvidenceGallery
                        onRemove={(idx) =>
                          setEvidenceById((prev) => ({
                            ...prev,
                            [d.id]: (prev[d.id] ?? []).filter((_, i) => i !== idx),
                          }))
                        }
                        urls={evidenceById[d.id]}
                      />
                    )}
                  </div>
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
                        "Nhập giải trình cho Khách & Admin (bắt buộc nếu từ chối)...",
                        "Enter explanation (required when rejecting)...",
                      )}
                      style={{ flex: 1, minWidth: 220 }}
                      type="text"
                      value={disputeNoteById[d.id] ?? ""}
                    />
                    <button
                      className="sc-btn-primary"
                      disabled={respondingDisputeId === d.id || uploadingId === d.id}
                      onClick={() => void handleDecision(d.id, "AGREE")}
                      type="button"
                    >
                      {tx("Đồng ý hoàn tiền", "Agree Refund")}
                    </button>
                    <button
                      className="sc-btn-outline"
                      disabled={respondingDisputeId === d.id || uploadingId === d.id}
                      onClick={() => void handleDecision(d.id, "REJECT")}
                      type="button"
                    >
                      {tx("Từ chối (chuyển Admin)", "Reject (Escalate)")}
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                  <div style={{ fontSize: 13, color: "#71717a" }}>
                    {d.sellerNote ? `${tx("Shop ghi chú:", "Shop note:")} ${d.sellerNote}` : ""}
                    {d.adminNote ? ` · ${tx("Admin:", "Admin:")} ${d.adminNote}` : ""}
                  </div>
                  <EvidenceGallery urls={d.sellerEvidenceUrls} />
                </div>
              )}
            </section>
          ))}
        </div>
      )}
    </main>
  );
}
