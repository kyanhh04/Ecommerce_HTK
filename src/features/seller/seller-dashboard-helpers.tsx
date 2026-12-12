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

import React from "react";
import type { SellerOrder } from "@/features/seller/seller-api";
import type { SupportedLocale } from "@/lib/i18n/client";

export interface SellerUserProfile {
  fullName?: string | null;
  avatarUrl?: string | null;
  phone?: string | null;
  email?: string | null;
}

export interface I18nBundleResponse {
  messages?: Record<string, string>;
}

export type SellerTab =
  | "overview"
  | "orders"
  | "products"
  | "product-add"
  | "inventory"
  | "vouchers"
  | "finance"
  | "reviews"
  | "complaints"
  | "messages"
  | "settings";

export type MonoIconName =
  | "home"
  | "user"
  | "phone"
  | "pin"
  | "truck"
  | "clock"
  | "lock"
  | "printer"
  | "message"
  | "search"
  | "eye"
  | "bank"
  | "wallet"
  | "card";

const MONO_ICON_PATHS: Record<MonoIconName, React.ReactNode> = {
  home: (
    <>
      <path d="M3 10.5L12 3l9 7.5V20a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z" />
      <path d="M9 21V12h6v9" />
    </>
  ),
  user: (
    <>
      <circle cx="12" cy="8" r="4" />
      <path d="M4 20a8 8 0 0 1 16 0" />
    </>
  ),
  phone: (
    <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6A19.79 19.79 0 0 1 2.12 4.18 2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72c.12.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.58 2.81.7A2 2 0 0 1 22 16.92z" />
  ),
  pin: (
    <>
      <path d="M21 10c0 7-9 13-9 13S3 17 3 10a9 9 0 0 1 18 0z" />
      <circle cx="12" cy="10" r="3" />
    </>
  ),
  truck: (
    <>
      <rect height="11" rx="1" width="13" x="1" y="4" />
      <path d="M14 8h4l3 3v4h-7V8z" />
      <circle cx="5.5" cy="17.5" r="2.5" />
      <circle cx="17.5" cy="17.5" r="2.5" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <polyline points="12 7 12 12 15.5 14" />
    </>
  ),
  lock: (
    <>
      <rect height="10" rx="2" width="16" x="4" y="11" />
      <path d="M8 11V7a4 4 0 0 1 8 0v4" />
    </>
  ),
  printer: (
    <>
      <polyline points="6 9 6 2 18 2 18 9" />
      <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
      <rect height="6" width="12" x="6" y="14" />
    </>
  ),
  message: (
    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
  ),
  search: (
    <>
      <circle cx="11" cy="11" r="7" />
      <line x1="21" x2="16.65" y1="21" y2="16.65" />
    </>
  ),
  eye: (
    <>
      <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" />
      <circle cx="12" cy="12" r="3" />
    </>
  ),
  bank: (
    <>
      <polygon points="12 2 2 7 22 7 12 2" />
      <line x1="4" x2="20" y1="21" y2="21" />
      <line x1="6" x2="6" y1="10" y2="18" />
      <line x1="10" x2="10" y1="10" y2="18" />
      <line x1="14" x2="14" y1="10" y2="18" />
      <line x1="18" x2="18" y1="10" y2="18" />
    </>
  ),
  wallet: (
    <>
      <rect height="14" rx="2" width="18" x="3" y="5" />
      <path d="M3 10h18" />
      <circle cx="16" cy="14.5" r="1" />
    </>
  ),
  card: (
    <>
      <rect height="14" rx="2" width="20" x="2" y="5" />
      <line x1="2" x2="22" y1="10" y2="10" />
    </>
  ),
};

export function MonoIcon({
  name,
  size = 15,
}: {
  name: MonoIconName;
  size?: number;
}) {
  return (
    <svg
      aria-hidden="true"
      fill="none"
      height={size}
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      style={{ flexShrink: 0 }}
      viewBox="0 0 24 24"
      width={size}
    >
      {MONO_ICON_PATHS[name]}
    </svg>
  );
}

export interface VariantOptionDraft {
  id: string;
  name: string;
  rawValues: string;
}

export interface VariantDraft {
  id: string;
  name: string;
  price: string;
  stock: string;
  imageUrl?: string;
  attributes?: Record<string, string>;
}

export const FALLBACK_PRODUCT_IMAGE =
  "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=80";

export function formatShortOrderId(shopOrderId: string): string {
  const clean = shopOrderId.trim().toUpperCase();
  if (clean.length <= 10) return `#${clean}`;
  return `#${clean.slice(0, 4)}-${clean.slice(-4)}`;
}

export function formatDateTimeLocale(
  iso?: string,
  locale: SupportedLocale = "vi",
): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale === "en" ? "en-US" : "vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function getOrderStatusMeta(
  status: SellerOrder["status"],
  locale: SupportedLocale = "vi",
): {
  label: string;
  badgeClass: string;
} {
  const isEn = locale === "en";
  switch (status) {
    case "PENDING":
      return {
        label: isEn ? "Pending confirmation" : "Chờ xác nhận",
        badgeClass: "is-orange",
      };
    case "CONFIRMED":
      return {
        label: isEn ? "Confirmed" : "Đã xác nhận",
        badgeClass: "is-blue",
      };
    case "PACKING":
      return {
        label: isEn ? "Packing" : "Đang đóng gói",
        badgeClass: "is-blue",
      };
    case "SHIPPING":
      return {
        label: isEn ? "Shipping" : "Đang giao hàng",
        badgeClass: "is-mint",
      };
    case "DELIVERED":
      return {
        label: isEn ? "Delivered" : "Đã giao thành công",
        badgeClass: "is-mint",
      };
    case "CANCELLED":
      return {
        label: isEn ? "Cancelled" : "Đã hủy",
        badgeClass: "is-red",
      };
    case "EXPIRED":
      return {
        label: isEn ? "Expired" : "Hết hạn",
        badgeClass: "is-gray",
      };
    default:
      return { label: status, badgeClass: "is-gray" };
  }
}
