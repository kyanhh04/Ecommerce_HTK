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

import { useEffect, useState } from "react";
import { authFetch } from "@/lib/api/client";
import type { SupportedLocale } from "@/lib/i18n/client";

export interface AppNotification {
  notificationId: string;
  checkoutId: string | null;
  category?: "ORDERS" | "PROMO" | "LOYALTY" | "SYSTEM";
  shopOrderId?: string;
  messageKey: string;
  params: Record<string, string | number>;
  message: string;
  locale: string;
  createdAt: string;
  readAt: string | null;
}

export interface NotificationPageResponse {
  items: AppNotification[];
  nextCursor: string | null;
}

export type NotificationCategory =
  "ORDERS" | "PAYMENT" | "PROMOTION" | "MESSAGE" | "SYSTEM";

export interface NotificationDisplayMeta {
  title: string;
  category: NotificationCategory;
  tone: "blue" | "teal" | "green" | "red" | "orange" | "gray";
  href: string;
  shortOrderId: string | null;
}

export const NOTIFICATIONS_CHANGED_EVENT = "notifications-changed";

export function emitNotificationsChanged(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED_EVENT));
  }
}

export async function fetchNotifications(options?: {
  limit?: number;
  cursor?: string | null;
  category?: AppNotification["category"];
  unread?: boolean;
}): Promise<NotificationPageResponse> {
  const params = new URLSearchParams();
  const limit = Math.min(100, Math.max(1, options?.limit ?? 20));
  params.set("limit", String(limit));
  if (options?.category) params.set("category", options.category);
  if (options?.unread) params.set("unread", "true");
  if (options?.cursor) {
    params.set("cursor", options.cursor);
  }

  const res = await authFetch(`/v1/notifications?${params.toString()}`, {
    method: "GET",
    cache: "no-store",
  });

  if (!res.ok) {
    throw new Error("Không thể tải thông báo.");
  }

  const data = (await res.json()) as Partial<NotificationPageResponse>;
  return {
    items: Array.isArray(data.items) ? data.items : [],
    nextCursor: typeof data.nextCursor === "string" ? data.nextCursor : null,
  };
}

export async function fetchUnreadNotificationCount(): Promise<number> {
  const res = await authFetch("/v1/notifications/unread-count", {
    method: "GET",
    cache: "no-store",
  });
  if (!res.ok) {
    return 0;
  }
  const data = (await res.json()) as { unreadCount?: unknown };
  const value = Number(data.unreadCount ?? 0);
  return Number.isFinite(value) && value > 0 ? value : 0;
}

export async function markNotificationAsRead(
  notificationId: string,
): Promise<{ notificationId: string; readAt: string } | null> {
  const res = await authFetch(
    `/v1/notifications/${encodeURIComponent(notificationId)}/read`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    },
  );
  if (!res.ok) {
    return null;
  }
  const data = (await res.json()) as { notificationId: string; readAt: string };
  emitNotificationsChanged();
  return data;
}

export async function markAllNotificationsAsRead(): Promise<{
  updatedCount: number;
  readAt: string;
} | null> {
  const res = await authFetch("/v1/notifications/read-all", {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({}),
  });
  if (!res.ok) {
    return null;
  }
  const data = (await res.json()) as { updatedCount: number; readAt: string };
  emitNotificationsChanged();
  return data;
}

export async function deleteNotification(
  notificationId: string,
): Promise<boolean> {
  const res = await authFetch(
    `/v1/notifications/${encodeURIComponent(notificationId)}`,
    {
      method: "DELETE",
    },
  );
  if (!res.ok) {
    return false;
  }
  emitNotificationsChanged();
  return true;
}

export async function deleteAllNotifications(): Promise<number | null> {
  const res = await authFetch("/v1/notifications", {
    method: "DELETE",
  });
  if (!res.ok) {
    return null;
  }
  const data = (await res.json()) as { deletedCount?: number };
  emitNotificationsChanged();
  return typeof data.deletedCount === "number" ? data.deletedCount : 0;
}

export function formatNotificationMessage(
  item: AppNotification,
  locale: SupportedLocale,
): string {
  const isEn = locale === "en";
  if (typeof item.params?.body === "string") return item.params.body;
  const rawMessage =
    typeof item.message === "string" ? item.message.trim() : "";
  if (
    rawMessage &&
    !rawMessage.startsWith("notifications.") &&
    (!item.locale || item.locale === locale)
  ) {
    return rawMessage;
  }

  const params = item.params ?? {};
  const str = (key: string, fallback = "") => {
    const val = params[key];
    return val !== undefined && val !== null ? String(val) : fallback;
  };
  const orderId = str("shopOrderId", item.shopOrderId ?? "");
  const amount = str("amountVnd", str("refundAmountVnd", "0"));
  const points = str("points", "0");
  const balance = str("balanceAfter", "0");

  switch (item.messageKey) {
    case "notifications.order.confirmed":
      return isEn
        ? `Order ${orderId} has been confirmed.`
        : `Đơn hàng ${orderId} đã được xác nhận.`;
    case "notifications.order.packing":
      return isEn
        ? `Order ${orderId} is being packed.`
        : `Đơn hàng ${orderId} đang được đóng gói.`;
    case "notifications.order.shipping":
      return isEn
        ? `Order ${orderId} is being shipped.`
        : `Đơn hàng ${orderId} đang được giao.`;
    case "notifications.order.delivered":
      return isEn
        ? `Order ${orderId} has been delivered.`
        : `Đơn hàng ${orderId} đã được giao.`;
    case "notifications.order.cancelled":
      return isEn
        ? `Order ${orderId} has been cancelled.`
        : `Đơn hàng ${orderId} đã được hủy.`;
    case "notifications.refunded":
      return isEn
        ? `Your payment has been refunded ${amount} VND.`
        : `Đã hoàn ${amount} VND cho giao dịch của bạn.`;
    case "notifications.order.review_reminder":
      return isEn
        ? `Order ${orderId} was delivered. Share your product review!`
        : `Đơn hàng ${orderId} đã giao thành công. Hãy chia sẻ đánh giá sản phẩm của bạn nhé!`;
    case "notifications.seller.new_order":
      return isEn
        ? `Your shop received a new order ${orderId} worth ${amount} VND.`
        : `Shop của bạn có đơn hàng mới ${orderId} trị giá ${amount} VND cần xử lý.`;
    case "notifications.seller.order_cancelled":
      return isEn
        ? `The buyer cancelled order ${orderId} in your shop.`
        : `Người mua đã hủy đơn hàng ${orderId} tại shop của bạn.`;
    case "notifications.payment.succeeded":
      return isEn
        ? `Payment of ${amount} VND (${str("paymentMethod")}) for order ${orderId} succeeded.`
        : `Thanh toán ${amount} VND (${str("paymentMethod")}) cho đơn hàng ${orderId} thành công.`;
    case "notifications.payment.failed":
      return isEn
        ? `Payment for order ${orderId} failed. Please try again.`
        : `Thanh toán cho đơn hàng ${orderId} không thành công. Vui lòng thử lại.`;
    case "notifications.payment.reminder":
      return isEn
        ? `Order ${orderId} is awaiting payment of ${amount} VND. Complete before expiry.`
        : `Đơn hàng ${orderId} đang chờ thanh toán ${amount} VND. Vui lòng hoàn tất trước khi hết hạn.`;
    case "notifications.voucher.claimed":
      return isEn
        ? `You saved voucher ${str("voucherCode")} (${str("discountText")}).`
        : `Bạn đã lưu thành công mã giảm giá ${str("voucherCode")} (${str("discountText")}).`;
    case "notifications.voucher.expiring":
      return isEn
        ? `Voucher ${str("voucherCode")} expires within 24 hours. Use it now!`
        : `Mã giảm giá ${str("voucherCode")} sắp hết hạn trong 24 giờ tới. Dùng ngay nhé!`;
    case "notifications.message.new":
      return isEn
        ? `New message from ${str("senderName")}: "${str("preview")}".`
        : `Bạn có tin nhắn mới từ ${str("senderName")}: "${str("preview")}".`;
    case "notifications.shop.approved":
      return isEn
        ? `Your shop "${str("shopName")}" has been approved! You can start listing products.`
        : `Gian hàng "${str("shopName")}" đã được duyệt! Bạn có thể bắt đầu đăng bán sản phẩm.`;
    case "notifications.shop.rejected":
      return isEn
        ? `Your shop application "${str("shopName")}" was rejected. Reason: ${str("reason")}.`
        : `Yêu cầu mở gian hàng "${str("shopName")}" chưa được duyệt. Lý do: ${str("reason")}.`;
    case "notifications.account.password_changed":
      return isEn
        ? `Your account password was changed at ${str("changedAt")}. Contact support if this was not you.`
        : `Mật khẩu tài khoản của bạn vừa được thay đổi lúc ${str("changedAt")}. Nếu không phải bạn, hãy liên hệ hỗ trợ ngay.`;
    case "notifications.loyalty.loyalty_unlocked":
    case "notifications.loyalty.earned":
      return isEn
        ? `You received +${points} available loyalty points (balance: ${balance} pts).`
        : `Bạn đã nhận +${points} điểm tích lũy khả dụng (số dư: ${balance} điểm).`;
    case "notifications.loyalty.loyalty_tier_up":
      return isEn
        ? `Congratulations! Your membership tier has been upgraded (balance: ${balance} pts).`
        : `Chúc mừng! Bạn vừa thăng hạng thành viên mới (số dư: ${balance} điểm).`;
    case "notifications.loyalty.loyalty_redeemed":
      return isEn
        ? `You redeemed loyalty points for a voucher (remaining balance: ${balance} pts).`
        : `Bạn đã đổi điểm lấy voucher thành công (số dư còn: ${balance} điểm).`;
    case "notifications.loyalty.loyalty_admin_adjust":
      return isEn
        ? `Admin adjusted your loyalty points by ${points} (balance: ${balance} pts).`
        : `Quản trị viên đã điều chỉnh ${points} điểm tích lũy (số dư: ${balance} điểm).`;
    case "notifications.loyalty.checkin":
      return isEn
        ? `Daily check-in reward: +${points} points (balance: ${balance} pts).`
        : `Điểm danh hàng ngày thành công: +${points} điểm (số dư: ${balance} điểm).`;
    case "notifications.loyalty.review_bonus":
      return isEn
        ? `Thank you for your review! You earned +${points} loyalty points.`
        : `Cảm ơn bạn đã đánh giá! Bạn nhận được +${points} điểm tích lũy.`;
    default:
      return (
        rawMessage || str("note") || getNotificationMeta(item, locale).title
      );
  }
}

export function getNotificationMeta(
  item: AppNotification,
  locale: SupportedLocale,
): NotificationDisplayMeta {
  const isEn = locale === "en";
  const shortOrderId = item.shopOrderId
    ? `#${item.shopOrderId.slice(0, 8).toUpperCase()}`
    : null;
  if (typeof item.params?.title === "string") {
    const link = item.params.href;
    return {
      title: item.params.title,
      shortOrderId,
      tone: "teal",
      category:
        item.category === "ORDERS"
          ? "ORDERS"
          : item.category === "PROMO"
            ? "PROMOTION"
            : "SYSTEM",
      href:
        typeof link === "string" && /^\/(?!\/)[^\\\s]*$/.test(link)
          ? link
          : "/account/notifications",
    };
  }
  const href = item.shopOrderId
    ? `/orders/${encodeURIComponent(item.shopOrderId)}`
    : "/account/orders";

  switch (item.messageKey) {
    case "notifications.order.confirmed":
      return {
        title: isEn ? "Order placed" : "Đặt hàng thành công",
        category: "ORDERS",
        tone: "blue",
        href,
        shortOrderId,
      };
    case "notifications.order.packing":
      return {
        title: isEn ? "Order packing" : "Đơn hàng đang đóng gói",
        category: "ORDERS",
        tone: "blue",
        href,
        shortOrderId,
      };
    case "notifications.order.shipping":
      return {
        title: isEn ? "Order in transit" : "Đơn hàng đang giao",
        category: "ORDERS",
        tone: "teal",
        href,
        shortOrderId,
      };
    case "notifications.order.delivered":
      return {
        title: isEn ? "Order delivered" : "Giao hàng thành công",
        category: "ORDERS",
        tone: "green",
        href,
        shortOrderId,
      };
    case "notifications.order.cancelled":
      return {
        title: isEn ? "Order cancelled" : "Đơn hàng đã hủy",
        category: "ORDERS",
        tone: "red",
        href,
        shortOrderId,
      };
    case "notifications.refunded":
      return {
        title: isEn ? "Refund processed" : "Hoàn tiền thành công",
        category: "PAYMENT",
        tone: "orange",
        href,
        shortOrderId,
      };
    case "notifications.order.review_reminder":
      return {
        title: isEn ? "Rate your order" : "Nhắc đánh giá sản phẩm",
        category: "ORDERS",
        tone: "green",
        href,
        shortOrderId,
      };
    case "notifications.seller.new_order":
      return {
        title: isEn ? "New shop order" : "Shop có đơn hàng mới",
        category: "ORDERS",
        tone: "teal",
        href: "/seller",
        shortOrderId,
      };
    case "notifications.seller.order_cancelled":
      return {
        title: isEn ? "Buyer cancelled order" : "Người mua đã hủy đơn",
        category: "ORDERS",
        tone: "red",
        href: "/seller",
        shortOrderId,
      };
    case "notifications.payment.succeeded":
      return {
        title: isEn ? "Payment succeeded" : "Thanh toán thành công",
        category: "PAYMENT",
        tone: "green",
        href,
        shortOrderId,
      };
    case "notifications.payment.failed":
      return {
        title: isEn ? "Payment failed" : "Thanh toán thất bại",
        category: "PAYMENT",
        tone: "red",
        href,
        shortOrderId,
      };
    case "notifications.payment.reminder":
      return {
        title: isEn ? "Payment reminder" : "Nhắc thanh toán đơn hàng",
        category: "PAYMENT",
        tone: "orange",
        href,
        shortOrderId,
      };
    case "notifications.voucher.claimed":
      return {
        title: isEn ? "Voucher saved" : "Đã lưu mã giảm giá",
        category: "PROMOTION",
        tone: "teal",
        href: "/account/vouchers",
        shortOrderId: null,
      };
    case "notifications.voucher.expiring":
      return {
        title: isEn ? "Voucher expiring soon" : "Voucher sắp hết hạn",
        category: "PROMOTION",
        tone: "orange",
        href: "/account/vouchers",
        shortOrderId: null,
      };
    case "notifications.loyalty.expiring":
    case "notifications.loyalty.loyalty_expiring":
      return {
        title: isEn
          ? "Loyalty points expiring soon"
          : "Điểm tích lũy sắp hết hạn",
        category: "PROMOTION",
        tone: "orange",
        href: "/account/loyalty",
        shortOrderId: null,
      };
    case "notifications.loyalty.earned":
    case "notifications.loyalty.loyalty_unlocked":
      return {
        title: isEn ? "Loyalty points unlocked" : "Điểm tích lũy đã khả dụng",
        category: "PROMOTION",
        tone: "green",
        href: "/account/loyalty",
        shortOrderId,
      };
    case "notifications.loyalty.loyalty_tier_up":
      return {
        title: isEn
          ? "Membership tier upgraded"
          : "Chúc mừng thăng hạng thành viên",
        category: "PROMOTION",
        tone: "green",
        href: "/account/loyalty",
        shortOrderId: null,
      };
    case "notifications.loyalty.loyalty_redeemed":
      return {
        title: isEn
          ? "Voucher redeemed with points"
          : "Đổi điểm lấy voucher thành công",
        category: "PROMOTION",
        tone: "teal",
        href: "/account/loyalty",
        shortOrderId: null,
      };
    case "notifications.loyalty.loyalty_admin_adjust":
      return {
        title: isEn
          ? "Loyalty points adjusted"
          : "Cập nhật số dư điểm tích lũy",
        category: "SYSTEM",
        tone: "blue",
        href: "/account/loyalty",
        shortOrderId: null,
      };
    case "notifications.loyalty.checkin":
      return {
        title: isEn ? "Daily check-in reward" : "Thưởng điểm danh hàng ngày",
        category: "PROMOTION",
        tone: "green",
        href: "/account/loyalty",
        shortOrderId: null,
      };
    case "notifications.message.new":
      return {
        title: isEn ? "New message" : "Tin nhắn mới",
        category: "MESSAGE",
        tone: "blue",
        href: "/messages",
        shortOrderId: null,
      };
    case "notifications.shop.approved":
      return {
        title: isEn ? "Shop approved" : "Gian hàng đã được duyệt",
        category: "SYSTEM",
        tone: "green",
        href: "/seller",
        shortOrderId: null,
      };
    case "notifications.shop.rejected":
      return {
        title: isEn ? "Shop application rejected" : "Hồ sơ mở shop bị từ chối",
        category: "SYSTEM",
        tone: "red",
        href: "/seller",
        shortOrderId: null,
      };
    case "notifications.account.password_changed":
      return {
        title: isEn ? "Password changed" : "Bảo mật tài khoản",
        category: "SYSTEM",
        tone: "gray",
        href: "/account/password",
        shortOrderId: null,
      };
    default:
      return {
        title: isEn ? "System notification" : "Thông báo hệ thống",
        category: "SYSTEM",
        tone: "gray",
        href,
        shortOrderId,
      };
  }
}

export function formatNotificationTime(
  iso: string,
  locale: SupportedLocale,
): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  const isEn = locale === "en";

  if (diffMin < 1) {
    return isEn ? "Just now" : "Vừa xong";
  }
  if (diffMin < 60) {
    return isEn ? `${diffMin}m ago` : `${diffMin} phút trước`;
  }
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) {
    return isEn ? `${diffHours}h ago` : `${diffHours} giờ trước`;
  }
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) {
    return isEn ? `${diffDays}d ago` : `${diffDays} ngày trước`;
  }
  return date.toLocaleString(isEn ? "en-US" : "vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function useNotificationUnreadCount(
  enabled: boolean,
  pollMs: number = 120_000,
): number {
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!enabled) {
      return;
    }

    let active = true;

    const refresh = async () => {
      if (
        typeof document !== "undefined" &&
        document.visibilityState === "hidden"
      ) {
        return;
      }
      try {
        const count = await fetchUnreadNotificationCount();
        if (active) setUnreadCount(count);
      } catch {
        // Ignore transient network errors
      }
    };

    const initialTimer = window.setTimeout(() => {
      void refresh();
    }, 0);
    const timer = window.setInterval(() => {
      void refresh();
    }, pollMs);

    const handleRefreshEvent = () => {
      void refresh();
    };

    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, handleRefreshEvent);
    window.addEventListener("focus", handleRefreshEvent);
    document.addEventListener("visibilitychange", handleRefreshEvent);

    return () => {
      active = false;
      window.clearTimeout(initialTimer);
      window.clearInterval(timer);
      window.removeEventListener(
        NOTIFICATIONS_CHANGED_EVENT,
        handleRefreshEvent,
      );
      window.removeEventListener("focus", handleRefreshEvent);
      document.removeEventListener("visibilitychange", handleRefreshEvent);
    };
  }, [enabled, pollMs]);

  return enabled ? unreadCount : 0;
}
