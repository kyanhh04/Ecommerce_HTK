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

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { subscribeToToasts, type ToastItem } from "@/lib/toast";

const MAX_VISIBLE_TOASTS = 3;
const ADMIN_TOAST_DURATION_MS = 3000;

export function ToastHost() {
  const pathname = usePathname();
  const isAdminRoute = Boolean(pathname?.startsWith("/admin"));
  const isAdminRouteRef = useRef(isAdminRoute);

  useEffect(() => {
    isAdminRouteRef.current = isAdminRoute;
  }, [isAdminRoute]);

  const [items, setItems] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map(),
  );

  const clearTimer = useCallback((id: string) => {
    const existing = timersRef.current.get(id);
    if (existing) {
      clearTimeout(existing);
      timersRef.current.delete(id);
    }
  }, []);

  const dismissItem = useCallback(
    (id: string) => {
      clearTimer(id);
      setItems((prev) => prev.filter((t) => t.id !== id));
    },
    [clearTimer],
  );

  const scheduleDismiss = useCallback(
    (item: ToastItem) => {
      clearTimer(item.id);
      const timer = setTimeout(() => {
        dismissItem(item.id);
      }, item.durationMs);
      timersRef.current.set(item.id, timer);
    },
    [clearTimer, dismissItem],
  );

  useEffect(() => {
    const timersMap = timersRef.current;
    const unsubscribe = subscribeToToasts((event) => {
      if (event.type === "DISMISS") {
        if (event.id) {
          dismissItem(event.id);
        } else {
          timersMap.forEach((t) => clearTimeout(t));
          timersMap.clear();
          setItems([]);
        }
        return;
      }

      const next: ToastItem = isAdminRouteRef.current
        ? { ...event.item, durationMs: ADMIN_TOAST_DURATION_MS }
        : event.item;
      setItems((prev) => {
        // Deduplicate rapid identical toast messages
        const deduped = prev.filter(
          (t) =>
            !(
              t.message === next.message &&
              t.description === next.description &&
              t.tone === next.tone
            ),
        );
        const merged = [...deduped, next];
        if (merged.length > MAX_VISIBLE_TOASTS) {
          const evicted = merged.slice(0, merged.length - MAX_VISIBLE_TOASTS);
          evicted.forEach((e) => clearTimer(e.id));
          return merged.slice(merged.length - MAX_VISIBLE_TOASTS);
        }
        return merged;
      });
      scheduleDismiss(next);
    });

    return () => {
      unsubscribe();
      timersMap.forEach((t) => clearTimeout(t));
      timersMap.clear();
    };
  }, [clearTimer, dismissItem, scheduleDismiss]);

  useEffect(() => {
    if (items.length === 0) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        const latest = items[items.length - 1];
        if (latest) dismissItem(latest.id);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [items, dismissItem]);

  if (items.length === 0) return null;

  return (
    <div aria-label="Thông báo" className="htk-toast-viewport" role="region">
      {items.map((item) => {
        const isError = item.tone === "error";
        const isSuccess = item.tone === "success";
        const toneClass = isError
          ? "is-error"
          : isSuccess
            ? "is-success"
            : "is-neutral";
        return (
          <div
            aria-live={isError ? "assertive" : "polite"}
            className={`htk-toast-item ${toneClass}`}
            key={item.id}
            role={isError ? "alert" : "status"}
            style={
              {
                "--toast-duration": `${item.durationMs}ms`,
              } as React.CSSProperties
            }
          >
            {isSuccess && (
              <span aria-hidden="true" className="htk-toast-tick">
                <svg
                  fill="none"
                  height="17"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2.2"
                  viewBox="0 0 24 24"
                  width="17"
                >
                  <polyline points="20 6 9 17 4 12" />
                </svg>
              </span>
            )}

            {isError && (
              <span aria-hidden="true" className="htk-toast-tick is-error-icon">
                <svg
                  fill="none"
                  height="17"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="17"
                >
                  <circle cx="12" cy="12" r="9" />
                  <line x1="12" x2="12" y1="8" y2="12" />
                  <line x1="12" x2="12.01" y1="16" y2="16" />
                </svg>
              </span>
            )}

            <div className="htk-toast-body">
              <div className="htk-toast-message">{item.message}</div>
              {item.description && (
                <div className="htk-toast-description">{item.description}</div>
              )}
            </div>

            {item.action &&
              (item.action.href ? (
                <Link
                  className="htk-toast-action"
                  href={item.action.href}
                  onClick={() => dismissItem(item.id)}
                >
                  {item.action.label}
                </Link>
              ) : (
                <button
                  className="htk-toast-action"
                  onClick={() => {
                    item.action?.onClick?.();
                    dismissItem(item.id);
                  }}
                  type="button"
                >
                  {item.action.label}
                </button>
              ))}

            <button
              aria-label="Đóng thông báo"
              className="htk-toast-close"
              onClick={() => dismissItem(item.id)}
              type="button"
            >
              <svg
                fill="none"
                height="15"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.5"
                viewBox="0 0 24 24"
                width="15"
              >
                <line x1="18" x2="6" y1="6" y2="18" />
                <line x1="6" x2="18" y1="6" y2="18" />
              </svg>
            </button>
          </div>
        );
      })}
    </div>
  );
}

