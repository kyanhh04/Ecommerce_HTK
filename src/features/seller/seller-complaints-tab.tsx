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

import React, { useRef, useState } from "react";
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

const MAX_EVIDENCE_FILES = 8;
const MAX_IMAGE_SIZE_BYTES = 10 * 1024 * 1024;
const MAX_VIDEO_SIZE_BYTES = 25 * 1024 * 1024;
const ALLOWED_EVIDENCE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
  "video/mp4",
  "video/webm",
  "video/quicktime",
]);
const EVIDENCE_FILE_ACCEPT =
  "image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime";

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
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectErrorById, setRejectErrorById] = useState<
    Record<string, string | null>
  >({});
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const handleUploadEvidence = async (disputeId: string, fileList: FileList) => {
    const existingCount = evidenceById[disputeId]?.length ?? 0;
    const remainingSlots = MAX_EVIDENCE_FILES - existingCount;
    if (remainingSlots <= 0) {
      showToast(
        tx(
          `Chỉ được đính kèm tối đa ${MAX_EVIDENCE_FILES} ảnh hoặc video.`,
          `You can attach up to ${MAX_EVIDENCE_FILES} photos or videos.`,
        ),
      );
      return;
    }

    const pickedFiles = Array.from(fileList).slice(0, remainingSlots);
    const validFiles: File[] = [];
    for (const file of pickedFiles) {
      const mime = file.type.toLowerCase();
      if (!ALLOWED_EVIDENCE_MIME_TYPES.has(mime)) {
        showToast(
          tx(
            "Chỉ hỗ trợ ảnh (JPG, PNG, WebP, GIF) hoặc video (MP4, WebM, MOV).",
            "Only images (JPG, PNG, WebP, GIF) or videos (MP4, WebM, MOV) are supported.",
          ),
        );
        continue;
      }
      const isVideo = mime.startsWith("video/");
      const maxSize = isVideo ? MAX_VIDEO_SIZE_BYTES : MAX_IMAGE_SIZE_BYTES;
      if (file.size > maxSize) {
        showToast(
          isVideo
            ? tx(
                "Video vượt quá giới hạn 25MB. Vui lòng chọn video ngắn hơn.",
                "Video exceeds the 25MB limit. Please choose a smaller video.",
              )
            : tx(
                "Ảnh vượt quá giới hạn 10MB. Vui lòng chọn ảnh nhẹ hơn.",
                "Image exceeds the 10MB limit. Please choose a smaller image.",
              ),
        );
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    setUploadingId(disputeId);
    const uploadedUrls: string[] = [];
    let failedCount = 0;
    try {
      for (const file of validFiles) {
        try {
          const uploaded = await uploadMedia(file, "dispute-evidence");
          if (uploaded?.url) {
            uploadedUrls.push(uploaded.url);
          }
        } catch {
          failedCount += 1;
        }
      }
      if (uploadedUrls.length > 0) {
        setEvidenceById((prev) => ({
          ...prev,
          [disputeId]: [...(prev[disputeId] ?? []), ...uploadedUrls].slice(
            0,
            MAX_EVIDENCE_FILES,
          ),
        }));
        setRejectErrorById((prev) => ({ ...prev, [disputeId]: null }));
      }
      if (failedCount > 0) {
        showToast(
          tx(
            "Một số tệp bằng chứng không thể tải lên. Vui lòng thử lại.",
            "Some evidence files could not be uploaded. Please try again.",
          ),
        );
      }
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

    if (decision === "REJECT") {
      if (!trimmedNote && evidenceUrls.length === 0) {
        setRejectErrorById((prev) => ({
          ...prev,
          [disputeId]: tx(
            "Vui lòng nhập lý do giải trình và đính kèm ít nhất 1 ảnh hoặc video bằng chứng.",
            "Please enter an explanation and attach at least 1 photo or video.",
          ),
        }));
        return;
      }
      if (!trimmedNote) {
        setRejectErrorById((prev) => ({
          ...prev,
          [disputeId]: tx(
            "Vui lòng nhập lý do giải trình cho Khách & Admin.",
            "Please enter an explanation for the buyer and Admin.",
          ),
        }));
        return;
      }
      if (evidenceUrls.length === 0) {
        setRejectErrorById((prev) => ({
          ...prev,
          [disputeId]: tx(
            "Vui lòng đính kèm ít nhất 1 ảnh hoặc video bằng chứng.",
            "Please attach at least 1 photo or video as evidence.",
          ),
        }));
        return;
      }
    }

    setRejectErrorById((prev) => ({ ...prev, [disputeId]: null }));
    onSetRespondingId(disputeId);
    try {
      const updated = await respondShopDispute(shopId, disputeId, {
        decision,
        note: decision === "REJECT" ? trimmedNote : undefined,
        evidenceUrls:
          decision === "REJECT" && evidenceUrls.length > 0
            ? evidenceUrls
            : undefined,
      });
      onDisputeUpdated(disputeId, updated);
      setEvidenceById((prev) => {
        const next = { ...prev };
        delete next[disputeId];
        return next;
      });
      setRejectingId((prev) => (prev === disputeId ? null : prev));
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
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      flexWrap: "wrap",
                      alignItems: "center",
                    }}
                  >
                    <button
                      className="sc-btn-primary"
                      disabled={respondingDisputeId === d.id || uploadingId === d.id}
                      onClick={() => void handleDecision(d.id, "AGREE")}
                      style={{ minHeight: 44, borderRadius: 4 }}
                      type="button"
                    >
                      {respondingDisputeId === d.id && rejectingId !== d.id
                        ? tx("Đang xử lý...", "Processing...")
                        : tx("Đồng ý hoàn tiền", "Agree Refund")}
                    </button>
                    <button
                      aria-expanded={rejectingId === d.id}
                      className="sc-btn-outline"
                      disabled={respondingDisputeId === d.id || uploadingId === d.id}
                      onClick={() => {
                        setRejectErrorById((prev) => ({ ...prev, [d.id]: null }));
                        setRejectingId((prev) => (prev === d.id ? null : d.id));
                      }}
                      style={{
                        minHeight: 44,
                        borderRadius: 4,
                        borderColor:
                          rejectingId === d.id
                            ? "var(--text, #0f172a)"
                            : "var(--border, #cbd5e1)",
                      }}
                      type="button"
                    >
                      {tx("Từ chối (chuyển Admin)", "Reject (Escalate)")}
                    </button>
                  </div>

                  {rejectingId === d.id && (
                    <div
                      style={{
                        display: "flex",
                        flexDirection: "column",
                        gap: 12,
                        padding: 16,
                        borderRadius: 4,
                        border: "1px solid var(--border, #cbd5e1)",
                        background: "var(--background, #f8fafc)",
                      }}
                    >
                      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                        <label
                          htmlFor={`reject-reason-${d.id}`}
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: "var(--text, #0f172a)",
                          }}
                        >
                          {tx(
                            "Lý do từ chối hoàn tiền *",
                            "Reason for rejecting refund *",
                          )}
                        </label>
                        <textarea
                          className="sc-input"
                          id={`reject-reason-${d.id}`}
                          onChange={(e) => {
                            onChangeNote(d.id, e.target.value);
                            if (rejectErrorById[d.id]) {
                              setRejectErrorById((prev) => ({
                                ...prev,
                                [d.id]: null,
                              }));
                            }
                          }}
                          placeholder={tx(
                            "Nhập giải trình chi tiết gửi Khách & Admin...",
                            "Enter detailed explanation for buyer and Admin...",
                          )}
                          rows={3}
                          style={{
                            width: "100%",
                            minHeight: 76,
                            padding: "8px 12px",
                            borderRadius: 4,
                            resize: "vertical",
                            lineHeight: 1.5,
                          }}
                          value={disputeNoteById[d.id] ?? ""}
                        />
                      </div>

                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <div
                          style={{
                            fontSize: 13,
                            fontWeight: 600,
                            color: "var(--text, #0f172a)",
                          }}
                        >
                          {tx(
                            "Bằng chứng phản biện của Shop *",
                            "Shop counter-evidence *",
                          )}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            gap: 12,
                            flexWrap: "wrap",
                            alignItems: "center",
                          }}
                        >
                          <input
                            accept={EVIDENCE_FILE_ACCEPT}
                            disabled={
                              uploadingId === d.id ||
                              (evidenceById[d.id]?.length ?? 0) >= MAX_EVIDENCE_FILES
                            }
                            multiple
                            onChange={(e) => {
                              const files = e.target.files;
                              if (files && files.length > 0) {
                                void handleUploadEvidence(d.id, files);
                              }
                              e.target.value = "";
                            }}
                            ref={(el) => {
                              fileInputRefs.current[d.id] = el;
                            }}
                            style={{ display: "none" }}
                            type="file"
                          />
                          <button
                            className="sc-btn-outline"
                            disabled={
                              uploadingId === d.id ||
                              (evidenceById[d.id]?.length ?? 0) >= MAX_EVIDENCE_FILES
                            }
                            onClick={() => fileInputRefs.current[d.id]?.click()}
                            style={{
                              minHeight: 44,
                              borderRadius: 4,
                              borderColor: "var(--border, #cbd5e1)",
                              background: "var(--surface, #ffffff)",
                              color: "var(--text, #0f172a)",
                              padding: "0 16px",
                            }}
                            type="button"
                          >
                            {uploadingId === d.id
                              ? tx("Đang tải tệp lên...", "Uploading...")
                              : tx("Chọn ảnh hoặc video", "Choose photo or video")}
                          </button>
                          <span
                            style={{
                              fontSize: 12.5,
                              color: "var(--muted, #475569)",
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            {tx(
                              `Đã chọn ${evidenceById[d.id]?.length ?? 0}/${MAX_EVIDENCE_FILES} · JPG, PNG, WebP, GIF (≤ 10MB) hoặc MP4, WebM, MOV (≤ 25MB)`,
                              `Selected ${evidenceById[d.id]?.length ?? 0}/${MAX_EVIDENCE_FILES} · JPG, PNG, WebP, GIF (≤ 10MB) or MP4, WebM, MOV (≤ 25MB)`,
                            )}
                          </span>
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

                      {rejectErrorById[d.id] && (
                        <div
                          role="alert"
                          style={{
                            fontSize: 13,
                            color: "var(--error, #b91c1c)",
                          }}
                        >
                          {rejectErrorById[d.id]}
                        </div>
                      )}

                      <div
                        style={{
                          display: "flex",
                          gap: 8,
                          flexWrap: "wrap",
                          alignItems: "center",
                        }}
                      >
                        <button
                          className="sc-btn-primary"
                          disabled={respondingDisputeId === d.id || uploadingId === d.id}
                          onClick={() => void handleDecision(d.id, "REJECT")}
                          style={{ minHeight: 44, borderRadius: 4 }}
                          type="button"
                        >
                          {respondingDisputeId === d.id
                            ? tx("Đang gửi...", "Submitting...")
                            : tx(
                                "Gửi từ chối (chuyển Admin)",
                                "Submit rejection (escalate)",
                              )}
                        </button>
                        <button
                          className="sc-btn-outline"
                          disabled={respondingDisputeId === d.id || uploadingId === d.id}
                          onClick={() => {
                            setRejectErrorById((prev) => ({ ...prev, [d.id]: null }));
                            setRejectingId(null);
                          }}
                          style={{ minHeight: 44, borderRadius: 4 }}
                          type="button"
                        >
                          {tx("Hủy", "Cancel")}
                        </button>
                      </div>
                    </div>
                  )}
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
