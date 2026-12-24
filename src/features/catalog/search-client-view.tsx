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

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { formatVnd } from "@/lib/format";
import {
  getStoredLocale,
  translateCategoryName,
  useI18n,
} from "@/lib/i18n/client";
import { useMockData } from "@/lib/api/data-source";
import { toast as globalToast } from "@/lib/toast";
import {
  getCategories,
  searchCatalogProducts,
} from "@/features/catalog/data";
import {
  isRecommendationTraceActive,
  trackProductBehaviorEvent,
  type RecommendationTraceMeta,
} from "@/features/catalog/recommendation-client";
import { useRecommendationImpressions } from "@/features/catalog/use-recommendation-impressions";
import {
  deleteImageSearchSession,
  describeImageSearchError,
  extractImageSearchRelatedItems,
  getImageSearchPage,
  readCachedImageSearchResult,
} from "@/features/catalog/image-search-client";
import { SuggestedShops, useSearchShops } from "./suggested-shops";
import { ImageSearchPanel } from "@/features/catalog/image-search-panel";
import {
  getShopInfo,
  type Category,
  type ImageSearchPage,
  type ImageSearchProduct,
  type ProductSummary,
  type PublicShopInfo,
  type RecommendedProductItem,
} from "@/features/catalog/types";
import "@/styles/search.css";

export interface SearchProductItem {
  id: string;
  name: string;
  categoryId: string;
  category: string;
  shopId: string;
  shopName: string;
  location: string | null;
  rating: number | null;
  salesCount: number;
  currentPrice: number;
  originalPrice: number;
  imageUrl: string | null;
  specialBadge?: string;
  discountBadge?: string;
  similarityScore?: number;
  imageMatchesScore?: boolean;
  createdAt?: string;
  defaultSkuId?: string;
  recommendationPosition?: number;
}

interface SearchClientViewProps {
  initialSearchQuery?: string;
  initialCategoryId?: string | null;
  initialDiscountedOnly?: boolean;
  initialImageQueryId?: string | null;
  initialImageMode?: boolean;
}

const PAGE_SIZE = 15;

function normalizeVi(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .trim();
}

function editDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (Math.abs(m - n) > 2) return 3;
  const prev = Array.from({ length: n + 1 }, (_, i) => i);
  const curr = new Array<number>(n + 1).fill(0);
  for (let i = 1; i <= m; i++) {
    curr[0] = i;
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(curr[j - 1] + 1, prev[j] + 1, prev[j - 1] + cost);
    }
    for (let j = 0; j <= n; j++) prev[j] = curr[j];
  }
  return prev[n];
}

function tokenMatchesWords(words: string[], tok: string): boolean {
  // Short Vietnamese words (<= 3 chars, e.g. "ao", "tra", "loa", "den") require exact whole-word match
  // so "ao" matches "Áo thun" and NEVER matches "cao cấp", "thể thao", "gạo", or "thảo dược".
  if (tok.length <= 3) {
    return words.some((word) => word === tok);
  }
  return words.some((word) => word === tok || word.startsWith(tok));
}

function wordBoundaryMatchTokens(haystack: string, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const words = haystack.split(/[^a-z0-9]+/).filter(Boolean);
  return tokens.every((tok) => tokenMatchesWords(words, tok));
}

function fuzzyMatchTokens(haystack: string, tokens: string[]): boolean {
  if (tokens.length === 0) return true;
  const words = haystack.split(/[^a-z0-9]+/).filter(Boolean);
  return tokens.every((tok) => {
    if (tokenMatchesWords(words, tok)) return true;
    // Never fuzzy-match 1-3 char words ("ao" with dist=1 would match "an", "am", "bo", "co"...)
    if (tok.length < 4) return false;
    const maxDist = tok.length >= 6 ? 2 : 1;
    return words.some(
      (word) => word.length >= 4 && editDistance(tok, word) <= maxDist,
    );
  });
}

export function computeSidebarCategoryCounts(params: {
  categories: ReadonlyArray<Category>;
  queryMatchedProducts: ReadonlyArray<{ categoryId: string }>;
  facetProducts: ReadonlyArray<{ categoryId: string }> | null;
  isImageSearchActive: boolean;
  useMock: boolean;
  hasNonCategoryFilters: boolean;
  selectedCategoryId: string | null;
  serverTotal: number;
  isLoading: boolean;
}): Map<string, number> {
  const counts = new Map<string, number>();
  if (!params.isImageSearchActive && !params.useMock) {
    const hasServerCounts = params.categories.some(
      (c) => typeof c.productCount === "number",
    );
    if (!params.hasNonCategoryFilters && hasServerCounts) {
      for (const c of params.categories) {
        counts.set(c.categoryId, c.productCount ?? 0);
      }
    } else {
      const source = params.facetProducts ?? params.queryMatchedProducts;
      for (const prod of source) {
        counts.set(prod.categoryId, (counts.get(prod.categoryId) || 0) + 1);
      }
    }
    if (params.selectedCategoryId && !params.isLoading) {
      counts.set(params.selectedCategoryId, params.serverTotal);
    }
    return counts;
  }

  for (const prod of params.queryMatchedProducts) {
    counts.set(prod.categoryId, (counts.get(prod.categoryId) || 0) + 1);
  }
  return counts;
}

export function SearchClientView({
  initialSearchQuery = "",
  initialCategoryId = null,
  initialDiscountedOnly = false,
  initialImageQueryId = null,
  initialImageMode = false,
}: SearchClientViewProps) {
  const pathname = usePathname();
  const router = useRouter();
  const urlSearchParams = useSearchParams();
  const { locale, tx } = useI18n();

  const [searchQuery, setSearchQuery] = useState(initialSearchQuery);
  const [selectedCategoryId, setSelectedCategoryId] = useState<string | null>(
    initialCategoryId,
  );
  const [priceRange, setPriceRange] = useState<string>("ALL");
  const [customMin, setCustomMin] = useState<string>("");
  const [customMax, setCustomMax] = useState<string>("");
  const [appliedCustomRange, setAppliedCustomRange] = useState<{
    min?: number;
    max?: number;
  }>({});
  const [ratingFilter, setRatingFilter] = useState<number>(0);
  const [selectedLocation, setSelectedLocation] = useState<string | null>(null);
  const [selectedShopId, setSelectedShopId] = useState<string | null>(null);
  const [onlyDiscounted, setOnlyDiscounted] = useState<boolean>(
    initialDiscountedOnly,
  );
  const [failedImageIds, setFailedImageIds] = useState<Record<string, boolean>>({});
  const [sortBy, setSortBy] = useState<
    "SIMILARITY" | "POPULAR" | "NEWEST" | "BEST_SELLER" | "PRICE_ASC" | "PRICE_DESC"
  >(initialImageQueryId ? "SIMILARITY" : "POPULAR");
  const [page, setPage] = useState<number>(1);

  // Image search states
  const [activeImageQueryId, setActiveImageQueryId] = useState<string | null>(
    initialImageQueryId,
  );
  const [isImageUploadOpen, setIsImageUploadOpen] = useState<boolean>(
    initialImageMode && !initialImageQueryId,
  );
  const [imageSearchItems, setImageSearchItems] = useState<ImageSearchProduct[]>([]);
  const [relatedRecommendationItems, setRelatedRecommendationItems] = useState<
    RecommendedProductItem[]
  >([]);
  const [relatedRecommendationMeta, setRelatedRecommendationMeta] =
    useState<RecommendationTraceMeta | null>(null);
  const [imageNextCursor, setImageNextCursor] = useState<string | null>(null);
  const [imagePreviewUrl, setImagePreviewUrl] = useState<string | null>(null);
  const [isLoadingImageSearch, setIsLoadingImageSearch] = useState<boolean>(
    Boolean(initialImageQueryId),
  );
  const [isLoadingMoreImage, setIsLoadingMoreImage] = useState<boolean>(false);
  const [imageSearchError, setImageSearchError] = useState<string | null>(null);
  const [imageSearchNeedsLogin, setImageSearchNeedsLogin] = useState<boolean>(false);

  // Real data states from Backend API
  const [rawProducts, setRawProducts] = useState<ProductSummary[]>([]);
  const [facetProducts, setFacetProducts] = useState<ProductSummary[] | null>(
    null,
  );
  const [serverTotal, setServerTotal] = useState<number>(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const directory = useSearchShops(true);
  const { shops } = directory;
  const [loadedQuery, setLoadedQuery] = useState("");
  const [loadedCategory, setLoadedCategory] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const showToast = (msg: string) => {
    globalToast.show(msg);
  };

  // Sync with URL query changes (e.g. when user searches from Header while on /search)
  const urlQ = urlSearchParams.get("q") ?? urlSearchParams.get("search") ?? "";
  const urlCat =
    urlSearchParams.get("categoryId") ?? urlSearchParams.get("category") ?? null;
  const urlImageQueryId = urlSearchParams.get("imageQueryId");
  const urlMode = urlSearchParams.get("mode");
  const urlDiscountedOnly =
    urlSearchParams.get("discountedOnly") === "true" ||
    urlSearchParams.get("discountedOnly") === "1" ||
    urlSearchParams.get("flashSale") === "true";

  const clearDiscountQueryParam = useCallback(() => {
    if (
      !urlSearchParams.has("discountedOnly") &&
      !urlSearchParams.has("flashSale")
    ) {
      return;
    }
    const nextParams = new URLSearchParams(urlSearchParams.toString());
    nextParams.delete("discountedOnly");
    nextParams.delete("flashSale");
    const nextQuery = nextParams.toString();
    router.replace(nextQuery ? `${pathname}?${nextQuery}` : pathname, {
      scroll: false,
    });
  }, [pathname, router, urlSearchParams]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearchQuery(urlQ);
      setSelectedCategoryId(urlCat);
      setOnlyDiscounted(urlDiscountedOnly);
      if (urlImageQueryId) {
        setActiveImageQueryId(urlImageQueryId);
        setIsImageUploadOpen(false);
        setSortBy((cur) => (cur === "POPULAR" ? "SIMILARITY" : cur));
      } else {
        setActiveImageQueryId(null);
        setImageSearchItems([]);
        setRelatedRecommendationItems([]);
        setRelatedRecommendationMeta(null);
        setImageNextCursor(null);
        setImagePreviewUrl(null);
        setImageSearchError(null);
        setImageSearchNeedsLogin(false);
        setIsLoadingImageSearch(false);
        setSortBy((cur) => (cur === "SIMILARITY" ? "POPULAR" : cur));
        if (urlMode === "image") {
          setIsImageUploadOpen(true);
        }
      }
      setPage(1);
    }, 0);
    return () => clearTimeout(timer);
  }, [urlQ, urlCat, urlDiscountedOnly, urlImageQueryId, urlMode]);

  // Load or hydrate active image-search session whenever activeImageQueryId changes
  useEffect(() => {
    if (!activeImageQueryId) return;
    let active = true;

    const loadSession = async () => {
      const cached = readCachedImageSearchResult(activeImageQueryId);
      if (cached.previewUrl) {
        setImagePreviewUrl(cached.previewUrl);
      }
      if (cached.page) {
        setImageSearchItems(cached.page.items || []);
        setRelatedRecommendationItems(extractImageSearchRelatedItems(cached.page));
        setRelatedRecommendationMeta(cached.page.relatedRecommendations ?? null);
        setImageNextCursor(cached.page.nextCursor ?? null);
        setImageSearchError(null);
        setImageSearchNeedsLogin(false);
        setIsLoadingImageSearch(false);
        return;
      }

      setIsLoadingImageSearch(true);
      setImageSearchItems([]);
      setRelatedRecommendationItems([]);
      setRelatedRecommendationMeta(null);
      setImageNextCursor(null);
      setImageSearchError(null);
      setImageSearchNeedsLogin(false);
      try {
        const result = await getImageSearchPage(activeImageQueryId, { limit: 10 });
        if (!active) return;
        setImageSearchItems(result.items || []);
        setRelatedRecommendationItems(extractImageSearchRelatedItems(result));
        setRelatedRecommendationMeta(result.relatedRecommendations ?? null);
        setImageNextCursor(result.nextCursor ?? null);
      } catch (err) {
        if (!active) return;
        const info = describeImageSearchError(err);
        setImageSearchItems([]);
        setRelatedRecommendationItems([]);
        setRelatedRecommendationMeta(null);
        setImageNextCursor(null);
        setImageSearchError(info.message);
        setImageSearchNeedsLogin(info.requiresAuth);
      } finally {
        if (active) setIsLoadingImageSearch(false);
      }
    };

    const timer = setTimeout(() => {
      void loadSession();
    }, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [activeImageQueryId]);

  // Load categories and public shops once on mount
  useEffect(() => {
    let active = true;
    void getCategories().catch(() => []).then((categoryList) => {
      if (!active) return;
      setCategories(categoryList || []);
      if (initialCategoryId && categoryList.length > 0) {
        const matched = categoryList.find(
          (c) =>
            c.categoryId === initialCategoryId ||
            normalizeVi(c.name) === normalizeVi(initialCategoryId),
        );
        if (matched) {
          setSelectedCategoryId(matched.categoryId);
        }
      }
    });
    return () => {
      active = false;
    };
  }, [initialCategoryId]);

  // Older history entries saved category labels as plain search terms.
  useEffect(() => {
    if (urlCat || !urlQ.trim() || urlImageQueryId || urlMode === "image") return;
    const category = categories.find(
      (item) => item.name.trim().toLowerCase() === urlQ.trim().toLowerCase(),
    );
    if (!category) return;
    const params = new URLSearchParams(urlSearchParams.toString());
    params.delete("search");
    params.delete("q");
    params.set("categoryId", category.categoryId);
    router.replace(pathname + "?" + params.toString(), { scroll: false });
  }, [categories, pathname, router, urlCat, urlImageQueryId, urlMode, urlQ, urlSearchParams]);

  const resolvedPriceBounds = useMemo(() => {
    if (priceRange === "UNDER_500K") return { maxPriceVnd: 499_999 };
    if (priceRange === "500K_1.5M") {
      return { minPriceVnd: 500_000, maxPriceVnd: 1_500_000 };
    }
    if (priceRange === "1.5M_3M") {
      return { minPriceVnd: 1_500_000, maxPriceVnd: 3_000_000 };
    }
    if (priceRange === "OVER_3M") return { minPriceVnd: 3_000_001 };
    if (priceRange === "CUSTOM") {
      return {
        ...(appliedCustomRange.min !== undefined
          ? { minPriceVnd: appliedCustomRange.min }
          : {}),
        ...(appliedCustomRange.max !== undefined &&
        (appliedCustomRange.min === undefined ||
          appliedCustomRange.max >= appliedCustomRange.min)
          ? { maxPriceVnd: appliedCustomRange.max }
          : {}),
      };
    }
    return {};
  }, [priceRange, appliedCustomRange]);

  const catalogFilters = useMemo(() => {
    const q = searchQuery.trim();
    const sale = ["sale", "flash sale", "giam gia"].includes(normalizeVi(q));
    return {
      q: q && !sale ? q : undefined,
      ...resolvedPriceBounds,
      ...(ratingFilter >= 1 && ratingFilter <= 5 ? { minRating: ratingFilter } : {}),
      ...(onlyDiscounted || sale ? { discountedOnly: true } : {}),
    };
  }, [searchQuery, resolvedPriceBounds, ratingFilter, onlyDiscounted]);

  // Count all matching pages independently of the selected shop, location and page.
  useEffect(() => {
    if (activeImageQueryId || useMockData) return;
    let active = true;
    const loadFacets = async () => {
      const fetchPage = (page: number) =>
        searchCatalogProducts({ ...catalogFilters, page, pageSize: 100 });
      const first = await fetchPage(1);
      if (!active) return;
      const pages = Math.ceil(first.total / (first.pageSize || 100));
      const rest = await Promise.all(
        Array.from({ length: Math.max(0, pages - 1) }, (_, i) => fetchPage(i + 2)),
      );
      if (active) {
        setFacetProducts([first, ...rest].flatMap((result) => result.items));
      }
    };
    void loadFacets().catch(() => {
      if (active) setFacetProducts(null);
    });
    return () => {
      active = false;
    };
  }, [activeImageQueryId, catalogFilters]);

  const loadRealCatalogData = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const isUuidCategory =
        !selectedCategoryId ||
        /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          selectedCategoryId,
        );

      const serverSort =
        sortBy === "SIMILARITY" ? "POPULAR" : sortBy;

      const result = await searchCatalogProducts({
        ...catalogFilters,
        categoryId:
          selectedCategoryId && isUuidCategory ? selectedCategoryId : undefined,
        shopId: selectedShopId || undefined,
        sort: serverSort,
        ...(selectedLocation ? { shippingFrom: selectedLocation } : {}),
        page,
        pageSize: PAGE_SIZE,
      }, signal);
      if (signal?.aborted) return;

      setLoadedCategory(selectedCategoryId);
      setLoadedQuery(searchQuery.trim());
      setRawProducts(result.items || []);
      setServerTotal(
        typeof result.total === "number"
          ? result.total
          : (result.items?.length ?? 0),
      );
    } catch (err) {
      if (signal?.aborted) return;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : getStoredLocale() === "en"
            ? "Unable to connect to the server to load products."
            : "Không thể kết nối máy chủ để tải danh sách sản phẩm.",
      );
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, [
    page,
    searchQuery,
    catalogFilters,
    selectedCategoryId,
    selectedShopId,
    sortBy,
    selectedLocation,
  ]);

  useEffect(() => {
    if (activeImageQueryId) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void loadRealCatalogData(controller.signal);
    }, 0);
    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [activeImageQueryId, loadRealCatalogData]);

  const categoryMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.categoryId, c.name);
    }
    return map;
  }, [categories]);

  const shopMap = useMemo(() => {
    const map = new Map<string, PublicShopInfo>();
    for (const s of shops) {
      map.set(s.id, s);
    }
    return map;
  }, [shops]);

  const rawProductMap = useMemo(() => {
    const map = new Map<string, ProductSummary>();
    for (const p of rawProducts) {
      map.set(p.productId, p);
    }
    return map;
  }, [rawProducts]);

  const isImageSearchActive = Boolean(activeImageQueryId);

  const mapProductToSearchItem = useCallback(
    (
      p: ProductSummary,
      similarityScore?: number,
      matchedImageUrl?: string,
    ): SearchProductItem => {
      const catName =
        categoryMap.get(p.categoryId) ||
        (locale === "en" ? "Marketplace" : "Sản phẩm sàn");
      const shop = shopMap.get(p.shopId);
      const fallbackShop = useMockData ? getShopInfo(p.shopId) : null;
      const baseShopName = shop?.name || fallbackShop?.name || "";
      const shippingLabel = p.shippingFrom?.trim() || null;
      const rawLocation =
        shippingLabel ||
        shop?.address?.trim() ||
        fallbackShop?.location ||
        null;
      const filterLocation =
        !useMockData && !isImageSearchActive ? shippingLabel : rawLocation;
      const displayShopName =
        baseShopName && rawLocation
          ? `${baseShopName} (${rawLocation})`
          : baseShopName || rawLocation || "";

      const currentPrice = p.minPriceVnd;
      const originalPrice =
        p.originalPriceVnd && p.originalPriceVnd > currentPrice
          ? p.originalPriceVnd
          : currentPrice;

      const discountPct =
        originalPrice > currentPrice
          ? Math.round(((originalPrice - currentPrice) / originalPrice) * 100)
          : 0;

      const rawRating =
        typeof p.ratingAvg === "number" && p.ratingAvg > 0
          ? p.ratingAvg
          : typeof shop?.ratingAvg === "number" && shop.ratingAvg > 0
            ? shop.ratingAvg
            : null;

      const matchedPhoto =
        matchedImageUrl && p.imageUrls?.includes(matchedImageUrl)
          ? matchedImageUrl
          : undefined;

      return {
        id: p.productId,
        name: p.name,
        categoryId: p.categoryId,
        category: translateCategoryName(catName, locale),
        shopId: p.shopId,
        shopName: displayShopName,
        location: filterLocation,
        rating: rawRating,
        salesCount: typeof p.soldCount === "number" && p.soldCount >= 0 ? p.soldCount : 0,
        currentPrice,
        originalPrice,
        imageUrl: matchedPhoto || p.imageUrls?.[0] || null,
        specialBadge: p.originBadge?.trim() || undefined,
        discountBadge: discountPct >= 5 ? `-${discountPct}%` : undefined,
        similarityScore,
        imageMatchesScore: Boolean(matchedPhoto) || p.imageUrls?.length === 1,
        createdAt: p.createdAt,
        defaultSkuId: p.defaultSkuId,
      };
    },
    [categoryMap, isImageSearchActive, locale, shopMap],
  );

  // Map raw backend ProductSummary items into enriched SearchProductItem list
  const allProducts = useMemo<SearchProductItem[]>(
    () => rawProducts.map((p) => mapProductToSearchItem(p)),
    [rawProducts, mapProductToSearchItem],
  );

  const enrichedImageProducts = useMemo<SearchProductItem[]>(() => {
    return imageSearchItems.map((item) => {
      const extra = rawProductMap.get(item.productId);
      return mapProductToSearchItem(
        {
          ...extra,
          productId: item.productId,
          shopId: item.shopId,
          categoryId: item.categoryId,
          name: item.name,
          imageUrls: item.imageUrls,
          minPriceVnd: item.minPriceVnd,
        },
        item.similarityScore,
        item.matchedImageUrl,
      );
    });
  }, [imageSearchItems, mapProductToSearchItem, rawProductMap]);

  // Category-based recommendations shown when visual search matches are empty (keeps BE order)
  const canTraceRelated = isRecommendationTraceActive(relatedRecommendationMeta);
  const getRelatedImpressionRef = useRecommendationImpressions({
    requestId: relatedRecommendationMeta?.recommendationRequestId,
    traceable: relatedRecommendationMeta?.traceable,
    expiresAt: relatedRecommendationMeta?.expiresAt,
    enabled:
      isImageSearchActive &&
      imageSearchItems.length === 0 &&
      relatedRecommendationItems.length > 0 &&
      !useMockData,
  });

  const mappedRelatedProducts = useMemo<SearchProductItem[]>(() => {
    if (!isImageSearchActive || imageSearchItems.length > 0) {
      return [];
    }
    return relatedRecommendationItems.map((item) => {
      const extra = rawProductMap.get(item.productId);
      const mapped = mapProductToSearchItem({
        ...extra,
        productId: item.productId,
        shopId: item.shopId,
        categoryId: item.categoryId,
        name: item.name,
        imageUrls: item.imageUrls,
        minPriceVnd: item.minPriceVnd,
        originalPriceVnd: item.originalPriceVnd ?? extra?.originalPriceVnd,
        soldCount: item.soldCount ?? extra?.soldCount,
        ratingAvg: item.ratingAvg ?? extra?.ratingAvg,
        originBadge: item.originBadge ?? extra?.originBadge,
      });
      return {
        ...mapped,
        recommendationPosition:
          typeof item.position === "number" ? item.position : undefined,
      };
    });
  }, [
    imageSearchItems.length,
    isImageSearchActive,
    mapProductToSearchItem,
    rawProductMap,
    relatedRecommendationItems,
  ]);

  // Products matching current text query (server-filtered in catalog mode) or image search
  const queryMatchedProducts = useMemo(() => {
    if (isImageSearchActive) {
      return enrichedImageProducts;
    }
    const rawQ = searchQuery.trim();
    if (!rawQ) return allProducts;
    const normQ = normalizeVi(rawQ);
    if (
      (isImageSearchActive || useMockData) &&
      (normQ === "sale" || normQ === "flash sale" || normQ === "giam gia")
    ) {
      return allProducts.filter((prod) => prod.originalPrice > prod.currentPrice);
    }
    if (!useMockData) {
      return allProducts;
    }
    const tokens = normQ.split(/[^a-z0-9]+/).filter(Boolean);
    if (tokens.length === 0) return allProducts;

    const exactMatches = allProducts.filter((prod) => {
      const nameHaystack = normalizeVi(prod.name);
      if (wordBoundaryMatchTokens(nameHaystack, tokens)) return true;
      const fullHaystack = normalizeVi(
        `${prod.name} ${prod.category} ${prod.shopName}`,
      );
      return wordBoundaryMatchTokens(fullHaystack, tokens);
    });
    if (exactMatches.length > 0) {
      return [...exactMatches].sort((a, b) => {
        const aInName = wordBoundaryMatchTokens(normalizeVi(a.name), tokens) ? 1 : 0;
        const bInName = wordBoundaryMatchTokens(normalizeVi(b.name), tokens) ? 1 : 0;
        return bInName - aInName;
      });
    }

    return allProducts.filter((prod) =>
      fuzzyMatchTokens(
        normalizeVi(`${prod.name} ${prod.category} ${prod.shopName}`),
        tokens,
      ),
    );
  }, [allProducts, enrichedImageProducts, isImageSearchActive, searchQuery]);

  // Real product count per category across full catalog (not truncated by page or active category filter)
  const facetItems = useMemo(() => {
    if (isImageSearchActive || useMockData || !facetProducts) return queryMatchedProducts;
    return facetProducts.map((p) => ({
      categoryId: p.categoryId,
      shopId: p.shopId,
      location: p.shippingFrom?.trim() || null,
    }));
  }, [facetProducts, isImageSearchActive, queryMatchedProducts]);

  // Real product count per category, location, and shop from API data
  const categoryCounts = useMemo(
    () =>
      computeSidebarCategoryCounts({
        categories,
        queryMatchedProducts,
        facetProducts,
        isImageSearchActive,
        useMock: useMockData,
        hasNonCategoryFilters:
          Object.values(catalogFilters).some((value) => value !== undefined),
        selectedCategoryId,
        serverTotal,
        isLoading,
      }),
    [
      categories,
      queryMatchedProducts,
      facetProducts,
      isImageSearchActive,
      catalogFilters,
      selectedCategoryId,
      serverTotal,
      isLoading,
    ],
  );

  const categoryItems = useMemo(
    () => selectedCategoryId
      ? facetItems.filter((item) => item.categoryId === selectedCategoryId)
      : facetItems,
    [facetItems, selectedCategoryId],
  );

  const locationOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const prod of categoryItems) {
      if (!prod.location) continue;
      counts.set(prod.location, (counts.get(prod.location) || 0) + 1);
    }
    if (selectedLocation && !counts.has(selectedLocation)) {
      counts.set(selectedLocation, 0);
    }
    return Array.from(counts.entries())
      .map(([location, count]) => ({ location, count }))
      .sort((a, b) => b.count - a.count);
  }, [categoryItems, selectedLocation]);

  const shopOptions = useMemo(() => {
    const counts = new Map<string, { shopId: string; name: string; count: number }>();
    for (const prod of categoryItems) {
      const liveName = shopMap.get(prod.shopId)?.name;
      if (!liveName) continue;
      const existing = counts.get(prod.shopId);
      if (existing) {
        existing.count += 1;
      } else {
        counts.set(prod.shopId, { shopId: prod.shopId, name: liveName, count: 1 });
      }
    }
    return Array.from(counts.values()).sort((a, b) => b.count - a.count);
  }, [categoryItems, shopMap]);

  // Filtered & Sorted products (server handles catalog filtering/sorting/pagination in API mode)
  const filteredProducts = useMemo(() => {
    if (!isImageSearchActive && !useMockData) {
      return queryMatchedProducts;
    }
    return queryMatchedProducts
      .filter((prod) => {
        // Category filter
        if (selectedCategoryId && prod.categoryId !== selectedCategoryId) {
          return false;
        }

        // Location filter
        if (selectedLocation && prod.location !== selectedLocation) {
          return false;
        }

        // Shop filter
        if (selectedShopId && prod.shopId !== selectedShopId) {
          return false;
        }

        // Discount / Promo filter
        if (onlyDiscounted && prod.originalPrice <= prod.currentPrice) {
          return false;
        }

        // Price filter
        if (priceRange === "UNDER_500K" && prod.currentPrice >= 500000) {
          return false;
        }
        if (
          priceRange === "500K_1.5M" &&
          (prod.currentPrice < 500000 || prod.currentPrice > 1500000)
        ) {
          return false;
        }
        if (
          priceRange === "1.5M_3M" &&
          (prod.currentPrice < 1500000 || prod.currentPrice > 3000000)
        ) {
          return false;
        }
        if (priceRange === "OVER_3M" && prod.currentPrice <= 3000000) {
          return false;
        }

        // Custom price
        if (priceRange === "CUSTOM") {
          const min = Number(customMin.replace(/[^0-9]/g, "")) || 0;
          const max = Number(customMax.replace(/[^0-9]/g, "")) || 999999999;
          if (prod.currentPrice < min || prod.currentPrice > max) return false;
        }

        // Rating filter
        if (ratingFilter > 0 && (prod.rating ?? 0) < ratingFilter) return false;

        return true;
      })
      .sort((a, b) => {
        if (sortBy === "SIMILARITY") {
          return (b.similarityScore ?? 0) - (a.similarityScore ?? 0);
        }
        if (sortBy === "BEST_SELLER") return b.salesCount - a.salesCount;
        if (sortBy === "PRICE_ASC") return a.currentPrice - b.currentPrice;
        if (sortBy === "PRICE_DESC") return b.currentPrice - a.currentPrice;
        if (sortBy === "NEWEST") {
          if (a.createdAt && b.createdAt) {
            return b.createdAt.localeCompare(a.createdAt);
          }
          return b.id.localeCompare(a.id);
        }
        return b.salesCount - a.salesCount;
      });
  }, [
    isImageSearchActive,
    queryMatchedProducts,
    selectedCategoryId,
    selectedLocation,
    selectedShopId,
    onlyDiscounted,
    priceRange,
    customMin,
    customMax,
    ratingFilter,
    sortBy,
  ]);

  const totalCatalogMatches =
    !isImageSearchActive && !useMockData
      ? Math.max(serverTotal, filteredProducts.length)
      : filteredProducts.length;
  const totalPages = isImageSearchActive
    ? 1
    : Math.max(1, Math.ceil(totalCatalogMatches / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);

  const pagedProducts = useMemo(() => {
    if (isImageSearchActive || !useMockData) {
      return filteredProducts;
    }
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, currentPage, isImageSearchActive]);

  const selectedCategoryName = selectedCategoryId
    ? categoryMap.get(selectedCategoryId) || null
    : null;

  const shopQuery = searchQuery.trim() || selectedCategoryName;
  const currentShopResults =
    loadedQuery === searchQuery.trim() && loadedCategory === selectedCategoryId && !errorMsg;

  const selectedShopName = selectedShopId
    ? shopMap.get(selectedShopId)?.name || null
    : null;

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    Boolean(selectedCategoryId) ||
    Boolean(selectedLocation) ||
    Boolean(selectedShopId) ||
    onlyDiscounted ||
    (priceRange !== "ALL" && priceRange !== "") ||
    ratingFilter > 0;

  const handleImageSearchSuccess = useCallback(
    (result: ImageSearchPage, previewUrl: string | null) => {
      const nextItems = result.items || [];
      const nextRelated = extractImageSearchRelatedItems(result);
      setActiveImageQueryId(result.queryId);
      setImageSearchItems(nextItems);
      setRelatedRecommendationItems(nextRelated);
      setRelatedRecommendationMeta(result.relatedRecommendations ?? null);
      setImageNextCursor(result.nextCursor ?? null);
      setImagePreviewUrl(previewUrl);
      setImageSearchError(null);
      setImageSearchNeedsLogin(false);
      setIsLoadingImageSearch(false);
      setIsImageUploadOpen(false);
      setSelectedCategoryId(null);
      setPriceRange("ALL");
      setCustomMin("");
      setCustomMax("");
      setAppliedCustomRange({});
      setRatingFilter(0);
      setSortBy("SIMILARITY");
      setPage(1);
      router.replace(`/search?imageQueryId=${encodeURIComponent(result.queryId)}`);
      showToast(
        nextItems.length > 0
          ? tx(
              "Đã tìm thấy sản phẩm tương tự theo hình ảnh",
              "Found similar products from your image",
            )
          : nextRelated.length > 0
            ? tx(
                "Chưa thấy sản phẩm khớp ảnh, đã gợi ý sản phẩm liên quan",
                "No exact visual matches; showing related products",
              )
            : tx(
                "Không tìm thấy sản phẩm tương đồng phù hợp với hình ảnh này",
                "No matching similar products found for this image",
              ),
      );
    },
    [router, tx],
  );

  const handleLoadMoreImageResults = async () => {
    if (!activeImageQueryId || !imageNextCursor || isLoadingMoreImage) return;
    setIsLoadingMoreImage(true);
    try {
      const nextPage = await getImageSearchPage(activeImageQueryId, {
        limit: 10,
        cursor: imageNextCursor,
      });
      setImageSearchItems((prev) => {
        const seen = new Set(prev.map((item) => item.productId));
        const merged = [...prev];
        for (const item of nextPage.items || []) {
          if (!seen.has(item.productId)) {
            seen.add(item.productId);
            merged.push(item);
          }
        }
        return merged;
      });
      setImageNextCursor(nextPage.nextCursor ?? null);
    } catch (err) {
      const info = describeImageSearchError(err);
      showToast(info.message);
      if (info.isExpired || info.isConflict) {
        setImageNextCursor(null);
      }
    } finally {
      setIsLoadingMoreImage(false);
    }
  };

  const handleDeleteImageSession = async () => {
    const queryIdToDelete = activeImageQueryId;
    setActiveImageQueryId(null);
    setImageSearchItems([]);
    setRelatedRecommendationItems([]);
    setRelatedRecommendationMeta(null);
    setImageNextCursor(null);
    setImagePreviewUrl(null);
    setImageSearchError(null);
    setImageSearchNeedsLogin(false);
    setIsImageUploadOpen(false);
    setSortBy("POPULAR");
    setPage(1);
    router.push("/search");
    if (queryIdToDelete) {
      try {
        await deleteImageSearchSession(queryIdToDelete);
      } catch {
        // Local state is already cleared cleanly
      }
    }
    showToast(
      tx("Đã xóa tìm kiếm bằng hình ảnh", "Cleared image search"),
    );
  };

  // Reset all filters
  const handleResetFilters = () => {
    setSearchQuery("");
    setSelectedCategoryId(null);
    setSelectedLocation(null);
    setSelectedShopId(null);
    setOnlyDiscounted(false);
    setPriceRange("ALL");
    setCustomMin("");
    setCustomMax("");
    setAppliedCustomRange({});
    setRatingFilter(0);
    setPage(1);
    if (isImageSearchActive) {
      clearDiscountQueryParam();
      showToast(
        tx(
          "Đã đặt lại bộ lọc kết quả tìm kiếm bằng hình ảnh",
          "Reset image search result filters",
        ),
      );
      return;
    }
    router.push("/search");
    showToast(tx("Đã xóa tất cả bộ lọc tìm kiếm", "Cleared all search filters"));
  };

  const handleRemoveCategoryTag = () => {
    setSelectedCategoryId(null);
    setPage(1);
  };

  const handleRemovePriceTag = () => {
    setPriceRange("ALL");
    setCustomMin("");
    setCustomMax("");
    setAppliedCustomRange({});
    setPage(1);
  };

  const handleSelectSuggestion = (categoryId: string) => {
    setSearchQuery("");
    setSelectedCategoryId(categoryId);
    setPriceRange("ALL");
    setRatingFilter(0);
    setPage(1);
    router.push(`/products?categoryId=${encodeURIComponent(categoryId)}`);
  };

  const buildProductClickPayload = (prod: SearchProductItem) => {
    const hasTrace =
      canTraceRelated && typeof prod.recommendationPosition === "number";
    return {
      type: "product.clicked.v1" as const,
      productId: prod.id,
      skuId: hasTrace ? undefined : prod.defaultSkuId,
      recommendationRequestId: hasTrace
        ? relatedRecommendationMeta?.recommendationRequestId
        : undefined,
      position: hasTrace ? prod.recommendationPosition : undefined,
    };
  };

  const handleBuyNow = (prod: SearchProductItem) => {
    trackProductBehaviorEvent(buildProductClickPayload(prod));
    router.push(`/products/${encodeURIComponent(prod.id)}`);
  };

  const renderProductCard = (prod: SearchProductItem) => {
    const displayScore =
      prod.imageMatchesScore && prod.imageUrl && !failedImageIds[prod.id]
        ? prod.similarityScore
        : undefined;
    const impressionRef =
      canTraceRelated && typeof prod.recommendationPosition === "number"
        ? getRelatedImpressionRef(prod.id, prod.recommendationPosition)
        : undefined;
    return (
    <div className="search-product-card" key={prod.id} ref={impressionRef}>
      <Link
        href={`/products/${encodeURIComponent(prod.id)}`}
        onClick={() => trackProductBehaviorEvent(buildProductClickPayload(prod))}
        style={{ textDecoration: "none", color: "inherit" }}
      >
        <div className="product-image-container">
          {prod.imageUrl && !failedImageIds[prod.id] ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img
              alt={prod.name}
              className="product-card-img"
              loading="lazy"
              onError={() =>
                setFailedImageIds((prev) => ({ ...prev, [prod.id]: true }))
              }
              src={prod.imageUrl}
            />
          ) : (
            <div
              style={{
                width: "100%",
                height: "100%",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                padding: 12,
                textAlign: "center",
                fontSize: 12,
                color: "#71717a",
                background: "#f6f6f7",
              }}
            >
              {prod.name}
            </div>
          )}

          {/* Top float badges (strictly from real API fields) */}
          {(displayScore !== undefined ||
            prod.specialBadge ||
            prod.discountBadge) && (
            <div className="product-badge-float-left">
              {displayScore !== undefined && (
                <span
                  className="badge-tag-similarity"
                  title={tx(
                    "Điểm giống nhau giữa hai ảnh, không phải xác suất đúng sản phẩm.",
                    "Visual similarity score, not the probability of an exact product match.",
                  )}
                >
                  {tx("Độ khớp", "Match score")}:{" "}
                  {Math.max(
                    0,
                    Math.min(100, Math.round(displayScore * 100)),
                  )}
                  /100
                </span>
              )}
              {prod.specialBadge && (
                <span className="badge-tag-sub-shop">{prod.specialBadge}</span>
              )}
              {prod.discountBadge && (
                <span className="badge-tag-discount-red">
                  {prod.discountBadge}
                </span>
              )}
            </div>
          )}
        </div>
      </Link>

      <div className="product-card-body">
        <div className="product-info-top">
          <Link
            href={`/products/${encodeURIComponent(prod.id)}`}
            onClick={() =>
              trackProductBehaviorEvent(buildProductClickPayload(prod))
            }
            style={{ textDecoration: "none", color: "inherit" }}
          >
            <h3 className="product-title-clamp" title={prod.name}>
              {prod.name}
            </h3>
          </Link>

          {prod.shopName && (
            <div className="product-shop-origin">
              <span>{prod.shopName}</span>
            </div>
          )}

          <div className="product-rating-sales-row">
            {prod.rating !== null && (
              <>
                <span className="rating-star-highlight">
                  {prod.rating.toFixed(1)}/5
                </span>
                <span>•</span>
              </>
            )}
            <span>
              {tx("Đã bán", "Sold")} {prod.salesCount}
            </span>
          </div>

          <div className="product-pricing-row">
            <span className="product-price-current">
              {formatVnd(prod.currentPrice)}
            </span>
            {prod.originalPrice > prod.currentPrice && (
              <span className="product-price-original">
                {formatVnd(prod.originalPrice)}
              </span>
            )}
          </div>
        </div>

        <button
          type="button"
          className="btn-product-buy-now"
          onClick={() => handleBuyNow(prod)}
        >
          <span>{tx("Mua ngay", "Buy Now")}</span>
        </button>
      </div>
    </div>
    );
  };

  const priceRangeLabel = useMemo(() => {
    switch (priceRange) {
      case "UNDER_500K":
        return tx("Dưới 500.000₫", "Under 500,000₫");
      case "500K_1.5M":
        return "500.000₫ - 1.500.000₫";
      case "1.5M_3M":
        return "1.500.000₫ - 3.000.000₫";
      case "OVER_3M":
        return tx("Trên 3.000.000₫", "Over 3,000,000₫");
      case "CUSTOM":
        return `${customMin || "0"}₫ - ${customMax || "∞"}₫`;
      default:
        return null;
    }
  }, [priceRange, customMin, customMax, tx]);

  return (
    <div className="search-page-wrapper">
      <div className="search-container">
        {/* 1. Breadcrumbs */}
        <nav className="search-breadcrumb-nav" aria-label="Breadcrumb">
          <Link href="/">{tx("Trang chủ", "Home")}</Link>
          <span className="search-crumb-sep">/</span>
          <Link href="/search">{tx("Tìm kiếm", "Search")}</Link>
          {(isImageSearchActive || isImageUploadOpen) ? (
            <>
              <span className="search-crumb-sep">/</span>
              <span className="search-crumb-current">
                {tx("Tìm kiếm bằng hình ảnh", "Visual Image Search")}
              </span>
            </>
          ) : searchQuery.trim() ? (
            <>
              <span className="search-crumb-sep">/</span>
              <span className="search-crumb-current">“{searchQuery}”</span>
            </>
          ) : null}
        </nav>

        {/* 2. Search Result Header Card */}
        <div className="search-header-card">
          <div className="search-header-top-row">
            <div className="search-header-title-wrap">
              {isImageSearchActive && imagePreviewUrl ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  alt={tx("Ảnh đã tải lên để tìm kiếm", "Uploaded query image")}
                  className="search-image-query-thumb"
                  src={imagePreviewUrl}
                />
              ) : (
                <div className="search-header-icon-circle">
                  {isImageSearchActive || isImageUploadOpen ? (
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                      <circle cx="12" cy="13" r="4" />
                    </svg>
                  ) : (
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <circle cx="11" cy="11" r="8" />
                      <line x1="21" x2="16.65" y1="21" y2="16.65" />
                    </svg>
                  )}
                </div>
              )}
              <div className="search-title-text-group">
                <h1 className="search-main-title">
                  {isImageSearchActive ? (
                    tx("Kết quả tìm kiếm bằng hình ảnh", "Visual Search Results")
                  ) : isImageUploadOpen ? (
                    tx("Tìm kiếm sản phẩm bằng hình ảnh", "Search Products by Image")
                  ) : searchQuery.trim() ? (
                    <>
                      {tx("Kết quả tìm kiếm cho:", "Search results for:")}{" "}
                      <span className="search-query-highlight">
                        “{searchQuery}”
                      </span>
                    </>
                  ) : selectedCategoryName ? (
                    <>
                      {tx("Danh mục:", "Category:")}{" "}
                      <span className="search-query-highlight">
                        {translateCategoryName(selectedCategoryName, locale)}
                      </span>
                    </>
                  ) : onlyDiscounted ? (
                    tx(
                      "Flash Sale — Sản phẩm đang giảm giá",
                      "Flash Sale — On Sale Products",
                    )
                  ) : (
                    tx("Tất cả sản phẩm trên sàn", "All Marketplace Products")
                  )}
                </h1>
                <p className="search-sub-count">
                  {isImageSearchActive ? (
                    isLoadingImageSearch ? (
                      tx(
                        "Đang tải kết quả đối chiếu hình ảnh từ hệ thống...",
                        "Loading visual search results...",
                      )
                    ) : (
                      <>
                        {tx("Tìm thấy", "Found")}{" "}
                        <strong>{filteredProducts.length}</strong>{" "}
                        {tx("sản phẩm tương đồng", "similar products")}
                      </>
                    )
                  ) : isLoading ? (
                    tx(
                      "Đang tải dữ liệu sản phẩm từ hệ thống...",
                      "Loading products from catalog...",
                    )
                  ) : (
                    <>
                      {tx("Tìm thấy", "Found")}{" "}
                      <strong>{totalCatalogMatches}</strong>{" "}
                      {tx(
                        "sản phẩm phù hợp tại các nhà bán uy tín",
                        "matching products from trusted sellers",
                      )}
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="search-image-header-actions">
              <button
                type="button"
                className={`search-image-mode-btn ${isImageUploadOpen ? "active" : ""}`}
                onClick={() => setIsImageUploadOpen((prev) => !prev)}
              >
                <svg
                  aria-hidden="true"
                  width="15"
                  height="15"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.9"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
                  <circle cx="12" cy="13" r="4" />
                </svg>
                <span>
                  {isImageSearchActive
                    ? tx("Chọn ảnh khác", "Choose another image")
                    : tx("Tìm bằng ảnh", "Search by image")}
                </span>
              </button>

              {isImageSearchActive && (
                <button
                  type="button"
                  className="search-image-clear-btn"
                  onClick={() => void handleDeleteImageSession()}
                >
                  {tx("Xóa tìm bằng ảnh", "Clear image search")}
                </button>
              )}
            </div>
          </div>

          {isImageUploadOpen && (
            <ImageSearchPanel
              loginRedirectPath={
                activeImageQueryId
                  ? `/search?imageQueryId=${encodeURIComponent(activeImageQueryId)}`
                  : "/search?mode=image"
              }
              onClose={() => setIsImageUploadOpen(false)}
              onResult={handleImageSearchSuccess}
              variant="inline"
            />
          )}

          {shopQuery && !isImageSearchActive && !isImageUploadOpen && (
            <SuggestedShops
              directory={directory}
              query={shopQuery}
              products={currentShopResults ? filteredProducts : []}
              locale={locale}
              placement="results"
            />
          )}

          {/* Sort Control Row */}
          <div className="search-sort-row">
            <span className="search-sort-label">{tx("Sắp xếp theo:", "Sort by:")}</span>
            <div className="search-sort-buttons-wrap">
              {isImageSearchActive && (
                <button
                  type="button"
                  className={`search-sort-btn ${sortBy === "SIMILARITY" ? "active" : ""}`}
                  onClick={() => {
                    setSortBy("SIMILARITY");
                    setPage(1);
                  }}
                >
                  <span>{tx("Phù hợp nhất", "Best Match")}</span>
                </button>
              )}

              <button
                type="button"
                className={`search-sort-btn ${sortBy === "POPULAR" ? "active" : ""
                  }`}
                onClick={() => {
                  setSortBy("POPULAR");
                  setPage(1);
                }}
              >
                <span>{tx("Phổ biến nhất", "Most Popular")}</span>
              </button>

              <button
                type="button"
                className={`search-sort-btn ${sortBy === "NEWEST" ? "active" : ""
                  }`}
                onClick={() => {
                  setSortBy("NEWEST");
                  setPage(1);
                }}
              >
                {tx("Mới nhất", "Newest")}
              </button>

              <button
                type="button"
                className={`search-sort-btn ${sortBy === "BEST_SELLER" ? "active" : ""
                  }`}
                onClick={() => {
                  setSortBy("BEST_SELLER");
                  setPage(1);
                }}
              >
                {tx("Bán chạy nhất", "Best Sellers")}
              </button>

              <button
                type="button"
                className={`search-sort-btn ${sortBy === "PRICE_ASC" ? "active" : ""
                  }`}
                onClick={() => {
                  setSortBy("PRICE_ASC");
                  setPage(1);
                }}
              >
                <span>{tx("Giá tăng dần", "Price: Low to High")}</span>
              </button>

              <button
                type="button"
                className={`search-sort-btn ${sortBy === "PRICE_DESC" ? "active" : ""
                  }`}
                onClick={() => {
                  setSortBy("PRICE_DESC");
                  setPage(1);
                }}
              >
                <span>{tx("Giá giảm dần", "Price: High to Low")}</span>
              </button>
            </div>
          </div>

          {/* Active Filter Tags Row */}
          {hasActiveFilters && (
            <div className="search-active-tags-row">
              <span className="search-active-tags-label">{tx("Đang lọc:", "Active filters:")}</span>

              {searchQuery.trim() && (
                <div className="active-filter-pill-tag">
                  <span>
                    {tx("Từ khóa:", "Keyword:")} “{searchQuery.trim()}”
                  </span>
                  <button
                    type="button"
                    className="btn-remove-tag"
                    onClick={() => {
                      setSearchQuery("");
                      setPage(1);
                      router.push("/search");
                    }}
                    title={tx("Xóa từ khóa tìm kiếm", "Clear keyword")}
                  >
                    ✕
                  </button>
                </div>
              )}

              {selectedCategoryName && (
                <div className="active-filter-pill-tag">
                  <span>
                    {tx("Danh mục:", "Category:")}{" "}
                    {translateCategoryName(selectedCategoryName, locale)}
                  </span>
                  <button
                    type="button"
                    className="btn-remove-tag"
                    onClick={handleRemoveCategoryTag}
                    title={tx("Xóa bộ lọc danh mục", "Remove category filter")}
                  >
                    ✕
                  </button>
                </div>
              )}

              {priceRangeLabel && (
                <div className="active-filter-pill-tag">
                  <span>
                    {tx("Giá:", "Price:")} {priceRangeLabel}
                  </span>
                  <button
                    type="button"
                    className="btn-remove-tag"
                    onClick={handleRemovePriceTag}
                    title={tx("Xóa bộ lọc giá", "Remove price filter")}
                  >
                    ✕
                  </button>
                </div>
              )}

              {ratingFilter > 0 && (
                <div className="active-filter-pill-tag">
                  <span>
                    {tx(
                      `Đánh giá: Từ ${ratingFilter} sao`,
                      `Rating: ${ratingFilter}+ stars`,
                    )}
                  </span>
                  <button
                    type="button"
                    className="btn-remove-tag"
                    onClick={() => {
                      setRatingFilter(0);
                      setPage(1);
                    }}
                    title={tx("Xóa bộ lọc đánh giá", "Remove rating filter")}
                  >
                    ✕
                  </button>
                </div>
              )}

              {selectedLocation && (
                <div className="active-filter-pill-tag">
                  <span>
                    {tx("Nơi bán:", "Location:")} {selectedLocation}
                  </span>
                  <button
                    type="button"
                    className="btn-remove-tag"
                    onClick={() => {
                      setSelectedLocation(null);
                      setPage(1);
                    }}
                    title={tx("Xóa bộ lọc nơi bán", "Remove location filter")}
                  >
                    ✕
                  </button>
                </div>
              )}

              {selectedShopName && (
                <div className="active-filter-pill-tag">
                  <span>
                    {tx("Gian hàng:", "Shop:")} {selectedShopName}
                  </span>
                  <button
                    type="button"
                    className="btn-remove-tag"
                    onClick={() => {
                      setSelectedShopId(null);
                      setPage(1);
                    }}
                    title={tx("Xóa bộ lọc gian hàng", "Remove shop filter")}
                  >
                    ✕
                  </button>
                </div>
              )}

              {onlyDiscounted && (
                <div className="active-filter-pill-tag">
                  <span>{tx("Đang giảm giá", "On sale")}</span>
                  <button
                    type="button"
                    className="btn-remove-tag"
                    onClick={() => {
                      setOnlyDiscounted(false);
                      setPage(1);
                      clearDiscountQueryParam();
                    }}
                    title={tx("Bỏ lọc giảm giá", "Remove sale filter")}
                  >
                    ✕
                  </button>
                </div>
              )}

              <button
                type="button"
                className="btn-clear-all-tags"
                onClick={handleResetFilters}
              >
                {tx("Xóa tất cả bộ lọc", "Clear all filters")}
              </button>
            </div>
          )}
        </div>

        {/* 3. MAIN 2-COLUMN SECTION: SIDEBAR + RESULTS / EMPTY STATE */}
        <div className="search-content-grid">
          {/* Left Sidebar Filter Panel */}
          <aside className="search-filter-sidebar">
            <div className="filter-sidebar-header">
              <div className="filter-sidebar-title">
                <span>{tx("Bộ lọc tìm kiếm", "Search Filters")}</span>
              </div>
            </div>

            {/* Filter Group 1: Danh mục sản phẩm (REAL CATEGORIES FROM API) */}
            <div className="filter-group-block">
              <div className="filter-group-heading">
                <span>{tx("Danh mục sản phẩm", "Categories")}</span>
              </div>

              <div className="filter-options-list">
                {categories.map((cat) => {
                  const isChecked = selectedCategoryId === cat.categoryId;
                  const count = categoryCounts.get(cat.categoryId) || 0;
                  return (
                    <label
                      key={cat.categoryId}
                      className={`filter-check-item ${isChecked ? "active" : ""}`}
                    >
                      <div className="filter-check-left">
                        <input
                          type="checkbox"
                          className="filter-checkbox-input"
                          checked={isChecked}
                          onChange={() => {
                            setSelectedCategoryId((prev) =>
                              prev === cat.categoryId ? null : cat.categoryId,
                            );
                            setPage(1);
                          }}
                        />
                        <span>{translateCategoryName(cat.name, locale)}</span>
                      </div>
                      <span className="filter-count-badge">{count}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Filter Group 2: Khoảng giá (VND) */}
            <div className="filter-group-block">
              <div className="filter-group-heading">
                <span>{tx("Khoảng giá (VND)", "Price Range (VND)")}</span>
              </div>

              <div className="filter-options-list">
                <label
                  className={`filter-radio-item ${priceRange === "UNDER_500K" ? "selected" : ""
                    }`}
                >
                  <input
                    type="radio"
                    name="price_range"
                    className="filter-radio-input"
                    checked={priceRange === "UNDER_500K"}
                    onChange={() => {
                      setPriceRange("UNDER_500K");
                      setPage(1);
                    }}
                  />
                  <span>{tx("Dưới 500.000₫", "Under 500,000₫")}</span>
                </label>

                <label
                  className={`filter-radio-item ${priceRange === "500K_1.5M" ? "selected" : ""
                    }`}
                >
                  <input
                    type="radio"
                    name="price_range"
                    className="filter-radio-input"
                    checked={priceRange === "500K_1.5M"}
                    onChange={() => {
                      setPriceRange("500K_1.5M");
                      setPage(1);
                    }}
                  />
                  <span>500.000₫ - 1.500.000₫</span>
                </label>

                <label
                  className={`filter-radio-item ${priceRange === "1.5M_3M" ? "selected" : ""
                    }`}
                >
                  <input
                    type="radio"
                    name="price_range"
                    className="filter-radio-input"
                    checked={priceRange === "1.5M_3M"}
                    onChange={() => {
                      setPriceRange("1.5M_3M");
                      setPage(1);
                    }}
                  />
                  <span>1.500.000₫ - 3.000.000₫</span>
                </label>

                <label
                  className={`filter-radio-item ${priceRange === "OVER_3M" ? "selected" : ""
                    }`}
                >
                  <input
                    type="radio"
                    name="price_range"
                    className="filter-radio-input"
                    checked={priceRange === "OVER_3M"}
                    onChange={() => {
                      setPriceRange("OVER_3M");
                      setPage(1);
                    }}
                  />
                  <span>{tx("Trên 3.000.000₫", "Over 3,000,000₫")}</span>
                </label>
              </div>

              {/* Custom price inputs */}
              <div className="custom-price-inputs-block">
                <span className="custom-price-label">
                  {tx("Tự nhập khoảng giá:", "Custom price range:")}
                </span>
                <div className="custom-price-row">
                  <input
                    type="text"
                    className="custom-price-input"
                    value={customMin}
                    onChange={(e) => setCustomMin(e.target.value)}
                    placeholder={tx("Từ (VND)", "From (VND)")}
                  />
                  <span className="custom-price-sep">-</span>
                  <input
                    type="text"
                    className="custom-price-input"
                    value={customMax}
                    onChange={(e) => setCustomMax(e.target.value)}
                    placeholder={tx("Đến (VND)", "To (VND)")}
                  />
                </div>
                <button
                  type="button"
                  className="btn-apply-price"
                  onClick={() => {
                    const minDigits = customMin.replace(/[^0-9]/g, "");
                    const maxDigits = customMax.replace(/[^0-9]/g, "");
                    setAppliedCustomRange({
                      ...(minDigits ? { min: Number(minDigits) } : {}),
                      ...(maxDigits ? { max: Number(maxDigits) } : {}),
                    });
                    setPriceRange("CUSTOM");
                    setPage(1);
                    showToast(
                      tx(
                        `Đã áp dụng khoảng giá: ${customMin || "0"}₫ - ${customMax || "∞"}₫`,
                        `Applied price range: ${customMin || "0"}₫ - ${customMax || "∞"}₫`,
                      ),
                    );
                  }}
                >
                  {tx("Áp dụng", "Apply")}
                </button>
              </div>
            </div>

            {/* Filter Group 3: Đánh giá nhà bán */}
            <div className="filter-group-block">
              <div className="filter-group-heading">
                <span>{tx("Đánh giá nhà bán", "Seller Rating")}</span>
              </div>

              <div className="filter-options-list">
                <label className="filter-rating-item">
                  <input
                    type="radio"
                    name="rating_filter"
                    className="filter-radio-input"
                    checked={ratingFilter === 5}
                    onChange={() => {
                      setRatingFilter(5);
                      setPage(1);
                    }}
                  />
                  <span>{tx("5,0/5 sao", "5.0 stars")}</span>
                </label>

                <label className="filter-rating-item">
                  <input
                    type="radio"
                    name="rating_filter"
                    className="filter-radio-input"
                    checked={ratingFilter === 4}
                    onChange={() => {
                      setRatingFilter(4);
                      setPage(1);
                    }}
                  />
                  <span>{tx("Từ 4,0/5 trở lên", "4.0+ stars")}</span>
                </label>

                <label className="filter-rating-item">
                  <input
                    type="radio"
                    name="rating_filter"
                    className="filter-radio-input"
                    checked={ratingFilter === 3}
                    onChange={() => {
                      setRatingFilter(3);
                      setPage(1);
                    }}
                  />
                  <span>{tx("Từ 3,0/5 trở lên", "3.0+ stars")}</span>
                </label>
              </div>
            </div>

            {/* Filter Group 4: Nơi bán (Real locations from API products/shops) */}
            {locationOptions.length > 0 && (
              <div className="filter-group-block">
                <div className="filter-group-heading">
                  <span>{tx("Nơi bán", "Ships From")}</span>
                </div>

                <div className="filter-options-list">
                  {locationOptions.map((loc) => {
                    const isChecked = selectedLocation === loc.location;
                    return (
                      <label
                        className={`filter-check-item ${isChecked ? "active" : ""}`}
                        key={loc.location}
                      >
                        <div className="filter-check-left">
                          <input
                            checked={isChecked}
                            className="filter-checkbox-input"
                            onChange={() => {
                              setSelectedLocation((prev) =>
                                prev === loc.location ? null : loc.location,
                              );
                              setPage(1);
                            }}
                            type="checkbox"
                          />
                          <span>{loc.location}</span>
                        </div>
                        <span className="filter-count-badge">{loc.count}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Filter Group 5: Gian hàng & Ưu đãi (Real Shops & Active Discounts) */}
            {shopOptions.length > 0 && (
              <div className="filter-group-block">
                <div className="filter-group-heading">
                  <span>{tx("Gian hàng đối tác", "Verified Shops")}</span>
                </div>

                <div className="filter-options-list">
                  {shopOptions.map((s) => {
                    const isChecked = selectedShopId === s.shopId;
                    return (
                      <label
                        className={`filter-check-item ${isChecked ? "active" : ""}`}
                        key={s.shopId}
                      >
                        <div className="filter-check-left">
                          <input
                            checked={isChecked}
                            className="filter-checkbox-input"
                            onChange={() => {
                              setSelectedShopId((prev) =>
                                prev === s.shopId ? null : s.shopId,
                              );
                              setPage(1);
                            }}
                            type="checkbox"
                          />
                          <span>{s.name}</span>
                        </div>
                        <span className="filter-count-badge">{s.count}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="filter-group-block">
              <div className="filter-group-heading">
                <span>{tx("Chương trình ưu đãi", "Promotions")}</span>
              </div>
              <div className="filter-options-list">
                <label className={`filter-check-item ${onlyDiscounted ? "active" : ""}`}>
                  <div className="filter-check-left">
                    <input
                      checked={onlyDiscounted}
                      className="filter-checkbox-input"
                      onChange={(e) => {
                        const nextChecked = e.target.checked;
                        setOnlyDiscounted(nextChecked);
                        setPage(1);
                        if (!nextChecked) {
                          clearDiscountQueryParam();
                        }
                      }}
                      type="checkbox"
                    />
                    <span>{tx("Đang giảm giá", "On sale")}</span>
                  </div>
                </label>
              </div>
            </div>
          </aside>

          {/* Right Main Column */}
          <main className="search-main-results-col">
            {/* STATE 1: LOADING (SKELETON) */}
            {(isImageSearchActive ? isLoadingImageSearch : isLoading) ? (
              <div className="search-products-grid">
                {Array.from({ length: 8 }).map((_, idx) => (
                  <div
                    className="search-product-card"
                    key={`skeleton-${idx}`}
                    style={{ padding: 12 }}
                  >
                    <div
                      style={{
                        width: "100%",
                        aspectRatio: "1 / 1",
                        background: "#f6f6f7",
                        borderRadius: 4,
                        marginBottom: 12,
                      }}
                    />
                    <div
                      style={{
                        height: 16,
                        width: "85%",
                        background: "#f6f6f7",
                        borderRadius: 4,
                        marginBottom: 8,
                      }}
                    />
                    <div
                      style={{
                        height: 14,
                        width: "60%",
                        background: "#f6f6f7",
                        borderRadius: 4,
                        marginBottom: 12,
                      }}
                    />
                    <div
                      style={{
                        height: 36,
                        width: "100%",
                        background: "#f6f6f7",
                        borderRadius: 4,
                      }}
                    />
                  </div>
                ))}
              </div>
            ) : (isImageSearchActive ? imageSearchError : errorMsg) ? (
              /* STATE 2: ERROR STATE */
              <div className="search-empty-state-card">
                <div className="empty-state-body">
                  <h2 className="empty-state-main-title">
                    {isImageSearchActive
                      ? tx(
                          "Không thể tải kết quả tìm kiếm bằng hình ảnh",
                          "Unable to load visual search results",
                        )
                      : tx(
                          "Không thể tải danh sách sản phẩm",
                          "Unable to load product list",
                        )}
                  </h2>
                  <p className="empty-state-desc">
                    {isImageSearchActive ? imageSearchError : errorMsg}
                  </p>
                  <div className="empty-state-action-buttons">
                    {isImageSearchActive && imageSearchNeedsLogin ? (
                      <Link
                        className="btn-empty-reset-filter"
                        href={`/login?redirect=${encodeURIComponent(
                          activeImageQueryId
                            ? `/search?imageQueryId=${encodeURIComponent(activeImageQueryId)}`
                            : "/search?mode=image",
                        )}`}
                      >
                        {tx("Đăng nhập ngay", "Sign in now")}
                      </Link>
                    ) : isImageSearchActive ? (
                      <button
                        type="button"
                        className="btn-empty-reset-filter"
                        onClick={() => setIsImageUploadOpen(true)}
                      >
                        <span>{tx("Chọn ảnh khác", "Choose another image")}</span>
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-empty-reset-filter"
                        onClick={() => void loadRealCatalogData()}
                      >
                        <span>{tx("Thử lại", "Retry")}</span>
                      </button>
                    )}

                    {isImageSearchActive && (
                      <button
                        type="button"
                        className="btn-empty-home-link"
                        onClick={() => void handleDeleteImageSession()}
                      >
                        {tx("Quay lại tìm kiếm từ khóa", "Back to keyword search")}
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ) : pagedProducts.length > 0 ? (
              /* STATE 3: HAS DATA */
              <>
                <div className="search-products-grid">
                  {pagedProducts.map(renderProductCard)}
                </div>

                {/* Cursor Pagination for Image Search OR Numbered Pagination for Catalog */}
                {isImageSearchActive ? (
                  imageNextCursor && (
                    <div className="search-pagination-bar">
                      <button
                        type="button"
                        className="btn-image-load-more"
                        disabled={isLoadingMoreImage}
                        onClick={() => void handleLoadMoreImageResults()}
                      >
                        {isLoadingMoreImage
                          ? tx("Đang tải thêm kết quả...", "Loading more results...")
                          : tx("Xem thêm kết quả tương tự", "Load more similar results")}
                      </button>
                    </div>
                  )
                ) : (
                  totalPages > 1 && (
                    <div className="search-pagination-bar">
                      <button
                        type="button"
                        className="btn-search-page-btn"
                        disabled={currentPage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                      >
                        ‹
                      </button>
                      {Array.from({ length: totalPages }).map((_, idx) => {
                        const pageNum = idx + 1;
                        return (
                          <button
                            key={pageNum}
                            type="button"
                            className={`btn-search-page-btn ${currentPage === pageNum ? "active" : ""
                              }`}
                            onClick={() => setPage(pageNum)}
                          >
                            {pageNum}
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        className="btn-search-page-btn"
                        disabled={currentPage >= totalPages}
                        onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                      >
                        ›
                      </button>
                    </div>
                  )
                )}
              </>
            ) : isImageSearchActive &&
              imageSearchItems.length === 0 &&
              mappedRelatedProducts.length > 0 ? (
              /* STATE 3B: IMAGE SEARCH EMPTY BUT HAS CATEGORY RECOMMENDATIONS */
              <section
                aria-label={tx("Sản phẩm liên quan", "Related products")}
                className="search-related-section"
              >
                <div className="search-related-header">
                  <h2 className="search-related-title">
                    {tx("Sản phẩm liên quan", "Related products")}
                  </h2>
                  <p className="search-related-subtitle">
                    {tx(
                      "Chưa có sản phẩm khớp trực tiếp với hình ảnh. Gợi ý các sản phẩm cùng danh mục dành cho bạn:",
                      "No direct visual matches found. Suggested products in the same category:",
                    )}
                  </p>
                </div>
                <div className="search-products-grid">
                  {mappedRelatedProducts.map(renderProductCard)}
                </div>
              </section>
            ) : (
              /* STATE 4: EMPTY STATE */
              <div className="search-empty-state-card">
                <div className="empty-state-body">
                  <h2 className="empty-state-main-title">
                    {isImageSearchActive
                      ? tx(
                          "Không tìm thấy sản phẩm tương đồng phù hợp",
                          "No matching similar products found",
                        )
                      : tx(
                          "Không tìm thấy sản phẩm phù hợp",
                          "No matching products found",
                        )}
                  </h2>

                  <p className="empty-state-desc">
                    {isImageSearchActive ? (
                      <>
                        {tx(
                          "Ảnh tải lên chưa khớp với sản phẩm công khai nào trên sàn hoặc đã bị lọc bởi bộ lọc hiện tại.",
                          "The uploaded image did not match any public products or was filtered out by your active filters.",
                        )}
                        <br />
                        {tx(
                          "Hãy thử chụp rõ chủ thể hơn, bỏ bớt bộ lọc hoặc chọn một ảnh khác.",
                          "Try a clearer product photo, remove some filters, or choose another image.",
                        )}
                      </>
                    ) : (
                      <>
                        {tx(
                          "Không có sản phẩm nào khớp với từ khóa hoặc bộ lọc đã chọn.",
                          "No products matched your selected keyword or filters.",
                        )}
                        <br />
                        {tx(
                          "Vui lòng thử điều chỉnh hoặc xóa bộ lọc để xem nhiều kết quả hơn.",
                          "Try adjusting or clearing filters to see more results.",
                        )}
                      </>
                    )}
                  </p>

                  <div className="empty-state-action-buttons">
                    {isImageSearchActive ? (
                      <>
                        <button
                          type="button"
                          className="btn-empty-reset-filter"
                          onClick={() => setIsImageUploadOpen(true)}
                        >
                          <span>{tx("Chọn ảnh khác", "Choose another image")}</span>
                        </button>
                        <button
                          type="button"
                          className="btn-empty-home-link"
                          onClick={() => void handleDeleteImageSession()}
                        >
                          {tx("Tìm kiếm theo từ khóa", "Search by keyword")}
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          className="btn-empty-reset-filter"
                          onClick={handleResetFilters}
                        >
                          <span>{tx("Xóa bộ lọc", "Clear filters")}</span>
                        </button>

                        <Link href="/" className="btn-empty-home-link">
                          {tx("Quay lại trang chủ", "Back to home")}
                        </Link>
                      </>
                    )}
                  </div>

                  {/* Popular category suggestions directly from real catalog API */}
                  {categories.length > 0 && (
                    <div className="empty-suggestions-block">
                      <span className="empty-suggestions-label">
                        {tx("Danh mục phổ biến:", "Popular categories:")}
                      </span>
                      <div className="empty-suggestions-tags-row">
                        {categories.slice(0, 4).map((cat) => (
                          <button
                            className="suggestion-pill-btn"
                            key={cat.categoryId}
                            onClick={() => handleSelectSuggestion(cat.categoryId)}
                            type="button"
                          >
                            {translateCategoryName(cat.name, locale)}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
