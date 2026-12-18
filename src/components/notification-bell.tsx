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
import { useRouter } from "next/navigation";
import {
  deleteNotification,
  fetchNotifications,
  formatNotificationMessage,
  formatNotificationTime,
  getNotificationMeta,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  NOTIFICATIONS_CHANGED_EVENT,
  useNotificationUnreadCount,
  type AppNotification,
} from "@/features/notification/notification-client";
import { useI18n } from "@/lib/i18n/client";

interface NotificationBellProps {
  variant?: "header" | "seller";
  isAuthenticated: boolean;
  onSelectSellerOrder?: (shopOrderId: string) => void;
}

const TONE_COLORS: Record<string, { bg: string; color: string; dot: string }> =
  {
    blue: { bg: "#eff6ff", color: "#1d4ed8", dot: "#2563eb" },
    teal: { bg: "#f0fdfa", color: "#0f766e", dot: "#0d9488" },
    green: { bg: "#ecfdf5", color: "#047857", dot: "#10b981" },
    red: { bg: "#fef2f2", color: "#dc2626", dot: "#ef4444" },
    orange: { bg: "#fff7ed", color: "#c2410c", dot: "#f97316" },
    gray: { bg: "#f4f4f5", color: "#52525b", dot: "#71717a" },
  };

export function NotificationBell({
  variant = "header",
  isAuthenticated,
  onSelectSellerOrder,
}: NotificationBellProps) {
  const router = useRouter();
  const { locale, tx } = useI18n();
  const unreadCount = useNotificationUnreadCount(isAuthenticated);
  const [isOpen, setIsOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const loadLatest = useCallback(
    async (silent = false) => {
      if (!isAuthenticated) {
        setItems([]);
        return;
      }
      if (!silent) setIsLoading(true);
      try {
        const page = await fetchNotifications({ limit: 8 });
        setFailed(false);
        setItems(page.items);
      } catch {
        setFailed(true);
        if (!silent) setItems([]);
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    [isAuthenticated],
  );

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      void loadLatest();
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [isOpen, locale, loadLatest]);

  useEffect(() => {
    if (!isOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };
    const handleExternalChange = () => {
      void loadLatest(true);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, handleExternalChange);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener(
        NOTIFICATIONS_CHANGED_EVENT,
        handleExternalChange,
      );
    };
  }, [isOpen, loadLatest]);

  const handleMarkAllRead = async () => {
    if (isMarkingAll) return;
    setIsMarkingAll(true);
    const nowIso = new Date().toISOString();
    setItems((prev) => prev.map((n) => ({ ...n, readAt: n.readAt || nowIso })));
    try {
      if (!(await markAllNotificationsAsRead())) setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setIsMarkingAll(false);
    }
  };

  const handleSelectItem = async (item: AppNotification) => {
    const meta = getNotificationMeta(item, locale);
    if (!item.readAt) {
      const nowIso = new Date().toISOString();
      setItems((prev) =>
        prev.map((n) =>
          n.notificationId === item.notificationId
            ? { ...n, readAt: nowIso }
            : n,
        ),
      );
      void markNotificationAsRead(item.notificationId).catch(() =>
        setFailed(true),
      );
    }
    setIsOpen(false);

    if (variant === "seller" && onSelectSellerOrder && item.shopOrderId) {
      onSelectSellerOrder(item.shopOrderId);
      return;
    }
    router.push(meta.href);
  };

  const handleDeleteItem = async (
    item: AppNotification,
    event: React.MouseEvent,
  ) => {
    event.stopPropagation();
    setItems((prev) =>
      prev.filter((n) => n.notificationId !== item.notificationId),
    );
    if (!(await deleteNotification(item.notificationId).catch(() => false)))
      setFailed(true);
  };

  if (!isAuthenticated) {
    if (variant === "seller") return null;
    return (
      <Link
        aria-label={tx("Thông báo", "Notifications")}
        className="craft-icon-btn"
        href="/login?redirect=/account/notifications"
        title={tx("Thông báo", "Notifications")}
      >
        <svg
          aria-hidden="true"
          fill="none"
          height="19"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
          viewBox="0 0 24 24"
          width="19"
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
      </Link>
    );
  }

  return (
    <div
      ref={containerRef}
      style={{
        position: "relative",
        display: "inline-flex",
        alignItems: "center",
      }}
    >
      <button
        aria-expanded={isOpen}
        aria-haspopup="true"
        aria-label={tx("Thông báo", "Notifications")}
        className={variant === "seller" ? "sc-view-shop-btn" : "craft-icon-btn"}
        onClick={() => setIsOpen((prev) => !prev)}
        style={
          variant === "seller"
            ? { position: "relative", padding: "6px 10px", gap: 6 }
            : {
                position: "relative",
                background: "transparent",
                border: "none",
                padding: 0,
                cursor: "pointer",
              }
        }
        title={tx("Thông báo", "Notifications")}
        type="button"
      >
        <svg
          aria-hidden="true"
          fill="none"
          height={variant === "seller" ? "16" : "19"}
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.8"
          viewBox="0 0 24 24"
          width={variant === "seller" ? "16" : "19"}
        >
          <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.73 21a2 2 0 0 1-3.46 0" />
        </svg>
        {variant === "seller" && (
          <span>{tx("Thông báo", "Notifications")}</span>
        )}
        {unreadCount > 0 && (
          <span
            style={{
              position: variant === "seller" ? "static" : "absolute",
              top: variant === "seller" ? undefined : -7,
              right: variant === "seller" ? undefined : -9,
              minWidth: 16,
              height: 16,
              padding: "0 4px",
              borderRadius: 999,
              background: "#ef4444",
              color: "#ffffff",
              fontSize: 10,
              fontWeight: 700,
              lineHeight: "16px",
              textAlign: "center",
              boxShadow:
                variant === "seller"
                  ? "none"
                  : "0 0 0 1.5px var(--brand, #0e6d65)",
              pointerEvents: "none",
            }}
          >
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={tx("Danh sách thông báo", "Notifications menu")}
          style={{
            position: "absolute",
            top: "calc(100% + 10px)",
            right: 0,
            width: 370,
            maxWidth: "calc(100vw - 24px)",
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: 12,
            boxShadow: "0 16px 40px rgba(15, 23, 42, 0.14)",
            zIndex: 1200,
            overflow: "hidden",
            textAlign: "left",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              padding: "12px 14px",
              borderBottom: "1px solid #f1f5f9",
              background: "#f8fafc",
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
              <span style={{ fontSize: 14, fontWeight: 700, color: "#0f172a" }}>
                {tx("Thông báo", "Notifications")}
              </span>
              {unreadCount > 0 && (
                <span
                  style={{
                    fontSize: 11,
                    fontWeight: 700,
                    color: "#0f766e",
                    background: "#ccfbf1",
                    padding: "2px 7px",
                    borderRadius: 999,
                  }}
                >
                  {unreadCount} {tx("mới", "new")}
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                disabled={isMarkingAll}
                onClick={() => void handleMarkAllRead()}
                style={{
                  border: "none",
                  background: "transparent",
                  color: "#0f766e",
                  fontSize: 12,
                  fontWeight: 600,
                  cursor: isMarkingAll ? "wait" : "pointer",
                  padding: "2px 4px",
                }}
                type="button"
              >
                {tx("Đánh dấu tất cả đã đọc", "Mark all read")}
              </button>
            )}
          </div>

          <div style={{ maxHeight: 380, overflowY: "auto" }}>
            {isLoading && items.length === 0 ? (
              <div
                style={{
                  padding: "28px 16px",
                  textAlign: "center",
                  fontSize: 13,
                  color: "#64748b",
                }}
              >
                {tx("Đang tải thông báo...", "Loading notifications...")}
              </div>
            ) : failed ? (
              <div role="alert" style={{ padding: 16 }}>
                {tx(
                  "Không thể tải thông báo.",
                  "Could not load notifications.",
                )}{" "}
                <button type="button" onClick={() => void loadLatest()}>
                  {tx("Thử lại", "Retry")}
                </button>
              </div>
            ) : items.length === 0 ? (
              <div
                style={{
                  padding: "32px 16px",
                  textAlign: "center",
                  fontSize: 13,
                  color: "#64748b",
                }}
              >
                {tx(
                  "Chưa có thông báo nào. Khi đơn hàng cập nhật trạng thái, thông báo sẽ hiện ở đây.",
                  "No notifications yet. Order status updates will appear here.",
                )}
              </div>
            ) : (
              items.map((item) => {
                const meta = getNotificationMeta(item, locale);
                const tone = TONE_COLORS[meta.tone] ?? TONE_COLORS.gray;
                const isUnread = !item.readAt;
                return (
                  <div
                    key={item.notificationId}
                    onClick={() => void handleSelectItem(item)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        void handleSelectItem(item);
                      }
                    }}
                    role="button"
                    style={{
                      display: "flex",
                      alignItems: "flex-start",
                      gap: 10,
                      width: "100%",
                      padding: "12px 14px",
                      border: "none",
                      borderBottom: "1px solid #f1f5f9",
                      background: isUnread ? "#f0fdfa" : "#ffffff",
                      textAlign: "left",
                      cursor: "pointer",
                    }}
                    tabIndex={0}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: "50%",
                        background: isUnread ? tone.dot : "transparent",
                        marginTop: 6,
                        flexShrink: 0,
                      }}
                    />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: 8,
                          marginBottom: 4,
                        }}
                      >
                        <span
                          style={{
                            fontSize: 11.5,
                            fontWeight: 700,
                            padding: "2px 7px",
                            borderRadius: 6,
                            background: tone.bg,
                            color: tone.color,
                          }}
                        >
                          {meta.title}
                        </span>
                        <div
                          style={{
                            display: "inline-flex",
                            alignItems: "center",
                            gap: 6,
                            flexShrink: 0,
                          }}
                        >
                          <span
                            style={{
                              fontSize: 11,
                              color: "#94a3b8",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {formatNotificationTime(item.createdAt, locale)}
                          </span>
                          <button
                            aria-label={tx(
                              "Xóa thông báo",
                              "Delete notification",
                            )}
                            onClick={(e) => void handleDeleteItem(item, e)}
                            style={{
                              border: "none",
                              background: "transparent",
                              color: "#94a3b8",
                              fontSize: 15,
                              lineHeight: 1,
                              padding: "0 2px",
                              cursor: "pointer",
                            }}
                            title={tx("Xóa thông báo", "Delete notification")}
                            type="button"
                          >
                            ×
                          </button>
                        </div>
                      </div>
                      <p
                        style={{
                          margin: 0,
                          fontSize: 13,
                          lineHeight: 1.45,
                          color: isUnread ? "#0f172a" : "#475569",
                          fontWeight: isUnread ? 600 : 400,
                          wordBreak: "break-word",
                        }}
                      >
                        {formatNotificationMessage(item, locale)}
                      </p>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div
            style={{
              padding: "10px 14px",
              borderTop: "1px solid #f1f5f9",
              background: "#f8fafc",
              textAlign: "center",
            }}
          >
            <Link
              href="/account/notifications"
              onClick={() => setIsOpen(false)}
              style={{
                fontSize: 12.5,
                fontWeight: 700,
                color: "#0f766e",
                textDecoration: "none",
              }}
            >
              {tx("Xem tất cả thông báo →", "View all notifications →")}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
