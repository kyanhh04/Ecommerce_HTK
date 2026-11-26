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
  adminGetI18nMessageHistory,
  adminGetI18nMessages,
  adminResetI18nMessage,
  adminUpdateI18nMessage,
} from "@/features/admin/admin-api";
import type {
  AdminI18nHistoryEntry,
  AdminI18nMessage,
} from "@/features/admin/types";

export default function AdminI18nPage() {
  const [messages, setMessages] = useState<AdminI18nMessage[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);

  // Edit Modal
  const [editingMsg, setEditingMsg] = useState<AdminI18nMessage | null>(null);
  const [editVi, setEditVi] = useState("");
  const [editEn, setEditEn] = useState("");

  // History Modal
  const [historyKey, setHistoryKey] = useState<string | null>(null);
  const [historyEntries, setHistoryEntries] = useState<AdminI18nHistoryEntry[]>([]);

  const loadMessages = React.useCallback(async () => {
    try {
      const data = await adminGetI18nMessages();
      setError(null);
      setMessages(data);
    } catch (err) {
      setMessages([]);
      setError(err instanceof Error ? err.message : "Tải thông điệp thất bại.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Load server data; state updates happen after the request settles.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadMessages();
  }, [loadMessages]);

  const handleOpenEdit = (msg: AdminI18nMessage) => {
    setEditingMsg(msg);
    setEditVi(msg.translations.vi || "");
    setEditEn(msg.translations.en || "");
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMsg) return;
    try {
      if (editVi !== editingMsg.translations.vi) {
        await adminUpdateI18nMessage(editingMsg.key, "vi", editVi);
      }
      if (editEn !== editingMsg.translations.en) {
        await adminUpdateI18nMessage(editingMsg.key, "en", editEn);
      }
      setEditingMsg(null);
      setFeedbackMsg(`Đã cập nhật bản dịch cho key "${editingMsg.key}" thành công!`);
      setTimeout(() => setFeedbackMsg(null), 4000);
      await loadMessages();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Cập nhật bản dịch thất bại");
    }
  };

  const handleReset = async (msg: AdminI18nMessage, locale: string) => {
    if (!confirm(`Khôi phục bản dịch [${locale}] của "${msg.key}" về mặc định catalog?`)) return;
    try {
      await adminResetI18nMessage(msg.key, locale);
      setFeedbackMsg(`Đã khôi phục bản dịch [${locale}] thành công!`);
      setTimeout(() => setFeedbackMsg(null), 4000);
      await loadMessages();
    } catch (err) {
      alert(err instanceof Error ? err.message : "Khôi phục thất bại");
    }
  };

  const handleOpenHistory = async (key: string) => {
    setHistoryKey(key);
    try {
      const hist = await adminGetI18nMessageHistory(key);
      setHistoryEntries(hist);
    } catch (err) {
      alert(err instanceof Error ? err.message : "Tải lịch sử bản dịch thất bại");
    }
  };

  // Filter messages
  const filteredMessages = messages.filter((m) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      m.key.toLowerCase().includes(q) ||
      (m.translations.vi && m.translations.vi.toLowerCase().includes(q)) ||
      (m.translations.en && m.translations.en.toLowerCase().includes(q))
    );
  });

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1 className="admin-title">Quản trị Đa Ngôn Ngữ & Thông Điệp (i18n)</h1>
          <p className="admin-subtitle">
            Tùy biến các chuỗi thông báo lỗi, thông điệp hệ thống cho cả tiếng Việt (vi) và tiếng Anh (en)
          </p>
        </div>
      </div>

      {error && (
        <div className="admin-error-panel" role="alert">
          <p>{error}</p>
          <button
            className="admin-button secondary"
            onClick={() => void loadMessages()}
            type="button"
          >
            Thử tải lại
          </button>
        </div>
      )}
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

      {/* Search and Table */}
      <div className="admin-card">
        <div className="admin-card-header">
          <input
            type="text"
            placeholder="Tìm theo mã key, nội dung tiếng Việt hoặc tiếng Anh..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="admin-input"
            style={{ minWidth: 320, maxWidth: 450 }}
          />
          <button
            type="button"
            onClick={loadMessages}
            className="admin-btn admin-btn-secondary admin-btn-sm"
          >
            Làm mới
          </button>
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ width: "25%" }}>Mã Key</th>
                <th style={{ width: "35%" }}>Tiếng Việt (vi)</th>
                <th style={{ width: "25%" }}>Tiếng Anh (en)</th>
                <th style={{ textAlign: "right", width: "15%" }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: "center", padding: 32 }}>
                    Đang tải danh sách thông điệp...
                  </td>
                </tr>
              ) : filteredMessages.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: "center", padding: 32, color: "var(--muted)" }}>
                    Không tìm thấy chuỗi thông điệp phù hợp.
                  </td>
                </tr>
              ) : (
                filteredMessages.map((msg) => (
                  <tr key={msg.key}>
                    <td>
                      <code style={{ fontWeight: 600, color: "var(--brand)" }}>{msg.key}</code>
                      {msg.namespace && (
                        <div style={{ fontSize: "14px", color: "var(--muted)" }}>
                          Domain: {msg.namespace}
                        </div>
                      )}
                    </td>
                    <td>{msg.translations.vi || <em style={{ color: "var(--muted)" }}>(Trống)</em>}</td>
                    <td>{msg.translations.en || <em style={{ color: "var(--muted)" }}>(Trống)</em>}</td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(msg)}
                        className="admin-btn admin-btn-secondary admin-btn-sm"
                        style={{ marginRight: 6 }}
                      >
                        Sửa
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenHistory(msg.key)}
                        className="admin-btn admin-btn-secondary admin-btn-sm"
                        style={{ marginRight: 6 }}
                      >
                        Lịch sử
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReset(msg, "vi")}
                        className="admin-btn admin-btn-secondary admin-btn-sm"
                        title="Khôi phục tiếng Việt gốc"
                      >
                        Reset
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* EDIT MODAL */}
      {editingMsg && (
        <div className="admin-modal-overlay">
          <div className="admin-modal">
            <div className="admin-modal-header">
              <h3 className="admin-modal-title">Chỉnh sửa bản dịch: {editingMsg.key}</h3>
              <button
                type="button"
                className="admin-modal-close"
                onClick={() => setEditingMsg(null)}
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveEdit}>
              <div className="admin-modal-body">
                <div>
                  <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 6 }}>
                    Bản dịch Tiếng Việt (vi) <span style={{ color: "var(--error)" }}>*</span>:
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={editVi}
                    onChange={(e) => setEditVi(e.target.value)}
                    className="admin-input"
                    style={{ width: "100%" }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "14px", fontWeight: 600, marginBottom: 6 }}>
                    Bản dịch Tiếng Anh (en) <span style={{ color: "var(--error)" }}>*</span>:
                  </label>
                  <textarea
                    rows={2}
                    required
                    value={editEn}
                    onChange={(e) => setEditEn(e.target.value)}
                    className="admin-input"
                    style={{ width: "100%" }}
                  />
                </div>
              </div>
              <div className="admin-modal-footer">
                <button
                  type="button"
                  className="admin-btn admin-btn-secondary"
                  onClick={() => setEditingMsg(null)}
                >
                  Hủy
                </button>
                <button type="submit" className="admin-btn admin-btn-primary">
                  Lưu bản dịch
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* HISTORY MODAL */}
      {historyKey && (
        <div className="admin-modal-overlay">
          <div className="admin-modal" style={{ maxWidth: 600 }}>
            <div className="admin-modal-header">
              <h3 className="admin-modal-title">Lịch sử thay đổi: {historyKey}</h3>
              <button
                type="button"
                className="admin-modal-close"
                onClick={() => setHistoryKey(null)}
              >
                ✕
              </button>
            </div>
            <div className="admin-modal-body">
              {historyEntries.length === 0 ? (
                <div style={{ textAlign: "center", color: "var(--muted)", padding: 24 }}>
                  Chưa có lần chỉnh sửa thủ công nào được ghi nhận cho key này.
                </div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                  {historyEntries.map((h) => (
                    <div
                      key={h.id}
                      style={{
                        background: "var(--background)",
                        border: "1px solid var(--border)",
                        padding: 12,
                        borderRadius: 6,
                        fontSize: "14px",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 4 }}>
                        <span className="admin-badge admin-badge-active">{h.locale}</span>
                        <span style={{ fontSize: "14px", color: "var(--muted)" }}>
                          {new Date(h.createdAt).toLocaleString("vi-VN")}
                        </span>
                      </div>
                      {h.oldValue && (
                        <div style={{ color: "var(--muted)", textDecoration: "line-through" }}>
                          Cũ: {h.oldValue}
                        </div>
                      )}
                      <div style={{ fontWeight: 600, color: "var(--text)" }}>Mới: {h.newValue}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="admin-modal-footer">
              <button
                type="button"
                className="admin-btn admin-btn-secondary"
                onClick={() => setHistoryKey(null)}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
