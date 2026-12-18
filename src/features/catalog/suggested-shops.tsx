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

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { translate, type SupportedLocale } from "@/lib/i18n/client";
import { requestPublicShops } from "./data";
import type { PublicShopInfo } from "./types";

type ShopProduct = { shopId: string };

function tokenize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

export function rankSuggestedShops(
  shops: PublicShopInfo[],
  query: string,
  products: readonly ShopProduct[],
) {
  const tokens = tokenize(query);
  const phrase = tokens.join(" ");
  const counts = new Map<string, number>();
  if (phrase) {
    for (const { shopId } of products) {
      counts.set(shopId, (counts.get(shopId) ?? 0) + 1);
    }
  }
  const ranked = shops
    .map((shop) => {
      const name = tokenize(shop.name).join(" ");
      const slug = tokenize(shop.slug ?? "").join(" ");
      const words = [...name.split(" "), ...slug.split(" ")];
      let relevance = 0;
      if (phrase) {
        if (name === phrase || slug === phrase) relevance = 3;
        else if (name.startsWith(phrase) || slug.startsWith(phrase))
          relevance = 2;
        else if (
          tokens.every((token) => words.some((word) => word.startsWith(token)))
        )
          relevance = 1;
      }
      const reviews = shop.ratingCount ?? 0;
      // Blend in a baseline so one review doesn't outweigh a reliable rating.
      const rating = ((shop.ratingAvg ?? 0) * reviews + 40) / (reviews + 10);
      return { shop, relevance, count: counts.get(shop.id) ?? 0, rating };
    })
    .sort(
      (a, b) =>
        b.relevance - a.relevance ||
        b.count - a.count ||
        b.rating - a.rating ||
        (b.shop.followerCount ?? 0) - (a.shop.followerCount ?? 0) ||
        a.shop.name.localeCompare(b.shop.name, "vi") ||
        a.shop.id.localeCompare(b.shop.id),
    );
  const matches = ranked.filter((item) => item.relevance || item.count);
  return {
    featured: Boolean(query.trim()) && !matches.length,
    items: (matches.length ? matches : ranked)
      .slice(0, 3)
      .map(({ shop }) => shop),
  };
}

export function useSearchShops(enabled: boolean) {
  const [shops, setShops] = useState<PublicShopInfo[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">(
    "loading",
  );
  useEffect(() => {
    if (!enabled || status !== "loading") return;
    let active = true;
    void requestPublicShops()
      .then((items) => {
        if (!active) return;
        setShops(items);
        setStatus("ready");
      })
      .catch(() => {
        if (active) setStatus("error");
      });
    return () => {
      active = false;
    };
  }, [enabled, status]);
  return { shops, status, retry: () => setStatus("loading") };
}

export function SuggestedShops({
  directory,
  query,
  products,
  locale,
  placement,
  onSelect,
}: {
  directory: ReturnType<typeof useSearchShops>;
  query: string;
  products: readonly ShopProduct[];
  locale: SupportedLocale;
  placement: "dropdown" | "results";
  onSelect?: () => void;
}) {
  const { shops, status, retry } = directory;
  const { items, featured } = useMemo(
    () => rankSuggestedShops(shops, query, products),
    [shops, query, products],
  );
  if (
    status === "ready" &&
    (!items.length || (featured && placement === "results"))
  )
    return null;
  const title =
    featured && status === "ready"
      ? locale === "en"
        ? "Featured shops"
        : "Gian hàng nổi bật"
      : translate("header.suggested_shops", locale);
  return (
    <section className="search-shop-picks" aria-label={title}>
      <span>{title}</span>
      {status === "loading" ? (
        <div
          className="search-shop-placeholder"
          role="status"
          aria-label={translate("header.loading", locale)}
        />
      ) : status === "error" ? (
        <div role="alert">
          {locale === "en"
            ? "Could not load shops."
            : "Chưa tải được gian hàng."}{" "}
          <button type="button" onClick={retry}>
            {locale === "en" ? "Retry" : "Thử lại"}
          </button>
        </div>
      ) : (
        <div className="craft-search-chips">
          {items.map((shop) => (
            <Link
              key={shop.id}
              className="craft-search-chip"
              href={`/shops/${encodeURIComponent(shop.slug || shop.id)}`}
              onClick={onSelect}
            >
              {shop.name}
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
