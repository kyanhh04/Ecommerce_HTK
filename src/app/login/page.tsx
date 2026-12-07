"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  loginUser,
  forgotPasswordSendOtp,
  forgotPasswordVerifyOtp,
} from "@/features/user/auth-client";
import {
  getPostLoginRedirect,
  isAdminRole,
} from "@/features/user/role-policy";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { useI18n } from "@/lib/i18n/client";
import "@/styles/auth.css";

export default function LoginPage() {
  const { tx } = useI18n();
  const router = useRouter();

  // Login form state
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);

  // Auto-fill email if passed from register page query params
  useEffect(() => {
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const emailQuery = params.get("email");
      if (emailQuery) {
        setTimeout(() => setEmail(emailQuery), 0);
      }
    }
  }, []);

  // Status & notifications
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Forgot password modal state
  const [showForgotModal, setShowForgotModal] = useState(false);
  const [forgotStep, setForgotStep] = useState<1 | 2>(1);
  const [forgotEmail, setForgotEmail] = useState("");
  const [forgotOtp, setForgotOtp] = useState("");
  const [forgotLoading, setForgotLoading] = useState(false);
  const [forgotError, setForgotError] = useState<string | null>(null);
  const [forgotSuccess, setForgotSuccess] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const emailTrimmed = email.trim();
    if (!emailTrimmed || !password) {
      setErrorMessage(
        tx(
          "Vui lòng điền đầy đủ email và mật khẩu.",
          "Please enter both email and password.",
        ),
      );
      return;
    }

    setLoading(true);
    try {
      const res = await loginUser(emailTrimmed, password);
      const requestedRedirect =
        typeof window !== "undefined"
          ? new URLSearchParams(window.location.search).get("redirect")
          : null;
      const destination = getPostLoginRedirect(
        res.user?.role,
        requestedRedirect,
      );
      setSuccessMessage(
        isAdminRole(res.user?.role)
          ? tx(
              "Đăng nhập thành công! Đang chuyển hướng vào trang quản trị...",
              "Signed in! Redirecting to Admin Portal...",
            )
          : res.message ||
              tx(
                "Đăng nhập thành công! Đang chuyển hướng về trang chủ...",
                "Signed in! Redirecting to home...",
              ),
      );
      setTimeout(() => {
        router.push(destination);
        router.refresh();
      }, 400);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : tx(
              "Email hoặc mật khẩu không chính xác. Vui lòng thử lại.",
              "Incorrect email or password. Please try again.",
            );
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleForgotSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    if (!forgotEmail.trim()) {
      setForgotError(
        tx("Vui lòng nhập email để nhận mã OTP.", "Please enter your email to receive an OTP."),
      );
      return;
    }

    setForgotLoading(true);
    try {
      const res = await forgotPasswordSendOtp(forgotEmail.trim());
      setForgotSuccess(res.message);
      setForgotStep(2);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : tx("Không thể gửi OTP. Thử lại sau.", "Could not send OTP. Please try again later.");
      setForgotError(msg);
    } finally {
      setForgotLoading(false);
    }
  };

  const handleForgotVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError(null);
    if (!forgotOtp.trim()) {
      setForgotError(tx("Vui lòng nhập mã OTP.", "Please enter the OTP code."));
      return;
    }

    setForgotLoading(true);
    try {
      await forgotPasswordVerifyOtp(forgotEmail.trim(), forgotOtp.trim());
      setForgotSuccess(
        tx(
          "Xác thực thành công! Hệ thống đã cho phép tạo mật khẩu mới.",
          "Verified! You may now set a new password.",
        ),
      );
      setTimeout(() => {
        setShowForgotModal(false);
        setForgotStep(1);
        setSuccessMessage(
          tx(
            "Vui lòng đặt mật khẩu mới qua liên kết gửi về email của bạn.",
            "Please set a new password via the link sent to your email.",
          ),
        );
      }, 1500);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : tx(
              "Mã OTP không hợp lệ hoặc đã hết hạn.",
              "Invalid or expired OTP code.",
            );
      setForgotError(msg);
    } finally {
      setForgotLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-shell">
        {/* Left Side: Brand Highlight Banner */}
        <div className="auth-banner">
          <div className="auth-banner-header">
            <Link
              className="auth-banner-brand"
              href="/"
              title={tx("Về trang chủ HTK", "Back to HTK Home")}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt="HTK"
                className="auth-banner-brand-img"
                src="/images/htk-brand-logo.jpg"
              />
            </Link>
            <h2 className="auth-banner-title">
              {tx(
                "Chào mừng bạn trở lại với HTK SHOP!",
                "Welcome back to HTK SHOP!",
              )}
            </h2>
            <p className="auth-banner-desc">
              {tx(
                "Đăng nhập ngay để tiếp tục theo dõi đơn hàng, quản lý giỏ hàng và nhận hàng ngàn mã giảm giá đặc quyền.",
                "Sign in now to track your orders, manage your cart, and unlock exclusive member vouchers.",
              )}
            </p>
          </div>

          <div className="auth-features-list">
            <div className="auth-feature-item">
              <div className="auth-feature-text">
                <strong>
                  {tx("100% Hàng chính hãng", "100% Authentic Goods")}
                </strong>
                <span>
                  {tx(
                    "Cam kết nguồn gốc xuất xứ rõ ràng từ các thương hiệu hàng đầu",
                    "Verified origin guaranteed from trusted workshops and brands",
                  )}
                </span>
              </div>
            </div>

            <div className="auth-feature-item">
              <div className="auth-feature-text">
                <strong>
                  {tx("Giao hàng siêu tốc", "Fast & Reliable Delivery")}
                </strong>
                <span>
                  {tx(
                    "Vận chuyển an toàn, theo dõi hành trình đơn hàng theo thời gian thực",
                    "Safe shipping with real-time order tracking from dispatch to doorstep",
                  )}
                </span>
              </div>
            </div>

            <div className="auth-feature-item">
              <div className="auth-feature-text">
                <strong>
                  {tx("Đặc quyền thành viên", "Member Perks")}
                </strong>
                <span>
                  {tx(
                    "Tích lũy xu thưởng và nhận voucher giảm giá độc quyền mỗi tháng",
                    "Collect reward coins and enjoy exclusive monthly discount vouchers",
                  )}
                </span>
              </div>
            </div>
          </div>

          <div className="auth-banner-footer">
            <span>
              {tx(
                "Bảo mật đa tầng 256-bit · Bảo vệ quyền lợi người mua hàng 100%",
                "Multi-layer 256-bit security · 100% buyer protection",
              )}
            </span>
          </div>
        </div>

        {/* Right Side: Login Form */}
        <div className="auth-card">
          {/* Mobile brand header (shown only when banner is hidden on mobile) */}
          <div className="auth-card-mobile-brand">
            <Link href="/" title={tx("Về trang chủ HTK", "Back to HTK Home")}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt="HTK"
                className="auth-brand-logo-img"
                src="/images/htk-brand-logo.jpg"
              />
            </Link>
          </div>

          <div className="auth-card-header">
            <h1 className="auth-title">
              {tx("Đăng nhập tài khoản", "Sign in to your account")}
            </h1>
            <p className="auth-subtitle">
              {tx(
                "Nhập email và mật khẩu của bạn để truy cập HTK SHOP",
                "Enter your email and password to access HTK SHOP",
              )}
            </p>
          </div>

          {/* Feedback messages */}
          {errorMessage && (
            <div className="auth-alert auth-alert-error" style={{ marginBottom: "18px" }}>
              <div>{errorMessage}</div>
            </div>
          )}

          {successMessage && (
            <div className="auth-alert auth-alert-success" style={{ marginBottom: "18px" }}>
              <div>{successMessage}</div>
            </div>
          )}

          <form className="auth-form" onSubmit={handleLogin}>
            <div className="auth-field">
              <label className="auth-label" htmlFor="login-email">
                {tx("Địa chỉ Email", "Email address")}
              </label>
              <div className="auth-input-wrap">
                <input
                  autoComplete="email"
                  className="auth-input"
                  id="login-email"
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={tx("vidu@domain.com", "you@domain.com")}
                  required
                  type="email"
                  value={email}
                />
              </div>
            </div>

            <div className="auth-field">
              <div className="auth-label">
                <label htmlFor="login-password">{tx("Mật khẩu", "Password")}</label>
                <button
                  onClick={() => {
                    setShowForgotModal(true);
                    setForgotEmail(email);
                  }}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--brand)",
                    fontSize: "0.82rem",
                    fontWeight: 600,
                    cursor: "pointer",
                    textDecoration: "underline",
                    padding: 0,
                  }}
                  type="button"
                >
                  {tx("Quên mật khẩu?", "Forgot password?")}
                </button>
              </div>
              <div className="auth-input-wrap">
                <input
                  autoComplete="current-password"
                  className="auth-input"
                  id="login-password"
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={tx(
                    "Nhập mật khẩu của bạn",
                    "Enter your password",
                  )}
                  required
                  type={showPassword ? "text" : "password"}
                  value={password}
                />
                <button
                  className="auth-input-action"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  type="button"
                >
                  {showPassword ? tx("Ẩn", "Hide") : tx("Hiện", "Show")}
                </button>
              </div>
            </div>

            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", margin: "4px 0" }}>
              <label style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.85rem", color: "var(--text)", cursor: "pointer" }}>
                <input
                  checked={rememberMe}
                  onChange={(e) => setRememberMe(e.target.checked)}
                  type="checkbox"
                />
                {tx("Ghi nhớ đăng nhập", "Remember me")}
              </label>
            </div>

            <button className="auth-btn-primary" disabled={loading} type="submit">
              {loading ? <span className="spinner" /> : tx("Đăng nhập ngay", "Sign in now")}
            </button>

            <div className="social-divider">
              <span>{tx("Hoặc tiếp tục với", "Or continue with")}</span>
            </div>

            <div style={{ display: "flex", justifyContent: "center", width: "100%" }}>
              <GoogleSignInButton
                onError={(err) => setErrorMessage(err)}
                text="continue_with"
              />
            </div>

            <div className="auth-switch">
              {tx("Bạn chưa có tài khoản?", "Don't have an account yet?")}{" "}
              <Link href="/register">
                {tx("Đăng ký tài khoản mới", "Create a new account")}
              </Link>
            </div>
          </form>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotModal && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.6)",
            backdropFilter: "blur(4px)",
            display: "grid",
            placeItems: "center",
            padding: "16px",
            zIndex: 1000,
          }}
        >
          <div
            style={{
              background: "var(--surface)",
              border: "1px solid var(--border)",
              borderRadius: "16px",
              maxWidth: "460px",
              width: "100%",
              padding: "28px",
              boxShadow: "0 20px 40px rgba(0,0,0,0.15)",
              position: "relative",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
              <h3 style={{ margin: 0, fontSize: "1.2rem", fontWeight: 700, color: "var(--text)" }}>
                {tx("Khôi phục mật khẩu", "Reset password")}
              </h3>
              <button
                onClick={() => {
                  setShowForgotModal(false);
                  setForgotError(null);
                  setForgotSuccess(null);
                  setForgotStep(1);
                }}
                style={{
                  background: "none",
                  border: "none",
                  fontSize: "1.2rem",
                  cursor: "pointer",
                  color: "var(--muted)",
                }}
                type="button"
              >
                ✕
              </button>
            </div>

            {forgotError && (
              <div className="auth-alert auth-alert-error" style={{ marginBottom: "14px" }}>
                <div>{forgotError}</div>
              </div>
            )}

            {forgotSuccess && (
              <div className="auth-alert auth-alert-success" style={{ marginBottom: "14px" }}>
                <div>{forgotSuccess}</div>
              </div>
            )}

            {forgotStep === 1 ? (
              <form onSubmit={handleForgotSendOtp}>
                <p style={{ fontSize: "0.88rem", color: "var(--muted)", marginBottom: "16px" }}>
                  {tx(
                    "Nhập email đăng ký của bạn. Chúng tôi sẽ gửi mã OTP xác nhận để đặt lại mật khẩu.",
                    "Enter your registered email. We will send an OTP verification code to reset your password.",
                  )}
                </p>
                <div className="auth-field" style={{ marginBottom: "18px" }}>
                  <label className="auth-label" htmlFor="forgot-email">Email</label>
                  <div className="auth-input-wrap">
                    <input
                      className="auth-input"
                      id="forgot-email"
                      onChange={(e) => setForgotEmail(e.target.value)}
                      placeholder={tx("vidu@domain.com", "you@domain.com")}
                      required
                      type="email"
                      value={forgotEmail}
                    />
                  </div>
                </div>
                <button className="auth-btn-primary" disabled={forgotLoading} type="submit">
                  {forgotLoading
                    ? <span className="spinner" />
                    : tx("Gửi mã OTP khôi phục", "Send recovery OTP")}
                </button>
              </form>
            ) : (
              <form onSubmit={handleForgotVerify}>
                <p style={{ fontSize: "0.88rem", color: "var(--muted)", marginBottom: "16px" }}>
                  {tx("Mã OTP đã gửi tới", "OTP code sent to")}{" "}
                  <strong>{forgotEmail}</strong>.{" "}
                  {tx("Nhập mã 6 chữ số:", "Enter the 6-digit code:")}
                </p>
                <div className="auth-field" style={{ marginBottom: "18px" }}>
                  <label className="auth-label" htmlFor="forgot-otp">
                    {tx("Mã xác thực OTP", "OTP verification code")}
                  </label>
                  <div className="auth-input-wrap">
                    <input
                      className="auth-input"
                      id="forgot-otp"
                      maxLength={6}
                      onChange={(e) => setForgotOtp(e.target.value)}
                      placeholder="123456"
                      required
                      type="text"
                      value={forgotOtp}
                    />
                  </div>
                </div>
                <button className="auth-btn-primary" disabled={forgotLoading} type="submit">
                  {forgotLoading
                    ? <span className="spinner" />
                    : tx("Xác nhận mã OTP", "Verify OTP code")}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
