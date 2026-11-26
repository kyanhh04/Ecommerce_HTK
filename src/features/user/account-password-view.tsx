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

import React, { useState } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/client";
import { AccountSidebar } from "./account-sidebar";

export function AccountPasswordView() {
  const { tx } = useI18n();
  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  const handleUpdatePassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!oldPassword || !newPassword || !confirmPassword) {
      alert(tx("Vui lòng nhập đầy đủ các trường.", "Please fill in all fields."));
      return;
    }

    if (newPassword.length < 6) {
      alert(
        tx(
          "Mật khẩu mới phải có ít nhất 6 ký tự.",
          "New password must be at least 6 characters.",
        ),
      );
      return;
    }

    if (newPassword !== confirmPassword) {
      alert(
        tx(
          "Mật khẩu xác nhận không khớp.",
          "Password confirmation does not match.",
        ),
      );
      return;
    }

    setOldPassword("");
    setNewPassword("");
    setConfirmPassword("");
    showToast(tx("Đổi mật khẩu thành công!", "Password changed successfully!"));
  };

  return (
    <div className="account-profile-page-wrapper">
      <div className="account-profile-container">
        {toastMessage && (
          <div className="profile-toast">
            <span>✓</span>
            <span>{toastMessage}</span>
          </div>
        )}

        <nav aria-label="Breadcrumb" className="profile-breadcrumb">
          <Link href="/">{tx("Trang chủ", "Home")}</Link>
          <span className="crumb-sep">/</span>
          <Link href="/account">{tx("Tài Khoản Của Tôi", "My Account")}</Link>
          <span className="crumb-sep">/</span>
          <span className="crumb-current">
            {tx("Đổi Mật Khẩu", "Change Password")}
          </span>
        </nav>

        <div className="profile-main-layout">
          <AccountSidebar activeTab="password" />

          <main className="profile-card">
            <div className="profile-card-header">
              <h1 className="profile-main-title">
                {tx("Đổi Mật Khẩu", "Change Password")}
              </h1>
              <p className="profile-sub-desc">
                {tx(
                  "Để bảo mật tài khoản, vui lòng không chia sẻ mật khẩu cho người khác",
                  "For your account security, never share your password with anyone",
                )}
              </p>
            </div>

            <form onSubmit={handleUpdatePassword}>
              <div
                style={{
                  padding: "30px 24px 40px",
                  display: "flex",
                  flexDirection: "column",
                  gap: 22,
                  maxWidth: 620,
                }}
              >
                <div className="profile-row">
                  <label className="profile-label" htmlFor="old-pass">
                    {tx("Mật khẩu hiện tại", "Current password")}
                  </label>
                  <input
                    className="profile-input-text"
                    id="old-pass"
                    onChange={(e) => setOldPassword(e.target.value)}
                    placeholder={tx(
                      "Nhập mật khẩu hiện tại",
                      "Enter current password",
                    )}
                    required
                    type={showPassword ? "text" : "password"}
                    value={oldPassword}
                  />
                </div>

                <div className="profile-row">
                  <label className="profile-label" htmlFor="new-pass">
                    {tx("Mật khẩu mới", "New password")}
                  </label>
                  <input
                    className="profile-input-text"
                    id="new-pass"
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder={tx(
                      "Nhập mật khẩu mới (tối thiểu 6 ký tự)",
                      "Enter new password (min. 6 characters)",
                    )}
                    required
                    type={showPassword ? "text" : "password"}
                    value={newPassword}
                  />
                </div>

                <div className="profile-row">
                  <label className="profile-label" htmlFor="confirm-pass">
                    {tx("Xác nhận mật khẩu", "Confirm password")}
                  </label>
                  <input
                    className="profile-input-text"
                    id="confirm-pass"
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder={tx(
                      "Nhập lại mật khẩu mới",
                      "Re-enter new password",
                    )}
                    required
                    type={showPassword ? "text" : "password"}
                    value={confirmPassword}
                  />
                </div>

                <div className="profile-row">
                  <span />
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      fontSize: 13,
                      color: "#64748b",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      checked={showPassword}
                      onChange={(e) => setShowPassword(e.target.checked)}
                      type="checkbox"
                    />
                    <span>{tx("Hiện mật khẩu", "Show password")}</span>
                  </label>
                </div>

                <div className="profile-submit-row">
                  <span />
                  <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
                    <button className="btn-profile-save" type="submit">
                      {tx("Xác nhận", "Confirm")}
                    </button>
                    <Link
                      href="/login"
                      style={{
                        fontSize: 13,
                        color: "#0f746c",
                        textDecoration: "underline",
                      }}
                    >
                      {tx("Quên mật khẩu?", "Forgot password?")}
                    </Link>
                  </div>
                </div>
              </div>
            </form>
          </main>
        </div>
      </div>
    </div>
  );
}

