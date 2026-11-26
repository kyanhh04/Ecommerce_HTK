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

import React, { useEffect, useState } from "react";
import {
  adminGetTheme,
  adminGetThemeHistory,
  adminResetTheme,
  adminUpdateTheme,
} from "@/features/admin/admin-api";
import type { AdminTheme, AdminThemeRevision } from "@/features/admin/types";
import { applyThemeToDom, DEFAULT_THEME_COLORS } from "@/features/user/theme";
import type { ThemeColors } from "@/features/user/types";

export default function AdminThemePage() {
  const [theme, setTheme] = useState<AdminTheme | null>(null);
  const [colors, setColors] = useState<ThemeColors>(DEFAULT_THEME_COLORS);
  const [history, setHistory] = useState<AdminThemeRevision[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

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
      setError(err instanceof Error ? err.message : "Tải cấu hình giao diện thất bại.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Load server data; state updates happen after the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadThemeData();
  }, [loadThemeData]);

  const handleColorChange = (key: keyof ThemeColors, value: string) => {
    const updated = { ...colors, [key]: value };
    setColors(updated);
    // Realtime preview directly in current DOM
    applyThemeToDom(updated);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const updated = await adminUpdateTheme(colors);
      setTheme(updated);
      setColors({ ...DEFAULT_THEME_COLORS, ...updated.colors });
      applyThemeToDom(updated.colors);
      setFeedbackMsg(`Đã áp dụng thành công phiên bản Theme v${updated.version} lên toàn sàn!`);
      setTimeout(() => setFeedbackMsg(null), 4000);
      loadThemeData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Cập nhật giao diện thất bại.");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!confirm("Bạn có chắc muốn khôi phục bảng màu về cấu hình gốc mặc định của sàn?")) {
      return;
    }
    setSaving(true);
    try {
      const resetRes = await adminResetTheme();
      setTheme(resetRes);
      setColors({ ...DEFAULT_THEME_COLORS, ...resetRes.colors });
      applyThemeToDom(resetRes.colors);
      setFeedbackMsg("Đã khôi phục thành công bảng màu gốc mặc định!");
      setTimeout(() => setFeedbackMsg(null), 4000);
      loadThemeData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Khôi phục giao diện thất bại.");
    } finally {
      setSaving(false);
    }
  };

  const tokenList: Array<{ key: keyof ThemeColors; label: string; desc: string }> = [
    { key: "brandPrimary", label: "Brand Primary", desc: "Màu thương hiệu chính (Header, liên kết, nút phụ)" },
    { key: "brandPrimaryHover", label: "Brand Hover", desc: "Màu hover của thương hiệu" },
    { key: "purchasePrimary", label: "Purchase Primary", desc: "Màu nút Mua hàng, Giỏ hàng, Giá tiền nổi bật" },
    { key: "purchasePrimaryHover", label: "Purchase Hover", desc: "Màu hover của nút Mua hàng" },
    { key: "background", label: "Background", desc: "Màu nền chung toàn trang" },
    { key: "surface", label: "Surface", desc: "Màu nền thẻ card, bảng biểu, hộp thoại" },
    { key: "textPrimary", label: "Text Primary", desc: "Màu chữ tiêu đề và văn bản chính" },
    { key: "textSecondary", label: "Text Secondary", desc: "Màu chữ phụ, mô tả, chú thích" },
    { key: "border", label: "Border", desc: "Màu đường kẻ viền và phân cách" },
    { key: "brandSubtle", label: "Brand Subtle", desc: "Màu nền tag mềm, badge thương hiệu" },
    { key: "success", label: "Success", desc: "Màu thông báo thành công" },
    { key: "error", label: "Error", desc: "Màu thông báo lỗi, cảnh báo" },
  ];

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Cấu hình Tone Màu Toàn Sàn (UI Theme)</h1>
          <p className="admin-subtitle">
            Tùy chỉnh màu sắc giao diện toàn sàn.
          </p>
        </div>
        <div style={{ display: "flex", gap: 10 }}>
          <button
            type="button"
            onClick={handleReset}
            disabled={saving || loading || !theme}
            className="admin-btn admin-btn-secondary"
          >
            Khôi phục mặc định
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving || loading || !theme}
            className="admin-btn admin-btn-primary"
          >
            {saving ? "Đang lưu..." : "✓ Áp dụng lên toàn sàn"}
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
            Thử tải lại
          </button>
        </div>
      )}

      {loading && <p aria-live="polite">Đang tải cấu hình...</p>}
      {feedbackMsg && (
        <div
          style={{
            background: "#dcfce7",
            color: "#15803d",
            padding: "12px 16px",
            borderRadius: 6,
            marginBottom: 20,
            fontSize: "0.9rem",
            fontWeight: 500,
          }}
        >
          ✓ {feedbackMsg}
        </div>
      )}

      {/* Editor & Live Preview Grid */}
      <div style={{ display: "grid", gridTemplateColumns: "1.1fr 1fr", gap: 24, marginBottom: 28 }}>
        {/* Color Inputs */}
        <div className="admin-card" style={{ margin: 0 }}>
          <div className="admin-card-header">
            <h2 className="admin-card-title">
              {theme
                ? `Bảng màu (Phiên bản v${theme.version})`
                : "Chưa có cấu hình giao diện"}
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
                    value={colors[token.key]}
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

        {/* Live Interactive Preview Box */}
        <div>
          <div className="admin-card" style={{ position: "sticky", top: 20, margin: 0 }}>
            <div className="admin-card-header">
              <h2 className="admin-card-title">Xem trước trực quan (Live Preview)</h2>
              <span className="admin-badge admin-badge-active">Thời gian thực</span>
            </div>
            <div
              style={{
                padding: 24,
                background: colors.background,
                borderRadius: "0 0 8px 8px",
                display: "flex",
                flexDirection: "column",
                gap: 16,
              }}
            >
              <div
                style={{
                  background: colors.surface,
                  border: `1px solid ${colors.border}`,
                  borderRadius: 6,
                  padding: 16,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div
                  style={{
                    height: 120,
                    background: colors.brandSubtle,
                    borderRadius: 4,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: colors.brandPrimary,
                    fontWeight: 600,
                  }}
                >
                  Màu nền thương hiệu
                </div>
                <div>
                  <div style={{ color: colors.textPrimary, fontWeight: 600, fontSize: "0.95rem" }}>
                    Tiêu đề sản phẩm
                  </div>
                  <div style={{ color: colors.textSecondary, fontSize: "14px", marginTop: 2 }}>
                    Mô tả sản phẩm
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                  <span
                    style={{
                      color: colors.purchasePrimary,
                      fontWeight: 700,
                      fontSize: "1.2rem",
                    }}
                  >
                    Giá hiển thị
                  </span>
                  <span
                    style={{
                      textDecoration: "line-through",
                      color: colors.textSecondary,
                      fontSize: "14px",
                    }}
                  >
                    Giá trước ưu đãi
                  </span>
                </div>

                <div style={{ display: "flex", gap: 10, marginTop: 6 }}>
                  <button
                    type="button"
                    style={{
                      flex: 1,
                      background: colors.purchasePrimary,
                      color: colors.textOnAction,
                      border: "none",
                      borderRadius: 4,
                      padding: "10px 14px",
                      fontWeight: 600,
                      fontSize: "14px",
                      cursor: "pointer",
                    }}
                  >
                    Mua ngay
                  </button>
                  <button
                    type="button"
                    style={{
                      background: colors.brandSubtle,
                      color: colors.brandPrimary,
                      border: `1px solid ${colors.brandPrimary}`,
                      borderRadius: 4,
                      padding: "10px 14px",
                      fontWeight: 600,
                      fontSize: "14px",
                      cursor: "pointer",
                    }}
                  >
                    Thêm vào giỏ
                  </button>
                </div>
              </div>

              <div
                style={{
                  background: colors.surface,
                  border: `1px solid ${colors.border}`,
                  borderRadius: 6,
                  padding: 12,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  fontSize: "14px",
                }}
              >
                <span style={{ color: colors.textPrimary }}>Nhãn trạng thái:</span>
                <span
                  style={{
                    background: "#dcfce7",
                    color: colors.success,
                    padding: "3px 8px",
                    borderRadius: 4,
                    fontWeight: 600,
                  }}
                >
                  Trạng thái
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Revision History Snapshot Table */}
      <div className="admin-card">
        <div className="admin-card-header">
          <h2 className="admin-card-title">Lịch sử các phiên bản sửa đổi (Revision History)</h2>
        </div>
        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th>Phiên bản</th>
                <th>Màu sắc nổi bật</th>
                <th>Người thực hiện</th>
                <th>Lý do thay đổi</th>
                <th>Thời gian</th>
              </tr>
            </thead>
            <tbody>
              {history.length === 0 ? (
                <tr>
                  <td colSpan={5} style={{ textAlign: "center", padding: 24, color: "var(--muted)" }}>
                    Chưa có lịch sử sửa đổi nào.
                  </td>
                </tr>
              ) : (
                history.map((rev) => (
                  <tr key={rev.id}>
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
                      <code>{rev.operatorId}</code>
                    </td>
                    <td>{rev.reason || "Cập nhật qua Admin"}</td>
                    <td>{new Date(rev.createdAt).toLocaleString("vi-VN")}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
