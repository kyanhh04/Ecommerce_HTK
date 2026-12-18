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

import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
} from "react";
import Link from "next/link";
import type {
  Banner,
  CatalogProductQueryParams,
  Category,
  ProductSummary,
  PublicShopInfo,
  PublicSkuStock,
  RecommendedProductItem,
} from "./types";
import {
  getBanners,
  getPublicSkuStocks,
  HOME_PRODUCT_PAGE_SIZE,
  searchCatalogProducts,
} from "./data";
import {
  getPersonalizedRecommendations,
  getPersonalizationServerSnapshot,
  getPersonalizationSnapshot,
  isRecommendationTraceActive,
  subscribePersonalizationPreference,
  trackProductBehaviorEvent,
  type RecommendationResponsePayload,
} from "./recommendation-client";
import { useRecommendationImpressions } from "./use-recommendation-impressions";
import { formatVnd } from "@/lib/format";
import { translateCategoryName, useI18n } from "@/lib/i18n/client";
import { useMockData } from "@/lib/api/data-source";
import {
  getSessionAccessToken,
  getStoredSession,
  hasAuthSession,
} from "@/features/user/auth-client";
import { getShopInfo } from "./types";

function subscribeAuthChange(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  window.addEventListener("auth-changed", onStoreChange);
  window.addEventListener("storage", onStoreChange);
  return () => {
    window.removeEventListener("auth-changed", onStoreChange);
    window.removeEventListener("storage", onStoreChange);
  };
}

function getAuthSessionSnapshot() {
  const session = getStoredSession();
  return hasAuthSession(session) ? session?.user.userId : undefined;
}

function getAuthSessionServerSnapshot() {
  return undefined;
}

interface HomeClientViewProps {
  initialCategories: Category[];
  initialProducts: ProductSummary[];
  initialFlashSaleProducts?: ProductSummary[];
  initialFlashStocks?: PublicSkuStock[];
  categoryThumbnails?: Record<string, string>;
  categoryProductCounts?: Record<string, number>;
  initialTotal: number;
  initialBanners?: Banner[];
  initialBannerLocale?: string;
  initialShops?: PublicShopInfo[];
}

type FilterTab = "ALL" | "BEST_SELLING" | "TRUSTED_SHOP" | "NEWEST";

const FALLBACK_PRODUCT_IMAGE = "/images/hero-collection-clean.jpg";

function getProductViewFields(product: ProductSummary) {
  const rating =
    typeof product.ratingAvg === "number" && product.ratingAvg > 0
      ? product.ratingAvg
      : null;
  const soldCount =
    typeof product.soldCount === "number" && product.soldCount >= 0
      ? product.soldCount
      : 0;
  const originalPrice =
    product.originalPriceVnd && product.originalPriceVnd > product.minPriceVnd
      ? product.originalPriceVnd
      : 0;
  const imageUrl = product.imageUrls?.[0] || FALLBACK_PRODUCT_IMAGE;
  const originBadge = product.originBadge?.trim() || null;

  return {
    rating,
    soldCount,
    originalPrice,
    imageUrl,
    originBadge,
  };
}

function formatDealCountdown(
  promoEndAt: string | null | undefined,
  nowMs: number | null,
  locale: string,
): { label: string; urgent: boolean } | null {
  if (!promoEndAt || nowMs === null) return null;
  const endTs = Date.parse(promoEndAt);
  if (Number.isNaN(endTs) || endTs <= nowMs) return null;
  const totalSec = Math.floor((endTs - nowMs) / 1000);
  if (totalSec >= 86400) {
    const days = Math.floor(totalSec / 86400);
    const hours = Math.floor((totalSec % 86400) / 3600);
    const mins = Math.floor((totalSec % 3600) / 60);
    const hh = String(hours).padStart(2, "0");
    const mm = String(mins).padStart(2, "0");
    return {
      label:
        locale === "en" ? `${days}d ${hh}h ${mm}m` : `${days} ngày ${hh}g ${mm}p`,
      urgent: false,
    };
  }
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return {
    label: `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`,
    urgent: totalSec < 3600,
  };
}

function heroTheme(banner: Banner) {
  const text = [banner.title, banner.badge, banner.imageUrl].join(" ");
  if (/nông sản|đặc sản|organic|produce|coffee|farm/i.test(text)) return "mint";
  if (/tai nghe|công nghệ|điện tử|audio|tech|headphone/i.test(text)) return "sky";
  if (/thời trang|fashion|apparel/i.test(text)) return "sand";
  if (/nhà cửa|gia dụng|bamboo|home|living/i.test(text)) return "peach";
  return "sand";
}

export function HomeClientView({
  initialCategories,
  initialProducts,
  initialFlashSaleProducts = [],
  initialFlashStocks = [],
  categoryThumbnails = {},
  categoryProductCounts = {},
  initialTotal,
  initialBanners = [],
  initialBannerLocale,
  initialShops = [],
}: HomeClientViewProps) {
  const { locale, tx } = useI18n();

  const shopMap = useMemo(() => {
    const map = new Map<string, PublicShopInfo>();
    for (const s of initialShops) {
      if (s?.id) map.set(s.id, s);
    }
    return map;
  }, [initialShops]);

  // Banners & Carousel state (re-fetches localized banner copy from DB when locale switches)
  const [banners, setLiveBanners] = useState<Banner[]>(initialBanners);
  const loadedLocale = useRef(initialBannerLocale);
  const [slide, setSlide] = useState(0);
  const currentSlideIndex = slide < banners.length ? slide : 0;
  const heroRef = useRef<HTMLDivElement>(null);
  const [hasFocus, setHasFocus] = useState(false);
  const [paused, setPaused] = useState(false);
  const swipeStart = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (loadedLocale.current === locale && initialBanners.length) return;
    let active = true;
    void getBanners(locale).then((items) => {
      if (!active) return;
      loadedLocale.current = locale;
      setLiveBanners(items);
      setSlide(0);
    });
    return () => { active = false; };
  }, [locale, initialBanners.length]);

  useEffect(() => {
    const expiry = Math.min(...banners.map((item) =>
      item.endsAt ? Date.parse(item.endsAt) : Infinity,
    ));
    if (!Number.isFinite(expiry)) return;
    const timer = setTimeout(() => {
      setLiveBanners((items) => items.filter((item) =>
        !item.endsAt || Date.parse(item.endsAt) > Date.now(),
      ));
    }, Math.min(2147483647, Math.max(0, expiry - Date.now())));
    return () => clearTimeout(timer);
  }, [banners]);

  useEffect(() => {
    if (banners.length <= 1 || hasFocus || paused) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const timer = setInterval(() => {
      if (!motion.matches && !document.hidden && !heroRef.current?.matches(":hover") && !swipeStart.current) {
        setSlide((prev) => (prev + 1) % banners.length);
      }
    }, 5000);
    return () => clearInterval(timer);
  }, [banners.length, hasFocus, paused, currentSlideIndex]);

  const nextSlide = () => setSlide((currentSlideIndex + 1) % banners.length);
  const prevSlide = () => setSlide((currentSlideIndex + banners.length - 1) % banners.length);

  // Featured Categories directly from Database (sorted by active product count, top 8 per spec)
  const displayedCategories = useMemo(() => {
    return [...initialCategories]
      .sort(
        (a, b) =>
          (categoryProductCounts[b.categoryId] ?? 0) -
          (categoryProductCounts[a.categoryId] ?? 0),
      )
      .slice(0, 8);
  }, [initialCategories, categoryProductCounts]);

  // Filter Tabs
  const [activeTab, setActiveTab] = useState<FilterTab>("ALL");
  const tabRequestIdRef = useRef<number>(0);

  // Products and Pagination state
  const [products, setProducts] = useState<ProductSummary[]>(initialProducts);
  const [page, setPage] = useState<number>(1);
  const [, setTotal] = useState<number>(initialTotal);
  const [hasMore, setHasMore] = useState<boolean>(
    initialProducts.length < initialTotal,
  );
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);
  const [isLoadingTab, setIsLoadingTab] = useState<boolean>(false);
  const [failedImageUrls, setFailedImageUrls] = useState<Record<string, boolean>>({});
  const [, startTransition] = useTransition();

  // Real inventory stock map for Flash Sale SKUs
  const [flashStocks, setFlashStocks] =
    useState<PublicSkuStock[]>(initialFlashStocks);

  // Personalized recommendations when signed in and opted in
  const accountId = useSyncExternalStore(
    subscribeAuthChange,
    getAuthSessionSnapshot,
    getAuthSessionServerSnapshot,
  );
  const personalizationEnabled = useSyncExternalStore(
    subscribePersonalizationPreference,
    getPersonalizationSnapshot,
    getPersonalizationServerSnapshot,
  );
  const [feed, setFeed] = useState<{
    accountId: string;
    result: RecommendationResponsePayload | null;
  } | null>(null);
  const personalizedRec = feed?.accountId === accountId ? feed?.result : null;

  useEffect(() => {
    if (!accountId || !personalizationEnabled || useMockData) return;
    const controller = new AbortController();
    void getPersonalizedRecommendations({
      accessToken: getSessionAccessToken(),
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(5000)]),
      locale,
      limit: HOME_PRODUCT_PAGE_SIZE,
    }).then((result) => {
      if (!controller.signal.aborted) setFeed({ accountId, result });
    });
    return () => controller.abort();
  }, [accountId, personalizationEnabled, locale]);

  const showPersonalizedSection = Boolean(
    accountId &&
    personalizationEnabled &&
    !useMockData &&
    personalizedRec?.items &&
    personalizedRec.items.length > 0,
  );
  const canTracePersonalized = isRecommendationTraceActive(personalizedRec);
  const getPersonalizedImpressionRef = useRecommendationImpressions({
    requestId: personalizedRec?.recommendationRequestId,
    traceable: personalizedRec?.traceable,
    expiresAt: personalizedRec?.expiresAt,
    enabled: showPersonalizedSection,
  });

  // Flash Sale countdown timer synced with real promoEndAt from Database
  // Initialized to null so SSR and initial client hydration render deterministically without mismatch
  const [nowMs, setNowMs] = useState<number | null>(null);

  useEffect(() => {
    const boot = setTimeout(() => {
      setNowMs(Date.now());
    }, 0);
    const interval = setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => {
      clearTimeout(boot);
      clearInterval(interval);
    };
  }, []);

  const stockBySkuId = useMemo(() => {
    const map = new Map<string, PublicSkuStock>();
    for (const s of flashStocks) {
      map.set(s.skuId, s);
    }
    return map;
  }, [flashStocks]);

  // Refresh stock if newly loaded products introduce additional discounted SKUs
  useEffect(() => {
    if (useMockData) return;
    const missingSkuIds = products
      .filter(
        (p) =>
          p.originalPriceVnd != null &&
          p.originalPriceVnd > p.minPriceVnd &&
          p.defaultSkuId &&
          !stockBySkuId.has(p.defaultSkuId),
      )
      .map((p) => p.defaultSkuId as string);
    if (missingSkuIds.length === 0) return;

    let active = true;
    void getPublicSkuStocks(Array.from(new Set(missingSkuIds)))
      .then((fresh) => {
        if (active && fresh.length > 0) {
          setFlashStocks((prev) => [...prev, ...fresh]);
        }
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [products, stockBySkuId]);

  // Flash Sale products sourced strictly from real discounted SKUs in Database
  const flashSaleProducts = useMemo(() => {
    const mergedById = new Map<string, ProductSummary>();
    for (const item of initialFlashSaleProducts) {
      mergedById.set(item.productId, item);
    }
    for (const item of products) {
      mergedById.set(item.productId, item);
    }

    const discounted = Array.from(mergedById.values()).filter((p) => {
      if (!p.originalPriceVnd || p.originalPriceVnd <= p.minPriceVnd) return false;
      if (nowMs !== null && p.promoEndAt) {
        const endTs = Date.parse(p.promoEndAt);
        if (!Number.isNaN(endTs) && endTs <= nowMs) return false;
      }
      return true;
    });

    return discounted
      .map((product) => {
        const view = getProductViewFields(product);
        const originalPrice =
          product.originalPriceVnd && product.originalPriceVnd > product.minPriceVnd
            ? product.originalPriceVnd
            : product.minPriceVnd;
        const discountPercent =
          originalPrice > product.minPriceVnd
            ? Math.round(
              ((originalPrice - product.minPriceVnd) / originalPrice) * 100,
            )
            : 0;

        const soldCount = view.soldCount;
        const stockRecord = product.defaultSkuId
          ? stockBySkuId.get(product.defaultSkuId)
          : undefined;
        const available = stockRecord?.hasRecord ? Math.max(0, stockRecord.available) : null;
        const totalPool =
          available !== null ? soldCount + available : soldCount;
        const soldPercent =
          totalPool > 0 ? Math.min(100, Math.round((soldCount / totalPool) * 100)) : 0;

        return {
          ...product,
          view,
          discountPercent,
          flashPrice: product.minPriceVnd,
          originalPrice,
          soldCount,
          available,
          soldPercent,
        };
      })
      .sort((a, b) => b.discountPercent - a.discountPercent);
  }, [initialFlashSaleProducts, products, nowMs, stockBySkuId]);

  // Flash Sale GPU-accelerated carousel state & controls (1 card per click)
  const flashViewportRef = useRef<HTMLDivElement>(null);
  const flashTrackRef = useRef<HTMLDivElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const [flashIndex, setFlashIndex] = useState(0);
  const [flashMetrics, setFlashMetrics] = useState({
    stepPx: 0,
    maxOffset: 0,
    maxIndex: 0,
  });

  const measureFlashTrack = useCallback(() => {
    const viewport = flashViewportRef.current;
    const track = flashTrackRef.current;
    if (!viewport || !track) return;

    const firstCard = track.querySelector<HTMLElement>(".flash-sale-card");
    const secondCard = firstCard?.nextElementSibling as HTMLElement | null;
    if (!firstCard) {
      setFlashMetrics({ stepPx: 0, maxOffset: 0, maxIndex: 0 });
      return;
    }

    const stepPx = secondCard
      ? secondCard.offsetLeft - firstCard.offsetLeft
      : firstCard.offsetWidth + 14;
    const maxOffset = Math.max(0, track.scrollWidth - viewport.clientWidth);
    const maxIndex = stepPx > 0 ? Math.ceil(maxOffset / stepPx) : 0;

    setFlashMetrics((prev) =>
      prev.stepPx === stepPx &&
        prev.maxOffset === maxOffset &&
        prev.maxIndex === maxIndex
        ? prev
        : { stepPx, maxOffset, maxIndex },
    );
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(measureFlashTrack, 0);
    const viewport = flashViewportRef.current;
    const ro =
      typeof ResizeObserver !== "undefined"
        ? new ResizeObserver(() => measureFlashTrack())
        : null;
    if (viewport && ro) ro.observe(viewport);
    window.addEventListener("resize", measureFlashTrack);
    return () => {
      window.clearTimeout(timer);
      ro?.disconnect();
      window.removeEventListener("resize", measureFlashTrack);
    };
  }, [measureFlashTrack, flashSaleProducts.length]);

  const activeFlashIndex = Math.min(flashIndex, flashMetrics.maxIndex);
  const flashTranslateX =
    flashMetrics.stepPx > 0
      ? Math.min(flashMetrics.maxOffset, activeFlashIndex * flashMetrics.stepPx)
      : 0;
  const canScrollPrev = activeFlashIndex > 0;
  const canScrollNext = activeFlashIndex < flashMetrics.maxIndex;

  const scrollFlashSale = (direction: "prev" | "next") => {
    setFlashIndex((prev) => {
      const clamped = Math.min(prev, flashMetrics.maxIndex);
      return direction === "next"
        ? Math.min(flashMetrics.maxIndex, clamped + 1)
        : Math.max(0, clamped - 1);
    });
  };

  const resolveHomeTabQuery = useCallback(
    (tab: FilterTab): CatalogProductQueryParams => {
      if (tab === "BEST_SELLING") return { sort: "BEST_SELLER" };
      if (tab === "TRUSTED_SHOP") return { trustedOnly: true, sort: "POPULAR" };
      if (tab === "NEWEST") return { sort: "NEWEST" };
      return {};
    },
    [],
  );

  const handleSelectTab = async (tab: FilterTab) => {
    setActiveTab(tab);
    if (useMockData) return;

    const reqId = ++tabRequestIdRef.current;
    setIsLoadingTab(true);
    try {
      const data = await searchCatalogProducts({
        page: 1,
        pageSize: HOME_PRODUCT_PAGE_SIZE,
        ...resolveHomeTabQuery(tab),
      });
      if (tabRequestIdRef.current !== reqId) return;
      startTransition(() => {
        setProducts(data.items);
        setPage(1);
        setTotal(data.total);
        setHasMore(data.items.length < data.total && data.items.length > 0);
      });
    } catch {
      if (tabRequestIdRef.current === reqId) {
        setHasMore(false);
      }
    } finally {
      if (tabRequestIdRef.current === reqId) {
        setIsLoadingTab(false);
      }
    }
  };

  // Load more products from real catalog API
  const handleLoadMore = async () => {
    if (isLoadingMore || !hasMore) return;
    setIsLoadingMore(true);

    try {
      const nextPage = page + 1;
      const data = await searchCatalogProducts({
        page: nextPage,
        pageSize: HOME_PRODUCT_PAGE_SIZE,
        ...resolveHomeTabQuery(activeTab),
      });
      startTransition(() => {
        setProducts((prev) => {
          const existingIds = new Set(prev.map((item) => item.productId));
          const newItems = data.items.filter(
            (item) => !existingIds.has(item.productId),
          );
          const updated = [...prev, ...newItems];
          if (updated.length >= data.total || data.items.length === 0) {
            setHasMore(false);
          }
          return updated;
        });
        setPage(nextPage);
        setTotal(data.total);
      });
    } catch {
      setHasMore(false);
    } finally {
      setIsLoadingMore(false);
    }
  };

  // Server filters & sorts in API mode; keep client fallback when useMockData is enabled
  const displayedProducts = useMemo(() => {
    if (!useMockData) {
      return products;
    }
    if (activeTab === "BEST_SELLING") {
      const withSales = products.filter((p) => (p.soldCount ?? 0) > 0);
      const source = withSales.length > 0 ? withSales : products;
      return [...source].sort((a, b) => (b.soldCount ?? 0) - (a.soldCount ?? 0));
    }
    if (activeTab === "TRUSTED_SHOP") {
      return [...products]
        .filter((p) => {
          const shopRating = shopMap.get(p.shopId)?.ratingAvg ?? 0;
          const prodRating = p.ratingAvg ?? 0;
          return shopRating >= 4.5 || prodRating >= 4.5;
        })
        .sort((a, b) => (b.ratingAvg ?? 0) - (a.ratingAvg ?? 0));
    }
    if (activeTab === "NEWEST") {
      return [...products].sort((a, b) => {
        const ta = a.createdAt ? Date.parse(a.createdAt) : 0;
        const tb = b.createdAt ? Date.parse(b.createdAt) : 0;
        return tb - ta;
      });
    }
    return products;
  }, [products, activeTab, shopMap]);

  const renderGridProductCard = (
    product: ProductSummary | RecommendedProductItem,
    key: string,
    recTrace?: {
      recommendationRequestId?: string;
      position?: number;
      cardRef?: (el: HTMLElement | null) => void;
    },
  ) => {
    const liveShop = shopMap.get(product.shopId);
    const fallbackShop = useMockData ? getShopInfo(product.shopId) : null;
    const shopName = liveShop?.name || fallbackShop?.name || "";
    const shopLocation =
      product.shippingFrom ||
      liveShop?.address ||
      fallbackShop?.location ||
      "";
    const view = getProductViewFields(product);
    const reasonText =
      "reason" in product && typeof product.reason === "string"
        ? product.reason
        : null;

    return (
      <div className="craft-product-card" key={key} ref={recTrace?.cardRef}>
        <Link
          className="craft-card-top-link"
          href={`/products/${product.productId}`}
          onClick={() =>
            trackProductBehaviorEvent({
              type: "product.clicked.v1",
              productId: product.productId,
              skuId: product.defaultSkuId,
              recommendationRequestId: recTrace?.recommendationRequestId,
              position: recTrace?.position,
            })
          }
        >
          <div className="craft-img-container">
            {view.originBadge && (
              <span className="craft-img-badge official">
                {view.originBadge}
              </span>
            )}

            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              alt={product.name}
              className="craft-product-image"
              loading="lazy"
              onError={() =>
                setFailedImageUrls((prev) =>
                  view.imageUrl === FALLBACK_PRODUCT_IMAGE || prev[view.imageUrl]
                    ? prev
                    : { ...prev, [view.imageUrl]: true },
                )
              }
              src={
                failedImageUrls[view.imageUrl]
                  ? FALLBACK_PRODUCT_IMAGE
                  : view.imageUrl
              }
            />
          </div>

          <div className="craft-card-info">
            <h3 className="craft-product-name" title={product.name}>
              {product.name}
            </h3>

            {reasonText && (
              <div
                style={{
                  fontSize: 11,
                  color: "#0f766e",
                  marginTop: 2,
                  lineHeight: 1.35,
                }}
              >
                {reasonText}
              </div>
            )}

            {(shopName || shopLocation) && (
              <div className="craft-shop-location">
                <span
                  className="shop-title"
                  title={
                    shopName && shopLocation
                      ? `${shopName} - ${shopLocation}`
                      : shopName || shopLocation
                  }
                >
                  {shopName && shopLocation
                    ? `${shopName} · ${shopLocation}`
                    : shopName || shopLocation}
                </span>
              </div>
            )}

            <div className="craft-price-rating-row">
              <div className="price-group">
                <span className="current-price">
                  {formatVnd(product.minPriceVnd)}
                </span>
                {view.originalPrice > product.minPriceVnd && (
                  <span className="original-price">
                    {formatVnd(view.originalPrice)}
                  </span>
                )}
              </div>

              <div className="rating-sold-group">
                {view.rating !== null && (
                  <>
                    <span className="rating-score">
                      {view.rating.toFixed(1)}/5
                    </span>
                    <span className="rating-dot">·</span>
                  </>
                )}
                <span className="sold-number">
                  {tx("Đã bán", "Sold")}{" "}
                  {view.soldCount >= 1000
                    ? `${(view.soldCount / 1000).toFixed(1)}k`
                    : view.soldCount}
                </span>
              </div>
            </div>
          </div>
        </Link>
      </div>
    );
  };

  return (
    <div className="craft-home-wrapper">

      {/* =================================================================== */}
      {/* 1. HERO BANNER SECTION (FROM /v1/banners)                           */}
      {/* =================================================================== */}
      {banners.length > 0 && (
        <div
          className="craft-hero-wrapper"
          role="region"
          aria-label={tx("Bộ sưu tập nổi bật", "Featured collections")}
          ref={heroRef}
          onFocus={(event) => setHasFocus(event.target.matches(":focus-visible"))}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setHasFocus(false);
          }}
          onTouchStart={({ touches }) => {
            swipeStart.current = touches.length === 1
              ? { x: touches[0].clientX, y: touches[0].clientY } : null;
          }}
          onTouchCancel={() => { swipeStart.current = null; }}
          onTouchEnd={({ changedTouches }) => {
            const start = swipeStart.current;
            swipeStart.current = null;
            if (!start || banners.length < 2) return;
            const dx = changedTouches[0].clientX - start.x;
            const dy = changedTouches[0].clientY - start.y;
            if (Math.abs(dx) > Math.max(48, Math.abs(dy) * 1.5)) {
              if (dx < 0) nextSlide();
              else prevSlide();
            }
          }}
        >
          <div className="craft-hero-slider-track-wrap">
            <div
              className="craft-hero-slider-track"
              style={{ transform: `translateX(-${currentSlideIndex * 100}%)` }}
            >
              {banners.map((banner, idx) => {
                const product = banner.featuredProduct;
                return (
                  <section
                    className="craft-hero-card"
                    data-theme={heroTheme(banner)}
                    key={banner.id}
                    inert={idx !== currentSlideIndex}
                    aria-label={banner.title}
                  >
                    <div className="craft-hero-left">
                      {banner.badge && <div className="craft-hero-badge">{banner.badge}</div>}
                      <h1 className="craft-hero-heading">{banner.title}</h1>
                      {banner.description && (
                        <p className="craft-hero-description">{banner.description}</p>
                      )}
                      <Link className="craft-hero-primary-btn" href={banner.linkUrl || "/products"}>
                        {banner.linkText?.replace(/\s*→\s*$/, "") || tx("Khám phá ngay", "Explore now")}
                        <span aria-hidden="true">→</span>
                      </Link>
                    </div>
                    <div className="craft-hero-media-wrap">
                      <picture>
                        {banner.mobileImageUrl && (
                          <source media="(max-width: 680px)" srcSet={banner.mobileImageUrl} />
                        )}
                        <img
                          alt={banner.imageAlt || banner.title}
                          className="craft-hero-img"
                          src={banner.imageUrl}
                          fetchPriority={idx === 0 ? "high" : "low"}
                        />
                      </picture>
                      {product && (
                        <Link className="craft-hero-floating-card" href={`/products/${product.productId}`}>
                          {product.imageUrls[0] && (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img src={product.imageUrls[0]} width={48} height={48} alt="" />
                          )}
                          <span>
                            <span className="floating-title">{product.name}</span>
                            <strong>{tx("Từ", "From")} {formatVnd(product.minPriceVnd)}</strong>
                          </span>
                        </Link>
                      )}
                    </div>
                  </section>
                );
              })}
            </div>
          </div>

          {banners.length > 1 && (
            <>
              <button
                aria-label={tx("Slide trước", "Previous slide")}
                className="craft-hero-nav-arrow craft-hero-nav-prev"
                onClick={prevSlide}
                type="button"
              >
                ‹
              </button>
              <button
                aria-label={tx("Slide tiếp theo", "Next slide")}
                className="craft-hero-nav-arrow craft-hero-nav-next"
                onClick={nextSlide}
                type="button"
              >
                ›
              </button>
              <div className="craft-hero-dots">
                {banners.map((b, idx) => (
                  <button
                    aria-label={tx(
                      `Chuyển tới slide ${idx + 1}`,
                      `Go to slide ${idx + 1}`,
                    )}
                    className={`craft-hero-dot ${idx === currentSlideIndex ? "active" : ""}`}
                    key={b.id || idx}
                    aria-current={idx === currentSlideIndex ? "true" : undefined}
                    onClick={() => setSlide(idx)}
                    type="button"
                  />
                ))}
                <button
                  type="button"
                  className="craft-hero-pause"
                  aria-label={paused ? tx("Tiếp tục trình chiếu", "Play slides") : tx("Tạm dừng trình chiếu", "Pause slides")}
                  onClick={() => setPaused((value) => !value)}
                >
                  {paused ? "▶" : "Ⅱ"}
                </button>
              </div>
            </>
          )}
        </div>
      )}

      {/* =================================================================== */}
      {/* 2. DANH MỤC NỔI BẬT (FROM /v1/categories)                           */}
      {/* =================================================================== */}
      {displayedCategories.length > 0 && (
        <section
          aria-label={tx("Danh mục nổi bật", "Featured categories")}
          className="craft-categories-section"
        >
          <div className="craft-section-header">
            <h2 className="craft-section-title">
              {tx("Danh mục nổi bật", "Featured categories")}
            </h2>
            <Link className="craft-section-link" href="/products">
              {tx("Xem tất cả danh mục >", "View all categories >")}
            </Link>
          </div>

          <div className="craft-categories-grid">
            {displayedCategories.map((cat) => {
              const label = translateCategoryName(cat.name, locale);
              const thumbUrl =
                cat.imageUrl || categoryThumbnails[cat.categoryId] || null;
              return (
                <Link
                  className="craft-category-card"
                  href={`/products?categoryId=${encodeURIComponent(cat.categoryId)}`}
                  key={cat.categoryId}
                >
                  <div className="craft-cat-icon-circle">
                    {thumbUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        alt={label}
                        className="craft-cat-thumb"
                        loading="lazy"
                        src={thumbUrl}
                      />
                    ) : (
                      <span className="craft-cat-initial">
                        {label.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>
                  <span className="craft-cat-name">{label}</span>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* 3. FLASH SALE (REAL DISCOUNTED SKUS + REAL INVENTORY STOCK)         */}
      {/* =================================================================== */}
      {flashSaleProducts.length > 0 && (
        <section
          aria-label={tx("Flash Sale giảm giá", "Flash Sale Deals")}
          className="craft-flash-sale-section"
        >
          <div className="flash-sale-header">
            <div className="flash-sale-title-group">
              <h2 className="flash-sale-title">Flash Sale</h2>
              <span className="flash-sale-live-pill">
                {tx(
                  `${flashSaleProducts.length} ưu đãi đang diễn ra`,
                  `${flashSaleProducts.length} live deals`,
                )}
              </span>
            </div>
            <Link className="craft-section-link" href="/products?discountedOnly=true">
              {tx("Xem tất cả >", "View all >")}
            </Link>
          </div>

          <div className="flash-sale-carousel-wrap">
            {canScrollPrev && (
              <button
                aria-label={tx(
                  "Lướt Flash Sale sang trái",
                  "Previous Flash Sale",
                )}
                className="flash-nav-btn flash-nav-prev"
                onClick={() => scrollFlashSale("prev")}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="18"
                >
                  <polyline points="15 18 9 12 15 6" />
                </svg>
              </button>
            )}

            <div
              className="flash-sale-viewport"
              onTouchEnd={(e) => {
                const start = touchStartRef.current;
                touchStartRef.current = null;
                if (!start || !e.changedTouches.length) return;
                const dx = e.changedTouches[0].clientX - start.x;
                const dy = e.changedTouches[0].clientY - start.y;
                if (Math.abs(dx) > 36 && Math.abs(dx) > Math.abs(dy)) {
                  scrollFlashSale(dx < 0 ? "next" : "prev");
                }
              }}
              onTouchStart={(e) => {
                if (!e.touches.length) return;
                touchStartRef.current = {
                  x: e.touches[0].clientX,
                  y: e.touches[0].clientY,
                };
              }}
              ref={flashViewportRef}
            >
              <div
                className="flash-sale-track"
                ref={flashTrackRef}
                style={{
                  transform: `translate3d(-${flashTranslateX}px, 0, 0)`,
                }}
              >
                {flashSaleProducts.map((item) => {
                  const cardTimer = formatDealCountdown(
                    item.promoEndAt,
                    nowMs,
                    locale,
                  );
                  return (
                  <div
                    className="flash-sale-card"
                    key={`flash-${item.productId}`}
                  >
                    <Link
                      className="flash-sale-card-link"
                      href={`/products/${item.productId}`}
                      onClick={() =>
                        trackProductBehaviorEvent({
                          type: "product.clicked.v1",
                          productId: item.productId,
                          skuId: item.defaultSkuId,
                        })
                      }
                    >
                      <div className="flash-sale-img-wrap">
                        <span className="flash-discount-badge">
                          -{item.discountPercent}%
                        </span>
                        {cardTimer && (
                          <span
                            className={`flash-card-timer${cardTimer.urgent ? " is-urgent" : ""}`}
                          >
                            <svg
                              aria-hidden="true"
                              fill="none"
                              height="11"
                              stroke="currentColor"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="2.2"
                              viewBox="0 0 24 24"
                              width="11"
                            >
                              <circle cx="12" cy="12" r="10" />
                              <polyline points="12 6 12 12 16 14" />
                            </svg>
                            <span>{cardTimer.label}</span>
                          </span>
                        )}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          alt={item.name}
                          className="flash-sale-img"
                          loading="lazy"
                          onError={() =>
                            setFailedImageUrls((prev) =>
                              item.view.imageUrl === FALLBACK_PRODUCT_IMAGE ||
                              prev[item.view.imageUrl]
                                ? prev
                                : { ...prev, [item.view.imageUrl]: true },
                            )
                          }
                          src={
                            failedImageUrls[item.view.imageUrl]
                              ? FALLBACK_PRODUCT_IMAGE
                              : item.view.imageUrl
                          }
                        />
                      </div>

                      <div className="flash-sale-info">
                        <div className="flash-sale-price-group">
                          <span className="flash-current-price">
                            {formatVnd(item.flashPrice)}
                          </span>
                          <span className="flash-original-price">
                            {formatVnd(item.originalPrice)}
                          </span>
                        </div>

                        <h3 className="flash-product-name" title={item.name}>
                          {item.name}
                        </h3>

                        <div className="flash-progress-wrap">
                          <div
                            className="flash-progress-bar"
                            style={{ width: `${item.soldPercent}%` }}
                          />
                          <span className="flash-progress-text">
                            {item.available !== null && item.available <= 0
                              ? tx("Hết hàng", "Sold out")
                              : tx(
                                `Đã bán ${item.soldCount}`,
                                `Sold ${item.soldCount}`,
                              )}
                          </span>
                        </div>
                      </div>
                    </Link>
                  </div>
                  );
                })}
              </div>
            </div>

            {canScrollNext && (
              <button
                aria-label={tx("Lướt Flash Sale sang phải", "Next Flash Sale")}
                className="flash-nav-btn flash-nav-next"
                onClick={() => scrollFlashSale("next")}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="18"
                >
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </button>
            )}
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* 3B. GỢI Ý DÀNH RIÊNG CHO BẠN (PERSONALIZED RECOMMENDATIONS)         */}
      {/* =================================================================== */}
      {showPersonalizedSection && personalizedRec && (
        <section
          aria-label={tx("Gợi ý hôm nay", "Today's picks")}
          className="craft-recommend-section"
        >
          <div className="craft-recommend-header">
            <div className="recommend-title-wrap">
              <h2 className="craft-section-title">
                {tx("Gợi ý hôm nay", "Today's picks")}
              </h2>
              <p className="craft-section-subtitle">
                {personalizedRec.algorithmVersion?.startsWith("hybrid-")
                  ? tx("Dựa trên hoạt động mua sắm của bạn", "Based on your shopping activity")
                  : tx("Khám phá sản phẩm từ nhiều danh mục", "Explore products across categories")}
              </p>
            </div>
          </div>

          <div className="craft-products-grid">
            {personalizedRec.items.map((item) =>
              renderGridProductCard(
                item,
                `rec-${item.productId}`,
                canTracePersonalized && typeof item.position === "number"
                  ? {
                      recommendationRequestId:
                        personalizedRec.recommendationRequestId,
                      position: item.position,
                      cardRef: getPersonalizedImpressionRef(
                        item.productId,
                        item.position,
                      ),
                    }
                  : undefined,
              ),
            )}
          </div>
        </section>
      )}

      {/* =================================================================== */}
      {/* 4. SẢN PHẨM GỢI Ý HÔM NAY (REAL PRODUCTS + REAL FILTER/SORT)        */}
      {/* =================================================================== */}
      <section
        aria-label={tx("Khám phá sản phẩm", "Explore products")}
        className="craft-recommend-section"
      >
        <div className="craft-recommend-header">
          <div className="recommend-title-wrap">
            <h2 className="craft-section-title">
              {tx("Khám phá sản phẩm", "Explore products")}
            </h2>
            <p className="craft-section-subtitle">
              {tx(
                "Danh sách sản phẩm cập nhật trực tiếp từ các gian hàng trên sàn",
                "Products updated directly from active marketplace shops",
              )}
            </p>
          </div>

          <div className="recommend-filter-tabs">
            <button
              className={`recommend-chip ${activeTab === "ALL" ? "active" : ""}`}
              onClick={() => void handleSelectTab("ALL")}
              type="button"
            >
              {tx("Tất cả", "All")}
            </button>
            <button
              className={`recommend-chip ${activeTab === "BEST_SELLING" ? "active" : ""}`}
              onClick={() => void handleSelectTab("BEST_SELLING")}
              type="button"
            >
              {tx("Bán chạy", "Best sellers")}
            </button>
            <button
              className={`recommend-chip ${activeTab === "TRUSTED_SHOP" ? "active" : ""}`}
              onClick={() => void handleSelectTab("TRUSTED_SHOP")}
              type="button"
            >
              {tx("Đánh giá từ 4,5 sao", "Rated 4.5 or higher")}
            </button>
            <button
              className={`recommend-chip ${activeTab === "NEWEST" ? "active" : ""}`}
              onClick={() => void handleSelectTab("NEWEST")}
              type="button"
            >
              {tx("Mới nhất", "Newest")}
            </button>
          </div>
        </div>

        {isLoadingTab ? (
          <div
            style={{
              padding: "40px 16px",
              textAlign: "center",
              color: "#71717a",
              fontSize: 14,
            }}
          >
            {tx("Đang tải sản phẩm...", "Loading products...")}
          </div>
        ) : displayedProducts.length === 0 ? (
          <div
            style={{
              padding: "40px 16px",
              textAlign: "center",
              color: "#71717a",
              fontSize: 14,
            }}
          >
            {tx(
              "Chưa có sản phẩm phù hợp. Xem tất cả sản phẩm để khám phá thêm.",
              "No matching products found.",
            )}
          </div>
        ) : (
          <div className="craft-products-grid">
            {displayedProducts.map((product) =>
              renderGridProductCard(product, `today-${product.productId}`),
            )}
          </div>
        )}

        {/* Load More Button */}
        {hasMore && (
          <div className="craft-load-more-center">
            <button
              className="craft-load-more-btn"
              disabled={isLoadingMore}
              onClick={handleLoadMore}
              type="button"
            >
              {isLoadingMore
                ? tx("Đang tải...", "Loading...")
                : tx("Xem thêm", "Load more")}
            </button>
          </div>
        )}
      </section>
    </div>
  );
}
