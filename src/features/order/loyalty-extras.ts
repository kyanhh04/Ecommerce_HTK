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

import { gatewayRequest } from "@/lib/api/client";
import {
  getSessionAccessToken,
  getStoredSession,
  hasAuthSession,
} from "@/features/user/auth-client";
import type { LoyaltyWalletSummary } from "./types";

export const CHECKIN_REWARD_SCHEDULE = [100, 100, 200, 200, 300, 300, 500] as const;

export interface DailyCheckinState {
  streakDays: number;
  lastCheckinDate: string | null;
  checkedInToday: boolean;
  todayRewardPoints: number;
  schedule?: number[];
}

interface ExpiryNotificationPref {
  dismissedExpiryKey?: string | null;
  readExpiryKey?: string | null;
}

const EXPIRY_PREF_PREFIX = "app_loyalty_expiry_pref_v1_";

function resolveUserId(explicitUserId?: string): string {
  if (explicitUserId) return explicitUserId;
  return getStoredSession()?.user?.userId || "guest";
}

function readExpiryPref(userId?: string): ExpiryNotificationPref {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(
      `${EXPIRY_PREF_PREFIX}${resolveUserId(userId)}`,
    );
    if (!raw) return {};
    return JSON.parse(raw) as ExpiryNotificationPref;
  } catch {
    return {};
  }
}

function writeExpiryPref(pref: ExpiryNotificationPref, userId?: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(
      `${EXPIRY_PREF_PREFIX}${resolveUserId(userId)}`,
      JSON.stringify(pref),
    );
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Fetches real daily check-in state from backend.
 * Returns null if the backend does not expose GET /v1/loyalty/checkin.
 */
export async function getDailyCheckinStatus(
  accessToken?: string,
): Promise<DailyCheckinState | null> {
  const session = getStoredSession();
  const token = accessToken ?? getSessionAccessToken(session);
  if (!token && !hasAuthSession(session)) return null;
  try {
    return await gatewayRequest<DailyCheckinState>("/v1/loyalty/checkin", {
      ...(token ? { accessToken: token } : {}),
    });
  } catch {
    return null;
  }
}

/**
 * Claims daily check-in strictly via backend API (no localStorage fallback).
 */
export async function claimDailyCheckin(
  accessToken?: string,
): Promise<{
  pointsAwarded: number;
  streakDays?: number;
  state?: DailyCheckinState;
}> {
  const token = accessToken ?? getSessionAccessToken();
  return gatewayRequest<{
    pointsAwarded: number;
    streakDays?: number;
    state?: DailyCheckinState;
  }>("/v1/loyalty/checkin", {
    method: "POST",
    ...(token ? { accessToken: token } : {}),
    body: "{}",
  });
}

/**
 * Requests review bonus points strictly from backend API.
 * Returns null silently if the endpoint is not enabled on backend.
 */
export async function claimReviewBonusPoints(input: {
  targetKey: string;
  commentLength?: number;
  hasMedia?: boolean;
  accessToken?: string;
}): Promise<{ pointsAwarded: number } | null> {
  const session = getStoredSession();
  const token = input.accessToken ?? getSessionAccessToken(session);
  if (!token && !hasAuthSession(session)) return null;
  try {
    const res = await gatewayRequest<{ pointsAwarded?: number }>(
      "/v1/loyalty/review-bonus",
      {
        method: "POST",
        ...(token ? { accessToken: token } : {}),
        body: JSON.stringify({
          targetKey: input.targetKey,
        }),
      },
    );
    if (typeof res?.pointsAwarded === "number" && res.pointsAwarded > 0) {
      return { pointsAwarded: res.pointsAwarded };
    }
    return null;
  } catch {
    return null;
  }
}

export function getExpiryReminderKey(
  wallet: LoyaltyWalletSummary | null,
): string | null {
  if (!wallet || !wallet.expiringSoonPoints || wallet.expiringSoonPoints <= 0) {
    return null;
  }
  return `exp-${wallet.expiringSoonPoints}-${wallet.nextExpiryAt ?? "soon"}`;
}

export function getExpiryNotificationStatus(
  wallet: LoyaltyWalletSummary | null,
  userId?: string,
): { key: string; isRead: boolean; isDismissed: boolean } | null {
  const key = getExpiryReminderKey(wallet);
  if (!key) return null;
  const pref = readExpiryPref(userId ?? wallet?.userId);
  return {
    key,
    isRead: pref.readExpiryKey === key,
    isDismissed: pref.dismissedExpiryKey === key,
  };
}

export function markExpiryNotificationRead(key: string, userId?: string): void {
  const pref = readExpiryPref(userId);
  pref.readExpiryKey = key;
  writeExpiryPref(pref, userId);
}

export function dismissExpiryNotification(key: string, userId?: string): void {
  const pref = readExpiryPref(userId);
  pref.dismissedExpiryKey = key;
  pref.readExpiryKey = key;
  writeExpiryPref(pref, userId);
}
