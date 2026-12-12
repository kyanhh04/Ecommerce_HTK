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

import { authFetch, gatewayRequest } from "@/lib/api/client";
import { useMockData } from "@/lib/api/data-source";
import {
  getStoredSession,
  hasAuthSession,
} from "@/features/user/auth-client";
import { isAdminSession } from "@/features/user/role-policy";
import type { RecommendedProductItem } from "./types";

export const PERSONALIZATION_PREF_STORAGE_KEY =
  "app_personalized_recommendations";
export const MAX_BEHAVIOR_BATCH_SIZE = 20;
export const MAX_TRACE_POSITION = 49;
export const DEFAULT_BEHAVIOR_RETRY_DELAYS_MS = [400, 1200] as const;
const PERSONALIZATION_EVENT_NAME = "app:personalization-change";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type BehaviorEventType =
  | "product.viewed.v1"
  | "product.clicked.v1"
  | "recommendation.impressed.v1"
  | "cart.add-clicked.v1";

export interface TrackBehaviorEventInput {
  type: BehaviorEventType;
  productId: string;
  skuId?: string | null;
  recommendationRequestId?: string | null;
  position?: number | null;
}

export interface BehaviorEventWireRecord {
  eventId: string;
  type: BehaviorEventType;
  occurredAt: string;
  productId: string;
  skuId?: string;
  recommendationRequestId?: string;
  position?: number;
}

export interface RecommendationTraceMeta {
  recommendationRequestId?: string | null;
  traceable?: boolean;
  expiresAt?: string | null;
}

export interface RecommendationResponsePayload {
  recommendationRequestId?: string;
  context?: "similar" | "category" | "popular" | "personalized";
  algorithmVersion?: string;
  traceable?: boolean;
  expiresAt?: string;
  fallbackReason?: string | null;
  items: RecommendedProductItem[];
}

export interface BehaviorDeliveryOptions {
  retryDelaysMs?: readonly number[];
  wait?: (ms: number) => Promise<void>;
  fetchFn?: (input: RequestInfo | URL, init?: RequestInit) => Promise<Response>;
}

function generateUuidV4(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID().toLowerCase();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function isPersonalizationEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return (
      window.localStorage.getItem(PERSONALIZATION_PREF_STORAGE_KEY) !== "false"
    );
  } catch {
    return true;
  }
}

export function setPersonalizationEnabled(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      PERSONALIZATION_PREF_STORAGE_KEY,
      enabled ? "true" : "false",
    );
    window.dispatchEvent(new Event(PERSONALIZATION_EVENT_NAME));
  } catch {
    // Ignore storage quota or private-browsing errors
  }
}

export function subscribePersonalizationPreference(
  onStoreChange: () => void,
): () => void {
  if (typeof window === "undefined") return () => {};
  const handleStorage = (event: StorageEvent) => {
    if (
      event.key === null ||
      event.key === PERSONALIZATION_PREF_STORAGE_KEY
    ) {
      onStoreChange();
    }
  };
  window.addEventListener(PERSONALIZATION_EVENT_NAME, onStoreChange);
  window.addEventListener("storage", handleStorage);
  return () => {
    window.removeEventListener(PERSONALIZATION_EVENT_NAME, onStoreChange);
    window.removeEventListener("storage", handleStorage);
  };
}

export function getPersonalizationSnapshot(): boolean {
  return isPersonalizationEnabled();
}

export function getPersonalizationServerSnapshot(): boolean {
  return true;
}

function delayMs(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function canTrackClientBehavior(): boolean {
  if (typeof window === "undefined" || useMockData) return false;
  if (!isPersonalizationEnabled()) return false;

  const session = getStoredSession();
  const accessToken = session?.tokens?.accessToken;
  if (!hasAuthSession(session) || isAdminSession(session)) return false;
  if (accessToken?.startsWith("mock_")) return false;
  return true;
}

/**
 * Checks whether a recommendation response carries a valid, non-expired trace
 * created for the current authenticated user.
 */
export function isRecommendationTraceActive(
  meta?: RecommendationTraceMeta | null,
  nowMs = Date.now(),
): boolean {
  if (!meta?.traceable) return false;
  const reqId = meta.recommendationRequestId?.trim().toLowerCase();
  if (!reqId || !UUID_REGEX.test(reqId)) return false;
  if (meta.expiresAt) {
    const expiresAtMs = Date.parse(meta.expiresAt);
    if (!Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs) return false;
  }
  return true;
}

/**
 * Builds a validated wire record for `/v1/behavior-events` or returns `null`
 * if required fields or trace attribution bounds are incomplete.
 */
export function buildBehaviorEventRecord(
  input: TrackBehaviorEventInput,
  occurredAt = new Date().toISOString(),
): BehaviorEventWireRecord | null {
  const productId = input.productId?.trim().toLowerCase();
  if (!productId || !UUID_REGEX.test(productId)) return null;

  const skuId = input.skuId?.trim().toLowerCase();
  const recReqId = input.recommendationRequestId?.trim().toLowerCase();
  const hasCompleteTrace =
    Boolean(recReqId && UUID_REGEX.test(recReqId)) &&
    typeof input.position === "number" &&
    Number.isInteger(input.position) &&
    input.position >= 0 &&
    input.position <= MAX_TRACE_POSITION;

  if (input.type === "recommendation.impressed.v1" && !hasCompleteTrace) {
    return null;
  }

  return {
    eventId: generateUuidV4(),
    type: input.type,
    occurredAt,
    productId,
    // Backend recommendation traces store productId + position only, so
    // attaching skuId to a traced event triggers a trace validation mismatch.
    ...(!hasCompleteTrace && skuId && UUID_REGEX.test(skuId) ? { skuId } : {}),
    ...(hasCompleteTrace && recReqId
      ? {
          recommendationRequestId: recReqId,
          position: input.position as number,
        }
      : {}),
  };
}

async function shouldRetryBehaviorResponse(response: Response): Promise<boolean> {
  if (response.status === 502 || response.status === 504) return true;
  if (response.status !== 503) return false;
  try {
    const body = (await response.clone().json()) as { code?: string } | null;
    return body?.code !== "INTEGRATION_NOT_CONFIGURED";
  } catch {
    return true;
  }
}

/**
 * Posts a prepared `{ events }` batch to `/v1/behavior-events` and retries
 * bounded times on network/transient gateway errors with the exact same
 * serialized body (`eventId` + `occurredAt` + payload) so replays dedup cleanly.
 */
export async function sendBehaviorEventsWithRetry(
  events: BehaviorEventWireRecord[],
  options: BehaviorDeliveryOptions = {},
): Promise<Response | null> {
  if (events.length === 0) return null;

  const fetchImpl = options.fetchFn ?? authFetch;
  const waitImpl = options.wait ?? delayMs;
  const retryDelays = options.retryDelaysMs ?? DEFAULT_BEHAVIOR_RETRY_DELAYS_MS;
  const requestBody = JSON.stringify({ events });

  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    try {
      const response = await fetchImpl("/v1/behavior-events", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: requestBody,
        keepalive: true,
      });

      if (response.ok) return response;
      if (
        attempt < retryDelays.length &&
        (await shouldRetryBehaviorResponse(response))
      ) {
        await waitImpl(retryDelays[attempt]);
        continue;
      }
      return response;
    } catch {
      if (attempt < retryDelays.length) {
        await waitImpl(retryDelays[attempt]);
        continue;
      }
      return null;
    }
  }
  return null;
}

/**
 * Fires a batch of behavior signals to `/v1/behavior-events` when the user is
 * signed in as a shopper and has personalization enabled.
 */
export async function trackProductBehaviorEventsBatch(
  inputs: TrackBehaviorEventInput[],
  options: BehaviorDeliveryOptions = {},
): Promise<void> {
  if (!canTrackClientBehavior()) return;

  const nowIso = new Date().toISOString();
  const records = inputs
    .map((item) => buildBehaviorEventRecord(item, nowIso))
    .filter((item): item is BehaviorEventWireRecord => item !== null);

  for (let i = 0; i < records.length; i += MAX_BEHAVIOR_BATCH_SIZE) {
    const chunk = records.slice(i, i + MAX_BEHAVIOR_BATCH_SIZE);
    await sendBehaviorEventsWithRetry(chunk, options);
  }
}

/**
 * Fires a single behavior signal to /v1/behavior-events when the user is
 * signed in and has not opted out of personalized recommendations.
 */
export function trackProductBehaviorEvent(input: TrackBehaviorEventInput): void {
  void trackProductBehaviorEventsBatch([input]);
}

export async function requestRecommendations(options: {
  context: "similar" | "category" | "popular" | "personalized";
  productId?: string;
  categoryId?: string;
  limit?: 5 | 10;
  locale?: string;
  accessToken?: string;
}): Promise<RecommendationResponsePayload | null> {
  if (useMockData) return null;

  const limit: 5 | 10 = options.limit === 5 ? 5 : 10;
  const body: Record<string, unknown> = {
    context: options.context,
    limit,
  };

  if (options.context === "similar") {
    const pid = options.productId?.trim();
    if (!pid || !UUID_REGEX.test(pid)) return null;
    body.productId = pid.toLowerCase();
  } else if (options.context === "category") {
    const cid = options.categoryId?.trim();
    if (!cid || !UUID_REGEX.test(cid)) return null;
    body.categoryId = cid.toLowerCase();
  } else if (options.context === "personalized") {
    const hasSession = Boolean(options.accessToken) || hasAuthSession();
    if (!hasSession || !isPersonalizationEnabled()) return null;
  }

  try {
    const res = await gatewayRequest<RecommendationResponsePayload>(
      "/v1/recommendation-requests",
      {
        method: "POST",
        ...(options.accessToken ? { accessToken: options.accessToken } : {}),
        headers: options.locale ? { "Accept-Language": options.locale } : undefined,
        body: JSON.stringify(body),
      },
    );
    if (!res || !Array.isArray(res.items)) return null;
    return res;
  } catch {
    return null;
  }
}

export async function getPersonalizedRecommendations(options: {
  accessToken?: string;
  locale?: string;
  limit?: 5 | 10;
}): Promise<RecommendationResponsePayload | null> {
  const session = getStoredSession();
  if (
    (!options.accessToken && !hasAuthSession(session)) ||
    options.accessToken?.startsWith("mock_") ||
    session?.tokens?.accessToken?.startsWith("mock_")
  ) {
    return null;
  }
  return requestRecommendations({
    context: "personalized",
    limit: options.limit ?? 10,
    locale: options.locale,
    ...(options.accessToken ? { accessToken: options.accessToken } : {}),
  });
}

