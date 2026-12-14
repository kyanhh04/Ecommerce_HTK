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

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST as sendEmailOtpPost } from "@/app/api/auth/send-email-otp/route";
import { POST as verifyEmailOtpPost } from "@/app/api/auth/verify-email-otp/route";
import {
  consumeRateLimit,
  issueEmailOtp,
  resetEmailOtpStoresForTest,
  verifyStoredEmailOtp,
} from "@/lib/server/email-otp-security";

const mockSendMail = vi.fn(async () => ({ messageId: "msg-1" }));

vi.mock("nodemailer", () => ({
  default: {
    createTransport: vi.fn(() => ({
      sendMail: mockSendMail,
    })),
  },
}));

beforeEach(() => {
  resetEmailOtpStoresForTest();
  vi.clearAllMocks();
  process.env.SMTP_USER = "noreply@htk.test";
  process.env.SMTP_PASS = "app-pass-test";
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("Email OTP security hardening", () => {
  it("rejects unauthenticated requests to send-email-otp and verify-email-otp with 401", async () => {
    const sendRes = await sendEmailOtpPost(
      new Request("http://localhost:5173/api/auth/send-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "user@example.com" }),
      }),
    );
    expect(sendRes.status).toBe(401);
    expect(sendRes.headers.get("cache-control")).toBe("no-store");

    const verifyRes = await verifyEmailOtpPost(
      new Request("http://localhost:5173/api/auth/verify-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "user@example.com", otp: "123456" }),
      }),
    );
    expect(verifyRes.status).toBe(401);
    expect(verifyRes.headers.get("cache-control")).toBe("no-store");
  });

  it("isolates OTP records per user, consumes once, and locks after 5 failed attempts", () => {
    const otp = issueEmailOtp("user-a", "target@example.com");
    expect(otp).toMatch(/^\d{6}$/);

    // User B cannot verify User A's OTP even with the exact email and code
    expect(verifyStoredEmailOtp("user-b", "target@example.com", otp)).toEqual({
      ok: false,
      reason: "MISSING",
    });

    const wrongOtp = otp === "000000" ? "111111" : "000000";
    for (let i = 1; i <= 4; i++) {
      expect(
        verifyStoredEmailOtp("user-a", "target@example.com", wrongOtp),
      ).toEqual({
        ok: false,
        reason: "INVALID",
        attemptsRemaining: 5 - i,
      });
    }

    // 5th wrong attempt deletes and locks the OTP
    expect(
      verifyStoredEmailOtp("user-a", "target@example.com", wrongOtp),
    ).toEqual({
      ok: false,
      reason: "LOCKED",
    });

    // Even the real OTP is now invalidated
    expect(verifyStoredEmailOtp("user-a", "target@example.com", otp)).toEqual({
      ok: false,
      reason: "MISSING",
    });

    // Fresh OTP succeeds once and cannot be replayed
    const freshOtp = issueEmailOtp("user-a", "target@example.com");
    expect(
      verifyStoredEmailOtp("user-a", "target@example.com", freshOtp),
    ).toEqual({ ok: true });
    expect(
      verifyStoredEmailOtp("user-a", "target@example.com", freshOtp),
    ).toEqual({ ok: false, reason: "MISSING" });
  });

  it("enforces rate limits across both route handlers and direct limiter helper", async () => {
    expect(consumeRateLimit("bucket:test", 2, 60_000)).toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    });
    expect(consumeRateLimit("bucket:test", 2, 60_000)).toEqual({
      allowed: true,
      retryAfterSeconds: 0,
    });
    const blocked = consumeRateLimit("bucket:test", 2, 60_000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    vi.stubGlobal(
      "fetch",
      vi.fn(async () =>
        new Response(
          JSON.stringify({
            userId: "user-123",
            email: "user@example.com",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      ),
    );

    const firstSend = await sendEmailOtpPost(
      new Request("http://localhost:5173/api/auth/send-email-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: "htk_access=valid",
          "cf-connecting-ip": "203.0.113.10",
        },
        body: JSON.stringify({ email: "user@example.com" }),
      }),
    );
    expect(firstSend.status).toBe(200);
    expect(mockSendMail).toHaveBeenCalledTimes(1);

    // Immediate resend to same email hits 60s cooldown
    const rapidResend = await sendEmailOtpPost(
      new Request("http://localhost:5173/api/auth/send-email-otp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Cookie: "htk_access=valid",
          "cf-connecting-ip": "203.0.113.10",
        },
        body: JSON.stringify({ email: "user@example.com" }),
      }),
    );
    expect(rapidResend.status).toBe(429);
    expect(rapidResend.headers.get("retry-after")).toBeTruthy();
  });
});
