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

import { gatewayRequest } from "@/lib/api/client";
import { getStoredSession } from "@/features/user/auth-client";

export type VoucherIssuer = "PLATFORM" | "SHOP";
export type VoucherType = "FIXED" | "PERCENT" | "SHIPPING";
export type VoucherStatus = "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";
export type VoucherDistributionScope = "PUBLIC" | "TARGETED" | "CODE_ONLY";

export interface ShippingBenefit {
  type: "FIXED" | "PERCENT";
  amountVnd: number | null;
  percentage: number | null;
  maxDiscountVnd: number | null;
}
export type WalletStatus =
  | "AVAILABLE"
  | "USED_UP"
  | "EXPIRED"
  | "PAUSED"
  | "INACTIVE";

export interface LocalizedText {
  vi: string;
  en: string;
}

export interface VoucherRecord {
  id: string;
  code: string;
  version: number;
  issuer: VoucherIssuer;
  ownerShopId: string | null;
  adminSuspended: boolean;
  distributionScope: VoucherDistributionScope;
  status: VoucherStatus;
  title: LocalizedText;
  description: LocalizedText;
  type: VoucherType;
  amountVnd: number | null;
  percentage: number | null;
  maxDiscountVnd: number | null;
  shippingBenefit?: ShippingBenefit | null;
  minSpendVnd: number;
  shopIds: string[];
  totalLimit: number;
  perUserLimit: number;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  updatedAt: string;
  usedTotalCount?: number;
  usedByMeCount?: number;
  remainingTotal?: number;
  claimedByMe?: boolean;
  claimSource?: string | null;
  claimNote?: string | null;
  claimedAt?: string | null;
  walletStatus?: WalletStatus;
}

export interface VoucherPage {
  total: number;
  page: number;
  pageSize: number;
  items: VoucherRecord[];
}

function resolveAccessToken(explicit?: string): string | undefined {
  if (explicit) return explicit;
  return getStoredSession()?.tokens?.accessToken;
}

export function formatVndCompact(value: number): string {
  return `${Math.round(value).toLocaleString("vi-VN")}₫`;
}

export function formatVoucherHeadline(
  v: VoucherRecord,
  locale: "vi" | "en" = "vi",
): string {
  if (v.type === "SHIPPING" && v.shippingBenefit) {
    if (v.shippingBenefit.type === "PERCENT" && v.shippingBenefit.percentage) {
      return locale === "en"
        ? `Freeship ${v.shippingBenefit.percentage}%`
        : `Giảm ship ${v.shippingBenefit.percentage}%`;
    }
    if (v.shippingBenefit.amountVnd) {
      return locale === "en"
        ? `Freeship ${formatVndCompact(v.shippingBenefit.amountVnd)}`
        : `Freeship ${formatVndCompact(v.shippingBenefit.amountVnd)}`;
    }
  }
  if (v.type === "PERCENT" && v.percentage) {
    return locale === "en" ? `${v.percentage}% Off` : `Giảm ${v.percentage}%`;
  }
  if (v.amountVnd) {
    return locale === "en"
      ? `${formatVndCompact(v.amountVnd)} Off`
      : `Giảm ${formatVndCompact(v.amountVnd)}`;
  }
  return v.code;
}

export function formatVoucherSubtitle(
  v: VoucherRecord,
  locale: "vi" | "en" = "vi",
): string {
  const parts: string[] = [];
  if (v.type === "PERCENT" && v.maxDiscountVnd) {
    parts.push(
      locale === "en"
        ? `Max ${formatVndCompact(v.maxDiscountVnd)}`
        : `Tối đa ${formatVndCompact(v.maxDiscountVnd)}`,
    );
  }
  if (v.shippingBenefit) {
    if (v.type !== "SHIPPING") {
      const shipText =
        v.shippingBenefit.type === "PERCENT" && v.shippingBenefit.percentage
          ? `${v.shippingBenefit.percentage}%`
          : v.shippingBenefit.amountVnd
            ? formatVndCompact(v.shippingBenefit.amountVnd)
            : "";
      if (shipText) {
        parts.push(
          locale === "en" ? `+ Freeship ${shipText}` : `+ Trợ ship ${shipText}`,
        );
      }
    } else if (
      v.shippingBenefit.type === "PERCENT" &&
      v.shippingBenefit.maxDiscountVnd
    ) {
      parts.push(
        locale === "en"
          ? `Max ${formatVndCompact(v.shippingBenefit.maxDiscountVnd)}`
          : `Tối đa ${formatVndCompact(v.shippingBenefit.maxDiscountVnd)}`,
      );
    }
  }
  parts.push(
    v.minSpendVnd > 0
      ? locale === "en"
        ? `Min spend ${formatVndCompact(v.minSpendVnd)}`
        : `Đơn tối thiểu ${formatVndCompact(v.minSpendVnd)}`
      : locale === "en"
        ? "No minimum spend"
        : "Không giới hạn đơn tối thiểu",
  );
  return parts.join(" · ");
}

export function formatVoucherExpiry(
  iso: string,
  locale: "vi" | "en" = "vi",
): string {
  const ms = Date.parse(iso);
  if (!Number.isFinite(ms)) return "";
  return new Date(ms).toLocaleDateString(locale === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function isFreeshipVoucher(v: VoucherRecord): boolean {
  if (v.type === "SHIPPING" || v.shippingBenefit) return true;
  const hay = `${v.code} ${v.title?.vi ?? ""} ${v.title?.en ?? ""}`.toLowerCase();
  return hay.includes("freeship") || hay.includes("vận chuyển") || hay.includes("van chuyen");
}

export async function listPublicPlatformVouchers(
  page = 1,
  pageSize = 50,
  accessToken?: string,
): Promise<VoucherPage> {
  const token = resolveAccessToken(accessToken);
  if (token) {
    return gatewayRequest<VoucherPage>(
      `/v1/vouchers?page=${page}&pageSize=${pageSize}`,
      { accessToken: token },
    );
  }
  return gatewayRequest<VoucherPage>(
    `/v1/public/vouchers?page=${page}&pageSize=${pageSize}`,
  );
}

export async function listShopPublicVouchers(
  shopId: string,
  page = 1,
  pageSize = 20,
  accessToken?: string,
): Promise<VoucherPage> {
  const token = resolveAccessToken(accessToken);
  if (token) {
    return gatewayRequest<VoucherPage>(
      `/v1/shop-vouchers/${encodeURIComponent(shopId)}?page=${page}&pageSize=${pageSize}`,
      { accessToken: token },
    );
  }
  return gatewayRequest<VoucherPage>(
    `/v1/public/shop-vouchers/${encodeURIComponent(shopId)}?page=${page}&pageSize=${pageSize}`,
  );
}

export async function getMyVoucherWallet(
  params: {
    page?: number;
    pageSize?: number;
    issuer?: VoucherIssuer;
    shopId?: string;
  } = {},
  accessToken?: string,
): Promise<VoucherPage> {
  const token = resolveAccessToken(accessToken);
  const session = getStoredSession();
  const hasCookieSession = Boolean(session?.user && session.sessionMode === "cookie");
  if (!token && !hasCookieSession) return { total: 0, page: 1, pageSize: 20, items: [] };
  const qs = new URLSearchParams();
  if (params.page) qs.set("page", String(params.page));
  if (params.pageSize) qs.set("pageSize", String(params.pageSize));
  if (params.issuer) qs.set("issuer", params.issuer);
  if (params.shopId) qs.set("shopId", params.shopId);
  const query = qs.toString() ? `?${qs.toString()}` : "";
  return gatewayRequest<VoucherPage>(`/v1/my/vouchers${query}` as `/v1/${string}`, {
    ...(token ? { accessToken: token } : {}),
  });
}

export async function claimVoucher(
  voucherId: string,
  accessToken?: string,
): Promise<VoucherRecord> {
  return gatewayRequest<VoucherRecord>(
    `/v1/vouchers/${encodeURIComponent(voucherId)}/claim`,
    {
      method: "POST",
      accessToken: resolveAccessToken(accessToken),
      body: JSON.stringify({}),
    },
  );
}

export async function saveVoucherByCode(
  code: string,
  accessToken?: string,
): Promise<VoucherRecord> {
  return gatewayRequest<VoucherRecord>("/v1/vouchers/save-by-code", {
    method: "POST",
    accessToken: resolveAccessToken(accessToken),
    body: JSON.stringify({ code: code.trim().toUpperCase() }),
  });
}


export function walletState(v: VoucherRecord, now: number) {
  if ((v.usedByMeCount ?? 0) >= v.perUserLimit) return "USED";
  if (Date.parse(v.endsAt) <= now || v.walletStatus === "EXPIRED") return "EXPIRED";
  if (v.adminSuspended || v.status === "PAUSED" || v.walletStatus === "PAUSED") return "PAUSED";
  if (v.status !== "ACTIVE") return "INACTIVE";
  if (Date.parse(v.startsAt) > now) return "UPCOMING";
  if (v.remainingTotal === 0 || v.walletStatus === "USED_UP") return "DEPLETED";
  if (v.walletStatus === "INACTIVE") return "INACTIVE";
  return "AVAILABLE";
}

export function walletDiscount(v: VoucherRecord): number {
  const product = v.type === "SHIPPING" ? 0 : (v.amountVnd ?? v.maxDiscountVnd ?? 0);
  const shipping = v.shippingBenefit?.amountVnd ?? v.shippingBenefit?.maxDiscountVnd ?? 0;
  return product + shipping;
}

export async function loadVoucherWallet(signal: AbortSignal) {
  const records = new Map<string, VoucherRecord>();
  for (let page = 1; ; page++) {
    signal.throwIfAborted();
    const result = await getMyVoucherWallet({ page, pageSize: 100 });
    signal.throwIfAborted();
    for (const item of result.items) records.set(item.id, item);
    if (!result.items.length || page * result.pageSize >= result.total) break;
  }
  return [...records.values()];
}
