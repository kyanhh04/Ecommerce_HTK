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

import React, { useEffect, useMemo, useState } from "react";
import {
  adminGetTheme,
  adminGetThemeHistory,
  adminResetTheme,
  adminUpdateTheme,
} from "@/features/admin/admin-api";
import type { AdminTheme, AdminThemeRevision } from "@/features/admin/types";
import {
  applyThemeToDom,
  DEFAULT_THEME_COLORS,
  getThemeContrastViolations,
} from "@/features/user/theme";
import type { ThemeColors } from "@/features/user/types";
import { AdminConfirmModal } from "@/components/admin-confirm-modal";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

const HEX_RE = /^#[0-9a-f]{6}$/i;

function mixHex(baseHex: string, targetHex: string, weight: number): string {
  if (!HEX_RE.test(baseHex) || !HEX_RE.test(targetHex)) return baseHex;
  const parse = (hex: string) => [
    parseInt(hex.slice(1, 3), 16),
    parseInt(hex.slice(3, 5), 16),
    parseInt(hex.slice(5, 7), 16),
  ];
  const [r1, g1, b1] = parse(baseHex);
  const [r2, g2, b2] = parse(targetHex);
  const clamp = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, "0");
  const r = r1 + (r2 - r1) * weight;
  const g = g1 + (g2 - g1) * weight;
  const b = b1 + (b2 - b1) * weight;
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`.toUpperCase();
}

export default function AdminThemePage() {
  const { locale, tx } = useI18n();
  const [theme, setTheme] = useState<AdminTheme | null>(null);
  const [colors, setColors] = useState<ThemeColors>(DEFAULT_THEME_COLORS);
  const [history, setHistory] = useState<AdminThemeRevision[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [showResetModal, setShowResetModal] = useState(false);
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const contrastViolations = useMemo(
    () => getThemeContrastViolations(colors),
    [colors],
  );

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

  const handleColorChange = (
    key: keyof ThemeColors,
    value: string,
    autoDerive = false,
  ) => {
    setColors((prev) => {
      const next: ThemeColors = { ...prev, [key]: value };
      if (autoDerive && HEX_RE.test(value)) {
        if (key === "brandPrimary") {
          next.brandPrimaryHover = mixHex(value, "#000000", 0.18);
          next.brandSubtle = mixHex(value, "#FFFFFF", 0.92);
        } else if (key === "purchasePrimary") {
          next.purchasePrimaryHover = mixHex(value, "#000000", 0.18);
        } else if (key === "textPrimary") {
          next.textSecondary = mixHex(value, "#FFFFFF", 0.35);
        }
      }
      return next;
    });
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

  const primaryTokens: Array<{
    key: keyof ThemeColors;
    label: string;
    where: string;
    note?: string;
  }> = [
    {
      key: "brandPrimary",
      label: tx("Màu chủ đạo của sàn", "Primary Brand Color"),
      where: tx(
        "Thanh trên cùng (Header), nút Tìm kiếm, nút Trợ lý AI, nút Lưu / Đăng nhập.",
        "Top header bar, Search button, AI Assistant, Save & Login buttons.",
      ),
      note: tx(
        "Tự động tạo màu khi di chuột và màu nền banner nhạt theo tông này.",
        "Automatically derives hover state and soft banner tint.",
      ),
    },
    {
      key: "purchasePrimary",
      label: tx("Màu nút Mua hàng & Giá bán", "Buy Button & Price Color"),
      where: tx(
        "Nút Mua ngay, nút Thêm vào giỏ, số đếm Giỏ hàng, giá tiền và nhãn Flash Sale.",
        "Buy Now, Add to Cart, cart count badge, highlighted prices, and Flash Sale badges.",
      ),
      note: tx(
        "Tự động tạo màu đậm hơn khi di chuột vào nút mua.",
        "Automatically derives a darker hover shade.",
      ),
    },
    {
      key: "background",
      label: tx("Màu nền trang", "Page Background"),
      where: tx(
        "Lớp nền phía sau toàn bộ website (khoảng trống bao quanh các khung sản phẩm).",
        "Overall page canvas behind all cards and sections.",
      ),
    },
    {
      key: "surface",
      label: tx("Màu nền thẻ & khung", "Card & Panel Background"),
      where: tx(
        "Nền của thẻ sản phẩm, khung danh mục, ô tìm kiếm, bảng và hộp thoại.",
        "Background of product cards, category tiles, tables, inputs, and modals.",
      ),
    },
    {
      key: "textPrimary",
      label: tx("Màu chữ chính", "Main Text Color"),
      where: tx(
        "Tiêu đề mục, tên sản phẩm, tên danh mục và nội dung chính.",
        "Headings, product names, category titles, and main content.",
      ),
      note: tx(
        "Tự động tạo màu chữ phụ/mô tả nhạt hơn theo tông này.",
        "Automatically derives muted secondary text color.",
      ),
    },
  ];

  const advancedTokens: Array<{
    key: keyof ThemeColors;
    label: string;
    where: string;
  }> = [
    {
      key: "brandSubtle",
      label: tx("Nền Banner & nhãn nhạt", "Banner & Soft Badge Tint"),
      where: tx(
        "Nền khung Banner trang chủ và nền nhãn/tab đang chọn.",
        "Homepage banner background and active pill/badge tint.",
      ),
    },
    {
      key: "brandPrimaryHover",
      label: tx("Màu chủ đạo khi di chuột", "Primary Hover"),
      where: tx(
        "Màu khi rê chuột lên nút Tìm kiếm, nút Lưu, nút Trợ lý AI.",
        "Hover state on Search, Save, and AI Assistant buttons.",
      ),
    },
    {
      key: "purchasePrimaryHover",
      label: tx("Màu nút Mua khi di chuột", "Buy Button Hover"),
      where: tx(
        "Màu khi rê chuột lên nút Mua ngay và Thêm vào giỏ.",
        "Hover state on Buy Now and Add to Cart buttons.",
      ),
    },
    {
      key: "textOnAction",
      label: tx("Chữ trên nền màu đậm", "Text on Colored Buttons"),
      where: tx(
        "Màu chữ nằm trên thanh Header, nút Mua ngay và nút Đăng nhập.",
        "Text color inside Header, Buy Now, and Login buttons.",
      ),
    },
    {
      key: "textSecondary",
      label: tx("Màu chữ phụ & mô tả", "Secondary Text"),
      where: tx(
        "Mô tả ngắn, chú thích, số đã bán và chữ gợi ý trong ô nhập.",
        "Subtitles, sold counts, captions, and placeholders.",
      ),
    },
    {
      key: "border",
      label: tx("Màu đường viền", "Border & Divider"),
      where: tx(
        "Viền thẻ sản phẩm, viền ô nhập liệu và đường kẻ phân cách.",
        "Card outlines, input borders, and dividers.",
      ),
    },
    {
      key: "success",
      label: tx("Màu thành công", "Success Color"),
      where: tx(
        "Thông báo lưu thành công và nhãn Hoàn tất / Đã duyệt.",
        "Success toasts and Completed / Approved badges.",
      ),
    },
    {
      key: "error",
      label: tx("Màu lỗi & cảnh báo", "Error & Warning Color"),
      where: tx(
        "Thông báo lỗi, nhãn Đã khóa / Hủy đơn và nút Xóa.",
        "Error alerts, Banned / Cancelled badges, and delete buttons.",
      ),
    },
  ];

  const tokenLabelMap = useMemo(() => {
    const map: Record<string, string> = {};
    for (const item of [...primaryTokens, ...advancedTokens]) {
      map[item.key] = item.label;
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locale]);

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

      {/* Color Palette Editor */}
      <div className="admin-card" style={{ marginBottom: 28 }}>
        <div className="admin-card-header">
          <h2 className="admin-card-title">
            {theme
              ? tx(
                  `Bảng màu chính (Phiên bản v${theme.version})`,
                  `Main Color Palette (Version v${theme.version})`,
                )
              : tx("Chưa có cấu hình giao diện", "No theme configuration")}
          </h2>
        </div>

        <div style={{ padding: 20, display: "flex", flexDirection: "column", gap: 14 }}>
          {primaryTokens.map((token) => (
            <div
              key={token.key}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 20,
                paddingBottom: 14,
                borderBottom: "1px solid var(--border)",
              }}
            >
              <div>
                <div style={{ fontWeight: 600, fontSize: "14.5px", marginBottom: 3 }}>
                  {token.label}
                </div>
                <div style={{ fontSize: "13.5px", color: "var(--muted)", lineHeight: 1.5 }}>
                  {token.where}
                </div>
                {token.note && (
                  <div style={{ fontSize: "12.5px", color: "#64748b", marginTop: 2 }}>
                    {token.note}
                  </div>
                )}
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
                <input
                  type="color"
                  disabled={!theme || loading || saving}
                  value={
                    HEX_RE.test(colors[token.key])
                      ? colors[token.key]
                      : DEFAULT_THEME_COLORS[token.key]
                  }
                  onChange={(e) => handleColorChange(token.key, e.target.value, true)}
                  style={{
                    width: 38,
                    height: 38,
                    border: "1px solid var(--border)",
                    borderRadius: 6,
                    cursor: "pointer",
                    padding: 0,
                  }}
                />
                <input
                  type="text"
                  disabled={!theme || loading || saving}
                  value={colors[token.key]}
                  onChange={(e) => handleColorChange(token.key, e.target.value, true)}
                  className="admin-input"
                  style={{ width: 96, fontSize: "14px", fontFamily: "monospace" }}
                />
              </div>
            </div>
          ))}

          <div>
            <button
              type="button"
              onClick={() => setShowAdvanced((v) => !v)}
              style={{
                background: "transparent",
                border: "none",
                padding: "4px 0",
                color: "var(--brand, #0f766e)",
                fontSize: "13.5px",
                fontWeight: 600,
                cursor: "pointer",
              }}
            >
              {showAdvanced
                ? tx("▾ Ẩn tùy chỉnh nâng cao (8 màu chi tiết)", "▾ Hide advanced colors (8)")
                : tx("▸ Tùy chỉnh nâng cao (8 màu chi tiết)", "▸ Advanced colors (8)")}
            </button>

            {showAdvanced && (
              <div
                style={{
                  marginTop: 14,
                  paddingTop: 14,
                  borderTop: "1px dashed var(--border)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 12,
                }}
              >
                {advancedTokens.map((token) => (
                  <div
                    key={token.key}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 20,
                      paddingBottom: 10,
                      borderBottom: "1px solid var(--border)",
                    }}
                  >
                    <div>
                      <div style={{ fontWeight: 600, fontSize: "14px", marginBottom: 2 }}>
                        {token.label}
                      </div>
                      <div style={{ fontSize: "13px", color: "var(--muted)", lineHeight: 1.45 }}>
                        {token.where}
                      </div>
                    </div>
                    <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
                      <input
                        type="color"
                        disabled={!theme || loading || saving}
                        value={
                          HEX_RE.test(colors[token.key])
                            ? colors[token.key]
                            : DEFAULT_THEME_COLORS[token.key]
                        }
                        onChange={(e) => handleColorChange(token.key, e.target.value, false)}
                        style={{
                          width: 34,
                          height: 34,
                          border: "1px solid var(--border)",
                          borderRadius: 6,
                          cursor: "pointer",
                          padding: 0,
                        }}
                      />
                      <input
                        type="text"
                        disabled={!theme || loading || saving}
                        value={colors[token.key]}
                        onChange={(e) => handleColorChange(token.key, e.target.value, false)}
                        className="admin-input"
                        style={{ width: 96, fontSize: "13.5px", fontFamily: "monospace" }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {contrastViolations.length > 0 && (
          <div
            style={{
              padding: "12px 20px",
              borderTop: "1px solid var(--border)",
              fontSize: 13,
              lineHeight: 1.5,
              color: "#b91c1c",
              background: "#fef2f2",
            }}
          >
            <strong style={{ display: "block", marginBottom: 4 }}>
              {tx(
                `Có ${contrastViolations.length} cặp màu chữ/nền hơi khó đọc (tương phản dưới 4,5:1). Vui lòng chọn màu đậm hơn hoặc sáng hơn:`,
                `${contrastViolations.length} text/background pair(s) have low contrast (below 4.5:1). Please adjust:`,
              )}
            </strong>
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {contrastViolations.slice(0, 4).map((v) => (
                <li key={`${v.foreground}-${v.background}`}>
                  <strong>{tokenLabelMap[v.foreground] ?? v.foreground}</strong>{" "}
                  {tx("trên nền", "on")}{" "}
                  <strong>{tokenLabelMap[v.background] ?? v.background}</strong> ({v.ratio}:1)
                </li>
              ))}
            </ul>
          </div>
        )}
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
