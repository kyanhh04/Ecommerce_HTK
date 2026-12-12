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

import React from "react";
import type { SupportedLocale } from "@/lib/i18n/client";
import { formatDateTime, type NotificationItem } from "./account-dashboard-helpers";

export type NotificationFilterTab = "ALL" | "ORDERS" | "PROMO" | "SYSTEM";

interface AccountNotificationsTabProps {
  locale: SupportedLocale;
  tx: (vi: string, en: string) => string;
  isLoading: boolean;
  activeTab: NotificationFilterTab;
  onSelectTab: (tab: NotificationFilterTab) => void;
  hasUnread: boolean;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onOpenNotification: (item: NotificationItem) => void;
  onDeleteNotification: (item: NotificationItem) => void;
}

export function AccountNotificationsTab({
  locale,
  tx,
  isLoading,
  activeTab,
  onSelectTab,
  hasUnread,
  notifications,
  onMarkAllRead,
  onOpenNotification,
  onDeleteNotification,
}: AccountNotificationsTabProps) {
  return (
    <div className="notif-list-view-wrap">
      <div className="address-header-row">
        <h1 className="address-main-title">{tx("Thông báo", "Notifications")}</h1>
        {hasUnread && (
          <button
            className="order-btn-outline"
            onClick={onMarkAllRead}
            type="button"
          >
            {tx("Đánh dấu đã đọc", "Mark all read")}
          </button>
        )}
      </div>

      <div className="notif-tabs-bar">
        {(
          [
            { key: "ALL", label: tx("Tất cả", "All") },
            { key: "ORDERS", label: tx("Đơn hàng", "Orders") },
            { key: "PROMO", label: tx("Khuyến mãi", "Promotions") },
            { key: "SYSTEM", label: tx("Hệ thống", "System") },
          ] as const
        ).map((tab) => (
          <button
            className={`notif-tab-btn ${activeTab === tab.key ? "is-active" : ""}`}
            key={tab.key}
            onClick={() => onSelectTab(tab.key)}
            type="button"
          >
            {tab.label}
          </button>
        ))}
      </div>

      {isLoading ? (
        <div className="account-empty-box">
          {tx("Đang tải thông báo...", "Loading notifications...")}
        </div>
      ) : notifications.length === 0 ? (
        <div className="account-empty-box">
          {tx("Chưa có thông báo nào.", "No notifications yet.")}
        </div>
      ) : (
        <div className="notif-cards-stack">
          {notifications.map((item) => (
            <div
              className={`notif-card-row ${item.isRead ? "" : "is-unread"}`}
              key={item.id}
              onClick={() => onOpenNotification(item)}
              style={{ cursor: item.href ? "pointer" : "default" }}
            >
              {!item.isRead && <div className="notif-dot-unread" />}
              <div className="notif-card-content">
                <div className="notif-card-top">
                  <h3 className="notif-card-title">{item.title}</h3>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span className="notif-time-label">
                      {formatDateTime(item.createdAt, locale)}
                    </span>
                    <button
                      aria-label={tx("Xóa thông báo", "Delete notification")}
                      className="address-action-btn is-delete"
                      onClick={(e) => {
                        e.stopPropagation();
                        onDeleteNotification(item);
                      }}
                      style={{ fontSize: 12, padding: "2px 6px" }}
                      type="button"
                    >
                      ✕
                    </button>
                  </div>
                </div>
                <p className="notif-card-text">{item.message}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
