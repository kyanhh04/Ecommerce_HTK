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

import React, { useEffect } from "react";
import { useI18n } from "@/lib/i18n/client";

interface LogoutConfirmModalProps {
  open: boolean;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function LogoutConfirmModal({
  open,
  loading = false,
  onCancel,
  onConfirm,
}: LogoutConfirmModalProps) {
  const { tx } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !loading) {
        onCancel();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, loading, onCancel]);

  if (!open) return null;

  return (
    <div
      aria-labelledby="logout-confirm-title"
      aria-modal="true"
      onClick={() => {
        if (!loading) onCancel();
      }}
      role="dialog"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: 16,
        backgroundColor: "rgba(15, 23, 42, 0.45)",
        backdropFilter: "blur(2px)",
      }}
    >
      <div
        onClick={(event) => event.stopPropagation()}
        style={{
          width: "100%",
          maxWidth: 400,
          backgroundColor: "#ffffff",
          borderRadius: 12,
          padding: 24,
          boxShadow: "0 20px 50px rgba(15, 23, 42, 0.22)",
          border: "1px solid #e2e8f0",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
          <div
            style={{
              width: 40,
              height: 40,
              borderRadius: "50%",
              backgroundColor: "#fef2f2",
              color: "#dc2626",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            }}
          >
            <svg
              fill="none"
              height="20"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="20"
            >
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <polyline points="16 17 21 12 16 7" />
              <line x1="21" x2="9" y1="12" y2="12" />
            </svg>
          </div>
          <h3
            id="logout-confirm-title"
            style={{
              margin: 0,
              fontSize: 17,
              fontWeight: 700,
              color: "#0f172a",
            }}
          >
            {tx("Xác nhận đăng xuất", "Confirm sign out")}
          </h3>
        </div>

        <p
          style={{
            margin: "0 0 20px",
            fontSize: 14,
            lineHeight: 1.55,
            color: "#475569",
          }}
        >
          {tx(
            "Bạn có chắc chắn muốn đăng xuất khỏi tài khoản hiện tại không?",
            "Are you sure you want to sign out of your current account?",
          )}
        </p>

        <div style={{ display: "flex", justifyContent: "flex-end", gap: 10 }}>
          <button
            disabled={loading}
            onClick={onCancel}
            style={{
              minHeight: 38,
              padding: "0 16px",
              borderRadius: 8,
              border: "1px solid #cbd5e1",
              backgroundColor: "#ffffff",
              color: "#334155",
              fontSize: 14,
              fontWeight: 600,
              cursor: loading ? "not-allowed" : "pointer",
            }}
            type="button"
          >
            {tx("Hủy", "Cancel")}
          </button>
          <button
            disabled={loading}
            onClick={onConfirm}
            style={{
              minHeight: 38,
              padding: "0 18px",
              borderRadius: 8,
              border: "none",
              backgroundColor: "#dc2626",
              color: "#ffffff",
              fontSize: 14,
              fontWeight: 600,
              cursor: loading ? "not-allowed" : "pointer",
              opacity: loading ? 0.7 : 1,
            }}
            type="button"
          >
            {loading
              ? tx("Đang đăng xuất...", "Signing out...")
              : tx("Đăng xuất", "Sign out")}
          </button>
        </div>
      </div>
    </div>
  );
}

