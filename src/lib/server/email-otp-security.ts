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

import {
  createHash,
  randomBytes,
  randomInt,
  timingSafeEqual,
} from "node:crypto";

export interface StoredEmailOtpRecord {
  salt: string;
  otpHash: string;
  expiresAt: number;
  attempts: number;
}

export interface RateLimitBucket {
  count: number;
  resetAt: number;
}

declare global {
  var __emailOtpStoreV2: Map<string, StoredEmailOtpRecord> | undefined;
  var __emailOtpRateStore: Map<string, RateLimitBucket> | undefined;
}

const OTP_TTL_MS = 5 * 60 * 1000;
const MAX_OTP_ATTEMPTS = 5;
const MAX_OTP_ENTRIES = 5_000;
const MAX_RATE_ENTRIES = 10_000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function getOtpStore(): Map<string, StoredEmailOtpRecord> {
  if (!globalThis.__emailOtpStoreV2) {
    globalThis.__emailOtpStoreV2 = new Map();
  }
  return globalThis.__emailOtpStoreV2;
}

function getRateStore(): Map<string, RateLimitBucket> {
  if (!globalThis.__emailOtpRateStore) {
    globalThis.__emailOtpRateStore = new Map();
  }
  return globalThis.__emailOtpRateStore;
}

function hashOtp(salt: string, otp: string): string {
  return createHash("sha256").update(`${salt}:${otp}`, "utf8").digest("hex");
}

function pruneBoundedMap<T>(
  map: Map<string, T>,
  maxEntries: number,
  isExpired: (value: T, now: number) => boolean,
  now: number,
): void {
  if (map.size < maxEntries) return;
  for (const [k, v] of map.entries()) {
    if (isExpired(v, now)) {
      map.delete(k);
    }
  }
  while (map.size >= maxEntries) {
    const oldestKey = map.keys().next().value;
    if (typeof oldestKey !== "string") break;
    map.delete(oldestKey);
  }
}

export function extractClientIp(req: Request): string {
  const cfIp = req.headers.get("cf-connecting-ip")?.trim();
  if (cfIp) return cfIp;

  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }

  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;

  return "unknown";
}

export function isValidEmailAddress(email: string): boolean {
  return email.length > 0 && email.length <= 254 && EMAIL_REGEX.test(email);
}

export async function requireAuthenticatedGatewayUser(
  req: Request,
): Promise<{ userId: string; email?: string } | null> {
  const cookie = req.headers.get("cookie")?.trim() ?? "";
  const authorization = req.headers.get("authorization")?.trim() ?? "";
  if (!cookie && !authorization) {
    return null;
  }

  const gatewayUrl = (process.env.GATEWAY_URL ?? "http://localhost:3000").replace(
    /\/+$/,
    "",
  );
  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  if (cookie) headers.Cookie = cookie;
  if (authorization) headers.Authorization = authorization;

  try {
    const res = await fetch(`${gatewayUrl}/v1/me`, {
      method: "GET",
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => null)) as {
      userId?: unknown;
      email?: unknown;
    } | null;
    if (!data || typeof data.userId !== "string" || !data.userId.trim()) {
      return null;
    }
    return {
      userId: data.userId.trim(),
      email: typeof data.email === "string" ? data.email : undefined,
    };
  } catch {
    return null;
  }
}

export function consumeRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const store = getRateStore();
  pruneBoundedMap(store, MAX_RATE_ENTRIES, (b, ts) => ts >= b.resetAt, now);

  const existing = store.get(key);
  if (!existing || now >= existing.resetAt) {
    store.set(key, { count: 1, resetAt: now + windowMs });
    return { allowed: true, retryAfterSeconds: 0 };
  }

  if (existing.count >= limit) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((existing.resetAt - now) / 1000),
    );
    return { allowed: false, retryAfterSeconds };
  }

  existing.count += 1;
  return { allowed: true, retryAfterSeconds: 0 };
}

export function issueEmailOtp(userId: string, cleanEmail: string): string {
  const now = Date.now();
  const store = getOtpStore();
  pruneBoundedMap(store, MAX_OTP_ENTRIES, (rec, ts) => ts > rec.expiresAt, now);

  const otp = randomInt(100_000, 1_000_000).toString();
  const salt = randomBytes(16).toString("hex");
  store.set(`${userId}:${cleanEmail}`, {
    salt,
    otpHash: hashOtp(salt, otp),
    expiresAt: now + OTP_TTL_MS,
    attempts: 0,
  });
  return otp;
}

export function verifyStoredEmailOtp(
  userId: string,
  cleanEmail: string,
  candidateOtp: string,
):
  | { ok: true }
  | {
      ok: false;
      reason: "MISSING" | "EXPIRED" | "INVALID" | "LOCKED";
      attemptsRemaining?: number;
    } {
  const key = `${userId}:${cleanEmail}`;
  const store = getOtpStore();
  const record = store.get(key);
  if (!record) {
    return { ok: false, reason: "MISSING" };
  }

  if (Date.now() > record.expiresAt) {
    store.delete(key);
    return { ok: false, reason: "EXPIRED" };
  }

  const expectedBuf = Buffer.from(record.otpHash, "hex");
  const candidateBuf = Buffer.from(hashOtp(record.salt, candidateOtp), "hex");
  const isMatch =
    expectedBuf.length === candidateBuf.length &&
    timingSafeEqual(expectedBuf, candidateBuf);

  if (!isMatch) {
    record.attempts += 1;
    if (record.attempts >= MAX_OTP_ATTEMPTS) {
      store.delete(key);
      return { ok: false, reason: "LOCKED" };
    }
    return {
      ok: false,
      reason: "INVALID",
      attemptsRemaining: MAX_OTP_ATTEMPTS - record.attempts,
    };
  }

  store.delete(key);
  return { ok: true };
}

export function resetEmailOtpStoresForTest(): void {
  globalThis.__emailOtpStoreV2?.clear();
  globalThis.__emailOtpRateStore?.clear();
}
