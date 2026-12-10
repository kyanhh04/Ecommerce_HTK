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

interface AdminConfirmModalProps {
  open: boolean;
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  closeLabel?: string;
  tone?: "primary" | "danger";
  busy?: boolean;
  busyLabel?: string;
  onCancel: () => void;
  onConfirm: () => void;
}

export function AdminConfirmModal({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel = "Hủy",
  closeLabel = "Đóng",
  tone = "primary",
  busy = false,
  busyLabel = "Đang xử lý...",
  onCancel,
  onConfirm,
}: AdminConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      aria-modal="true"
      className="admin-modal-backdrop"
      onClick={() => {
        if (!busy) onCancel();
      }}
      role="dialog"
    >
      <div
        className="admin-modal-card"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="admin-modal-head">
          <h2>{title}</h2>
          <button
            aria-label={closeLabel}
            className="admin-button secondary"
            disabled={busy}
            onClick={onCancel}
            type="button"
          >
            {closeLabel}
          </button>
        </header>
        <p className="admin-modal-desc">{description}</p>
        <div className="admin-modal-actions">
          <button
            className="admin-button secondary"
            disabled={busy}
            onClick={onCancel}
            type="button"
          >
            {cancelLabel}
          </button>
          <button
            className={tone === "danger" ? "admin-button danger" : "admin-button primary"}
            disabled={busy}
            onClick={onConfirm}
            type="button"
          >
            {busy ? busyLabel : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

