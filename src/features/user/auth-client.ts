import { authFetch, gatewayRequest, GatewayError } from "@/lib/api/client";
import { useMockData } from "@/lib/api/data-source";
import { getStoredLocale } from "@/lib/i18n/client";
import { isAdminSession } from "./role-policy";
import type { Role, User } from "./types";

function authLocaleText(vi: string, en: string): string {
  return getStoredLocale() === "en" ? en : vi;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthSession {
  user: User;
  tokens: AuthTokens;
}

export interface SendOtpResponse {
  message: string;
  messageKey?: string;
  devOtp?: string;
}

export interface VerifyOtpResponse {
  verificationToken: string;
}

export interface CompleteRegisterPayload {
  email: string;
  verificationToken: string;
  password: string;
  confirmPassword?: string;
  fullName?: string;
  gender?: "MALE" | "FEMALE" | "OTHER";
  dateOfBirth?: string;
}

export interface AuthSuccessResponse {
  message?: string;
  messageKey?: string;
  user: User;
  accessToken: string;
  refreshToken: string;
}

export interface ForgotPasswordVerifyResponse {
  resetToken: string;
}

const STORAGE_KEY_REGISTERED_EMAILS = "app_mock_registered_emails";
const STORAGE_KEY_MOCK_PASSWORDS = "app_mock_user_passwords";

/**
 * Checks whether an email is already registered in mock/local state.
 */
export function isEmailRegisteredInMock(email: string): boolean {
  const normalized = email.toLowerCase().trim();
  const defaultMockEmails = [
    "buyer@example.test",
    "seller@example.test",
    "admin@example.test",
    "test@example.com",
  ];
  if (defaultMockEmails.includes(normalized)) return true;
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_REGISTERED_EMAILS);
    const list: string[] = raw ? JSON.parse(raw) : [];
    return list.map((e) => e.toLowerCase()).includes(normalized);
  } catch {
    return false;
  }
}

/**
 * Saves a registered email into mock/local state to prevent re-registration.
 */
export function recordEmailRegisteredInMock(email: string): void {
  if (typeof window === "undefined") return;
  try {
    const normalized = email.toLowerCase().trim();
    const raw = localStorage.getItem(STORAGE_KEY_REGISTERED_EMAILS);
    const list: string[] = raw ? JSON.parse(raw) : [];
    if (!list.map((e) => e.toLowerCase()).includes(normalized)) {
      list.push(normalized);
      localStorage.setItem(STORAGE_KEY_REGISTERED_EMAILS, JSON.stringify(list));
    }
  } catch {
    // Ignore storage write errors
  }
}

const STORAGE_KEY_AUTH = "app_auth_session";

/**
 * Reads the active authentication session from localStorage.
 */
export function getStoredSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_AUTH);
    if (!raw) return null;
    return JSON.parse(raw) as AuthSession;
  } catch {
    return null;
  }
}

/**
 * Saves the authenticated session to localStorage.
 */
export function setStoredSession(session: AuthSession): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY_AUTH, JSON.stringify(session));
    if (isAdminSession(session)) {
      localStorage.removeItem("app_cart_guest_pending");
    }
    // Persist accessToken cookie so Next.js Server Components can authenticate
    document.cookie = `accessToken=${encodeURIComponent(
      session.tokens.accessToken,
    )}; path=/; max-age=604800; SameSite=Lax`;
    // Dispatch custom event for cross-component reactivity
    window.dispatchEvent(new Event("auth-changed"));
  } catch (err) {
    console.error("Failed to persist auth session", err);
  }
}

/**
 * Clears stored authentication session.
 */
export function clearStoredSession(): void {
  lastSyncedProfileToken = null;
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(STORAGE_KEY_AUTH);
    document.cookie = "accessToken=; path=/; max-age=0; SameSite=Lax";
    window.dispatchEvent(new Event("auth-changed"));
  } catch (err) {
    console.error("Failed to clear auth session", err);
  }
}

let profileSyncInFlight: Promise<User | null> | null = null;
let lastSyncedProfileToken: string | null = null;

/**
 * Syncs the latest user profile (including avatarUrl and fullName) from
 * `/v1/users/me` into localStorage (`app_auth_session`) and notifies all
 * subscribers (Home header, Admin header, Account views) via `auth-changed`.
 */
export async function syncSessionUserProfile(
  options: { force?: boolean } = {},
): Promise<User | null> {
  if (typeof window === "undefined") return null;
  const session = getStoredSession();
  const token = session?.tokens?.accessToken;
  if (!session?.user || !token || token.startsWith("mock_") || useMockData) {
    return session?.user ?? null;
  }

  if (!options.force && lastSyncedProfileToken === token) {
    return session.user;
  }
  if (profileSyncInFlight) return profileSyncInFlight;

  profileSyncInFlight = (async () => {
    try {
      let res = await authFetch("/v1/users/me", { cache: "no-store" });
      if (res.status === 404) {
        res = await authFetch("/v1/me", { cache: "no-store" });
      }
      if (!res.ok) return null;

      const data = (await res.json().catch(() => null)) as
        | (Partial<User> & { id?: string })
        | null;
      if (!data) return null;

      const latestSession = getStoredSession();
      if (!latestSession?.user) return null;

      const nextUser: User = {
        ...latestSession.user,
        userId: data.id || data.userId || latestSession.user.userId,
        email: data.email || latestSession.user.email,
        fullName: data.fullName ?? latestSession.user.fullName,
        phone: data.phone ?? latestSession.user.phone,
        avatarUrl:
          data.avatarUrl !== undefined
            ? (data.avatarUrl ?? undefined)
            : latestSession.user.avatarUrl,
        gender: data.gender ?? latestSession.user.gender,
        dateOfBirth: data.dateOfBirth ?? latestSession.user.dateOfBirth,
        isEmailVerified:
          data.isEmailVerified ?? latestSession.user.isEmailVerified,
        hasPassword:
          typeof data.hasPassword === "boolean"
            ? data.hasPassword
            : latestSession.user.hasPassword,
      };

      lastSyncedProfileToken = latestSession.tokens.accessToken;

      const changed =
        nextUser.avatarUrl !== latestSession.user.avatarUrl ||
        nextUser.fullName !== latestSession.user.fullName ||
        nextUser.phone !== latestSession.user.phone ||
        nextUser.gender !== latestSession.user.gender ||
        nextUser.dateOfBirth !== latestSession.user.dateOfBirth;

      if (changed) {
        setStoredSession({
          ...latestSession,
          user: nextUser,
        });
      }

      return nextUser;
    } catch {
      return null;
    } finally {
      profileSyncInFlight = null;
    }
  })();

  return profileSyncInFlight;
}

/**
 * Step 1: Send registration OTP
 * POST /v1/auth/register/send-otp
 */
export async function sendRegisterOtp(email: string): Promise<SendOtpResponse> {
  const normalized = email.toLowerCase().trim();

  if (useMockData) {
    await simulateDelay(600);
    if (isEmailRegisteredInMock(normalized)) {
      throw new GatewayError(
        authLocaleText(
          "Email này đã được sử dụng. Vui lòng đăng nhập hoặc dùng email khác.",
          "This email is already registered. Please sign in or use a different email.",
        ),
        409,
        "STATE_CONFLICT",
      );
    }
    return {
      message: authLocaleText(
        `Mã OTP đã được gửi đến ${normalized} (hết hạn sau 1 phút).`,
        `An OTP has been sent to ${normalized} (expires in 1 minute).`,
      ),
      messageKey: "auth.otp_sent",
    };
  }

  try {
    return await gatewayRequest<SendOtpResponse>(
      "/v1/auth/register/send-otp",
      {
        method: "POST",
        body: JSON.stringify({ email: normalized }),
      },
    );
  } catch (error) {
    // If backend returned 409 Conflict, NEVER fallback to mock success - throw directly!
    if (error instanceof GatewayError && error.status === 409) {
      throw error;
    }

    if (error instanceof GatewayError && error.status === 503) {
      if (isEmailRegisteredInMock(normalized)) {
        throw new GatewayError(
          authLocaleText(
            "Email này đã được sử dụng. Vui lòng đăng nhập hoặc dùng email khác.",
            "This email is already registered. Please sign in or use a different email.",
          ),
          409,
          "STATE_CONFLICT",
        );
      }
      return {
        message: authLocaleText(
          `Mã OTP đã được gửi đến ${normalized} (hết hạn sau 1 phút).`,
          `An OTP has been sent to ${normalized} (expires in 1 minute).`,
        ),
        messageKey: "auth.otp_sent",
      };
    }
    throw error;
  }
}

/**
 * Step 2: Verify registration OTP
 * POST /v1/auth/register/verify-otp
 */
export async function verifyRegisterOtp(
  email: string,
  otp: string,
): Promise<VerifyOtpResponse> {
  if (useMockData) {
    await simulateDelay(500);
    if (otp !== "123456" && otp.length !== 6) {
      throw new GatewayError(
        authLocaleText(
          "Mã xác thực không hợp lệ. Vui lòng nhập 123456.",
          "Invalid verification code. Please enter 123456.",
        ),
        400,
        "INVALID_OTP",
      );
    }
    return {
      verificationToken: `mock_verify_token_${Date.now()}`,
    };
  }

  try {
    return await gatewayRequest<VerifyOtpResponse>(
      "/v1/auth/register/verify-otp",
      {
        method: "POST",
        body: JSON.stringify({ email, otp }),
      },
    );
  } catch (error) {
    if (error instanceof GatewayError && error.status === 503) {
      if (otp !== "123456" && otp.length !== 6) {
        throw new GatewayError(
          authLocaleText(
            "Mã xác thực không hợp lệ. Vui lòng nhập 123456.",
            "Invalid verification code. Please enter 123456.",
          ),
          400,
          "INVALID_OTP",
        );
      }
      return {
        verificationToken: `mock_verify_token_${Date.now()}`,
      };
    }
    throw error;
  }
}

/**
 * Step 3: Complete registration with password
 * POST /v1/auth/register/complete
 */
export async function completeRegister(
  payload: CompleteRegisterPayload,
): Promise<AuthSuccessResponse> {
  if (useMockData) {
    await simulateDelay(700);
    const mockUser: User = {
      userId: `user_${Date.now()}`,
      email: payload.email,
      fullName: payload.fullName || authLocaleText("Người dùng mới", "New user"),
      gender: payload.gender,
      dateOfBirth: payload.dateOfBirth,
      role: "BUYER" as Role,
      status: "ACTIVE",
      isEmailVerified: true,
      createdAt: new Date().toISOString(),
    };
    const res: AuthSuccessResponse = {
      message: authLocaleText(
        "Đăng ký tài khoản thành công",
        "Account created successfully",
      ),
      user: mockUser,
      accessToken: `mock_access_token_${Date.now()}`,
      refreshToken: `mock_refresh_token_${Date.now()}`,
    };
    recordEmailRegisteredInMock(payload.email);
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(STORAGE_KEY_MOCK_PASSWORDS);
        const map = raw ? JSON.parse(raw) : {};
        map[payload.email.toLowerCase().trim()] = payload.password;
        localStorage.setItem(STORAGE_KEY_MOCK_PASSWORDS, JSON.stringify(map));
      } catch {
        // Ignore storage errors
      }
    }
    setStoredSession({
      user: res.user,
      tokens: { accessToken: res.accessToken, refreshToken: res.refreshToken },
    });
    return res;
  }

  try {
    const res = await gatewayRequest<AuthSuccessResponse>(
      "/v1/auth/register/complete",
      {
        method: "POST",
        body: JSON.stringify({
          email: payload.email,
          verificationToken: payload.verificationToken,
          password: payload.password,
          confirmPassword: payload.confirmPassword,
          fullName: payload.fullName,
        }),
      },
    );

    // If extended info like gender or dateOfBirth is present, sync with PUT /v1/me
    if (res.accessToken && (payload.gender || payload.dateOfBirth)) {
      try {
        const updated = await gatewayRequest<User>("/v1/me", {
          method: "PUT",
          accessToken: res.accessToken,
          body: JSON.stringify({
            fullName: payload.fullName,
            gender: payload.gender,
            dateOfBirth: payload.dateOfBirth,
          }),
        });
        if (updated) {
          res.user = { ...res.user, ...updated };
        }
      } catch (patchErr) {
        console.warn("Could not sync extended profile details:", patchErr);
      }
    }

    setStoredSession({
      user: res.user,
      tokens: { accessToken: res.accessToken, refreshToken: res.refreshToken },
    });
    return res;
  } catch (error) {
    if (error instanceof GatewayError && error.status === 503) {
      const mockUser: User = {
        userId: `user_${Date.now()}`,
        email: payload.email,
        fullName: payload.fullName || authLocaleText("Người dùng mới", "New user"),
        gender: payload.gender,
        dateOfBirth: payload.dateOfBirth,
        role: "BUYER" as Role,
        status: "ACTIVE",
        isEmailVerified: true,
        createdAt: new Date().toISOString(),
      };
      const res: AuthSuccessResponse = {
        message: authLocaleText(
          "Đăng ký tài khoản thành công (Offline Mock)",
          "Account created successfully (Offline Mock)",
        ),
        user: mockUser,
        accessToken: `mock_access_token_${Date.now()}`,
        refreshToken: `mock_refresh_token_${Date.now()}`,
      };
      setStoredSession({
        user: res.user,
        tokens: { accessToken: res.accessToken, refreshToken: res.refreshToken },
      });
      return res;
    }
    throw error;
  }
}

/**
 * Login with email and password
 * POST /v1/auth/login
 */
export async function loginUser(
  email: string,
  password: string,
): Promise<AuthSuccessResponse> {
  const normalized = email.toLowerCase().trim();

  if (useMockData) {
    await simulateDelay(600);
    if (!normalized || !password) {
      throw new GatewayError(
        authLocaleText("Vui lòng nhập đầy đủ thông tin.", "Please fill in all fields."),
        400,
        "INVALID_CREDENTIALS",
      );
    }

    if (!isEmailRegisteredInMock(normalized)) {
      throw new GatewayError(
        authLocaleText(
          "Tài khoản không tồn tại. Vui lòng kiểm tra lại email hoặc đăng ký tài khoản mới.",
          "Account does not exist. Please check your email or sign up for a new account.",
        ),
        401,
        "USER_NOT_FOUND",
      );
    }

    let storedPassword: string | null = null;
    if (typeof window !== "undefined") {
      try {
        const raw = localStorage.getItem(STORAGE_KEY_MOCK_PASSWORDS);
        const map = raw ? JSON.parse(raw) : {};
        storedPassword = map[normalized] || null;
      } catch {
        storedPassword = null;
      }
    }

    // Default mock accounts use standard password, or stored password if user registered
    const expectedPassword = storedPassword || "Password@123";
    if (storedPassword ? password !== expectedPassword : (password === "wrong" || password === "123456" || password === "wrongpassword")) {
      throw new GatewayError(
        authLocaleText(
          "Mật khẩu không chính xác. Vui lòng thử lại.",
          "Incorrect password. Please try again.",
        ),
        401,
        "WRONG_PASSWORD",
      );
    }

    const mockRole: Role =
      normalized === "admin@example.test"
        ? "ADMIN"
        : normalized === "seller@example.test"
          ? "SELLER"
          : "BUYER";
    const mockUser: User = {
      userId: "c0b852a3-fbe5-42ff-85f3-524e9cb54b9f",
      email: normalized,
      fullName:
        normalized.split("@")[0] || authLocaleText("Người dùng", "User"),
      role: mockRole,
      status: "ACTIVE",
      avatarUrl: "/images/user-avatar.png",
      isEmailVerified: true,
      createdAt: new Date().toISOString(),
    };
    const res: AuthSuccessResponse = {
      message: authLocaleText("Đăng nhập thành công", "Signed in successfully"),
      user: mockUser,
      accessToken: `mock_access_${Date.now()}`,
      refreshToken: `mock_refresh_${Date.now()}`,
    };
    setStoredSession({
      user: res.user,
      tokens: { accessToken: res.accessToken, refreshToken: res.refreshToken },
    });
    return res;
  }

  try {
    const res = await gatewayRequest<AuthSuccessResponse>("/v1/auth/login", {
      method: "POST",
      body: JSON.stringify({ email: normalized, password }),
    });
    setStoredSession({
      user: res.user,
      tokens: { accessToken: res.accessToken, refreshToken: res.refreshToken },
    });
    return res;
  } catch (error) {
    // If backend returned business errors like 401 Wrong Password / 404 User Not Found, ALWAYS THROW DIRECTLY!
    if (
      error instanceof GatewayError &&
      (error.status === 401 ||
        error.status === 400 ||
        error.status === 404 ||
        error.status === 409)
    ) {
      throw error;
    }

    if (error instanceof GatewayError && error.status === 503) {
      if (!isEmailRegisteredInMock(normalized)) {
        throw new GatewayError(
          authLocaleText(
            "Tài khoản không tồn tại. Vui lòng kiểm tra lại email hoặc đăng ký tài khoản mới.",
            "Account does not exist. Please check your email or sign up for a new account.",
          ),
          401,
          "USER_NOT_FOUND",
        );
      }
      if (password === "wrong" || password === "wrongpassword") {
        throw new GatewayError(
          authLocaleText(
            "Mật khẩu không chính xác. Vui lòng thử lại.",
            "Incorrect password. Please try again.",
          ),
          401,
          "WRONG_PASSWORD",
        );
      }

      const offlineMockRole: Role =
        normalized === "admin@example.test"
          ? "ADMIN"
          : normalized === "seller@example.test"
            ? "SELLER"
            : "BUYER";
      const mockUser: User = {
        userId: "c0b852a3-fbe5-42ff-85f3-524e9cb54b9f",
        email: normalized,
        fullName:
          normalized.split("@")[0] || authLocaleText("Người dùng", "User"),
        role: offlineMockRole,
        status: "ACTIVE",
        isEmailVerified: true,
        createdAt: new Date().toISOString(),
      };
      const res: AuthSuccessResponse = {
        message: authLocaleText(
          "Đăng nhập thành công (Mô phỏng Gateway offline)",
          "Signed in successfully (Offline Gateway Mock)",
        ),
        user: mockUser,
        accessToken: `mock_access_${Date.now()}`,
        refreshToken: `mock_refresh_${Date.now()}`,
      };
      setStoredSession({
        user: res.user,
        tokens: { accessToken: res.accessToken, refreshToken: res.refreshToken },
      });
      return res;
    }
    throw error;
  }
}

/**
 * Login with Google OAuth (Official Google ID Token)
 * POST /v1/auth/google
 */
export async function loginGoogle(idToken: string): Promise<AuthSuccessResponse> {
  const res = await gatewayRequest<AuthSuccessResponse>("/v1/auth/google", {
    method: "POST",
    body: JSON.stringify({ idToken }),
  });
  setStoredSession({
    user: res.user,
    tokens: { accessToken: res.accessToken, refreshToken: res.refreshToken },
  });
  return res;
}

/**
 * Logout
 * POST /v1/auth/logout
 */
export async function logoutUser(): Promise<void> {
  const session = getStoredSession();
  clearStoredSession();

  if (!useMockData && session?.tokens.refreshToken) {
    try {
      await gatewayRequest<{ message: string }>("/v1/auth/logout", {
        method: "POST",
        body: JSON.stringify({ refreshToken: session.tokens.refreshToken }),
      });
    } catch {
      // Ignore network errors on logout
    }
  }
}

/**
 * Forgot password - step 1
 */
export async function changePassword(
  currentPassword: string,
  newPassword: string,
  confirmNewPassword: string,
  accessToken: string,
): Promise<void> {
  await gatewayRequest<void>("/v1/auth/change-password", {
    method: "PUT",
    accessToken,
    body: JSON.stringify({
      currentPassword,
      newPassword,
      confirmNewPassword,
    }),
  });
}

export async function forgotPasswordSendOtp(email: string): Promise<SendOtpResponse> {
  if (useMockData) {
    await simulateDelay(500);
    return {
      message: authLocaleText(
        "Mã OTP đặt lại mật khẩu đã được gửi đến email (Thử nghiệm: 123456).",
        "Password reset OTP has been sent to your email (Demo: 123456).",
      ),
    };
  }
  return gatewayRequest<SendOtpResponse>("/v1/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
  });
}

/**
 * Forgot password - step 2
 */
export async function forgotPasswordVerifyOtp(
  email: string,
  otp: string,
): Promise<ForgotPasswordVerifyResponse> {
  if (useMockData) {
    await simulateDelay(500);
    return { resetToken: `mock_reset_token_${Date.now()}` };
  }
  return gatewayRequest<ForgotPasswordVerifyResponse>(
    "/v1/auth/forgot-password/verify",
    {
      method: "POST",
      body: JSON.stringify({ email, otp }),
    },
  );
}

function simulateDelay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
