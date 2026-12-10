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

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  adminGetTheme,
  adminGetThemeHistory,
  adminResetTheme,
  adminUpdateTheme,
} from "@/features/admin/admin-api";
import type { AdminTheme, AdminThemeRevision } from "@/features/admin/types";
import {
  applyThemeToDocument,
  applyThemeToDom,
  DEFAULT_THEME_COLORS,
  getThemeContrastViolations,
  THEME_PREVIEW_MESSAGE_TYPE,
} from "@/features/user/theme";
import type { ThemeColors } from "@/features/user/types";
import { AdminConfirmModal } from "@/components/admin-confirm-modal";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

type PreviewPagePath = "/" | "/products" | "/login";
type PreviewViewport = "desktop" | "mobile";

const DESKTOP_VIRTUAL_WIDTH = 1280;
const DESKTOP_VIRTUAL_HEIGHT = 960;
const MOBILE_VIRTUAL_WIDTH = 390;
const MOBILE_VIRTUAL_HEIGHT = 700;

export default function AdminThemePage() {
  const { locale, tx } = useI18n();
  const [theme, setTheme] = useState<AdminTheme | null>(null);
  const [colors, setColors] = useState<ThemeColors>(DEFAULT_THEME_COLORS);
  const [history, setHistory] = useState<AdminThemeRevision[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewPath, setPreviewPath] = useState<PreviewPagePath>("/");
  const [previewViewport, setPreviewViewport] = useState<PreviewViewport>("desktop");
  const [previewLoaded, setPreviewLoaded] = useState(false);
  const [previewContainerWidth, setPreviewContainerWidth] = useState(560);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const previewPages: ReadonlyArray<{ path: PreviewPagePath; label: string }> = [
    { path: "/", label: tx("Trang chủ", "Home") },
    { path: "/products", label: tx("Sản phẩm", "Products") },
    { path: "/login", label: tx("Đăng nhập", "Login") },
  ];

  const contrastViolations = useMemo(
    () => getThemeContrastViolations(colors),
    [colors],
  );

  const syncColorsToIframe = useCallback((nextColors: ThemeColors) => {
    const iframe = iframeRef.current;
    if (!iframe) return;
    try {
      applyThemeToDocument(iframe.contentDocument, nextColors);
      iframe.contentWindow?.postMessage(
        { type: THEME_PREVIEW_MESSAGE_TYPE, colors: nextColors },
        window.location.origin,
      );
    } catch {
      // Ignore if iframe is still initializing
    }
  }, []);

  useEffect(() => {
    const node = previewContainerRef.current;
    if (!node || typeof ResizeObserver === "undefined") return;
    const updateWidth = () => {
      const nextWidth = Math.floor(node.clientWidth);
      if (nextWidth > 0) setPreviewContainerWidth(nextWidth);
    };
    updateWidth();
    const observer = new ResizeObserver(updateWidth);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!previewLoaded) return;
    syncColorsToIframe(colors);
  }, [colors, previewLoaded, syncColorsToIframe]);

  const loadThemeData = React.useCallback(async () => {
    try {
      const [t, hist] = await Promise.all([adminGetTheme(), adminGetThemeHistory()]);
      setError(null);
      setTheme(t);
      setColors({ ...DEFAULT_THEME_COLORS, ...t.colors });
      setHistory(hist);
    } catch (err) {
      setTheme(null);
      setHistory([]);
      const msg =
        err instanceof Error
          ? err.message
          : tx("Tải cấu hình giao diện thất bại.", "Failed to load theme settings.");
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }, [tx]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadThemeData();
    });
    return () => {
      active = false;
    };
  }, [loadThemeData]);

  const handleColorChange = (key: keyof ThemeColors, value: string) => {
    const updated = { ...colors, [key]: value };
    setColors(updated);
    syncColorsToIframe(updated);
  };

  const handleSave = async () => {
    if (!theme) return;

    const sanitized = {} as ThemeColors;
    const allowedKeys = Object.keys(DEFAULT_THEME_COLORS) as Array<keyof ThemeColors>;
    for (const key of allowedKeys) {
      const raw = (colors[key] ?? "").trim();
      if (!/^#[0-9a-f]{6}$/i.test(raw)) {
        toast.error(
          tx(
            `Mã màu của "${key}" không hợp lệ (${raw || "trống"}). Vui lòng nhập đúng định dạng #RRGGBB.`,
            `Invalid color code for "${key}" (${raw || "empty"}). Please use #RRGGBB format.`,
          ),
        );
        return;
      }
      sanitized[key] = raw.toUpperCase();
    }

    setSaving(true);
    try {
      const updated = await adminUpdateTheme(theme.version, sanitized);
      setTheme(updated);
      setColors({ ...DEFAULT_THEME_COLORS, ...updated.colors });
      applyThemeToDom(updated.colors);
      toast.success(
        tx(
          `Đã áp dụng phiên bản Theme v${updated.version} lên toàn sàn.`,
          `Applied Theme v${updated.version} across the platform.`,
        ),
      );
      void loadThemeData();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Cập nhật giao diện thất bại.", "Failed to update theme."),
      );
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    if (!theme) return;
    setShowResetModal(true);
  };

  const handleConfirmReset = async () => {
    if (!theme) return;
    setSaving(true);
    try {
      const resetRes = await adminResetTheme(theme.version);
      setTheme(resetRes);
      setColors({ ...DEFAULT_THEME_COLORS, ...resetRes.colors });
      applyThemeToDom(resetRes.colors);
      setShowResetModal(false);
      toast.success(
        tx("Đã khôi phục bảng màu gốc mặc định.", "Theme reset to default palette."),
      );
      void loadThemeData();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Khôi phục giao diện thất bại.", "Failed to reset theme."),
      );
    } finally {
      setSaving(false);
    }
  };

  const tokenList: Array<{ key: keyof ThemeColors; label: string; desc: string }> = [
    {
      key: "brandPrimary",
      label: "Brand Primary",
      desc: tx(
        "Màu thương hiệu chính (Header, liên kết, nút phụ)",
        "Primary brand color (header, links, secondary actions)",
      ),
    },
    {
      key: "brandPrimaryHover",
      label: "Brand Hover",
      desc: tx("Màu hover của thương hiệu", "Hover state for primary brand color"),
    },
    {
      key: "purchasePrimary",
      label: "Purchase Primary",
      desc: tx(
        "Màu nút Mua hàng, Giỏ hàng, Giá tiền nổi bật",
        "Primary purchase CTA, cart, and highlighted prices",
      ),
    },
    {
      key: "purchasePrimaryHover",
      label: "Purchase Hover",
      desc: tx("Màu hover của nút Mua hàng", "Hover state for purchase CTA"),
    },
    {
      key: "textOnAction",
      label: "Text On Action",
      desc: tx(
        "Màu chữ trên nút hành động chính (tương phản tối thiểu 4.5:1)",
        "Text color on primary action buttons (min 4.5:1 contrast)",
      ),
    },
    {
      key: "background",
      label: "Background",
      desc: tx("Màu nền chung toàn trang", "Page canvas background color"),
    },
    {
      key: "surface",
      label: "Surface",
      desc: tx(
        "Màu nền thẻ card, bảng biểu, hộp thoại",
        "Cards, tables, and modal surfaces",
      ),
    },
    {
      key: "textPrimary",
      label: "Text Primary",
      desc: tx("Màu chữ tiêu đề và văn bản chính", "Headings and primary body text"),
    },
    {
      key: "textSecondary",
      label: "Text Secondary",
      desc: tx("Màu chữ phụ, mô tả, chú thích", "Secondary text, captions, and hints"),
    },
    {
      key: "border",
      label: "Border",
      desc: tx("Màu đường kẻ viền và phân cách", "Borders and dividers"),
    },
    {
      key: "brandSubtle",
      label: "Brand Subtle",
      desc: tx("Màu nền tag mềm, badge thương hiệu", "Subtle tag and brand badge fills"),
    },
    {
      key: "success",
      label: "Success",
      desc: tx("Màu thông báo thành công", "Success indicators and alerts"),
    },
    {
      key: "error",
      label: "Error",
      desc: tx("Màu thông báo lỗi, cảnh báo", "Error and destructive alerts"),
    },
  ];

  const dateLocale = locale === "en" ? "en-US" : "vi-VN";

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1 className="admin-title">
            {tx("Cấu hình Tone Màu Toàn Sàn (UI Theme)", "Platform Theme Configuration")}
          </h1>
          <p className="admin-subtitle">
            {tx(
              "Tùy chỉnh màu sắc giao diện toàn sàn.",
              "Customize storefront and platform UI theme colors.",
            )}
          </p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="button"
            onClick={handleReset}
            disabled={saving || loading || !theme}
            className="admin-btn admin-btn-secondary"
          >
            {tx("Khôi phục mặc định", "Reset defaults")}
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading || !theme || contrastViolations.length > 0}
            className="admin-btn admin-btn-primary"
          >
            {saving
              ? tx("Đang lưu...", "Saving...")
              : tx("Áp dụng lên toàn sàn", "Apply platform-wide")}
          </button>
        </div>
      </div>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
          <button
            className="admin-button secondary"
            onClick={() => void loadThemeData()}
            type="button"
          >
            {tx("Thử tải lại", "Retry")}
          </button>
        </div>
      )}

      {loading && (
        <p aria-live="polite">{tx("Đang tải cấu hình...", "Loading configuration...")}</p>
      )}

      {/* Editor & Live Preview Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr", gap: 24, marginBottom: 28 }}>
        {/* Color Inputs */}
        <div className="admin-card" style={{ margin: 0 }}>
          <div className="admin-card-header">
            <h2 className="admin-card-title">
              {theme
                ? tx(
                    `Bảng màu (Phiên bản v${theme.version})`,
                    `Color Palette (Version v${theme.version})`,
                  )
                : tx("Chưa có cấu hình giao diện", "No theme configuration")}
            </h2>
          </div>
          <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
            {tokenList.map((token) => (
              <div
                key={token.key}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  paddingBottom: 10,
                  borderBottom: "1px solid var(--border)",
                }}
              >
                <div>
                  <div style={{ fontWeight: 600, fontSize: "14px" }}>{token.label}</div>
                  <div style={{ fontSize: "14px", color: "var(--muted)" }}>{token.desc}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <input
                    type="color"
                    disabled={!theme || loading || saving}
                    value={
                      /^#[0-9a-f]{6}$/i.test(colors[token.key])
                        ? colors[token.key]
                        : DEFAULT_THEME_COLORS[token.key]
                    }
                    onChange={(e) => handleColorChange(token.key, e.target.value)}
                    style={{
                      width: 36,
                      height: 36,
                      border: "none",
                      borderRadius: 4,
                      cursor: "pointer",
                      padding: 0,
                    }}
                  />
                  <input
                    type="text"
                    disabled={!theme || loading || saving}
                    value={colors[token.key]}
                    onChange={(e) => handleColorChange(token.key, e.target.value)}
                    className="admin-input"
                    style={{ width: 95, fontSize: "14px", fontFamily: "monospace" }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Live Storefront Iframe Preview */}
        <div>
          <div className="admin-card" style={{ position: "sticky", top: 20, margin: 0 }}>
            <div className="admin-card-header" style={{ flexWrap: "wrap", gap: 10 }}>
              <h2 className="admin-card-title">
                {tx("Xem trước giao diện thật", "Live Storefront Preview")}
              </h2>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                {previewPages.map((page) => {
                  const active = previewPath === page.path;
                  return (
                    <button
                      key={page.path}
                      onClick={() => {
                        if (previewPath !== page.path) {
                          setPreviewLoaded(false);
                          setPreviewPath(page.path);
                        }
                      }}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 4,
                        fontSize: 12.5,
                        fontWeight: active ? 600 : 500,
                        border: active ? "1px solid #18181b" : "1px solid #e4e4e7",
                        background: active ? "#18181b" : "#ffffff",
                        color: active ? "#ffffff" : "#18181b",
                        cursor: "pointer",
                      }}
                      type="button"
                    >
                      {page.label}
                    </button>
                  );
                })}
                <span
                  aria-hidden="true"
                  style={{ width: 1, height: 18, background: "#e4e4e7", margin: "0 2px" }}
                />
                {(["desktop", "mobile"] as const).map((vp) => {
                  const active = previewViewport === vp;
                  return (
                    <button
                      key={vp}
                      onClick={() => setPreviewViewport(vp)}
                      style={{
                        padding: "5px 10px",
                        borderRadius: 4,
                        fontSize: 12.5,
                        fontWeight: active ? 600 : 500,
                        border: active ? "1px solid #18181b" : "1px solid #e4e4e7",
                        background: active ? "#f6f6f7" : "#ffffff",
                        color: "#18181b",
                        cursor: "pointer",
                      }}
                      type="button"
                    >
                      {vp === "desktop" ? "Desktop" : "Mobile"}
                    </button>
                  );
                })}
              </div>
            </div>

            <div
              ref={previewContainerRef}
              style={{
                padding: 16,
                background: "#f6f6f7",
                display: "flex",
                justifyContent: "center",
                overflow: "hidden",
              }}
            >
              {(() => {
                const availableWidth = Math.max(280, previewContainerWidth - 32);
                const isDesktop = previewViewport === "desktop";
                const virtualWidth = isDesktop
                  ? DESKTOP_VIRTUAL_WIDTH
                  : MOBILE_VIRTUAL_WIDTH;
                const virtualHeight = isDesktop
                  ? DESKTOP_VIRTUAL_HEIGHT
                  : MOBILE_VIRTUAL_HEIGHT;
                const scale = Math.min(1, availableWidth / virtualWidth);
                const scaledWidth = Math.round(virtualWidth * scale);
                const scaledHeight = Math.round(virtualHeight * scale);

                return (
                  <div
                    style={{
                      width: scaledWidth,
                      height: scaledHeight,
                      position: "relative",
                      overflow: "hidden",
                      border: "1px solid #e4e4e7",
                      borderRadius: 4,
                      background: colors.background,
                    }}
                  >
                    {!previewLoaded && (
                      <div
                        style={{
                          position: "absolute",
                          inset: 0,
                          display: "grid",
                          placeItems: "center",
                          background: "#f6f6f7",
                          color: "#71717a",
                          fontSize: 13,
                          zIndex: 2,
                        }}
                      >
                        {tx("Đang tải trang xem trước...", "Loading preview...")}
                      </div>
                    )}
                    <iframe
                      key={previewPath}
                      onLoad={() => {
                        setPreviewLoaded(true);
                        syncColorsToIframe(colors);
                      }}
                      ref={iframeRef}
                      src={previewPath}
                      style={{
                        width: virtualWidth,
                        height: virtualHeight,
                        border: "none",
                        transform: `scale(${scale})`,
                        transformOrigin: "top left",
                        display: "block",
                      }}
                      title={tx(`Xem trước ${previewPath}`, `Preview ${previewPath}`)}
                    />
                  </div>
                );
              })()}
            </div>

            <div
              style={{
                padding: "12px 16px",
                borderTop: "1px solid #e4e4e7",
                fontSize: 13,
                lineHeight: 1.5,
                color: contrastViolations.length > 0 ? "#b91c1c" : "#52525b",
                background: "#ffffff",
              }}
            >
              {contrastViolations.length === 0 ? (
                <span>
                  {tx(
                    "Độ tương phản chữ và nền đạt chuẩn WCAG AA (tối thiểu 4,5:1).",
                    "Text and background contrast meets WCAG AA standards (min 4.5:1).",
                  )}
                </span>
              ) : (
                <div>
                  <strong style={{ display: "block", marginBottom: 4 }}>
                    {tx(
                      `Có ${contrastViolations.length} cặp màu chưa đạt độ tương phản tối thiểu 4,5:1:`,
                      `${contrastViolations.length} color pair(s) below the minimum 4.5:1 contrast ratio:`,
                    )}
                  </strong>
                  <ul style={{ margin: 0, paddingLeft: 18 }}>
                    {contrastViolations.slice(0, 4).map((v) => (
                      <li key={`${v.foreground}-${v.background}`}>
                        <code>{v.foreground}</code> {tx("trên", "on")}{" "}
                        <code>{v.background}</code>: {v.ratio}:1
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Revision History Snapshot Table */}
      <div className="admin-card">
        <div className="admin-card-header">
          <h2 className="admin-card-title">
            {tx("Lịch sử các phiên bản sửa đổi (Revision History)", "Revision History")}
          </h2>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>{tx("Phiên bản", "Version")}</th>
                <th>{tx("Màu sắc nổi bật", "Key Colors")}</th>
                <th>{tx("Người thực hiện", "Operator")}</th>
                <th>{tx("Lý do thay đổi", "Change Reason")}</th>
                <th>{tx("Thời gian", "Timestamp")}</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: "center", padding: 24, color: "var(--muted)" }}>
                    {tx("Chưa có lịch sử sửa đổi nào.", "No revision history yet.")}
                  </td>
                </tr>
              ) : (
                history.map((rev) => (
                  <tr key={rev.id ?? String(rev.version)}>
                    <td>
                      <strong>v{rev.version}</strong>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                        <span
                          style={{
                            width: 14,
                            height: 14,
                            borderRadius: "50%",
                            background: rev.colors.brandPrimary,
                          }}
                          title={`Brand: ${rev.colors.brandPrimary}`}
                        />
                        <span
                          style={{
                            width: 14,
                            height: 14,
                            borderRadius: "50%",
                            background: rev.colors.purchasePrimary,
                          }}
                          title={`Buy: ${rev.colors.purchasePrimary}`}
                        />
                        <span
                          style={{
                            width: 14,
                            height: 14,
                            borderRadius: "50%",
                            background: rev.colors.background,
                          }}
                          title={`Bg: ${rev.colors.background}`}
                        />
                      </div>
                    </td>
                    <td>
                      <code>{rev.actorId || rev.operatorId || tx("Hệ thống", "System")}</code>
                    </td>
                    <td>
                      {rev.reason ||
                        (rev.action === "RESET"
                          ? tx("Khôi phục mặc định", "Reset to default")
                          : rev.action === "SEED"
                            ? tx("Khởi tạo mặc định", "Initial default seed")
                            : tx("Cập nhật qua Admin", "Updated via Admin"))}
                    </td>
                    <td>{new Date(rev.createdAt).toLocaleString(dateLocale)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      <AdminConfirmModal
        busy={saving}
        busyLabel={tx("Đang khôi phục...", "Resetting...")}
        cancelLabel={tx("Hủy", "Cancel")}
        closeLabel={tx("Đóng", "Close")}
        confirmLabel={tx("Xác nhận khôi phục", "Confirm Reset")}
        description={tx(
          "Bạn có chắc muốn khôi phục bảng màu về cấu hình gốc mặc định của sàn?",
          "Are you sure you want to reset colors back to platform defaults?",
        )}
        onCancel={() => setShowResetModal(false)}
        onConfirm={() => void handleConfirmReset()}
        open={showResetModal}
        title={tx("Khôi phục bảng màu mặc định", "Reset Default Theme")}
        tone="danger"
      />
    </div>
  );
}
