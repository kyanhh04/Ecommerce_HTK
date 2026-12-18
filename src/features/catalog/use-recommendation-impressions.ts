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

import { useCallback, useEffect, useRef } from "react";
import {
  isRecommendationTraceActive,
  MAX_TRACE_POSITION,
  trackProductBehaviorEventsBatch,
  type TrackBehaviorEventInput,
} from "./recommendation-client";

interface TrackedCardTarget {
  el: HTMLElement;
  productId: string;
  position: number;
}

interface UseRecommendationImpressionsOptions {
  requestId?: string | null;
  traceable?: boolean;
  expiresAt?: string | null;
  enabled?: boolean;
}

/**
 * Observes recommended product cards and emits deduplicated
 * `recommendation.impressed.v1` events only when cards genuinely enter
 * the viewport for an active `traceable: true` recommendation request.
 */
export function useRecommendationImpressions(
  options: UseRecommendationImpressionsOptions,
) {
  const { requestId, traceable, expiresAt, enabled = true } = options;
  const normalizedRequestId = requestId?.trim().toLowerCase() ?? null;
  const canTrace =
    enabled &&
    isRecommendationTraceActive({
      recommendationRequestId: normalizedRequestId,
      traceable,
      expiresAt,
    });

  const sentKeysRef = useRef<Set<string>>(new Set());
  const targetsRef = useRef<Map<string, TrackedCardTarget>>(new Map());
  const callbacksRef = useRef<Map<string, (el: HTMLElement | null) => void>>(
    new Map(),
  );
  const observerRef = useRef<IntersectionObserver | null>(null);
  const traceContextRef = useRef({
    canTrace,
    requestId: normalizedRequestId,
    expiresAt: expiresAt ?? null,
  });

  useEffect(() => {
    traceContextRef.current = {
      canTrace,
      requestId: normalizedRequestId,
      expiresAt: expiresAt ?? null,
    };
  }, [canTrace, normalizedRequestId, expiresAt]);

  useEffect(() => {
    if (!canTrace || !normalizedRequestId) {
      observerRef.current?.disconnect();
      observerRef.current = null;
      return;
    }
    if (typeof IntersectionObserver === "undefined") {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (observerRef.current !== observer || document.visibilityState !== "visible") return;
        const ctx = traceContextRef.current;
        if (
          !ctx.canTrace ||
          !ctx.requestId ||
          !isRecommendationTraceActive({
            recommendationRequestId: ctx.requestId,
            traceable: true,
            expiresAt: ctx.expiresAt,
          })
        ) {
          return;
        }

        const pendingEvents: TrackBehaviorEventInput[] = [];
        for (const entry of entries) {
          if (!entry.isIntersecting || entry.intersectionRatio < 0.5) continue;
          const el = entry.target as HTMLElement;
          const matchedEntry = Array.from(targetsRef.current.entries()).find(
            ([, item]) => item.el === el,
          );
          if (!matchedEntry) continue;

          const [key, item] = matchedEntry;
          if (!key.startsWith(`${ctx.requestId}:`)) continue;
          observer.unobserve(el);
          if (sentKeysRef.current.has(key)) continue;
          sentKeysRef.current.add(key);
          pendingEvents.push({
            type: "recommendation.impressed.v1",
            productId: item.productId,
            recommendationRequestId: ctx.requestId,
            position: item.position,
          });
        }

        if (pendingEvents.length > 0) {
          void trackProductBehaviorEventsBatch(pendingEvents);
        }
      },
      { threshold: 0.5 },
    );

    observerRef.current = observer;
    const observeVisibleTab = () => {
      observer.disconnect();
      if (document.visibilityState !== "visible") return;
      for (const [key, target] of targetsRef.current.entries()) {
        if (key.startsWith(normalizedRequestId + ":") && !sentKeysRef.current.has(key)) {
          observer.observe(target.el);
        }
      }
    };
    observeVisibleTab();
    document.addEventListener("visibilitychange", observeVisibleTab);
    return () => {
      document.removeEventListener("visibilitychange", observeVisibleTab);
      observer.disconnect();
      if (observerRef.current === observer) {
        observerRef.current = null;
      }
    };
  }, [canTrace, normalizedRequestId]);

  return useCallback(
    (productId: string, position?: number | null) => {
      if (
        !normalizedRequestId ||
        typeof position !== "number" ||
        !Number.isInteger(position) ||
        position < 0 ||
        position > MAX_TRACE_POSITION
      ) {
        return undefined;
      }
      const normalizedProductId = productId.trim().toLowerCase();
      const key = `${normalizedRequestId}:${position}:${normalizedProductId}`;
      let callback = callbacksRef.current.get(key);
      if (!callback) {
        callback = (el: HTMLElement | null) => {
          const existing = targetsRef.current.get(key);
          if (!el) {
            if (existing) {
              observerRef.current?.unobserve(existing.el);
              targetsRef.current.delete(key);
            }
            return;
          }
          if (existing?.el === el) return;
          if (existing) {
            observerRef.current?.unobserve(existing.el);
          }
          targetsRef.current.set(key, {
            el,
            productId: normalizedProductId,
            position,
          });
          if (traceContextRef.current.canTrace && !sentKeysRef.current.has(key)) {
            observerRef.current?.observe(el);
          }
        };
        callbacksRef.current.set(key, callback);
      }
      return callback;
    },
    [normalizedRequestId],
  );
}
