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

import { afterEach, describe, expect, it, vi } from "vitest";
import {
  claimDailyCheckin,
  claimReviewBonusPoints,
  getDailyCheckinStatus,
  getExpiryReminderKey,
} from "../../src/features/order/loyalty-extras";
import type { LoyaltyWalletSummary } from "../../src/features/order/types";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("loyalty-extras API client (100% backend-driven)", () => {
  it("fetches check-in status from GET /v1/loyalty/checkin and returns null on 404", async () => {
    const mockState = {
      streakDays: 3,
      lastCheckinDate: "2026-11-27",
      checkedInToday: false,
      todayRewardPoints: 200,
      schedule: [100, 100, 200, 200, 300, 300, 500],
    };
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify(mockState), { status: 200 }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: "NOT_FOUND" }), { status: 404 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const ok = await getDailyCheckinStatus("token-1");
    expect(ok).toEqual(mockState);
    expect(fetchMock.mock.calls[0][0]).toBe(
      "http://localhost:3000/v1/loyalty/checkin",
    );

    const missing = await getDailyCheckinStatus("token-1");
    expect(missing).toBeNull();
  });

  it("posts daily check-in and review bonus directly to gateway endpoints", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ pointsAwarded: 200, streakDays: 4 }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ pointsAwarded: 200 }), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const checkin = await claimDailyCheckin("token-1");
    expect(checkin).toEqual({ pointsAwarded: 200, streakDays: 4 });
    expect(fetchMock.mock.calls[0][1]?.method).toBe("POST");

    const bonus = await claimReviewBonusPoints({
      targetKey: "product:11111111-1111-1111-1111-111111111111",
      accessToken: "token-1",
    });
    expect(bonus).toEqual({ pointsAwarded: 200 });
    expect(fetchMock.mock.calls[1][0]).toBe(
      "http://localhost:3000/v1/loyalty/review-bonus",
    );
    expect(JSON.parse(String(fetchMock.mock.calls[1][1]?.body))).toEqual({
      targetKey: "product:11111111-1111-1111-1111-111111111111",
    });
  });

  it("computes stable expiry reminder keys only when points are expiring soon", () => {
    const baseWallet: LoyaltyWalletSummary = {
      userId: "u-1",
      balancePoints: 50,
      expiringSoonPoints: 15,
      nextExpiryAt: "2026-12-10T00:00:00.000Z",
      balanceVnd: 50_000,
      pointValueVnd: 1000,
      earnRatePercent: 1,
      ledger: [],
    };
    expect(getExpiryReminderKey(baseWallet)).toBe(
      "exp-15-2026-12-10T00:00:00.000Z",
    );
    expect(
      getExpiryReminderKey({ ...baseWallet, expiringSoonPoints: 0 }),
    ).toBeNull();
  });
});

