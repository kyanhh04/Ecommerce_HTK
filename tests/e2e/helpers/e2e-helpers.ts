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

import { expect, type Page } from "@playwright/test";

export const GATEWAY_URL =
  process.env.E2E_GATEWAY_URL ?? "http://localhost:3000";
export const BASE_URL = process.env.E2E_BASE_URL ?? "http://localhost:5173";

export const E2E_ACCOUNTS = {
  buyer: {
    email: process.env.E2E_BUYER_EMAIL ?? "buyer.demo@vietnam.vn",
    password: process.env.E2E_BUYER_PASSWORD ?? "Password123!",
  },
  seller: {
    email: process.env.E2E_SELLER_EMAIL ?? "seller.ananas@vietnam.vn",
    password: process.env.E2E_SELLER_PASSWORD ?? "Password123!",
  },
  admin: {
    email: process.env.E2E_ADMIN_EMAIL ?? "admin@example.com",
    password: process.env.E2E_ADMIN_PASSWORD ?? "Admin123!",
  },
};

export interface AuthSessionPayload {
  user: {
    userId: string;
    email: string;
    role: string;
    fullName?: string;
  };
  tokens: {
    accessToken: string;
    refreshToken?: string;
  };
}

const sessionCache = new Map<string, AuthSessionPayload | null>();

async function hydrateBrowserSession(
  page: Page,
  session: AuthSessionPayload,
): Promise<void> {
  await page.goto("/");
  await page.evaluate((s) => {
    localStorage.setItem("app_auth_session", JSON.stringify(s));
    document.cookie = `accessToken=${encodeURIComponent(
      s.tokens.accessToken,
    )}; path=/; max-age=604800; SameSite=Lax`;
    window.dispatchEvent(new Event("auth-changed"));
  }, session);
}

/**
 * Checks whether the Next.js frontend and API Gateway are reachable.
 */
export async function checkLiveStack(): Promise<{
  frontendUp: boolean;
  gatewayUp: boolean;
}> {
  const probe = async (url: string) => {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(3000) });
      return res.status < 500;
    } catch {
      return false;
    }
  };
  const [frontendUp, gatewayUp] = await Promise.all([
    probe(BASE_URL),
    probe(`${GATEWAY_URL}/health`),
  ]);
  return { frontendUp, gatewayUp };
}

/**
 * Signs in via real API Gateway and hydrates browser localStorage + accessToken cookie.
 * Caches per email within a worker to avoid triggering auth rate-limits (429).
 */
export async function loginViaApi(
  page: Page,
  credentials: { email: string; password: string },
): Promise<AuthSessionPayload | null> {
  const cacheKey = `login:${credentials.email.toLowerCase()}`;
  if (sessionCache.has(cacheKey)) {
    const cached = sessionCache.get(cacheKey) ?? null;
    if (cached) {
      await hydrateBrowserSession(page, cached);
    }
    return cached;
  }

  const res = await page.request.post(`${GATEWAY_URL}/v1/auth/login`, {
    data: credentials,
  });
  if (!res.ok()) {
    sessionCache.set(cacheKey, null);
    return null;
  }
  const payload = (await res.json()) as {
    user?: { id?: string; userId?: string; email: string; role: string; fullName?: string };
    accessToken?: string;
    refreshToken?: string;
    tokens?: { accessToken: string; refreshToken?: string };
  };
  const accessToken = payload.tokens?.accessToken ?? payload.accessToken;
  const user = payload.user;
  if (!accessToken || !user) {
    sessionCache.set(cacheKey, null);
    return null;
  }

  const normalized: AuthSessionPayload = {
    user: {
      userId: user.userId ?? user.id ?? "",
      email: user.email,
      role: user.role,
      fullName: user.fullName,
    },
    tokens: {
      accessToken,
      refreshToken: payload.tokens?.refreshToken ?? payload.refreshToken,
    },
  };

  sessionCache.set(cacheKey, normalized);
  await hydrateBrowserSession(page, normalized);
  return normalized;
}

/**
 * Registers a brand new isolated E2E buyer account via the real 3-step OTP flow
 * (send-otp -> verify-otp -> register/complete) and caches it within the worker.
 */
export async function registerFreshBuyerViaApi(
  page: Page,
  forceNew = false,
): Promise<AuthSessionPayload | null> {
  const cacheKey = "fresh-buyer";
  if (!forceNew && sessionCache.has(cacheKey)) {
    const cached = sessionCache.get(cacheKey) ?? null;
    if (cached) {
      await hydrateBrowserSession(page, cached);
      return cached;
    }
  }

  const unique = `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
  const email = `e2e.buyer.${unique}@htk.test`;
  const password = "E2ePassword@123";

  const otpRes = await page.request.post(
    `${GATEWAY_URL}/v1/auth/register/send-otp`,
    { data: { email } },
  );
  if (otpRes.ok()) {
    const otpPayload = (await otpRes.json()) as { devOtp?: string };
    const devOtp = otpPayload.devOtp;
    if (devOtp) {
      const verifyRes = await page.request.post(
        `${GATEWAY_URL}/v1/auth/register/verify-otp`,
        { data: { email, otp: devOtp } },
      );
      if (verifyRes.ok()) {
        const verifyPayload = (await verifyRes.json()) as {
          verificationToken?: string;
        };
        if (verifyPayload.verificationToken) {
          const completeRes = await page.request.post(
            `${GATEWAY_URL}/v1/auth/register/complete`,
            {
              data: {
                email,
                verificationToken: verifyPayload.verificationToken,
                password,
                confirmPassword: password,
                fullName: `E2E Buyer ${unique}`,
              },
            },
          );
          if (completeRes.ok()) {
            const payload = (await completeRes.json()) as {
              user?: {
                id?: string;
                userId?: string;
                email: string;
                role: string;
                fullName?: string;
              };
              accessToken?: string;
              refreshToken?: string;
              tokens?: { accessToken: string; refreshToken?: string };
            };
            const accessToken = payload.tokens?.accessToken ?? payload.accessToken;
            const user = payload.user;
            if (accessToken && user) {
              const normalized: AuthSessionPayload = {
                user: {
                  userId: user.userId ?? user.id ?? "",
                  email: user.email,
                  role: user.role,
                  fullName: user.fullName,
                },
                tokens: {
                  accessToken,
                  refreshToken:
                    payload.tokens?.refreshToken ?? payload.refreshToken,
                },
              };
              sessionCache.set(cacheKey, normalized);
              await hydrateBrowserSession(page, normalized);
              return normalized;
            }
          }
        }
      }
    }
  }

  return loginViaApi(page, E2E_ACCOUNTS.buyer);
}

/**
 * Asserts the unified global toast (<ToastHost />) displays the expected text.
 */
export async function expectUnifiedToast(
  page: Page,
  textOrPattern: string | RegExp,
): Promise<void> {
  const region = page.locator(".htk-toast-viewport");
  await expect(region).toBeVisible();
  await expect(region).toContainText(textOrPattern);
}

