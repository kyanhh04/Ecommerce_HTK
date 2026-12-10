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
import { AdminConfirmModal } from "@/components/admin-confirm-modal";
import { useI18n } from "@/lib/i18n/client";
import { toast } from "@/lib/toast";

export default function AdminI18nPage() {
  const { locale, tx } = useI18n();
  const [messages, setMessages] = useState<AdminI18nMessage[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Edit Modal
  const [editingMsg, setEditingMsg] = useState<AdminI18nMessage | null>(null);
  const [editVi, setEditVi] = useState("");
  const [editEn, setEditEn] = useState("");

  // History Modal
  const [historyKey, setHistoryKey] = useState<string | null>(null);
  const [historyEntries, setHistoryEntries] = useState<AdminI18nHistoryEntry[]>([]);
  const [resetTarget, setResetTarget] = useState<{
    msg: AdminI18nMessage;
    targetLocale: string;
  } | null>(null);
  const [isResetting, setIsResetting] = useState(false);

  const loadMessages = React.useCallback(async () => {
    try {
      const data = await adminGetI18nMessages();
      setError(null);
      setMessages(data);
    } catch (err) {
      setMessages([]);
      setError(
        err instanceof Error
          ? err.message
          : tx("Tải thông điệp thất bại.", "Failed to load messages."),
      );
    } finally {
      setLoading(false);
    }
  }, [tx]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadMessages();
    });
    return () => {
      active = false;
    };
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
      toast.success(
        tx(
          `Đã cập nhật bản dịch cho key "${editingMsg.key}".`,
          `Updated translation for key "${editingMsg.key}".`,
        ),
      );
      await loadMessages();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Cập nhật bản dịch thất bại.", "Failed to update translation."),
      );
    }
  };

  const handleReset = (msg: AdminI18nMessage, targetLocale: string) => {
    setResetTarget({ msg, targetLocale });
  };

  const handleConfirmReset = async () => {
    if (!resetTarget) return;
    const { msg, targetLocale } = resetTarget;
    setIsResetting(true);
    try {
      await adminResetI18nMessage(msg.key, targetLocale);
      toast.success(
        tx(
          `Đã khôi phục bản dịch [${targetLocale}].`,
          `Reset [${targetLocale}] translation.`,
        ),
      );
      setResetTarget(null);
      await loadMessages();
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Khôi phục thất bại.", "Reset failed."),
      );
    } finally {
      setIsResetting(false);
    }
  };

  const handleOpenHistory = async (key: string) => {
    setHistoryKey(key);
    try {
      const hist = await adminGetI18nMessageHistory(key);
      setHistoryEntries(hist);
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : tx("Tải lịch sử bản dịch thất bại.", "Failed to load translation history."),
      );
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

  const dateLocale = locale === "en" ? "en-US" : "vi-VN";

  return (
    <div>
      <div className="admin-header">
        <div>
          <h1 className="admin-title">
            {tx(
              "Quản trị Đa Ngôn Ngữ & Thông Điệp (i18n)",
              "Internationalization & Messages (i18n)",
            )}
          </h1>
          <p className="admin-subtitle">
            {tx(
              "Tùy biến các chuỗi thông báo lỗi, thông điệp hệ thống cho cả tiếng Việt (vi) và tiếng Anh (en)",
              "Customize system messages and error strings for both Vietnamese (vi) and English (en).",
            )}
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
            {tx("Thử tải lại", "Retry")}
          </button>
        </div>
      )}

      {/* Search and Table */}
      <div className="admin-card">
        <div className="admin-card-header">
          <input
            type="text"
            placeholder={tx(
              "Tìm theo mã key, nội dung tiếng Việt hoặc tiếng Anh...",
              "Search by key, Vietnamese text, or English text...",
            )}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="admin-input"
            style={{ minWidth: 320, maxWidth: 450 }}
          />
        </div>

        <div className="admin-table-wrap">
          <table className="admin-table">
            <thead>
              <tr>
                <th style={{ width: "25%" }}>{tx("Mã Key", "Key")}</th>
                <th style={{ width: "35%" }}>{tx("Tiếng Việt (vi)", "Vietnamese (vi)")}</th>
                <th style={{ width: "25%" }}>{tx("Tiếng Anh (en)", "English (en)")}</th>
                <th style={{ textAlign: "right", width: "15%" }}>
                  {tx("Thao tác", "Actions")}
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: "center", padding: 32 }}>
                    {tx("Đang tải danh sách thông điệp...", "Loading messages...")}
                  </td>
                </tr>
              ) : filteredMessages.length === 0 ? (
                <tr>
                  <td colSpan={4} style={{ textAlign: "center", padding: 32, color: "var(--muted)" }}>
                    {tx(
                      "Không tìm thấy chuỗi thông điệp phù hợp.",
                      "No matching messages found.",
                    )}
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
                    <td>
                      {msg.translations.vi || (
                        <em style={{ color: "var(--muted)" }}>{tx("(Trống)", "(Empty)")}</em>
                      )}
                    </td>
                    <td>
                      {msg.translations.en || (
                        <em style={{ color: "var(--muted)" }}>{tx("(Trống)", "(Empty)")}</em>
                      )}
                    </td>
                    <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(msg)}
                        className="admin-btn admin-btn-secondary admin-btn-sm"
                        style={{ marginRight: 6 }}
                      >
                        {tx("Sửa", "Edit")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenHistory(msg.key)}
                        className="admin-btn admin-btn-secondary admin-btn-sm"
                        style={{ marginRight: 6 }}
                      >
                        {tx("Lịch sử", "History")}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReset(msg, "vi")}
                        className="admin-btn admin-btn-secondary admin-btn-sm"
                        title={tx("Khôi phục tiếng Việt gốc", "Reset Vietnamese default")}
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
              <h3 className="admin-modal-title">
                {tx("Chỉnh sửa bản dịch:", "Edit translation:")} {editingMsg.key}
              </h3>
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
                    {tx("Bản dịch Tiếng Việt (vi)", "Vietnamese translation (vi)")}{" "}
                    <span style={{ color: "var(--error)" }}>*</span>:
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
                    {tx("Bản dịch Tiếng Anh (en)", "English translation (en)")}{" "}
                    <span style={{ color: "var(--error)" }}>*</span>:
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
                  {tx("Hủy", "Cancel")}
                </button>
                <button type="submit" className="admin-btn admin-btn-primary">
                  {tx("Lưu bản dịch", "Save translation")}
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
              <h3 className="admin-modal-title">
                {tx("Lịch sử thay đổi:", "Change history:")} {historyKey}
              </h3>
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
                  {tx(
                    "Chưa có lần chỉnh sửa thủ công nào được ghi nhận cho key này.",
                    "No manual edits recorded for this key yet.",
                  )}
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
                          {new Date(h.createdAt).toLocaleString(dateLocale)}
                        </span>
                      </div>
                      {h.oldValue && (
                        <div style={{ color: "var(--muted)", textDecoration: "line-through" }}>
                          {tx("Cũ:", "Old:")} {h.oldValue}
                        </div>
                      )}
                      <div style={{ fontWeight: 600, color: "var(--text)" }}>
                        {tx("Mới:", "New:")} {h.newValue}
                      </div>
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
                {tx("Đóng", "Close")}
              </button>
            </div>
          </div>
        </div>
      )}

      <AdminConfirmModal
        busy={isResetting}
        busyLabel={tx("Đang khôi phục...", "Resetting...")}
        cancelLabel={tx("Hủy", "Cancel")}
        closeLabel={tx("Đóng", "Close")}
        confirmLabel={tx("Xác nhận khôi phục", "Confirm Reset")}
        description={
          resetTarget
            ? tx(
                `Khôi phục bản dịch [${resetTarget.targetLocale}] của "${resetTarget.msg.key}" về mặc định catalog?`,
                `Reset [${resetTarget.targetLocale}] translation for "${resetTarget.msg.key}" to catalog default?`,
              )
            : ""
        }
        onCancel={() => setResetTarget(null)}
        onConfirm={() => void handleConfirmReset()}
        open={Boolean(resetTarget)}
        title={tx("Khôi phục bản dịch", "Reset Translation")}
      />
    </div>
  );
}
