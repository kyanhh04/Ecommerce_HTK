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

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { uploadMedia } from "@/lib/api/media";
import { useI18n } from "@/lib/i18n/client";
import type { AuthSession } from "./auth-client";
import { AccountSidebar } from "./account-sidebar";

export interface AccountProfileViewProps {
  embedded?: boolean;
}

export function AccountProfileView({ embedded = false }: AccountProfileViewProps) {
  const { tx } = useI18n();
  const fileInputRef = useRef<HTMLInputElement>(null);

  // User form states (defaults matching user's account mockup)
  const [username, setUsername] = useState("hoangky.a3th.2k4");
  const [fullName, setFullName] = useState("Kỳ Anh");
  const [email, setEmail] = useState("hoangky.a3th.2k4@gmail.com");
  const [phone, setPhone] = useState("0913932812");
  const [gender, setGender] = useState<"MALE" | "FEMALE" | "OTHER">("MALE");
  const [dobDay, setDobDay] = useState("15");
  const [dobMonth, setDobMonth] = useState("08");
  const [dobYear, setDobYear] = useState("1998");
  const [avatarUrl, setAvatarUrl] = useState<string>(
    "http://localhost:9000/ecommerce-media/avatars/2026/11/5cd76381-b629-4fc8-8685-99b0c2a0d3ea.png"
  );
  const [avatarFallback, setAvatarFallback] = useState(false);

  // Modals visibility
  const [isEmailModalOpen, setIsEmailModalOpen] = useState(false);
  const [emailStep, setEmailStep] = useState<1 | 2>(1);

  // Modal form states for Email (Bước 1: OTP về mail cũ, Bước 2: nhập mail mới)
  const [oldEmailOtp, setOldEmailOtp] = useState("");
  const [emailCountdown, setEmailCountdown] = useState(0);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [newEmail, setNewEmail] = useState("");

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3000);
  };

  // Load existing session data on mount
  useEffect(() => {
    let mounted = true;
    async function load() {
      await Promise.resolve();
      if (!mounted) return;

      const raw = localStorage.getItem("app_auth_session");
      if (raw) {
        try {
          const session = JSON.parse(raw) as AuthSession;
          if (session.user) {
            const u = session.user;
            if (u.fullName) setFullName(u.fullName);
            if (u.email) {
              setEmail(u.email);
              setUsername(u.email.split("@")[0]);
            }
            if (u.phone) setPhone(u.phone);
            if (u.gender) setGender(u.gender);
            if (u.avatarUrl) {
              setAvatarUrl(u.avatarUrl);
              setAvatarFallback(false);
            } else {
              setAvatarUrl("/images/user-avatar.png");
            }
            if (u.dateOfBirth) {
              const parts = u.dateOfBirth.split("-");
              if (parts.length === 3) {
                setDobYear(parts[0]);
                setDobMonth(parts[1]);
                setDobDay(parts[2]);
              }
            }
          }
        } catch {
          // ignore
        }
      }
    }

    void load();
    return () => {
      mounted = false;
    };
  }, []);

  // Countdown timer for email OTP
  useEffect(() => {
    if (emailCountdown <= 0) return;
    const timer = setInterval(() => {
      setEmailCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [emailCountdown]);

  // Save changes
  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();

    const dateOfBirth = `${dobYear}-${dobMonth.padStart(2, "0")}-${dobDay.padStart(2, "0")}`;

    const raw = localStorage.getItem("app_auth_session");
    if (raw) {
      try {
        const session = JSON.parse(raw) as AuthSession;
        session.user.fullName = fullName;
        session.user.phone = phone;
        session.user.gender = gender;
        session.user.dateOfBirth = dateOfBirth;
        session.user.avatarUrl = avatarUrl || "/images/user-avatar.png";
        localStorage.setItem("app_auth_session", JSON.stringify(session));
        window.dispatchEvent(new Event("auth-changed"));
      } catch {
        // ignore
      }
    }

    showToast(tx("Cập nhật hồ sơ thành công!", "Profile updated successfully!"));
  };

  // Handle avatar upload
  const handleAvatarFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 2 * 1024 * 1024) {
      showToast(tx("Dung lượng file vượt quá 2 MB!", "File size exceeds 2 MB!"));
      return;
    }

    showToast(
      tx("Đang tải ảnh đại diện lên máy chủ...", "Uploading avatar..."),
    );
    uploadMedia(file, "avatars")
      .then((res) => {
        setAvatarUrl(res.url);
        setAvatarFallback(false);
        const raw = localStorage.getItem("app_auth_session");
        if (raw) {
          try {
            const session = JSON.parse(raw) as AuthSession;
            session.user.avatarUrl = res.url;
            localStorage.setItem("app_auth_session", JSON.stringify(session));
            window.dispatchEvent(new Event("auth-changed"));
          } catch {
            // ignore
          }
        }
        showToast(
          tx(
            "Tải ảnh đại diện lên máy chủ thành công!",
            "Avatar uploaded successfully!",
          ),
        );
      })
      .catch(() => {
        const reader = new FileReader();
        reader.onload = (ev) => {
          const result = ev.target?.result as string;
          if (result) {
            setAvatarUrl(result);
            setAvatarFallback(false);
            const raw = localStorage.getItem("app_auth_session");
            if (raw) {
              try {
                const session = JSON.parse(raw) as AuthSession;
                session.user.avatarUrl = result;
                localStorage.setItem("app_auth_session", JSON.stringify(session));
                window.dispatchEvent(new Event("auth-changed"));
              } catch {
                // ignore
              }
            }
            showToast(tx("Đã cập nhật ảnh đại diện!", "Avatar updated!"));
          }
        };
        reader.readAsDataURL(file);
      });
  };

  // Masked string helpers
  const maskEmail = (em: string) => {
    if (!em || !em.includes("@")) return "ho***@gmail.com";
    const [name, domain] = em.split("@");
    return `${name.slice(0, 2)}***@${domain}`;
  };

  // Open Email Modal: Gửi ngay mã OTP thật về email cũ (hiện tại)
  const handleOpenEmailModal = async () => {
    setOldEmailOtp("");
    setNewEmail("");
    setEmailStep(1);
    setEmailCountdown(60);
    setIsEmailModalOpen(true);
    setIsSendingOtp(true);
    showToast(
      tx(
        `Đang gửi mã OTP đến email hiện tại: ${email}...`,
        `Sending OTP code to current email: ${email}...`,
      ),
    );

    try {
      const res = await fetch("/api/auth/send-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(
          data.error ||
            tx(
              "Không thể gửi email OTP. Vui lòng thử lại!",
              "Could not send OTP email. Please try again!",
            ),
        );
      } else {
        showToast(
          tx(
            `Đã gửi mã xác nhận đến hộp thư ${email}! Vui lòng kiểm tra email.`,
            `Verification code sent to ${email}! Please check your inbox.`,
          ),
        );
      }
    } catch {
      showToast(
        tx("Lỗi kết nối khi gửi email OTP!", "Connection error sending OTP!"),
      );
    } finally {
      setIsSendingOtp(false);
    }
  };

  // Gửi lại mã OTP về email cũ
  const handleResendOldEmailOtp = async () => {
    if (emailCountdown > 0 || isSendingOtp) return;
    setEmailCountdown(60);
    setIsSendingOtp(true);
    showToast(
      tx(
        `Đang gửi lại mã xác thực tới ${email}...`,
        `Resending verification code to ${email}...`,
      ),
    );
    try {
      const res = await fetch("/api/auth/send-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(
          data.error ||
            tx("Không thể gửi lại mã OTP!", "Could not resend OTP code!"),
        );
      } else {
        showToast(
          tx(
            `Đã gửi lại mã xác nhận tới hộp thư ${email}!`,
            `Resent verification code to ${email}!`,
          ),
        );
      }
    } catch {
      showToast(tx("Lỗi khi gửi lại mã OTP!", "Error resending OTP code!"));
    } finally {
      setIsSendingOtp(false);
    }
  };

  // Email Bước 1: Xác thực mã OTP của email cũ -> Sang bước 2
  const handleVerifyOldEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanOtp = oldEmailOtp.trim();
    if (cleanOtp.length < 6) {
      showToast(
        tx(
          "Vui lòng nhập đủ 6 chữ số mã xác thực OTP!",
          "Please enter the 6-digit OTP verification code!",
        ),
      );
      return;
    }

    setIsVerifyingOtp(true);
    try {
      const res = await fetch("/api/auth/verify-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, otp: cleanOtp }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast(
          data.error ||
            tx(
              "Mã OTP không chính xác hoặc đã hết hạn!",
              "Invalid or expired OTP code!",
            ),
        );
        return;
      }

      setEmailStep(2);
      showToast(
        tx(
          "Xác thực email cũ thành công! Vui lòng nhập địa chỉ email mới.",
          "Current email verified! Please enter your new email address.",
        ),
      );
    } catch {
      showToast(tx("Lỗi xác thực mã OTP!", "Error verifying OTP code!"));
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  // Email Bước 2: Lưu địa chỉ email mới
  const handleConfirmChangeEmail = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = newEmail.trim();
    if (!cleanEmail || !cleanEmail.includes("@") || !cleanEmail.includes(".")) {
      showToast(
        tx(
          "Vui lòng nhập địa chỉ email mới hợp lệ!",
          "Please enter a valid new email address!",
        ),
      );
      return;
    }
    if (cleanEmail.toLowerCase() === email.toLowerCase()) {
      showToast(
        tx(
          "Email mới phải khác với email hiện tại!",
          "New email must differ from current email!",
        ),
      );
      return;
    }

    setEmail(cleanEmail);
    setUsername(cleanEmail.split("@")[0]);

    // Update session
    const raw = localStorage.getItem("app_auth_session");
    if (raw) {
      try {
        const session = JSON.parse(raw) as AuthSession;
        session.user.email = cleanEmail;
        localStorage.setItem("app_auth_session", JSON.stringify(session));
        window.dispatchEvent(new Event("auth-changed"));
      } catch {
        // ignore
      }
    }

    setIsEmailModalOpen(false);
    showToast(
      tx(
        "Cập nhật sang địa chỉ email mới thành công!",
        "Updated to new email address successfully!",
      ),
    );
  };

  const profileCardElement = (
    <main className="profile-card">
      <div className="profile-card-header">
        <h1 className="profile-main-title">{tx("Hồ Sơ Của Tôi", "My Profile")}</h1>
        <p className="profile-sub-desc">
          {tx(
            "Quản lý thông tin hồ sơ để bảo mật tài khoản",
            "Manage your profile details to keep your account secure",
          )}
        </p>
      </div>

      <form onSubmit={handleSave}>
        <div className="profile-card-body">
          {/* Left Column: Form Fields */}
          <div className="profile-form-col">
            {/* Username Row */}
            <div className="profile-row">
              <span className="profile-label">
                {tx("Tên đăng nhập", "Username")}
              </span>
              <div>
                <span className="profile-value-text">{username}</span>
                <p className="profile-value-subtext">
                  {tx(
                    "Tên đăng nhập chỉ có thể thay đổi một lần theo chính sách bảo mật.",
                    "Username can only be changed once per security policy.",
                  )}
                </p>
              </div>
            </div>

            {/* Name Row */}
            <div className="profile-row">
              <label className="profile-label" htmlFor="user-fullname">
                {tx("Tên", "Full name")}
              </label>
              <input
                className="profile-input-text"
                id="user-fullname"
                onChange={(e) => setFullName(e.target.value)}
                placeholder={tx("Nhập họ và tên", "Enter full name")}
                required
                type="text"
                value={fullName}
              />
            </div>

            {/* Email Row */}
            <div className="profile-row">
              <span className="profile-label">Email</span>
              <div className="profile-input-group">
                <span className="profile-value-text">
                  {maskEmail(email)}
                </span>
                <button
                  className="profile-change-link"
                  onClick={handleOpenEmailModal}
                  type="button"
                >
                  {tx("Thay đổi", "Change")}
                </button>
              </div>
            </div>

            {/* Phone Row - Sửa trực tiếp nhanh gọn, không cần OTP */}
            <div className="profile-row">
              <label className="profile-label" htmlFor="user-phone">
                {tx("Số điện thoại", "Phone number")}
              </label>
              <input
                className="profile-input-text"
                id="user-phone"
                maxLength={11}
                onChange={(e) =>
                  setPhone(e.target.value.replace(/\D/g, ""))
                }
                placeholder={tx(
                  "Nhập số điện thoại (ví dụ: 0987654321)",
                  "Enter phone number (e.g. 0987654321)",
                )}
                type="tel"
                value={phone}
              />
            </div>

            {/* Gender Row */}
            <div className="profile-row">
              <span className="profile-label">{tx("Giới tính", "Gender")}</span>
              <div className="profile-radios">
                <label className="profile-radio-label">
                  <input
                    checked={gender === "MALE"}
                    name="profile-gender"
                    onChange={() => setGender("MALE")}
                    type="radio"
                  />
                  <span>{tx("Nam", "Male")}</span>
                </label>

                <label className="profile-radio-label">
                  <input
                    checked={gender === "FEMALE"}
                    name="profile-gender"
                    onChange={() => setGender("FEMALE")}
                    type="radio"
                  />
                  <span>{tx("Nữ", "Female")}</span>
                </label>

                <label className="profile-radio-label">
                  <input
                    checked={gender === "OTHER"}
                    name="profile-gender"
                    onChange={() => setGender("OTHER")}
                    type="radio"
                  />
                  <span>{tx("Khác", "Other")}</span>
                </label>
              </div>
            </div>

            {/* Date of Birth Row */}
            <div className="profile-row">
              <span className="profile-label">
                {tx("Ngày sinh", "Date of birth")}
              </span>
              <div className="profile-dob-selects">
                <select
                  aria-label={tx("Chọn ngày sinh", "Select birth day")}
                  className="profile-dob-select"
                  onChange={(e) => setDobDay(e.target.value)}
                  value={dobDay}
                >
                  {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => (
                    <option key={d} value={String(d)}>
                      {String(d).padStart(2, "0")}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={tx("Chọn tháng sinh", "Select birth month")}
                  className="profile-dob-select"
                  onChange={(e) => setDobMonth(e.target.value)}
                  value={dobMonth}
                >
                  {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                    <option key={m} value={String(m).padStart(2, "0")}>
                      {tx(`Tháng ${m}`, `Month ${m}`)}
                    </option>
                  ))}
                </select>

                <select
                  aria-label={tx("Chọn năm sinh", "Select birth year")}
                  className="profile-dob-select"
                  onChange={(e) => setDobYear(e.target.value)}
                  value={dobYear}
                >
                  {Array.from({ length: 70 }, (_, i) => 2024 - i).map(
                    (y) => (
                      <option key={y} value={String(y)}>
                        {y}
                      </option>
                    ),
                  )}
                </select>
              </div>
            </div>

            {/* Submit Button Row */}
            <div className="profile-submit-row">
              <span />
              <button className="btn-profile-save" type="submit">
                {tx("Lưu", "Save")}
              </button>
            </div>
          </div>

          {/* Right Column: Avatar Upload */}
          <div className="profile-avatar-col">
            <div className="profile-large-avatar">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={fullName}
                onError={() => {
                  if (!avatarFallback && avatarUrl) {
                    setAvatarFallback(true);
                  }
                }}
                src={avatarFallback || !avatarUrl ? "/images/user-avatar.png" : avatarUrl}
              />
            </div>

            <input
              accept=".jpg,.jpeg,.png"
              onChange={handleAvatarFile}
              ref={fileInputRef}
              style={{ display: "none" }}
              type="file"
            />

            <button
              className="btn-choose-avatar"
              onClick={() => fileInputRef.current?.click()}
              type="button"
            >
              {tx("Chọn Ảnh", "Choose Image")}
            </button>

            <p className="avatar-requirements-text">
              {tx("Dung lượng file tối đa 1 MB", "Maximum file size: 1 MB")}
              <br />
              {tx("Định dạng: .JPEG, .PNG", "Format: .JPEG, .PNG")}
            </p>
          </div>
        </div>
      </form>
    </main>
  );

  const emailModalElement = isEmailModalOpen && (
    <div className="account-modal-backdrop">
      <div className="account-modal-card">
        {emailStep === 1 ? (
          /* Step 1: Xác thực mã OTP gửi về email cũ (email hiện tại) */
          <>
            <div className="modal-header">
              <div style={{ display: "flex", alignItems: "center" }}>
                <h3 className="modal-title">
                  {tx("Thay Đổi Địa Chỉ Email", "Change Email Address")}
                </h3>
                <span className="modal-step-badge">
                  {tx("Bước 1/2: Xác thực email cũ", "Step 1/2: Verify old email")}
                </span>
              </div>
              <button
                aria-label={tx("Đóng", "Close")}
                className="modal-close-btn"
                onClick={() => setIsEmailModalOpen(false)}
                type="button"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleVerifyOldEmailOtp}>
              <div className="modal-body">
                <div className="modal-otp-view">
                  <div className="modal-otp-icon">
                    <svg
                      fill="none"
                      height="28"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="2"
                      viewBox="0 0 24 24"
                      width="28"
                    >
                      <rect height="16" rx="2" width="20" x="2" y="4" />
                      <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                    </svg>
                  </div>

                  <p className="modal-otp-desc">
                    {tx(
                      "Để bảo mật tài khoản, hệ thống đã gửi mã xác nhận (OTP) 6 chữ số đến email hiện tại của bạn:",
                      "For security, we sent a 6-digit verification code (OTP) to your current email:",
                    )}
                  </p>

                  <div className="modal-otp-email-box">{email}</div>

                  <div
                    className="form-group"
                    style={{
                      width: "100%",
                      alignItems: "center",
                      marginTop: 8,
                    }}
                  >
                    <input
                      autoFocus
                      className="form-input-otp"
                      id="old-email-otp-input"
                      maxLength={6}
                      onChange={(e) =>
                        setOldEmailOtp(e.target.value.replace(/\D/g, ""))
                      }
                      placeholder="······"
                      type="text"
                      value={oldEmailOtp}
                    />
                  </div>

                  <div className="modal-resend-box">
                    <span>
                      {tx("Chưa nhận được mã?", "Didn't receive a code?")}
                    </span>
                    <button
                      className="btn-resend-link"
                      disabled={emailCountdown > 0 || isSendingOtp}
                      onClick={handleResendOldEmailOtp}
                      type="button"
                    >
                      {isSendingOtp
                        ? tx("Đang gửi...", "Sending...")
                        : emailCountdown > 0
                          ? tx(
                              `Gửi lại sau (${emailCountdown}s)`,
                              `Resend in (${emailCountdown}s)`,
                            )
                          : tx("Gửi lại mã OTP", "Resend OTP")}
                    </button>
                  </div>
                </div>
              </div>

              <div className="modal-footer">
                <button
                  className="btn-modal-cancel"
                  onClick={() => setIsEmailModalOpen(false)}
                  type="button"
                >
                  {tx("Hủy bỏ", "Cancel")}
                </button>
                <button
                  className="btn-modal-submit"
                  disabled={
                    oldEmailOtp.trim().length < 6 || isVerifyingOtp
                  }
                  type="submit"
                >
                  {isVerifyingOtp
                    ? tx("Đang xác thực...", "Verifying...")
                    : tx("Tiếp theo", "Next")}
                </button>
              </div>
            </form>
          </>
        ) : (
          /* Step 2: Nhập email mới sau khi xác thực email cũ thành công */
          <>
            <div className="modal-header">
              <div style={{ display: "flex", alignItems: "center" }}>
                <h3 className="modal-title">
                  {tx("Thiết Lập Email Mới", "Set New Email")}
                </h3>
                <span className="modal-step-badge">
                  {tx("Bước 2/2: Nhập email mới", "Step 2/2: Enter new email")}
                </span>
              </div>
              <button
                aria-label={tx("Đóng", "Close")}
                className="modal-close-btn"
                onClick={() => setIsEmailModalOpen(false)}
                type="button"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleConfirmChangeEmail}>
              <div className="modal-body">
                <div className="modal-notice-banner">
                  {tx(
                    "Xác thực email cũ thành công! Vui lòng nhập địa chỉ email mới bạn muốn liên kết với tài khoản.",
                    "Current email verified! Please enter the new email address to link to your account.",
                  )}
                </div>

                <div className="modal-current-val-box">
                  <span className="val-label">
                    {tx("Email cũ đã xác thực:", "Verified old email:")}
                  </span>
                  <span className="val-text" style={{ color: "#0f766e" }}>
                    ✓ {email}
                  </span>
                </div>

                <div className="form-group">
                  <label className="form-label" htmlFor="new-email-input">
                    {tx("Địa chỉ email mới", "New email address")}
                  </label>
                  <input
                    autoFocus
                    className="form-input"
                    id="new-email-input"
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder={tx(
                      "Ví dụ: yourname@gmail.com",
                      "e.g. yourname@gmail.com",
                    )}
                    required
                    type="email"
                    value={newEmail}
                  />
                </div>
              </div>

              <div className="modal-footer">
                <button
                  className="btn-modal-cancel"
                  onClick={() => setEmailStep(1)}
                  type="button"
                >
                  {tx("Quay lại", "Back")}
                </button>
                <button
                  className="btn-modal-submit"
                  disabled={!newEmail || !newEmail.includes("@")}
                  type="submit"
                >
                  {tx("Xác nhận đổi email", "Confirm email change")}
                </button>
              </div>
            </form>
          </>
        )}
      </div>
    </div>
  );

  if (embedded) {
    return (
      <div className="embedded-profile-wrap">
        {toastMessage && (
          <div className="profile-toast">
            <span>✓</span>
            <span>{toastMessage}</span>
          </div>
        )}
        {profileCardElement}
        {emailModalElement}
      </div>
    );
  }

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
          <span className="crumb-current">{tx("Hồ Sơ", "Profile")}</span>
        </nav>

        <div className="profile-main-layout">
          <AccountSidebar activeTab="profile" />
          {profileCardElement}
        </div>

        {emailModalElement}
      </div>
    </div>
  );
}
