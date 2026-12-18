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
import { ThemePreview } from "./theme-preview";
import styles from "./theme.module.css";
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
  const [selected, setSelected] = useState<keyof ThemeColors>("brandPrimary");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const contrastViolations = useMemo(() => getThemeContrastViolations(colors), [colors]);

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

  const handleColorChange = (key: keyof ThemeColors, value: string, autoDerive = false) => {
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
      toast.success(tx("Đã khôi phục bảng màu gốc mặc định.", "Theme reset to default palette."));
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

  const primaryTokens = [
    {
      key: "brandPrimary",
      label: tx("Thanh đầu trang & nút Đăng nhập", "Header & sign-in button"),
      where: tx(
        "Nền thanh tìm kiếm toàn sàn và nút Đăng nhập trên trang tài khoản.",
        "Storefront header and sign-in button background.",
      ),
      note: tx(
        "Đổi màu này cũng cập nhật nút Tìm kiếm và nền nhãn.",
        "Also updates the search button and badge background.",
      ),
    },
    {
      key: "purchasePrimary",
      label: tx("Giá bán & nút Thêm vào giỏ", "Prices & Add to cart"),
      where: tx(
        "Giá sản phẩm, nút Thêm vào giỏ và nút Mua ngay trên điện thoại.",
        "Product prices, Add to cart and mobile Buy now.",
      ),
      note: tx(
        "Đổi màu này cũng cập nhật nút Mua ngay trên máy tính.",
        "Also updates the desktop Buy now button.",
      ),
    },
    {
      key: "background",
      label: tx("Nền trang", "Page background"),
      where: tx("Khoảng trống bên ngoài các thẻ sản phẩm.", "Space around product cards."),
    },
    {
      key: "surface",
      label: tx("Nền thẻ & ô tìm kiếm", "Card & search backgrounds"),
      where: tx(
        "Bên trong thẻ sản phẩm và ô tìm kiếm ở đầu trang.",
        "Inside product cards and the header search field.",
      ),
    },
    {
      key: "textPrimary",
      label: tx("Tên sản phẩm & tiêu đề", "Product names & headings"),
      where: tx(
        "Tên sản phẩm trên thẻ gợi ý và tiêu đề mục trên trang chủ.",
        "Recommended product names and homepage section titles.",
      ),
      note: tx("Đổi màu này cũng cập nhật màu chữ phụ.", "Also updates secondary text."),
    },
  ] as const;

  const advancedTokens = [
    {
      key: "brandPrimaryHover",
      label: tx("Nút Tìm kiếm & nền khi rê chuột", "Search button & sign-in hover"),
      where: tx(
        "Nút Tìm kiếm ở đầu trang và nút Đăng nhập khi rê chuột.",
        "Header search button and sign-in button on hover.",
      ),
    },
    {
      key: "purchasePrimaryHover",
      label: tx("Nút Mua ngay trên máy tính", "Desktop Buy now"),
      where: tx(
        "Trang sản phẩm trên máy tính: Mua ngay và Thêm vào giỏ khi rê chuột.",
        "Desktop product page: Buy now and the hover state of Add to cart.",
      ),
    },
    {
      key: "textOnAction",
      label: tx("Chữ và biểu tượng trên nút", "Button text & icons"),
      where: tx(
        "Biểu tượng Tìm kiếm và chữ trên nút Đăng nhập.",
        "Search icon and sign-in button text.",
      ),
    },
    {
      key: "brandSubtle",
      label: tx("Nền nhãn sản phẩm", "Product badge background"),
      where: tx(
        "Trang chủ: nền nhãn Đặc sản và bộ lọc đang chọn.",
        "Homepage: specialty badges and selected filters.",
      ),
    },
    {
      key: "textSecondary",
      label: tx("Chữ phụ", "Secondary text"),
      where: tx(
        "Số lượt bán và thông tin phụ trên thẻ sản phẩm.",
        "Sold count and supporting text on product cards.",
      ),
    },
    {
      key: "border",
      label: tx("Đường viền", "Borders"),
      where: tx(
        "Trang chủ: viền thẻ sản phẩm và nhãn Đặc sản.",
        "Homepage product card and specialty badge outlines.",
      ),
    },
    {
      key: "success",
      label: tx("Thông báo thành công", "Success messages"),
      where: tx(
        "Trang tài khoản: xác nhận thành công và điều kiện mật khẩu đã đạt.",
        "Account pages: confirmations and met password requirements.",
      ),
    },
    {
      key: "error",
      label: tx("Thông báo lỗi", "Error messages"),
      where: tx(
        "Trang tài khoản: lỗi đăng nhập hoặc đăng ký.",
        "Account pages: sign-in or registration errors.",
      ),
    },
  ] as const;

  const tokens = [...primaryTokens, ...advancedTokens];
  const active = tokens.find((token) => token.key === selected) ?? primaryTokens[0];
  const tokenLabelMap = Object.fromEntries(tokens.map(({ key, label }) => [key, label]));
  const selectFromPreview = (key: keyof ThemeColors) => {
    setSelected(key);
    if (advancedTokens.some((token) => token.key === key)) setShowAdvanced(true);
    requestAnimationFrame(() => {
      const field = document.getElementById(`hex-${key}`);
      field?.focus({ preventScroll: true });
      field?.scrollIntoView({ block: "nearest" });
    });
  };

  const renderToken = ({ key, label, where }: (typeof tokens)[number]) => {
    const valid = HEX_RE.test(colors[key]);
    const disabled = !theme || loading || saving;
    return (
      <div
        key={key}
        className={styles.row}
        data-selected={selected === key}
        onFocus={() => setSelected(key)}
      >
        <button
          type="button"
          className={styles.description}
          aria-pressed={selected === key}
          onClick={() => {
            setSelected(key);
            document.getElementById("theme-preview")?.scrollIntoView({ block: "nearest" });
          }}
        >
          <strong>{label}</strong>
          <span>{where}</span>
        </button>
        <div className={styles.fields}>
          <label>
            <span className={styles.srOnly}>
              {tx("Chọn màu", "Pick color")}: {label}
            </span>
            <input
              type="color"
              disabled={disabled}
              value={valid ? colors[key] : DEFAULT_THEME_COLORS[key]}
              onChange={(e) => handleColorChange(key, e.target.value, true)}
            />
          </label>
          <label>
            <span className={styles.srOnly}>
              {tx("Mã màu", "Hex code")}: {label}
            </span>
            <input
              type="text"
              id={`hex-${key}`}
              disabled={disabled}
              value={colors[key]}
              spellCheck={false}
              aria-invalid={!valid}
              aria-describedby={!valid ? `error-${key}` : undefined}
              onChange={(e) => handleColorChange(key, e.target.value, true)}
            />
          </label>
        </div>
        {!valid && (
          <span className={styles.invalid} id={`error-${key}`}>
            {tx("Nhập mã dạng #RRGGBB.", "Use #RRGGBB format.")}
          </span>
        )}
      </div>
    );
  };

  const dateLocale = locale === "en" ? "en-US" : "vi-VN";

  return (
    <div>
      <div className={styles.heading}>
        <div>
          <h1 className="admin-title">{tx("Màu sắc giao diện", "Platform colors")}</h1>
          <p className="admin-subtitle">
            {tx(
              "Chọn tên màu để xem vị trí. Màu mới chỉ hiển thị trên sàn sau khi áp dụng.",
              "Select a color name to locate it. Changes stay in the preview until applied.",
            )}
          </p>
        </div>
        <div className={styles.actions}>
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
            disabled={
              saving ||
              loading ||
              !theme ||
              tokens.some(({ key }) => !HEX_RE.test(colors[key])) ||
              contrastViolations.length > 0
            }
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
      <div className={styles.workspace}>
        <div className="admin-card">
          <div className="admin-card-header">
            <h2 className="admin-card-title">{tx("Bảng màu chính", "Main colors")}</h2>
            {theme && (
              <span className={styles.version}>
                {tx("Phiên bản", "Version")} v{theme.version}
              </span>
            )}
          </div>
          {primaryTokens.map(renderToken)}
          <button
            type="button"
            className={styles.toggle}
            aria-expanded={showAdvanced}
            onClick={() => {
              if (showAdvanced && advancedTokens.some(({ key }) => key === selected))
                setSelected("brandPrimary");
              setShowAdvanced(!showAdvanced);
            }}
          >
            {showAdvanced
              ? tx("Ẩn màu nâng cao", "Hide advanced colors")
              : tx("Màu nâng cao", "Advanced colors")}{" "}
            ({advancedTokens.length})
          </button>
          {showAdvanced && advancedTokens.map(renderToken)}

          {contrastViolations.length > 0 && (
            <div
              style={{
                padding: "12px 20px",
                borderTop: "1px solid var(--border)",
                fontSize: 13,
                lineHeight: 1.5,
                color: "var(--error)",
                background: "var(--surface)",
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

        <ThemePreview
          colors={colors}
          selected={selected}
          labels={tokenLabelMap}
          note={"note" in active ? active.note : active.where}
          onSelect={selectFromPreview}
        />
      </div>

      {/* Revision History Snapshot Table */}
      <div className="admin-card">
        <div className="admin-card-header">
          <h2 className="admin-card-title">{tx("Lịch sử thay đổi", "Revision History")}</h2>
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
                  <td
                    colSpan={5}
                    style={{ textAlign: "center", padding: 24, color: "var(--muted)" }}
                  >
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
