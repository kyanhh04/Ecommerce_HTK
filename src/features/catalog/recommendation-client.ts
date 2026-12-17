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
import { getStoredSession, hasAuthSession } from "@/features/user/auth-client";
import { isAdminSession } from "@/features/user/role-policy";
import type { RecommendedProductItem, SearchSuggestedProduct } from "./types";
import { getPublicSkuStocks, getSearchSuggestions } from "./data";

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
  context?:
    "similar" | "category" | "popular" | "personalized" | "complementary";
  algorithmVersion?: string;
  traceable?: boolean;
  expiresAt?: string;
  fallbackReasonKey?: string | null;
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
  if (!enabled) clearSuggestionHistory();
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
    if (event.key === null || event.key === PERSONALIZATION_PREF_STORAGE_KEY) {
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

async function shouldRetryBehaviorResponse(
  response: Response,
): Promise<boolean> {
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
export function trackProductBehaviorEvent(
  input: TrackBehaviorEventInput,
): void {
  if (
    input.type === "product.viewed.v1" &&
    input.skuId &&
    canTrackClientBehavior()
  ) {
    lastView = {
      userId: getStoredSession()?.user.userId,
      productId: input.productId,
      skuId: input.skuId,
    };
  }
  void trackProductBehaviorEventsBatch([input]);
}

export async function requestRecommendations(options: {
  context:
    "similar" | "category" | "popular" | "personalized" | "complementary";
  productId?: string;
  categoryId?: string;
  skuId?: string;
  signal?: AbortSignal;
  limit?: 5 | 10 | 12;
  locale?: string;
  accessToken?: string;
}): Promise<RecommendationResponsePayload | null> {
  if (useMockData) return null;

  const body: Record<string, unknown> = {
    context: options.context,
    limit: options.limit ?? 10,
  };

  if (options.context === "complementary") {
    if (
      !options.productId ||
      !options.skuId ||
      !UUID_REGEX.test(options.productId) ||
      !UUID_REGEX.test(options.skuId)
    )
      return null;
    body.productId = options.productId;
    body.skuId = options.skuId;
  } else if (options.context === "similar") {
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
        signal: options.signal,
        ...(options.accessToken ? { accessToken: options.accessToken } : {}),
        headers: options.locale
          ? { "Accept-Language": options.locale }
          : undefined,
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
  limit?: 5 | 10 | 12;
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

let lastView: { userId?: string; productId: string; skuId: string } | undefined;
type Picks = {
  personal: Pick<RecommendedProductItem, "productId">[];
  accessories: Pick<RecommendedProductItem, "productId" | "matchedSkuId">[];
};
let suggestionCache:
  { key: string; expires: number; result: Promise<Picks> } | undefined;

export function clearSuggestionHistory() {
  lastView = undefined;
  suggestionCache = undefined;
}

// Cache only ranking signals, never prices or inventory. No user data on disk.
async function suggestionPicks(
  userId: string,
  accessToken?: string,
): Promise<Picks> {
  if (
    !userId ||
    !canTrackClientBehavior() ||
    getStoredSession()?.user.userId !== userId
  ) {
    clearSuggestionHistory();
    return { personal: [], accessories: [] };
  }
  const seed = lastView?.userId === userId ? lastView : undefined;
  const key = [userId, seed?.productId, seed?.skuId].join(":");
  if (suggestionCache?.key === key && suggestionCache.expires > Date.now())
    return suggestionCache.result;

  const signal = AbortSignal.timeout(900);
  const result = Promise.all([
    requestRecommendations({ context: "personalized", accessToken, signal }),
    seed
      ? requestRecommendations({
          context: "complementary",
          productId: seed.productId,
          skuId: seed.skuId,
          limit: 5,
          accessToken,
          signal,
        })
      : null,
  ]).then(([personal, accessories]) => {
    if (!personal && suggestionCache?.key === key) suggestionCache = undefined;
    return {
      personal: personal?.fallbackReasonKey?.startsWith(
        "recommendations.personalization.",
      )
        ? []
        : (personal?.items ?? []).map(({ productId }) => ({ productId })),
      accessories: (accessories?.items ?? []).map(
        ({ productId, matchedSkuId }) => ({ productId, matchedSkuId }),
      ),
    };
  });
  suggestionCache = { key, expires: Date.now() + 300_000, result };
  return result;
}

export function rankSuggestions(
  available: SearchSuggestedProduct[],
  picks: Picks,
  query: string,
): SearchSuggestedProduct[] {
  const byId = new Map(available.map((item) => [item.productId, item]));
  const personal = picks.personal.flatMap(
    (item) => byId.get(item.productId) ?? [],
  );
  if (query.trim()) {
    // Relevance classes outrank preference, which only breaks ties within a class.
    const priority = (item: SearchSuggestedProduct) => {
      const index = personal.indexOf(item);
      return (item.relevance ?? 0) + (index < 0 ? 0 : (10 - index) / 10);
    };
    return [...byId.values()]
      .sort((a, b) => priority(b) - priority(a))
      .slice(0, 6);
  }
  const result: SearchSuggestedProduct[] = [];
  const counts = new Map<string, number>();
  function take(items: SearchSuggestedProduct[], count: number) {
    for (const item of items) {
      if (!count || result.length === 6) break;
      const used = counts.get(item.categoryId) ?? 0;
      if (used >= 2 || !byId.delete(item.productId)) continue;
      counts.set(item.categoryId, used + 1);
      result.push(item);
      count--;
    }
  }
  take(personal, 3);
  take(
    picks.accessories.flatMap((item) => byId.get(item.productId) ?? []),
    1,
  );
  take(available, 1);
  take(
    available
      .filter((item) => {
        const age = Date.now() - Date.parse(item.createdAt ?? "");
        return age >= 0 && age < 7 * 86400_000;
      })
      .sort((a, b) => Date.parse(b.createdAt!) - Date.parse(a.createdAt!)),
    1,
  );
  take(available, 6);
  return result;
}

export async function getHeaderSuggestions(
  query: string,
  userId: string,
  accessToken: string | undefined,
  signal: AbortSignal,
) {
  if (useMockData) return getSearchSuggestions(query, 6);
  const picks = await suggestionPicks(userId, accessToken).catch(() => ({
    personal: [],
    accessories: [],
  }));
  signal.throwIfAborted();
  const ids = [
    ...new Set(
      [...picks.personal, ...picks.accessories]
        .map((item) => item.productId)
        .filter((id) => UUID_REGEX.test(id)),
    ),
  ]
    .slice(0, 15)
    .sort();
  const pool = await getSearchSuggestions(query, 12, ids, signal);
  const matched = new Map(
    picks.accessories.map((item) => [item.productId, item.matchedSkuId]),
  );
  const pending = pool.products.map((item) => {
    const requiredSku = query.trim() ? undefined : matched.get(item.productId);
    const variants = (item.variants ?? [])
      .filter((sku) => !requiredSku || sku.skuId === requiredSku)
      .map((sku) =>
        sku.original &&
        sku.promoEndAt &&
        Date.parse(sku.promoEndAt) <= Date.now()
          ? { ...sku, price: sku.original, original: undefined }
          : sku,
      )
      .sort((a, b) => a.price - b.price);
    return { item, variants };
  });
  // Inventory accepts at most 50 SKUs. Check the cheapest variant of each
  // product first and expand only for products that are still unavailable.
  const available = new Map<string, SearchSuggestedProduct>();
  for (let round = 0; round < 3; round++) {
    const missing = pending.filter(
      ({ item, variants }) => variants.length && !available.has(item.productId),
    );
    if (!missing.length) break;
    const size = Math.floor(50 / missing.length);
    const batch = missing.map(({ item, variants }) => ({
      item,
      skus: variants.splice(0, size),
    }));
    const stock = await getPublicSkuStocks(
      batch.flatMap(({ skus }) => skus.map((sku) => sku.skuId)),
      undefined,
      signal,
    ).catch((error) => {
      if (signal.aborted || !available.size) throw error;
      return null;
    });
    if (!stock) break;
    const inStock = new Set(
      stock
        .filter((row) => row.inStock && row.available > 0)
        .map((row) => row.skuId),
    );
    for (const { item, skus } of batch) {
      const sku = skus.find((candidate) => inStock.has(candidate.skuId));
      if (sku)
        available.set(item.productId, {
          ...item,
          minPriceVnd: sku.price,
          originalPriceVnd: sku.original,
        });
    }
  }
  const products = pool.products.flatMap(
    (item) => available.get(item.productId) ?? [],
  );
  return { ...pool, products: rankSuggestions(products, picks, query) };
}
