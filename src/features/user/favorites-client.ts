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

import { authFetch } from "@/lib/api/client";
import { useMockData } from "@/lib/api/data-source";
import { getStoredLocale } from "@/lib/i18n/client";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface FavoriteProductItem {
  id: string;
  productId: string;
  slug?: string | null;
  productName: string;
  imageUrl?: string | null;
  priceVnd: number;
  originalPriceVnd?: number | null;
  inStock: boolean;
  createdAt?: string;
}

export interface AddFavoritePayload {
  productId: string;
  slug?: string;
  productName: string;
  imageUrl?: string;
  priceVnd?: number;
  originalPriceVnd?: number;
  inStock?: boolean;
}

export async function fetchFavorites(): Promise<FavoriteProductItem[]> {
  const res = await authFetch("/v1/users/me/favorites", {
    cache: "no-store",
  });
  if (!res.ok) {
    throw new Error(
      getStoredLocale() === "en"
        ? "Unable to load favorites list."
        : "Không thể tải danh sách yêu thích.",
    );
  }
  const data = (await res.json()) as
    | FavoriteProductItem[]
    | { items?: FavoriteProductItem[] };
  const items = Array.isArray(data) ? data : data.items || [];
  if (useMockData || items.length === 0) return items;

  // Hide favorites whose product is inactive or whose shop is not approved (ACTIVE)
  try {
    const pubRes = await fetch("/v1/products?page=1&pageSize=100", {
      cache: "no-store",
    });
    if (pubRes.ok) {
      const pubData = (await pubRes.json()) as {
        items?: Array<{ productId?: string }>;
        total?: number;
      };
      const activeIds = new Set(
        (pubData.items ?? [])
          .map((p) => p.productId?.toLowerCase())
          .filter((id): id is string => Boolean(id)),
      );
      if (typeof pubData.total === "number" && pubData.total <= 100) {
        return items.filter(
          (item) =>
            !UUID_REGEX.test(item.productId) ||
            activeIds.has(item.productId.toLowerCase()),
        );
      }
      const checked = await Promise.all(
        items.map(async (item) => {
          const lowerId = item.productId.toLowerCase();
          if (!UUID_REGEX.test(lowerId) || activeIds.has(lowerId)) return item;
          try {
            const checkRes = await fetch(
              `/v1/products/${encodeURIComponent(item.productId)}`,
              { cache: "no-store" },
            );
            return checkRes.status === 404 ? null : item;
          } catch {
            return item;
          }
        }),
      );
      return checked.filter((item): item is FavoriteProductItem => item !== null);
    }
  } catch {
    // Fallback to raw favorites if catalog endpoint is transiently unreachable
  }

  return items;
}

export async function checkFavorite(productId: string): Promise<boolean> {
  const res = await authFetch(
    `/v1/users/me/favorites/${encodeURIComponent(productId)}`,
    { cache: "no-store" },
  );
  if (!res.ok) return false;
  const data = (await res.json()) as { isFavorite?: boolean };
  return Boolean(data.isFavorite);
}

export async function addFavorite(
  payload: AddFavoritePayload,
): Promise<FavoriteProductItem> {
  const res = await authFetch("/v1/users/me/favorites", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw new Error(
      getStoredLocale() === "en"
        ? "Unable to save product to favorites."
        : "Không thể lưu sản phẩm yêu thích.",
    );
  }
  return (await res.json()) as FavoriteProductItem;
}

export async function removeFavorite(productId: string): Promise<void> {
  const res = await authFetch(
    `/v1/users/me/favorites/${encodeURIComponent(productId)}`,
    { method: "DELETE" },
  );
  if (!res.ok) {
    throw new Error(
      getStoredLocale() === "en"
        ? "Unable to remove product from favorites."
        : "Không thể bỏ thích sản phẩm.",
    );
  }
}

