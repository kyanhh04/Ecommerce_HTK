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

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";
import { showToast } from "@/lib/toast";
import { Preferences } from "@/features/notification/preferences";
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
import "@/styles/notification-center.css";

export type NotificationFilterTab =
  "ALL" | NonNullable<AppNotification["category"]>;
function day(iso: string) {
  const today = new Date(),
    yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  const date = new Date(iso).toDateString();
  return date === today.toDateString()
    ? 0
    : date === yesterday.toDateString()
      ? 1
      : 2;
}

export function AccountNotificationsTab() {
  const { locale, tx } = useI18n();
  const router = useRouter();
  const [tab, setTab] = useState<NotificationFilterTab>("ALL");
  const [unread, setUnread] = useState(false);
  const [settings, setSettings] = useState(false);
  const count = useNotificationUnreadCount(true);
  const [items, setItems] = useState<AppNotification[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true),
    [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const request = useRef(0);
  const depth = useRef(1);
  const load = useCallback(
    async (mode: "reset" | "more" | "refresh", start?: string | null) => {
      const seq = ++request.current;
      if (mode === "reset") {
        depth.current = 1;
        setItems([]);
        setCursor(null);
      }
      if (mode !== "refresh") setLoading(true);
      setFailed(false);
      try {
        let next = start ?? null;
        const rows: AppNotification[] = [];
        const pages = mode === "refresh" ? depth.current : 1;
        for (let page = 0; page < pages; page++) {
          const result = await fetchNotifications({
            limit: 20,
            cursor: next,
            category: tab === "ALL" ? undefined : tab,
            unread,
          });
          if (seq !== request.current) return;
          rows.push(...result.items);
          next = result.nextCursor;
          if (!next) break;
        }
        if (mode === "more") depth.current++;
        setItems((old) =>
          Array.from(
            new Map(
              [...(mode === "more" ? old : []), ...rows].map((i) => [
                i.notificationId,
                i,
              ]),
            ).values(),
          ),
        );
        setCursor(next);
      } catch {
        if (seq === request.current) setFailed(true);
      } finally {
        if (seq === request.current) setLoading(false);
      }
    },
    [tab, unread],
  );
  useEffect(() => {
    request.current++;
    const timer = window.setTimeout(() => void load("reset"), 0);
    const refresh = () => void load("refresh");
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, refresh);
    };
  }, [load, locale]);
  async function mutate(action: () => Promise<unknown>, href?: string) {
    if (busy) return;
    setBusy(true);
    try {
      if (!(await action())) throw new Error();
      if (href) router.push(href);
    } catch {
      showToast(
        tx(
          "Không thể cập nhật thông báo. Hãy thử lại.",
          "Update failed. Try again.",
        ),
        { tone: "error" },
      );
    } finally {
      setBusy(false);
    }
  }
  const tabs = {
    ALL: tx("Tất cả", "All"),
    ORDERS: tx("Đơn hàng", "Orders"),
    PROMO: tx("Khuyến mãi", "Promotions"),
    LOYALTY: tx("Điểm thưởng", "Rewards"),
    SYSTEM: tx("Hệ thống", "System"),
  };
  const headings = [
    tx("Hôm nay", "Today"),
    tx("Hôm qua", "Yesterday"),
    tx("Trước đó", "Earlier"),
  ];
  return (
    <section className="nc">
      <div className="nc-row">
        <h1>
          {tx("Thông báo", "Notifications")}{" "}
          {count > 0 && <small>({count})</small>}
        </h1>
        <button
          type="button"
          aria-expanded={settings}
          onClick={() => setSettings((v) => !v)}
        >
          {settings
            ? tx("Quay lại danh sách", "Back to inbox")
            : tx("Cài đặt", "Settings")}
        </button>
      </div>
      {settings ? (
        <Preferences />
      ) : (
        <>
          <div className="nc-tabs">
            {(Object.keys(tabs) as NotificationFilterTab[]).map((key) => (
              <button
                type="button"
                aria-pressed={tab === key}
                key={key}
                onClick={() => setTab(key)}
              >
                {tabs[key]}
              </button>
            ))}
          </div>
          <div className="nc-row">
            <label>
              <input
                type="checkbox"
                checked={unread}
                onChange={(e) => setUnread(e.target.checked)}
              />
              {tx("Chỉ hiện chưa đọc", "Unread only")}
            </label>
            {count > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => void mutate(markAllNotificationsAsRead)}
              >
                {tx("Đánh dấu tất cả đã đọc", "Mark all as read")}
              </button>
            )}
          </div>
          {items.map((item, index) => {
            const meta = getNotificationMeta(item, locale),
              key = item.notificationId;
            const group = day(item.createdAt);
            const image = item.params?.image;
            const action = meta.href.startsWith("/seller")
              ? tx("Mở kênh người bán", "Seller center")
              : meta.href.startsWith("/orders/")
                ? tx("Xem đơn hàng", "View order")
                : item.category === "LOYALTY"
                  ? tx("Xem điểm", "Rewards")
                  : tx("Xem chi tiết", "View details");
            return (
              <div key={key}>
                {(!index || group !== day(items[index - 1].createdAt)) && (
                  <h2>{headings[group]}</h2>
                )}
                <article className={item.readAt ? "" : "nc-new"}>
                  <button
                    className="nc-open"
                    type="button"
                    disabled={busy}
                    onClick={() =>
                      void mutate(
                        () =>
                          item.readAt
                            ? Promise.resolve(true)
                            : markNotificationAsRead(key),
                        meta.href,
                      )
                    }
                  >
                    {typeof image === "string" &&
                      (/^\/(?!\/)[a-zA-Z0-9_./-]+\.(?:png|webp|jpe?g|avif)$/i.test(
                        image,
                      ) ||
                        /^https?:\/\/(?:localhost:9000|127\.0\.0\.1:9000|images\.unsplash\.com)\//i.test(
                          image,
                        )) && (
                        <Image
                          src={image}
                          width={64}
                          height={64}
                          alt={meta.title}
                        />
                      )}
                    <span className="nc-copy">
                      <strong>
                        {meta.title} {meta.shortOrderId}
                      </strong>
                      <span>{formatNotificationMessage(item, locale)}</span>
                      <span className="nc-meta">
                        <time dateTime={item.createdAt}>
                          {formatNotificationTime(item.createdAt, locale)}
                        </time>
                        {meta.href !== "/account/notifications" && (
                          <b>{action}</b>
                        )}
                      </span>
                    </span>
                  </button>
                  <button
                    disabled={busy}
                    aria-label={
                      tx("Xóa thông báo", "Delete notification") +
                      " " +
                      meta.title
                    }
                    type="button"
                    onClick={() => void mutate(() => deleteNotification(key))}
                  >
                    ×
                  </button>
                </article>
              </div>
            );
          })}
          {loading ? (
            <div
              className="nc-skeleton"
              role="status"
              aria-label={tx("Đang tải thông báo", "Loading notifications")}
            />
          ) : failed ? (
            <div className="nc-empty" role="alert">
              {tx("Không tải được thông báo.", "Could not load notifications.")}{" "}
              <button onClick={() => void load("refresh")}>
                {tx("Thử lại", "Retry")}
              </button>
            </div>
          ) : !items.length ? (
            <div className="nc-empty">
              {unread
                ? tx(
                    "Bạn đã đọc hết thông báo trong mục này.",
                    "No unread notifications.",
                  )
                : tx("Chưa có thông báo nào.", "No notifications yet.")}
            </div>
          ) : (
            cursor && (
              <button
                className="nc-more"
                type="button"
                onClick={() => void load("more", cursor)}
              >
                {tx("Xem thêm", "Load more")}
              </button>
            )
          )}
        </>
      )}
    </section>
  );
}
