"use client";

import React, { useState, useEffect, useRef, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  sendRegisterOtp,
  verifyRegisterOtp,
  completeRegister,
} from "@/features/user/auth-client";
import { GoogleSignInButton } from "@/components/google-sign-in-button";
import { useI18n } from "@/lib/i18n/client";
import "@/styles/auth.css";

type Step = 1 | 2 | 3 | 4;

export default function RegisterPage() {
  const { tx } = useI18n();
  const router = useRouter();
  const [step, setStep] = useState<Step>(1);

  // Form states
  const [email, setEmail] = useState("");
  const [otpValues, setOtpValues] = useState<string[]>(["", "", "", "", "", ""]);
  const [verificationToken, setVerificationToken] = useState("");
  const [fullName, setFullName] = useState("");
  const [gender, setGender] = useState<"MALE" | "FEMALE" | "OTHER">("MALE");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [birthDay, setBirthDay] = useState("");
  const [birthMonth, setBirthMonth] = useState("");
  const [birthYear, setBirthYear] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [agreeTerms, setAgreeTerms] = useState(true);

  // Status & error states
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [step3Submitted, setStep3Submitted] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    fullName?: string;
    password?: string;
    confirmPassword?: string;
    agreeTerms?: string;
  }>({});

  // OTP Countdown timer
  const [countdown, setCountdown] = useState(60);
  const [canResend, setCanResend] = useState(false);

  const otpInputRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (step === 2 && countdown > 0) {
      timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            setCanResend(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [step, countdown]);

  // Focus first OTP input on transition to step 2
  useEffect(() => {
    if (step === 2) {
      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 100);
    }
  }, [step]);

  // Password strength calculations
  const hasMinLength = password.length >= 8;
  const hasUpperCase = /[A-Z]/.test(password);
  const hasSpecialChar = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(password);
  const hasNumber = /[0-9]/.test(password);

  const strengthScore = [hasMinLength, hasUpperCase, hasSpecialChar, hasNumber].filter(
    Boolean,
  ).length;

  const passwordsMatch = password.length > 0 && password === confirmPassword;

  // --------------------------------------------------------------------------
  // Date of birth calculation helpers (Day / Month / Year dropdowns)
  // --------------------------------------------------------------------------
  const maxDaysInMonth = useMemo(() => {
    const m = parseInt(birthMonth, 10);
    const y = parseInt(birthYear, 10);
    if (!m) return 31;
    if ([4, 6, 9, 11].includes(m)) return 30;
    if (m === 2) {
      if (y && ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0)) return 29;
      return 28;
    }
    return 31;
  }, [birthMonth, birthYear]);

  const birthYears = useMemo(() => {
    const currentYear = new Date().getFullYear();
    const list: number[] = [];
    for (let y = currentYear; y >= 1920; y--) {
      list.push(y);
    }
    return list;
  }, []);

  const updateDateOfBirth = (d: string, m: string, y: string) => {
    if (d && m && y) {
      const formatted = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
      setDateOfBirth(formatted);
    } else {
      setDateOfBirth("");
    }
  };

  const handleDayChange = (val: string) => {
    setBirthDay(val);
    updateDateOfBirth(val, birthMonth, birthYear);
  };

  const handleMonthChange = (val: string) => {
    setBirthMonth(val);
    let adjustedDay = birthDay;
    if (birthDay) {
      const m = parseInt(val, 10);
      const y = parseInt(birthYear, 10);
      let maxD = 31;
      if ([4, 6, 9, 11].includes(m)) maxD = 30;
      else if (m === 2) {
        maxD = y && ((y % 4 === 0 && y % 100 !== 0) || y % 400 === 0) ? 29 : 28;
      }
      if (parseInt(birthDay, 10) > maxD) {
        adjustedDay = String(maxD);
        setBirthDay(adjustedDay);
      }
    }
    updateDateOfBirth(adjustedDay, val, birthYear);
  };

  const handleYearChange = (val: string) => {
    setBirthYear(val);
    let adjustedDay = birthDay;
    if (birthDay && birthMonth === "2") {
      const y = parseInt(val, 10);
      const isLeap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
      const maxD = isLeap ? 29 : 28;
      if (parseInt(birthDay, 10) > maxD) {
        adjustedDay = String(maxD);
        setBirthDay(adjustedDay);
      }
    }
    updateDateOfBirth(adjustedDay, birthMonth, val);
  };

  // --------------------------------------------------------------------------
  // STEP 1: Enter email -> Send OTP
  // --------------------------------------------------------------------------
  const isEmailConflict = Boolean(
    errorMessage &&
    (errorMessage.toLowerCase().includes("đã được sử dụng") ||
      errorMessage.toLowerCase().includes("tồn tại") ||
      errorMessage.toLowerCase().includes("already in use") ||
      errorMessage.toLowerCase().includes("already exists") ||
      errorMessage.toLowerCase().includes("email_in_use")),
  );

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setInfoMessage(null);

    const emailTrimmed = email.trim();
    if (!emailTrimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrimmed)) {
      setErrorMessage(
        tx(
          "Vui lòng nhập địa chỉ email hợp lệ (vd: ten@gmail.com).",
          "Please enter a valid email address (e.g. name@gmail.com).",
        ),
      );
      return;
    }

    setLoading(true);
    try {
      const res = await sendRegisterOtp(emailTrimmed);
      setInfoMessage(res.message);
      setCountdown(60);
      setCanResend(false);
      setStep(2);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : tx(
              "Gửi mã OTP thất bại. Vui lòng thử lại.",
              "Failed to send OTP. Please try again.",
            );
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  // --------------------------------------------------------------------------
  // STEP 2: Fill OTP -> Auto-Verify OTP & Move to Step 3
  // --------------------------------------------------------------------------
  const triggerVerifyOtp = async (otp: string) => {
    if (otp.length < 6 || loading) return;
    setErrorMessage(null);
    setLoading(true);
    try {
      const res = await verifyRegisterOtp(email.trim(), otp);
      setVerificationToken(res.verificationToken);
      setStep(3);
      setInfoMessage(
        tx(
          "Xác thực OTP thành công! Vui lòng hoàn tất thông tin cá nhân bên dưới.",
          "OTP verified! Please complete your personal info below.",
        ),
      );
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : tx(
              "Mã OTP không chính xác hoặc đã hết hạn.",
              "Invalid or expired OTP code.",
            );
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pastedData = e.clipboardData.getData("text");
    const digits = pastedData.replace(/\D/g, "").slice(0, 6);
    if (!digits) return;

    const nextOtp = [...otpValues];
    const digitArray = digits.split("");
    digitArray.forEach((d, idx) => {
      nextOtp[idx] = d;
    });
    setOtpValues(nextOtp);

    // Focus vào ô sau ký tự cuối cùng vừa paste, hoặc ô thứ 6
    const focusIndex = Math.min(digitArray.length, 5);
    otpInputRefs.current[focusIndex]?.focus();

    // Nếu paste đủ 6 số, tự động trigger xác thực ngay lập tức!
    if (digitArray.length === 6) {
      triggerVerifyOtp(digits);
    }
  };

  const handleOtpChange = (index: number, val: string) => {
    const clean = val.replace(/\D/g, "");
    if (!clean) {
      const nextOtp = [...otpValues];
      nextOtp[index] = "";
      setOtpValues(nextOtp);
      return;
    }

    // Handle paste or multi-char autofill
    if (clean.length > 1) {
      const nextOtp = [...otpValues];
      const digits = clean.slice(0, 6).split("");
      digits.forEach((ch, idx) => {
        if (idx < 6) {
          nextOtp[idx] = ch;
        }
      });
      setOtpValues(nextOtp);
      const nextFocus = Math.min(digits.length, 5);
      otpInputRefs.current[nextFocus]?.focus();

      if (digits.length === 6) {
        triggerVerifyOtp(digits.join(""));
      }
      return;
    }

    const nextOtp = [...otpValues];
    nextOtp[index] = clean;
    setOtpValues(nextOtp);

    // Auto-advance con trỏ sang ô tiếp theo
    if (index < 5 && clean.length > 0) {
      otpInputRefs.current[index + 1]?.focus();
    }

    // Tự động next/xác thực ngay khi điền đủ cả 6 chữ số
    if (nextOtp.every((d) => d.length === 1)) {
      triggerVerifyOtp(nextOtp.join(""));
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      if (!otpValues[index] && index > 0) {
        otpInputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === "ArrowLeft" && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    } else if (e.key === "ArrowRight" && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const otp = otpValues.join("");

    if (otpValues.every((d) => d.length === 1)) {
      await triggerVerifyOtp(otp);
    } else {
      setErrorMessage(
        tx(
          "Vui lòng nhập đủ 6 chữ số mã OTP.",
          "Please enter the complete 6-digit OTP.",
        ),
      );
    }
  };

  const handleResendOtp = async () => {
    if (!canResend || loading) return;
    setLoading(true);
    setErrorMessage(null);
    try {
      const res = await sendRegisterOtp(email.trim());
      setInfoMessage(res.message);
      setCountdown(60);
      setCanResend(false);
      setOtpValues(["", "", "", "", "", ""]);
      otpInputRefs.current[0]?.focus();
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : tx(
              "Không thể gửi lại OTP. Thử lại sau.",
              "Could not resend OTP. Please try again later.",
            );
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  // --------------------------------------------------------------------------
  // STEP 3: Fill other information (Password, Name, Gender, DoB) -> Complete
  // --------------------------------------------------------------------------
  const buildPasswordError = (pw: string): string | undefined => {
    if (!pw) {
      return tx("Vui lòng nhập mật khẩu mới.", "Please enter a new password.");
    }
    if (new TextEncoder().encode(pw).length > 72) {
      return tx(
        "Mật khẩu không được vượt quá 72 ký tự.",
        "Password must not exceed 72 characters.",
      );
    }
    const missing: string[] = [];
    if (pw.length < 8) {
      missing.push(tx("ít nhất 8 ký tự", "at least 8 characters"));
    }
    if (!/[A-Z]/.test(pw)) {
      missing.push(tx("1 chữ in hoa (A-Z)", "1 uppercase letter (A-Z)"));
    }
    if (!/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/.test(pw)) {
      missing.push(
        tx("1 ký tự đặc biệt (vd: @, #, $, !)", "1 special character (e.g. @, #, $, !)"),
      );
    }
    if (missing.length > 0) {
      return tx(
        `Mật khẩu còn thiếu: ${missing.join(", ")}.`,
        `Password is missing: ${missing.join(", ")}.`,
      );
    }
    return undefined;
  };

  const handleCompleteRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setStep3Submitted(true);
    setErrorMessage(null);

    const nextErrors: {
      fullName?: string;
      password?: string;
      confirmPassword?: string;
      agreeTerms?: string;
    } = {};

    if (!fullName.trim()) {
      nextErrors.fullName = tx(
        "Vui lòng nhập họ và tên.",
        "Please enter your full name.",
      );
    }

    const passwordErr = buildPasswordError(password);
    if (passwordErr) {
      nextErrors.password = passwordErr;
    }

    if (!confirmPassword) {
      nextErrors.confirmPassword = tx(
        "Vui lòng nhập lại mật khẩu để xác nhận.",
        "Please re-enter your password to confirm.",
      );
    } else if (password !== confirmPassword) {
      nextErrors.confirmPassword = tx(
        "Mật khẩu xác nhận không khớp với mật khẩu mới.",
        "Confirm password does not match the new password.",
      );
    }

    if (!agreeTerms) {
      nextErrors.agreeTerms = tx(
        "Vui lòng đồng ý với Điều khoản dịch vụ để tiếp tục.",
        "Please agree to the Terms of Service to continue.",
      );
    }

    setFieldErrors(nextErrors);

    const firstError =
      nextErrors.fullName ||
      nextErrors.password ||
      nextErrors.confirmPassword ||
      nextErrors.agreeTerms;

    if (firstError) {
      setErrorMessage(firstError);
      const firstFieldId = nextErrors.fullName
        ? "reg-fullname"
        : nextErrors.password
          ? "reg-password"
          : nextErrors.confirmPassword
            ? "reg-confirm-password"
            : null;
      if (firstFieldId) {
        document.getElementById(firstFieldId)?.focus();
      }
      return;
    }

    setLoading(true);
    try {
      await completeRegister({
        email: email.trim(),
        verificationToken,
        password,
        confirmPassword,
        fullName: fullName.trim() || undefined,
        gender,
        dateOfBirth: dateOfBirth || undefined,
      });
      setStep(4);
      setTimeout(() => {
        router.push("/");
        router.refresh();
      }, 1200);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : tx(
              "Đăng ký không thành công. Thử lại.",
              "Registration failed. Please try again.",
            );
      setErrorMessage(msg);
    } finally {
      setLoading(false);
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
              {tx("Gia nhập cùng HTK SHOP!", "Join HTK SHOP today!")}
            </h2>
            <p className="auth-banner-desc">
              {tx(
                "Tạo tài khoản chỉ với 3 bước đơn giản để nhận ngay voucher giảm giá độc quyền, freeship đơn đầu tiên và quản lý đơn hàng thông minh.",
                "Create your account in 3 simple steps for exclusive welcome vouchers, free shipping on your first order, and smart order tracking.",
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
                <strong>{tx("Đặc quyền thành viên", "Member Perks")}</strong>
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

        {/* Right Side: Form Container */}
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
              {step === 1 && tx("Đăng ký tài khoản", "Create an account")}
              {step === 2 && tx("Xác thực mã OTP", "Verify OTP code")}
              {step === 3 && tx("Hoàn tất thông tin", "Complete your profile")}
              {step === 4 && tx("Đăng ký thành công!", "Registration complete!")}
            </h1>
            <p className="auth-subtitle">
              {step === 1 &&
                tx(
                  "Bước 1: Nhập email để nhận mã xác thực OTP gửi về hộp thư",
                  "Step 1: Enter your email to receive an OTP verification code",
                )}
              {step === 2 &&
                tx(
                  "Bước 2: Nhập mã 6 số vừa được gửi đến email của bạn",
                  "Step 2: Enter the 6-digit code sent to your email",
                )}
              {step === 3 &&
                tx(
                  "Bước 3: Thiết lập mật khẩu và thông tin cá nhân",
                  "Step 3: Set your password and personal information",
                )}
              {step === 4 &&
                tx(
                  "Tài khoản HTK SHOP của bạn đã sẵn sàng sử dụng",
                  "Your HTK SHOP account is ready to use",
                )}
            </p>
          </div>

          {/* 3-Step Progress Indicator */}
          {step <= 3 && (
            <div className="step-indicator">
              <div className={`step-item ${step === 1 ? "active" : step > 1 ? "completed" : ""}`}>
                <div className="step-circle">{step > 1 ? "✓" : "1"}</div>
                <span className="step-label">
                  {tx("1. Nhập Email", "1. Email")}
                </span>
              </div>
              <div className={`step-item ${step === 2 ? "active" : step > 2 ? "completed" : ""}`}>
                <div className="step-circle">{step > 2 ? "✓" : "2"}</div>
                <span className="step-label">{tx("2. Nhập OTP", "2. OTP")}</span>
              </div>
              <div className={`step-item ${step === 3 ? "active" : ""}`}>
                <div className="step-circle">3</div>
                <span className="step-label">
                  {tx("3. Nhập thông tin", "3. Profile")}
                </span>
              </div>
            </div>
          )}

          {/* Alert / Notification banners */}
          {errorMessage && (
            <div className="auth-alert auth-alert-error" style={{ marginBottom: "16px" }}>
              <div>
                <p style={{ margin: 0, fontWeight: 500 }}>{errorMessage}</p>
                {isEmailConflict && (
                  <div style={{ marginTop: "8px" }}>
                    <Link
                      href={`/login?email=${encodeURIComponent(email)}`}
                      style={{
                        color: "var(--brand)",
                        fontWeight: 600,
                        textDecoration: "underline",
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                      }}
                    >
                      👉 {tx("Đăng nhập ngay với email này", "Sign in with this email")}
                    </Link>
                  </div>
                )}
              </div>
            </div>
          )}

          {infoMessage && !errorMessage && (
            <div className="auth-alert auth-alert-info" style={{ marginBottom: "16px" }}>
              <div>{infoMessage}</div>
            </div>
          )}

          {/* ================================================================= */}
          {/* STEP 1: ONLY EMAIL                                                */}
          {/* ================================================================= */}
          {step === 1 && (
            <form className="auth-form" noValidate onSubmit={handleSendOtp}>
              <div className="auth-field">
                <label className="auth-label" htmlFor="reg-email">
                  {tx("Địa chỉ Email", "Email address")}
                </label>
                <div className="auth-input-wrap">
                  <input
                    autoComplete="email"
                    className={`auth-input ${isEmailConflict ? "auth-input-error" : ""}`}
                    id="reg-email"
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder={tx("vidu@domain.com", "you@domain.com")}
                    required
                    style={
                      isEmailConflict
                        ? {
                          borderColor: "var(--error)",
                          boxShadow: "0 0 0 3px rgba(185, 28, 28, 0.15)",
                        }
                        : undefined
                    }
                    type="email"
                    value={email}
                  />
                </div>
                {isEmailConflict ? (
                  <div style={{ marginTop: "6px", display: "flex", alignItems: "center", gap: "6px", fontSize: "0.85rem" }}>
                    <span style={{ color: "var(--error)", fontWeight: 500 }}>
                      ⚠️{" "}
                      {tx(
                        "Email này đã được đăng ký.",
                        "This email is already registered.",
                      )}
                    </span>
                    <Link
                      href={`/login?email=${encodeURIComponent(email)}`}
                      style={{
                        color: "var(--brand)",
                        fontWeight: 600,
                        textDecoration: "underline",
                      }}
                    >
                      {tx("Đăng nhập ngay →", "Sign in now →")}
                    </Link>
                  </div>
                ) : (
                  <small style={{ color: "var(--muted)", fontSize: "0.8rem", marginTop: "4px" }}>
                    {tx(
                      "Chúng tôi sẽ gửi một mã OTP gồm 6 chữ số đến email này để xác thực.",
                      "We will send a 6-digit OTP code to this email for verification.",
                    )}
                  </small>
                )}
              </div>

              <button className="auth-btn-primary" disabled={loading} type="submit">
                {loading
                  ? <span className="spinner" />
                  : tx("Tiếp tục & Gửi mã OTP →", "Continue & Send OTP →")}
              </button>

              <div className="social-divider">
                <span>{tx("Hoặc đăng ký nhanh với", "Or sign up quickly with")}</span>
              </div>

              <div style={{ display: "flex", justifyContent: "center", width: "100%" }}>
                <GoogleSignInButton
                  onError={(err) => setErrorMessage(err)}
                  text="signup_with"
                />
              </div>

              <div className="auth-switch">
                {tx("Đã có tài khoản?", "Already have an account?")}{" "}
                <Link href="/login">{tx("Đăng nhập ngay", "Sign in now")}</Link>
              </div>
            </form>
          )}

          {/* ================================================================= */}
          {/* STEP 2: ONLY OTP VERIFICATION                                     */}
          {/* ================================================================= */}
          {step === 2 && (
            <form className="auth-form" onSubmit={handleVerifyOtp}>
              <div style={{ textAlign: "center", marginBottom: "8px" }}>
                <p style={{ fontSize: "0.92rem", color: "var(--muted)", margin: "0 0 6px" }}>
                  {tx(
                    "Mã OTP 6 số đã được gửi tới hòm thư:",
                    "A 6-digit OTP code was sent to:",
                  )}
                </p>
                <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                  <strong style={{ color: "var(--text)", fontSize: "1rem" }}>{email}</strong>
                  <button
                    onClick={() => {
                      setStep(1);
                      setErrorMessage(null);
                    }}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--brand)",
                      fontSize: "0.82rem",
                      cursor: "pointer",
                      textDecoration: "underline",
                      padding: 0,
                    }}
                    type="button"
                  >
                    {tx("(Đổi email)", "(Change email)")}
                  </button>
                </div>
              </div>

              <div className="otp-grid">
                {otpValues.map((val, idx) => (
                  <input
                    aria-label={tx(
                      `Ký tự OTP thứ ${idx + 1}`,
                      `OTP digit ${idx + 1}`,
                    )}
                    className="otp-box"
                    disabled={loading}
                    inputMode="numeric"
                    key={idx}
                    maxLength={6}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    onPaste={handleOtpPaste}
                    ref={(el) => {
                      otpInputRefs.current[idx] = el;
                    }}
                    type="text"
                    value={val}
                  />
                ))}
              </div>

              <div style={{ textAlign: "center", fontSize: "0.85rem", color: "var(--muted)" }}>
                {canResend ? (
                  <button
                    disabled={loading}
                    onClick={handleResendOtp}
                    style={{
                      background: "none",
                      border: "none",
                      color: "var(--brand)",
                      fontWeight: 700,
                      cursor: "pointer",
                      textDecoration: "underline",
                    }}
                    type="button"
                  >
                    {tx("Gửi lại mã OTP", "Resend OTP code")}
                  </button>
                ) : (
                  <span>
                    {tx("Gửi lại mã sau", "Resend code in")}{" "}
                    <strong>{countdown}s</strong>
                  </span>
                )}
              </div>

              <button className="auth-btn-primary" disabled={loading} type="submit">
                {loading
                  ? <span className="spinner" />
                  : tx("Xác thực mã OTP →", "Verify OTP code →")}
              </button>

              <div className="auth-switch">
                <button
                  onClick={() => setStep(1)}
                  style={{
                    background: "none",
                    border: "none",
                    color: "var(--muted)",
                    cursor: "pointer",
                    fontSize: "0.85rem",
                  }}
                  type="button"
                >
                  {tx("← Quay lại bước trước", "← Back to previous step")}
                </button>
              </div>
            </form>
          )}

          {/* ================================================================= */}
          {/* STEP 3: FILL OTHER INFORMATIONS (NAME, GENDER, DOB, PASSWORD...) */}
          {/* ================================================================= */}
          {step === 3 && (
            <form className="auth-form" noValidate onSubmit={handleCompleteRegister}>
              <div
                style={{
                  background: "var(--brand-soft)",
                  borderRadius: "10px",
                  padding: "10px 14px",
                  fontSize: "0.86rem",
                  color: "var(--brand-hover)",
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  marginBottom: "4px",
                }}
              >
                <span>✓</span>
                <span>
                  {tx("Đã xác thực email", "Successfully verified email")}{" "}
                  <strong>{email}</strong>
                  {tx(" thành công!", "!")}
                </span>
              </div>

              {/* Full Name */}
              <div className="auth-field">
                <label className="auth-label" htmlFor="reg-fullname">
                  {tx("Họ và tên", "Full name")}
                </label>
                <div className="auth-input-wrap">
                  <input
                    autoComplete="name"
                    className={`auth-input ${fieldErrors.fullName ? "auth-input-error" : ""}`}
                    id="reg-fullname"
                    onChange={(e) => {
                      const val = e.target.value;
                      setFullName(val);
                      if (fieldErrors.fullName && val.trim()) {
                        setFieldErrors((prev) => ({ ...prev, fullName: undefined }));
                      }
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder={tx("Nguyễn Văn A", "Nguyen Van A")}
                    style={
                      fieldErrors.fullName
                        ? {
                            borderColor: "var(--error)",
                            boxShadow: "0 0 0 3px rgba(185, 28, 28, 0.15)",
                          }
                        : undefined
                    }
                    type="text"
                    value={fullName}
                  />
                </div>
                {fieldErrors.fullName && (
                  <small style={{ color: "var(--error)", fontSize: "0.82rem", marginTop: "4px", display: "block", fontWeight: 500 }}>
                    ⚠️ {fieldErrors.fullName}
                  </small>
                )}
              </div>

              {/* Giới tính */}
              <div className="auth-field">
                <label className="auth-label">{tx("Giới tính", "Gender")}</label>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: "10px" }}>
                  {(["MALE", "FEMALE", "OTHER"] as const).map((g) => (
                    <button
                      key={g}
                      onClick={() => setGender(g)}
                      style={{
                        minHeight: "44px",
                        borderRadius: "10px",
                        border: gender === g ? "2px solid var(--brand)" : "1px solid var(--border)",
                        background: gender === g ? "rgba(15, 118, 110, 0.08)" : "var(--surface)",
                        color: gender === g ? "var(--brand)" : "var(--text)",
                        fontWeight: gender === g ? 700 : 500,
                        cursor: "pointer",
                        fontSize: "0.92rem",
                        transition: "all 0.15s ease",
                      }}
                      type="button"
                    >
                      {g === "MALE"
                        ? tx("Nam", "Male")
                        : g === "FEMALE"
                          ? tx("Nữ", "Female")
                          : tx("Khác", "Other")}
                    </button>
                  ))}
                </div>
              </div>

              {/* Ngày sinh (3 Dropdown Ngày / Tháng / Năm thân thiện, dễ tương tác) */}
              <div className="auth-field">
                <label className="auth-label" htmlFor="reg-dob-day">
                  {tx("Ngày sinh", "Date of birth")}{" "}
                  <small style={{ fontWeight: 400, color: "var(--muted)" }}>
                    {tx("(tùy chọn)", "(optional)")}
                  </small>
                </label>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1.2fr 1.3fr", gap: "10px" }}>
                  <select
                    className="auth-input"
                    id="reg-dob-day"
                    onChange={(e) => handleDayChange(e.target.value)}
                    style={{ cursor: "pointer", paddingRight: "8px" }}
                    value={birthDay}
                  >
                    <option value="">{tx("Ngày", "Day")}</option>
                    {Array.from({ length: maxDaysInMonth }, (_, i) => i + 1).map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label={tx("Tháng sinh", "Birth month")}
                    className="auth-input"
                    id="reg-dob-month"
                    onChange={(e) => handleMonthChange(e.target.value)}
                    style={{ cursor: "pointer", paddingRight: "8px" }}
                    value={birthMonth}
                  >
                    <option value="">{tx("Tháng", "Month")}</option>
                    {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                      <option key={m} value={m}>
                        {tx(`Tháng ${m}`, `Month ${m}`)}
                      </option>
                    ))}
                  </select>

                  <select
                    aria-label={tx("Năm sinh", "Birth year")}
                    className="auth-input"
                    id="reg-dob-year"
                    onChange={(e) => handleYearChange(e.target.value)}
                    style={{ cursor: "pointer", paddingRight: "8px" }}
                    value={birthYear}
                  >
                    <option value="">{tx("Năm", "Year")}</option>
                    {birthYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Password */}
              <div className="auth-field">
                <label className="auth-label" htmlFor="reg-password">
                  {tx("Mật khẩu mới", "New password")}
                </label>
                <div className="auth-input-wrap">
                  <input
                    autoComplete="new-password"
                    className={`auth-input ${fieldErrors.password ? "auth-input-error" : ""}`}
                    id="reg-password"
                    onChange={(e) => {
                      const val = e.target.value;
                      setPassword(val);
                      if (step3Submitted) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          password: buildPasswordError(val),
                          confirmPassword:
                            confirmPassword && val !== confirmPassword
                              ? tx(
                                  "Mật khẩu xác nhận không khớp với mật khẩu mới.",
                                  "Confirm password does not match the new password.",
                                )
                              : undefined,
                        }));
                      }
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder={tx(
                      "Tối thiểu 8 ký tự, có chữ hoa & ký tự đặc biệt",
                      "At least 8 chars, uppercase & special character",
                    )}
                    style={
                      fieldErrors.password
                        ? {
                            borderColor: "var(--error)",
                            boxShadow: "0 0 0 3px rgba(185, 28, 28, 0.15)",
                          }
                        : undefined
                    }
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

                {fieldErrors.password && (
                  <small style={{ color: "var(--error)", fontSize: "0.82rem", marginTop: "4px", display: "block", fontWeight: 500 }}>
                    ⚠️ {fieldErrors.password}
                  </small>
                )}

                {/* Password strength visualizer */}
                {(password.length > 0 || step3Submitted) && (
                  <div className="password-strength-wrap">
                    <div className="password-strength-bars">
                      <div className={`strength-bar ${strengthScore >= 1 ? "weak" : ""}`} />
                      <div className={`strength-bar ${strengthScore >= 2 ? "medium" : ""}`} />
                      <div className={`strength-bar ${strengthScore >= 3 ? "good" : ""}`} />
                      <div className={`strength-bar ${strengthScore >= 4 ? "strong" : ""}`} />
                    </div>

                    <div className="strength-checklist">
                      <span
                        className={`strength-check-item ${hasMinLength ? "valid" : ""}`}
                        style={!hasMinLength && step3Submitted ? { color: "var(--error)", fontWeight: 600 } : undefined}
                      >
                        {hasMinLength ? "✓" : step3Submitted ? "✕" : "○"}{" "}
                        {tx("Tối thiểu 8 ký tự", "At least 8 characters")}
                      </span>
                      <span
                        className={`strength-check-item ${hasUpperCase ? "valid" : ""}`}
                        style={!hasUpperCase && step3Submitted ? { color: "var(--error)", fontWeight: 600 } : undefined}
                      >
                        {hasUpperCase ? "✓" : step3Submitted ? "✕" : "○"}{" "}
                        {tx("Có chữ in hoa (A-Z)", "Contains uppercase letter (A-Z)")}
                      </span>
                      <span
                        className={`strength-check-item ${hasSpecialChar ? "valid" : ""}`}
                        style={!hasSpecialChar && step3Submitted ? { color: "var(--error)", fontWeight: 600 } : undefined}
                      >
                        {hasSpecialChar ? "✓" : step3Submitted ? "✕" : "○"}{" "}
                        {tx("Có ký tự đặc biệt (@, #, $, !...)", "Contains special character (@, #, $, !...)")}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Confirm Password */}
              <div className="auth-field">
                <label className="auth-label" htmlFor="reg-confirm-password">
                  {tx("Xác nhận lại mật khẩu", "Confirm password")}
                </label>
                <div className="auth-input-wrap">
                  <input
                    autoComplete="new-password"
                    className={`auth-input ${fieldErrors.confirmPassword ? "auth-input-error" : ""}`}
                    id="reg-confirm-password"
                    onChange={(e) => {
                      const val = e.target.value;
                      setConfirmPassword(val);
                      if (step3Submitted) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          confirmPassword: !val
                            ? tx(
                                "Vui lòng nhập lại mật khẩu để xác nhận.",
                                "Please re-enter your password to confirm.",
                              )
                            : val !== password
                              ? tx(
                                  "Mật khẩu xác nhận không khớp với mật khẩu mới.",
                                  "Confirm password does not match the new password.",
                                )
                              : undefined,
                        }));
                      }
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder={tx(
                      "Nhập lại mật khẩu vừa tạo",
                      "Re-enter your new password",
                    )}
                    style={
                      fieldErrors.confirmPassword
                        ? {
                            borderColor: "var(--error)",
                            boxShadow: "0 0 0 3px rgba(185, 28, 28, 0.15)",
                          }
                        : undefined
                    }
                    type={showConfirmPassword ? "text" : "password"}
                    value={confirmPassword}
                  />
                  <button
                    className="auth-input-action"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    tabIndex={-1}
                    type="button"
                  >
                    {showConfirmPassword ? tx("Ẩn", "Hide") : tx("Hiện", "Show")}
                  </button>
                </div>
                {fieldErrors.confirmPassword ? (
                  <small style={{ color: "var(--error)", fontSize: "0.82rem", marginTop: "4px", display: "block", fontWeight: 500 }}>
                    ⚠️ {fieldErrors.confirmPassword}
                  </small>
                ) : (
                  confirmPassword.length > 0 && (
                    <small
                      style={{
                        color: passwordsMatch ? "var(--success)" : "var(--error)",
                        fontSize: "0.8rem",
                        marginTop: "2px",
                        display: "block",
                      }}
                    >
                      {passwordsMatch
                        ? tx("✓ Mật khẩu khớp hoàn toàn", "✓ Passwords match")
                        : tx("✕ Mật khẩu chưa trùng khớp", "✕ Passwords do not match")}
                    </small>
                  )
                )}
              </div>

              {/* Terms agreement */}
              <div>
                <label
                  style={{
                    display: "flex",
                    alignItems: "flex-start",
                    gap: "8px",
                    fontSize: "0.82rem",
                    color: fieldErrors.agreeTerms ? "var(--error)" : "var(--muted)",
                    cursor: "pointer",
                    marginTop: "4px",
                  }}
                >
                  <input
                    checked={agreeTerms}
                    onChange={(e) => {
                      const checked = e.target.checked;
                      setAgreeTerms(checked);
                      if (checked && fieldErrors.agreeTerms) {
                        setFieldErrors((prev) => ({ ...prev, agreeTerms: undefined }));
                      }
                      if (errorMessage) setErrorMessage(null);
                    }}
                    style={{ marginTop: "3px" }}
                    type="checkbox"
                  />
                  <span>
                    {tx("Tôi đồng ý với", "I agree to the")}{" "}
                    <Link
                      href="/policy?doc=terms-of-service"
                      rel="noreferrer"
                      style={{ color: "var(--brand)", textDecoration: "underline" }}
                      target="_blank"
                    >
                      {tx("Điều khoản dịch vụ", "Terms of Service")}
                    </Link>{" "}
                    {tx("và", "and")}{" "}
                    <Link
                      href="/policy?doc=privacy-policy"
                      rel="noreferrer"
                      style={{ color: "var(--brand)", textDecoration: "underline" }}
                      target="_blank"
                    >
                      {tx("Chính sách quyền riêng tư", "Privacy Policy")}
                    </Link>{" "}
                    {tx(
                      "của sàn thương mại điện tử.",
                      "of the e-commerce platform.",
                    )}
                  </span>
                </label>
                {fieldErrors.agreeTerms && (
                  <small style={{ color: "var(--error)", fontSize: "0.82rem", marginTop: "4px", display: "block", fontWeight: 500 }}>
                    ⚠️ {fieldErrors.agreeTerms}
                  </small>
                )}
              </div>

              <button
                className="auth-btn-primary"
                disabled={loading}
                type="submit"
              >
                {loading
                  ? <span className="spinner" />
                  : tx("Hoàn tất đăng ký tài khoản", "Complete registration")}
              </button>
            </form>
          )}

          {/* ================================================================= */}
          {/* STEP 4: SUCCESS CELEBRATION                                       */}
          {/* ================================================================= */}
          {step === 4 && (
            <div style={{ textAlign: "center", padding: "20px 0" }}>
              <div
                style={{
                  width: "72px",
                  height: "72px",
                  borderRadius: "50%",
                  background: "var(--brand-soft)",
                  color: "var(--brand)",
                  display: "grid",
                  placeItems: "center",
                  fontSize: "2.4rem",
                  margin: "0 auto 16px",
                  boxShadow: "0 0 0 10px rgba(15, 118, 110, 0.1)",
                }}
              >
                ✓
              </div>
              <h2
                style={{
                  fontSize: "1.45rem",
                  fontWeight: 800,
                  color: "var(--text)",
                  marginBottom: "8px",
                }}
              >
                {tx("Đăng ký thành công!", "Registration complete!")}
              </h2>
              <p style={{ color: "var(--muted)", fontSize: "0.95rem", marginBottom: "24px" }}>
                {tx(
                  "Chào mừng bạn đến với HTK SHOP! Đang chuyển hướng về trang chủ...",
                  "Welcome to HTK SHOP! Redirecting to homepage...",
                )}
              </p>
              <div
                className="spinner"
                style={{
                  borderColor: "var(--brand)",
                  borderTopColor: "transparent",
                  margin: "0 auto",
                }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
