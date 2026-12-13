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

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n/client";
import { useDialogA11y } from "@/lib/use-dialog-a11y";

interface EvidenceGalleryProps {
  urls?: string[] | null;
  onRemove?: (index: number) => void;
}

function isVideoUrl(url: string): boolean {
  const trimmed = url.trim().toLowerCase();
  if (trimmed.startsWith("data:video/")) return true;
  return /\.(mp4|webm|mov|m4v)(\?.*)?$/.test(trimmed);
}

export function EvidenceGallery({ urls, onRemove }: EvidenceGalleryProps) {
  const { tx } = useI18n();
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});
  const dialogRef = useRef<HTMLDivElement>(null);

  const items = urls ?? [];
  const isOpen = activeIndex !== null && items[activeIndex] !== undefined;

  const close = useCallback(() => {
    setActiveIndex(null);
  }, []);

  useDialogA11y({ open: isOpen, onClose: close, dialogRef });

  const goPrev = useCallback(() => {
    setActiveIndex((idx) => {
      if (idx === null || items.length === 0) return null;
      return (idx - 1 + items.length) % items.length;
    });
  }, [items.length]);

  const goNext = useCallback(() => {
    setActiveIndex((idx) => {
      if (idx === null || items.length === 0) return null;
      return (idx + 1) % items.length;
    });
  }, [items.length]);

  useEffect(() => {
    if (!isOpen || items.length <= 1) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev();
      } else if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [goNext, goPrev, isOpen, items.length]);

  if (items.length === 0) return null;

  const activeUrl = isOpen ? items[activeIndex] : null;

  return (
    <>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        {items.map((url, idx) => {
          const isVideo = isVideoUrl(url);
          const isFailed = Boolean(failedUrls[url]);
          const label = tx(`Bằng chứng ${idx + 1}`, `Evidence ${idx + 1}`);

          return (
            <div key={`${url}-${idx}`} style={{ position: "relative", flexShrink: 0 }}>
              <button
                aria-label={tx(`Xem ${label}`, `View ${label}`)}
                onClick={() => setActiveIndex(idx)}
                style={{
                  width: 72,
                  height: 72,
                  padding: 0,
                  borderRadius: 4,
                  border: "1px solid var(--border, #cbd5e1)",
                  background: "var(--surface, #ffffff)",
                  overflow: "hidden",
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
                type="button"
              >
                {isVideo ? (
                  <span
                    style={{
                      fontSize: 12,
                      color: "var(--text, #0f172a)",
                      padding: "0 6px",
                      textAlign: "center",
                    }}
                  >
                    {tx(`Video ${idx + 1}`, `Video ${idx + 1}`)}
                  </span>
                ) : isFailed ? (
                  <span
                    style={{
                      fontSize: 12,
                      color: "var(--muted, #475569)",
                      padding: "0 6px",
                      textAlign: "center",
                    }}
                  >
                    {label}
                  </span>
                ) : (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    alt={label}
                    loading="lazy"
                    onError={() =>
                      setFailedUrls((prev) => ({ ...prev, [url]: true }))
                    }
                    src={url}
                    style={{
                      width: "100%",
                      height: "100%",
                      objectFit: "cover",
                      display: "block",
                    }}
                  />
                )}
              </button>
              {onRemove && (
                <button
                  aria-label={tx(`Xóa ${label}`, `Remove ${label}`)}
                  onClick={() => onRemove(idx)}
                  style={{
                    position: "absolute",
                    top: -6,
                    right: -6,
                    width: 22,
                    height: 22,
                    borderRadius: 999,
                    border: "1px solid var(--border, #cbd5e1)",
                    background: "var(--surface, #ffffff)",
                    color: "var(--text, #0f172a)",
                    fontSize: 13,
                    lineHeight: 1,
                    cursor: "pointer",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    padding: 0,
                  }}
                  type="button"
                >
                  ×
                </button>
              )}
            </div>
          );
        })}
      </div>

      {isOpen && activeUrl && (
        <div
          aria-label={tx("Xem ảnh bằng chứng", "View evidence media")}
          aria-modal="true"
          onClick={close}
          role="dialog"
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 10000,
            background: "rgba(15, 23, 42, 0.78)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            ref={dialogRef}
            style={{
              position: "relative",
              maxWidth: "min(92vw, 960px)",
              maxHeight: "90vh",
              background: "var(--surface, #ffffff)",
              borderRadius: 4,
              padding: 12,
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
              }}
            >
              <span
                style={{
                  fontSize: 13,
                  color: "var(--muted, #475569)",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {tx("Bằng chứng", "Evidence")} {activeIndex + 1} / {items.length}
              </span>
              <button
                aria-label={tx("Đóng xem ảnh", "Close viewer")}
                onClick={close}
                style={{
                  minWidth: 44,
                  minHeight: 44,
                  borderRadius: 4,
                  border: "1px solid var(--border, #cbd5e1)",
                  background: "var(--surface, #ffffff)",
                  color: "var(--text, #0f172a)",
                  cursor: "pointer",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.5"
                  viewBox="0 0 24 24"
                  width="18"
                >
                  <path d="M18 6 6 18" />
                  <path d="m6 6 12 12" />
                </svg>
              </button>
            </div>

            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: 8,
              }}
            >
              {items.length > 1 && (
                <button
                  aria-label={tx("Ảnh trước", "Previous evidence")}
                  onClick={goPrev}
                  style={{
                    minWidth: 44,
                    minHeight: 44,
                    borderRadius: 4,
                    border: "1px solid var(--border, #cbd5e1)",
                    background: "var(--surface, #ffffff)",
                    color: "var(--text, #0f172a)",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                  type="button"
                >
                  <svg
                    aria-hidden="true"
                    fill="none"
                    height="18"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.5"
                    viewBox="0 0 24 24"
                    width="18"
                  >
                    <path d="m15 18-6-6 6-6" />
                  </svg>
                </button>
              )}

              {isVideoUrl(activeUrl) ? (
                <video
                  controls
                  playsInline
                  src={activeUrl}
                  style={{
                    maxWidth: "min(78vw, 820px)",
                    maxHeight: "75vh",
                    borderRadius: 4,
                    display: "block",
                    background: "#000000",
                  }}
                />
              ) : (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  alt={tx(
                    `Bằng chứng ${activeIndex + 1}`,
                    `Evidence ${activeIndex + 1}`,
                  )}
                  src={activeUrl}
                  style={{
                    maxWidth: "min(78vw, 820px)",
                    maxHeight: "75vh",
                    objectFit: "contain",
                    borderRadius: 4,
                    display: "block",
                  }}
                />
              )}

              {items.length > 1 && (
                <button
                  aria-label={tx("Ảnh tiếp theo", "Next evidence")}
                  onClick={goNext}
                  style={{
                    minWidth: 44,
                    minHeight: 44,
                    borderRadius: 4,
                    border: "1px solid var(--border, #cbd5e1)",
                    background: "var(--surface, #ffffff)",
                    color: "var(--text, #0f172a)",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    justifyContent: "center",
                    flexShrink: 0,
                  }}
                  type="button"
                >
                  <svg
                    aria-hidden="true"
                    fill="none"
                    height="18"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="1.5"
                    viewBox="0 0 24 24"
                    width="18"
                  >
                    <path d="m9 18 6-6-6-6" />
                  </svg>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
