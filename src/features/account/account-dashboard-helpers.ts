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

import type { SupportedLocale } from "@/lib/i18n/client";

export interface RealAddressItem {
  id: string;
  receiverName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  isDefault: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: "ORDERS" | "PROMO" | "SYSTEM";
  createdAt: string;
  isRead: boolean;
  href?: string;
}

export interface VoucherItem {
  code: string;
  title: string;
  category: "FREESHIP" | "DISCOUNT" | "EXPIRED";
  expiresAt?: string;
  claimNote?: string | null;
}

export type AccountSidebarTab =
  | "profile"
  | "address"
  | "password"
  | "privacy"
  | "orders"
  | "notifications"
  | "vouchers"
  | "loyalty"
  | "favorites";

export type OrderFilterTab =
  | "ALL"
  | "WAITING_PAYMENT"
  | "WAITING_CONFIRM"
  | "SHIPPING"
  | "COMPLETED"
  | "RATING"
  | "CANCELLED";

export interface OrderReviewItem {
  rating: number;
  comment: string;
  tags: string[];
  createdAt: string;
}

export const STORAGE_KEY_ORDER_REVIEWS = "app_order_reviews";

export const VALID_ACCOUNT_TABS: AccountSidebarTab[] = [
  "profile",
  "address",
  "password",
  "privacy",
  "orders",
  "notifications",
  "vouchers",
  "loyalty",
  "favorites",
];

export const TAB_ROUTE_MAP: Record<AccountSidebarTab, string> = {
  profile: "/account",
  address: "/account/address",
  password: "/account/password",
  privacy: "/account/privacy",
  orders: "/account/orders",
  notifications: "/account/notifications",
  vouchers: "/account/vouchers",
  loyalty: "/account/loyalty",
  favorites: "/account?tab=favorites",
};

export function parseGender(gender?: string | null): "Nam" | "Nữ" | "Khác" {
  if (gender === "FEMALE" || (gender as string) === "Nữ") return "Nữ";
  if (gender === "OTHER" || (gender as string) === "Khác") return "Khác";
  return "Nam";
}

export function toApiGender(
  gender: "Nam" | "Nữ" | "Khác",
): "MALE" | "FEMALE" | "OTHER" {
  if (gender === "Nữ") return "FEMALE";
  if (gender === "Khác") return "OTHER";
  return "MALE";
}

export function parseDob(dob?: string | null): {
  day: string;
  month: string;
  year: string;
} {
  if (dob) {
    const parts = dob.split("T")[0].split("-");
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      return {
        year: parts[0],
        month: parts[1].padStart(2, "0"),
        day: parts[2].padStart(2, "0"),
      };
    }
    const d = new Date(dob);
    if (!isNaN(d.getTime())) {
      return {
        day: String(d.getDate()).padStart(2, "0"),
        month: String(d.getMonth() + 1).padStart(2, "0"),
        year: String(d.getFullYear()),
      };
    }
  }
  return { day: "", month: "", year: "" };
}

export function getReviewQuickTags(locale: SupportedLocale): string[] {
  if (locale === "en") {
    return [
      "Excellent product quality",
      "Carefully packaged",
      "Fast delivery",
      "Matches description",
      "Great shop service",
    ];
  }
  return [
    "Chất lượng sản phẩm tuyệt vời",
    "Đóng gói cẩn thận",
    "Giao hàng nhanh",
    "Đúng mô tả",
    "Shop phục vụ tốt",
  ];
}

export function getRatingLabel(rating: number, locale: SupportedLocale): string {
  const isEn = locale === "en";
  switch (rating) {
    case 1:
      return isEn ? "Terrible" : "Rất tệ";
    case 2:
      return isEn ? "Unsatisfied" : "Không hài lòng";
    case 3:
      return isEn ? "Average" : "Bình thường";
    case 4:
      return isEn ? "Satisfied" : "Hài lòng";
    case 5:
      return isEn ? "Excellent" : "Tuyệt vời";
    default:
      return `${rating}/5`;
  }
}

export function mapOrderStatusCategory(
  status: string,
  paymentStatus: string,
): OrderFilterTab {
  const s = status.toUpperCase();
  const p = paymentStatus.toUpperCase();
  if (s.includes("CANCEL")) return "CANCELLED";
  if (s.includes("COMPLETE") || s.includes("DELIVER")) return "COMPLETED";
  if (s.includes("SHIP")) return "SHIPPING";
  if (
    s === "PENDING" &&
    (p === "PENDING" ||
      p === "NOT_STARTED" ||
      p.includes("WAIT") ||
      p.includes("UNPAID") ||
      p === "FAILED")
  ) {
    return "WAITING_PAYMENT";
  }
  return "WAITING_CONFIRM";
}

export function formatOrderStatusLabel(
  status: string,
  locale: SupportedLocale,
): string {
  const isEn = locale === "en";
  const s = status.toUpperCase();
  if (s === "CANCELLATION_PENDING") {
    return isEn ? "Cancellation pending" : "Đang xử lý hủy";
  }
  if (s.includes("CANCEL")) return isEn ? "Cancelled" : "Đã hủy";
  if (s.includes("COMPLETE") || s.includes("DELIVER")) {
    return isEn ? "Delivered" : "Đã giao";
  }
  if (s.includes("SHIP")) return isEn ? "Shipping" : "Đang giao";
  if (s === "PACKING") return isEn ? "Packing" : "Đang đóng gói";
  if (s.includes("CONFIRM") || s.includes("PROCESS")) {
    return isEn ? "Confirmed" : "Đã xác nhận";
  }
  if (s.includes("PENDING")) return isEn ? "Pending" : "Chờ xác nhận";
  return status;
}

export function formatPaymentStatusLabel(
  paymentStatus: string,
  locale: SupportedLocale,
): string {
  const isEn = locale === "en";
  const p = paymentStatus.toUpperCase();
  if (
    p === "SUCCEEDED" ||
    p === "COD_COLLECTED" ||
    (p.includes("PAID") && !p.includes("UNPAID"))
  ) {
    return isEn ? "Paid" : "Đã thanh toán";
  }
  if (p === "COD_PENDING" || p === "COD_PARTIALLY_COLLECTED") {
    return isEn ? "Cash on Delivery (COD)" : "Thu hộ khi nhận (COD)";
  }
  if (p === "PENDING") return isEn ? "Awaiting payment" : "Chờ thanh toán";
  if (p.includes("FAIL") || p === "EXPIRED") {
    return isEn ? "Payment failed" : "Thanh toán thất bại";
  }
  if (p.includes("REFUND")) return isEn ? "Refunded" : "Đã hoàn tiền";
  return isEn ? "Unpaid" : "Chưa thanh toán";
}

export function formatDateTime(
  iso: string,
  locale: SupportedLocale = "vi",
): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(locale === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function resolveTabFromLocation(
  pathname: string,
  search: string,
  fallback: AccountSidebarTab,
): AccountSidebarTab {
  const tabParam = new URLSearchParams(search).get("tab");
  if (tabParam && VALID_ACCOUNT_TABS.includes(tabParam as AccountSidebarTab)) {
    return tabParam as AccountSidebarTab;
  }
  const normalized = pathname.replace(/\/+$/, "");
  switch (normalized) {
    case "/account":
      return "profile";
    case "/account/address":
      return "address";
    case "/account/password":
      return "password";
    case "/account/privacy":
      return "privacy";
    case "/account/orders":
      return "orders";
    case "/account/notifications":
      return "notifications";
    case "/account/vouchers":
      return "vouchers";
    case "/account/loyalty":
      return "loyalty";
    default:
      return fallback;
  }
}

export function getSidebarLabel(
  tab: AccountSidebarTab,
  locale: SupportedLocale,
): string {
  const isEn = locale === "en";
  switch (tab) {
    case "profile":
      return isEn ? "Profile" : "Hồ sơ";
    case "address":
      return isEn ? "Addresses" : "Địa chỉ";
    case "password":
      return isEn ? "Change Password" : "Đổi mật khẩu";
    case "privacy":
      return isEn ? "Privacy" : "Quyền riêng tư";
    case "orders":
      return isEn ? "My Orders" : "Đơn mua";
    case "notifications":
      return isEn ? "Notifications" : "Thông báo";
    case "vouchers":
      return isEn ? "Voucher Wallet" : "Kho Voucher";
    case "loyalty":
      return isEn ? "Loyalty Points" : "Điểm tích lũy";
    case "favorites":
      return isEn ? "Favorites" : "Yêu thích";
  }
}

const HIDE_REVIEW_NAME_STORAGE_KEY = "app_hide_review_name";
const HIDE_REVIEW_NAME_EVENT = "app:hide-review-name-change";

export function getHideReviewNameSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(HIDE_REVIEW_NAME_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function getHideReviewNameServerSnapshot(): boolean {
  return false;
}

export function setHideReviewNamePreference(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      HIDE_REVIEW_NAME_STORAGE_KEY,
      enabled ? "true" : "false",
    );
    window.dispatchEvent(new Event(HIDE_REVIEW_NAME_EVENT));
  } catch {
    // ignore storage errors
  }
}

export function subscribeHideReviewName(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === HIDE_REVIEW_NAME_STORAGE_KEY) {
      onStoreChange();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(HIDE_REVIEW_NAME_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(HIDE_REVIEW_NAME_EVENT, onStoreChange);
  };
}

export function maskReviewerName(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) return "N***g";
  const chars = Array.from(trimmed);
  if (chars.length <= 2) return `${chars[0]}***`;
  return `${chars[0]}***${chars[chars.length - 1]}`;
}
