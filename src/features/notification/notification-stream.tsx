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
import { useEffect } from "react";
import { io, type Socket } from "socket.io-client";
import {
  getStoredSession,
  getSessionAccessToken,
  hasAuthSession,
} from "@/features/user/auth-client";
import {
  resolveMessagingSocketBaseUrl,
  buildSocketAuthPayload,
} from "@/features/messaging/messaging-socket";
import { useI18n } from "@/lib/i18n/client";
import { showToast } from "@/lib/toast";
import { useMockData } from "@/lib/api/data-source";
import {
  emitNotificationsChanged,
  fetchNotifications,
  getNotificationMeta,
} from "./notification-client";

export function NotificationStream() {
  const { locale, tx } = useI18n();
  useEffect(() => {
    if (useMockData) return;
    let socket: Socket | undefined,
      account = "",
      lastId = "",
      timer: number | undefined;
    const sync = () => {
      const session = getStoredSession();
      const next = hasAuthSession(session) ? (session?.user.userId ?? "") : "";
      if (account === next && socket?.active) return;
      socket?.disconnect();
      socket = undefined;
      account = next;
      lastId = "";
      if (!account) return;
      const current = io(resolveMessagingSocketBaseUrl() + "/messaging", {
        transports: ["websocket"],
        withCredentials: true,
        reconnectionDelayMax: 15000,
        auth: (done) =>
          done(
            buildSocketAuthPayload(
              locale,
              getSessionAccessToken(getStoredSession()),
            ),
          ),
      });
      socket = current;
      current.on("sync.required", emitNotificationsChanged);
      current.on("notification.changed", (event: { id?: string }) => {
        if (socket !== current || account !== getStoredSession()?.user.userId)
          return;
        window.clearTimeout(timer);
        timer = window.setTimeout(emitNotificationsChanged, 150);
        if (!event.id || lastId === event.id || document.hidden) return;
        lastId = event.id;
        void fetchNotifications({ limit: 8 })
          .then((page) => {
            const item = page.items.find((i) => i.notificationId === event.id);
            if (
              socket !== current ||
              !item ||
              item.readAt ||
              account !== getStoredSession()?.user.userId
            )
              return;
            const meta = getNotificationMeta(item, locale);
            showToast(meta.title, {
              durationMs: 3000,
              action: { label: tx("Xem", "View"), href: meta.href },
            });
          })
          .catch(() => {});
      });
    };
    const refresh = () => {
      if (!document.hidden) {
        sync();
        if (account) emitNotificationsChanged();
      }
    };
    sync();
    const fallback = window.setInterval(() => {
      if (!socket?.connected) refresh();
    }, 25000);
    window.addEventListener("auth-changed", sync);
    window.addEventListener("storage", sync);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.removeEventListener("auth-changed", sync);
      window.removeEventListener("storage", sync);
      document.removeEventListener("visibilitychange", refresh);
      window.clearInterval(fallback);
      window.clearTimeout(timer);
      socket?.disconnect();
      socket = undefined;
    };
  }, [locale, tx]);
  return null;
}
