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
import { hasAuthSession } from "@/features/user/auth-client";
import type { Category, ProductPage } from "@/features/catalog/types";

export interface PublicShopRecord {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  description?: string | null;
  logoUrl?: string | null;
  status: string;
  ratingAvg: number;
  ratingCount: number;
  followerCount: number;
  verifiedAt?: string | null;
  createdAt?: string;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Fetches all active public shops from shop_db via the API Gateway.
 */
export async function fetchPublicShops(): Promise<PublicShopRecord[]> {
  try {
    const shops = await gatewayRequest<PublicShopRecord[]>("/v1/shops/public");
    return Array.isArray(shops) ? shops : [];
  } catch {
    return [];
  }
}

/**
 * Resolves a single shop by slug or UUID from PostgreSQL shop_db.
 */
export async function fetchShopBySlugOrId(
  slugOrId: string,
): Promise<PublicShopRecord | null> {
  const clean = slugOrId.trim();
  if (!clean) return null;

  const endpoint: `/v1/${string}` = UUID_REGEX.test(clean)
    ? `/v1/shops/${encodeURIComponent(clean)}`
    : `/v1/shops/slug/${encodeURIComponent(clean)}`;

  try {
    const shop = await gatewayRequest<PublicShopRecord>(endpoint);
    if (shop?.id) {
      return shop.status === "ACTIVE" ? shop : null;
    }
  } catch {
    // Fallback to scanning active public shops if slug/id format differs
  }

  const all = await fetchPublicShops();
  return (
    all.find(
      (s) =>
        s.slug.toLowerCase() === clean.toLowerCase() ||
        s.id.toLowerCase() === clean.toLowerCase(),
    ) ?? null
  );
}

/**
 * Loads all active products belonging to the given shop from catalog_db.
 */
export async function fetchShopProducts(
  shopId: string,
  page = 1,
  pageSize = 60,
  options: { throwOnError?: boolean } = {},
): Promise<ProductPage> {
  try {
    const first = await gatewayRequest<ProductPage>(
      `/v1/products?shopId=${encodeURIComponent(shopId)}&page=${page}&pageSize=${pageSize}`,
    );
    if (!first?.items || first.items.length >= (first.total ?? 0)) {
      return first;
    }
    const allItems = [...first.items];
    const totalPages = Math.min(5, Math.ceil(first.total / pageSize));
    for (let nextPage = page + 1; nextPage <= totalPages; nextPage++) {
      const more = await gatewayRequest<ProductPage>(
        `/v1/products?shopId=${encodeURIComponent(shopId)}&page=${nextPage}&pageSize=${pageSize}`,
      );
      if (Array.isArray(more?.items)) allItems.push(...more.items);
    }
    return { ...first, items: allItems };
  } catch (error) {
    if (options.throwOnError) throw error;
    return { items: [], page, pageSize, total: 0 };
  }
}

/**
 * Loads active categories so storefront filter tabs show real category names.
 */
export async function fetchCatalogCategories(): Promise<Category[]> {
  try {
    const res = await gatewayRequest<{ items: Category[] }>("/v1/categories");
    return Array.isArray(res?.items) ? res.items : [];
  } catch {
    return [];
  }
}

export async function getShopFollowStatus(
  shopId: string,
  accessToken?: string,
): Promise<{ shopId: string; following: boolean; followerCount: number }> {
  return gatewayRequest<{
    shopId: string;
    following: boolean;
    followerCount: number;
  }>(`/v1/shops/${encodeURIComponent(shopId)}/follow`, {
    ...(accessToken ? { accessToken } : {}),
  });
}

export async function fetchFollowedShopIds(
  accessToken?: string,
): Promise<string[]> {
  if (!accessToken && !hasAuthSession()) return [];
  try {
    const res = await gatewayRequest<{ shopIds?: string[] }>(
      "/v1/shops/following",
      accessToken ? { accessToken } : {},
    );
    return Array.isArray(res?.shopIds) ? res.shopIds : [];
  } catch {
    return [];
  }
}

export async function followShop(
  shopId: string,
  accessToken?: string,
): Promise<{ following: boolean; followerCount: number }> {
  return gatewayRequest<{ following: boolean; followerCount: number }>(
    `/v1/shops/${encodeURIComponent(shopId)}/follow`,
    {
      method: "POST",
      ...(accessToken ? { accessToken } : {}),
      body: "{}",
    },
  );
}

export async function unfollowShop(
  shopId: string,
  accessToken?: string,
): Promise<{ following: boolean; followerCount: number }> {
  return gatewayRequest<{ following: boolean; followerCount: number }>(
    `/v1/shops/${encodeURIComponent(shopId)}/follow`,
    {
      method: "DELETE",
      ...(accessToken ? { accessToken } : {}),
    },
  );
}

