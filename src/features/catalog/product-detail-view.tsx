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

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  getProduct,
  getProductReviewEligibility,
  getProductReviews,
  getProductReviewSummary,
  getPublicKnowledgeDoc,
  getPublicSkuStocks,
  submitProductReview,
} from "@/features/catalog/data";
import {
  isRecommendationTraceActive,
  rememberSuggestionView,
  requestRecommendations,
  trackProductBehaviorEvent,
} from "@/features/catalog/recommendation-client";
import { useRecommendationImpressions } from "@/features/catalog/use-recommendation-impressions";
import {
  type Product,
  type ProductReviewAiSummary,
  type ProductReviewItem,
  type ProductReviewSummary,
  type ProductSummary,
  type PublicPolicyDocument,
  type PublicSkuStock,
  type RecommendedProductItem,
  type ReviewEligibility,
} from "@/features/catalog/types";
import { addToCart, pickDefaultSku } from "@/features/order/cart-client";
import { CartAddedToast, useCartToast } from "@/features/order/cart-toast";
import { toast as globalToast, type ToastOptions } from "@/lib/toast";
import {
  claimVoucher,
  formatVoucherHeadline,
  formatVoucherSubtitle,
  listShopPublicVouchers,
  type VoucherRecord,
} from "@/features/promotion/voucher-client";
import {
  fetchFollowedShopIds,
  fetchShopBySlugOrId,
  fetchShopProducts,
  followShop,
  unfollowShop,
  type PublicShopRecord,
} from "@/features/shop/shop-storefront-client";
import { buildShopChatHref } from "@/features/messaging/messaging-client";
import {
  getSessionAccessToken,
  getStoredSession,
  hasAuthSession as hasStoredAuthSession,
} from "@/features/user/auth-client";
import { isAdminSession } from "@/features/user/role-policy";
import { useIsAdminSession } from "@/features/user/use-role-policy";
import {
  addFavorite,
  checkFavorite,
  removeFavorite,
} from "@/features/user/favorites-client";
import { ProductDescription } from "./product-description";
import { TAB_ROUTE_MAP } from "@/features/account/account-dashboard-helpers";
import { formatVnd } from "@/lib/format";
import { translateCategoryName, useI18n, type SupportedLocale } from "@/lib/i18n/client";

interface ProductDetailViewProps {
  productId?: string;
}

const FALLBACK_PLACEHOLDER = "/images/hero-collection-clean.jpg";

function formatCompactNumber(value: number): string {
  if (value >= 1000) {
    return `${(value / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(value);
}

function policySummary(doc: PublicPolicyDocument): string {
  const paragraph = doc.content
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line && !line.startsWith("#"));
  if (!paragraph) return "";

  const sentences = new Intl.Segmenter(doc.locale, { granularity: "sentence" });
  return Array.from(sentences.segment(paragraph), (part) => part.segment)
    .slice(0, 2)
    .join("")
    .trim();
}

function formatDateVi(isoString: string, locale: SupportedLocale = "vi"): string {
  const ts = Date.parse(isoString);
  if (Number.isNaN(ts)) return "";
  return new Date(ts).toLocaleDateString(locale === "en" ? "en-US" : "vi-VN");
}

function formatJoinedAge(isoString: string | undefined, locale: SupportedLocale = "vi"): string {
  if (!isoString) return locale === "en" ? "Official Partner" : "Đối tác chính thức";
  const ts = Date.parse(isoString);
  if (Number.isNaN(ts)) return locale === "en" ? "Official Partner" : "Đối tác chính thức";
  const formatted = new Date(ts).toLocaleDateString(locale === "en" ? "en-US" : "vi-VN", {
    month: "2-digit",
    year: "numeric",
  });
  return locale === "en" ? `Since ${formatted}` : `Từ ${formatted}`;
}

function renderStars(avg: number): string {
  const filled = Math.max(0, Math.min(5, Math.round(avg)));
  return "★".repeat(filled) + "☆".repeat(5 - filled);
}

export function ProductDetailView({
  productId = "",
}: ProductDetailViewProps) {
  const router = useRouter();
  const { locale, tx } = useI18n();
  const isAdmin = useIsAdminSession();

  // Domain state loaded from real backend APIs
  const [loading, setLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState(false);
  const [product, setProduct] = useState<Product | null>(null);
  const [shop, setShop] = useState<PublicShopRecord | null>(null);
  const [sameShopProducts, setSameShopProducts] = useState<ProductSummary[]>([]);
  const [sameShopTotal, setSameShopTotal] = useState(0);
  const [similarProducts, setSimilarProducts] = useState<RecommendedProductItem[]>([]);
  const [similarRecMeta, setSimilarRecMeta] = useState<{
    recommendationRequestId?: string;
    traceable?: boolean;
    expiresAt?: string;
  } | null>(null);
  const canTraceSimilar = isRecommendationTraceActive(similarRecMeta);
  const getSimilarImpressionRef = useRecommendationImpressions({
    requestId: similarRecMeta?.recommendationRequestId,
    traceable: similarRecMeta?.traceable,
    expiresAt: similarRecMeta?.expiresAt,
    enabled: similarProducts.length > 0 && canTraceSimilar,
  });
  const [accessoryFeed, setAccessoryFeed] = useState<{
    skuId: string;
    items: RecommendedProductItem[];
  } | null>(null);
  const galleryRef = useRef<HTMLDivElement>(null);
  const [shopVouchers, setShopVouchers] = useState<VoucherRecord[]>([]);
  const [claimingVoucherId, setClaimingVoucherId] = useState<string | null>(null);
  const [isFollowingShop, setIsFollowingShop] = useState(false);
  const [followerCount, setFollowerCount] = useState(0);
  const [togglingFollow, setTogglingFollow] = useState(false);
  const [policyDocs, setPolicyDocs] = useState<{
    shipping: PublicPolicyDocument | null;
    returns: PublicPolicyDocument | null;
  }>({ shipping: null, returns: null });
  const [stockBySkuId, setStockBySkuId] = useState<Record<string, PublicSkuStock>>(
    {},
  );
  const [reviews, setReviews] = useState<ProductReviewItem[]>([]);
  const [reviewSummary, setReviewSummary] = useState<ProductReviewSummary | null>(
    null,
  );
  const [aiReviewSummary, setAiReviewSummary] =
    useState<ProductReviewAiSummary | null>(null);
  const [loadingAiSummary, setLoadingAiSummary] = useState(false);

  // Gallery & variant selection state
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [selectedSkuId, setSelectedSkuId] = useState<string>("");
  const [quantity, setQuantity] = useState(1);

  // Favorites
  const [isSaved, setIsSaved] = useState(false);
  const [saveCount, setSaveCount] = useState(0);
  const [isTogglingFavorite, setIsTogglingFavorite] = useState(false);

  // Review filter & composer
  const [reviewFilter, setReviewFilter] = useState<string>("all");
  const [showReviewForm, setShowReviewForm] = useState(false);
  const [hasAuthSession, setHasAuthSession] = useState(false);
  const [reviewEligibility, setReviewEligibility] =
    useState<ReviewEligibility | null>(null);
  const [draftVariant, setDraftVariant] = useState("");
  const [draftRating, setDraftRating] = useState(5);
  const [draftComment, setDraftComment] = useState("");
  const [isSubmittingReview, setIsSubmittingReview] = useState(false);

  // Toast & action busy
  const { cartToast, showCartToast } = useCartToast();
  const [isAdding, setIsAdding] = useState(false);

  const triggerToast = useCallback((msg: string, options?: ToastOptions) => {
    globalToast.show(msg, options);
  }, []);

  const loadAllProductData = useCallback(async (id: string, signal: AbortSignal) => {
    setLoading(true);
    setNotFoundError(false);
    setShowReviewForm(false);
    setReviewEligibility(null);
    setShop(null);
    setSameShopProducts([]);
    setSameShopTotal(0);
    setSimilarProducts([]);
    setShopVouchers([]);
    setStockBySkuId({});
    setReviews([]);
    setReviewSummary(null);
    setIsFollowingShop(false);
    setFollowerCount(0);
    try {
      const prod = await getProduct(id);
      if (signal.aborted) return;
      if (!prod) {
        setNotFoundError(true);
        setLoading(false);
        return;
      }

      setProduct(prod);
      setActiveImageIndex(0);
      setFailedImages({});
      setSaveCount(prod.favoriteCount ?? 0);

      const firstAvailableSku = pickDefaultSku(prod.skus);
      setSelectedSkuId(firstAvailableSku?.skuId ?? "");
      setQuantity(1);

      const skuIds = prod.skus.map((s) => s.skuId);
      const session = getStoredSession();
      const accessToken = getSessionAccessToken(session);
      const loggedIn = hasStoredAuthSession(session);
      setHasAuthSession(loggedIn);

      const [
        shopRes,
        shopProdsRes,
        stockRes,
        reviewRes,
        favRes,
        eligRes,
        vouchersRes,
        followedRes,
        similarRes,
        shipPolicyRes,
        returnPolicyRes,
      ] = await Promise.allSettled([
        fetchShopBySlugOrId(prod.shopId),
        fetchShopProducts(prod.shopId, 1, 10),
        getPublicSkuStocks(skuIds),
        getProductReviews(prod.productId, { page: 1, pageSize: 20 }),
        loggedIn && !isAdminSession(session)
          ? checkFavorite(prod.productId)
          : Promise.resolve(false),
        loggedIn && !isAdminSession(session)
          ? getProductReviewEligibility(prod.productId)
          : Promise.resolve<ReviewEligibility>({
            canReview: false,
            purchasedVariants: [],
            reason: "UNAUTHENTICATED",
          }),
        listShopPublicVouchers(prod.shopId, 1, 6, accessToken),
        loggedIn ? fetchFollowedShopIds(accessToken) : Promise.resolve([]),
        requestRecommendations({
          context: "similar",
          productId: prod.productId,
          checkStock: true,
          signal: AbortSignal.any([signal, AbortSignal.timeout(4000)]),
          limit: 10,
          locale,
          accessToken,
        }),
        getPublicKnowledgeDoc("shipping-delivery-policy", locale),
        getPublicKnowledgeDoc("return-refund-policy", locale),
      ]);

      if (signal.aborted) return;
      if (shopRes.status === "fulfilled" && shopRes.value) {
        setShop(shopRes.value);
        setFollowerCount(shopRes.value.followerCount ?? 0);
      }

      const visibleSimilar = similarRes.status === "fulfilled" && similarRes.value
        ? similarRes.value.items
            .filter((item) => item.productId !== prod.productId)
            .slice(0, 5)
        : [];
      setSimilarProducts(visibleSimilar);

      if (shopProdsRes.status === "fulfilled") {
        const excludedIds = new Set(visibleSimilar.map((item) => item.productId));
        excludedIds.add(prod.productId);
        setSameShopTotal(shopProdsRes.value.total || 0);
        setSameShopProducts(
          (shopProdsRes.value.items ?? [])
            .filter((item) => !excludedIds.has(item.productId))
            .slice(0, 4),
        );
      }

      if (stockRes.status === "fulfilled") {
        const map: Record<string, PublicSkuStock> = {};
        for (const row of stockRes.value) {
          map[row.skuId] = row;
        }
        setStockBySkuId(map);
      }

      if (reviewRes.status === "fulfilled") {
        setReviews(reviewRes.value.items ?? []);
        setReviewSummary(reviewRes.value.summary ?? null);
      }

      if (favRes.status === "fulfilled") {
        setIsSaved(Boolean(favRes.value));
      }

      if (eligRes.status === "fulfilled") {
        setReviewEligibility(eligRes.value);
        setDraftVariant(
          eligRes.value.purchasedVariants[0] ||
          firstAvailableSku?.variantName ||
          "",
        );
      }

      if (vouchersRes.status === "fulfilled") {
        setShopVouchers(vouchersRes.value.items ?? []);
      }

      if (followedRes.status === "fulfilled") {
        setIsFollowingShop(
          followedRes.value.some(
            (sid) => sid.toLowerCase() === prod.shopId.toLowerCase(),
          ),
        );
      }

      if (similarRes.status === "fulfilled" && similarRes.value) {
        setSimilarRecMeta({
          recommendationRequestId: similarRes.value.recommendationRequestId,
          traceable: similarRes.value.traceable,
          expiresAt: similarRes.value.expiresAt,
        });
      } else {
        setSimilarRecMeta(null);
      }

      setPolicyDocs({
        shipping: shipPolicyRes.status === "fulfilled" ? shipPolicyRes.value : null,
        returns: returnPolicyRes.status === "fulfilled" ? returnPolicyRes.value : null,
      });
    } catch {
      if (!signal.aborted) setNotFoundError(true);
    } finally {
      if (!signal.aborted) setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    const controller = new AbortController();
    const run = async () => {
      await Promise.resolve();
      if (!controller.signal.aborted) await loadAllProductData(productId, controller.signal);
    };
    void run();
    return () => controller.abort();
  }, [loadAllProductData, productId]);

  useEffect(() => {
    const pid = product?.productId;
    let active = true;
    const run = async () => {
      await Promise.resolve();
      if (!active) return;
      const totalReviewsCount = Math.max(
        reviews.length,
        reviewSummary?.totalCount ?? 0,
      );
      if (!pid || totalReviewsCount < 5) {
        setAiReviewSummary(null);
        return;
      }
      setLoadingAiSummary(true);
      try {
        const summaryData = await getProductReviewSummary(pid, locale);
        if (active) setAiReviewSummary(summaryData);
      } finally {
        if (active) setLoadingAiSummary(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [product?.productId, reviews.length, reviewSummary?.totalCount, locale]);

  useEffect(() => {
    const handleAuthChange = () => {
      const session = getStoredSession();
      const loggedIn = hasStoredAuthSession(session);
      setHasAuthSession(loggedIn);
      if (loggedIn && productId) {
        getProductReviewEligibility(productId)
          .then((elig) => {
            setReviewEligibility(elig);
            if (elig.purchasedVariants.length > 0) {
              setDraftVariant(elig.purchasedVariants[0]);
            }
          })
          .catch(() => {
            setReviewEligibility({
              canReview: false,
              purchasedVariants: [],
              reason: "NOT_PURCHASED",
            });
          });
      } else {
        setReviewEligibility({
          canReview: false,
          purchasedVariants: [],
          reason: "UNAUTHENTICATED",
        });
        setShowReviewForm(false);
      }
    };

    window.addEventListener("auth-changed", handleAuthChange);
    return () => {
      window.removeEventListener("auth-changed", handleAuthChange);
    };
  }, [productId]);

  const activeSku = useMemo(() => {
    if (!product?.skus?.length) return null;
    return (
      product.skus.find((s) => s.skuId === selectedSkuId) ?? product.skus[0]
    );
  }, [product, selectedSkuId]);

  const galleryImages = useMemo(() => {
    const baseUrls =
      product?.imageUrls && product.imageUrls.length > 0
        ? product.imageUrls
        : [FALLBACK_PLACEHOLDER];
    const skuImg = activeSku?.imageUrl?.trim();
    const urls =
      skuImg && !baseUrls.includes(skuImg) ? [skuImg, ...baseUrls] : baseUrls;
    return urls.map((url, idx) => ({
      id: idx,
      url,
      alt: `${product?.name ?? "Sản phẩm"} - ảnh ${idx + 1}`,
    }));
  }, [product, activeSku?.imageUrl]);

  const safeActiveImageIndex =
    activeImageIndex < galleryImages.length ? activeImageIndex : 0;

  useEffect(() => {
    const target = galleryRef.current;
    if (!target || loading || product?.productId !== productId ||
        typeof IntersectionObserver === "undefined") return;
    let timer: number | undefined;
    let disposed = false;
    const reset = () => {
      window.clearTimeout(timer);
      timer = undefined;
    };
    const observer = new IntersectionObserver((entries) => {
      if (disposed || document.visibilityState !== "visible") return;
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.5) {
          reset();
        } else if (timer === undefined) {
          timer = window.setTimeout(() => {
            if (disposed || document.visibilityState !== "visible") return;
            trackProductBehaviorEvent({
              type: "product.viewed.v1", productId, skuId: pickDefaultSku(product.skus)?.skuId,
            });
            disposed = true;
            observer.disconnect();
          }, 1000);
        }
      }
    }, { threshold: 0.5 });
    const refresh = () => {
      reset();
      observer.disconnect();
      if (!disposed && document.visibilityState === "visible") observer.observe(target);
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return () => {
      disposed = true;
      reset();
      observer.disconnect();
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [loading, product, productId]);

  const currentSkuId = activeSku?.skuId;
  useEffect(() => {
    if (!product || product.productId !== productId) return;
    rememberSuggestionView(
      product,
      similarProducts,
      accessoryFeed?.skuId === currentSkuId ? accessoryFeed?.items ?? [] : [],
    );
  }, [product, productId, similarProducts, accessoryFeed, currentSkuId]);

  useEffect(() => {
    if (loading || !currentSkuId || product?.productId !== productId) return;
    const controller = new AbortController();
    void requestRecommendations({
      context: "complementary",
      productId,
      skuId: currentSkuId,
      checkStock: true,
      locale,
      limit: 5,
      signal: AbortSignal.any([controller.signal, AbortSignal.timeout(3000)]),
    }).then((result) => {
      if (!controller.signal.aborted) {
        setAccessoryFeed({ skuId: currentSkuId, items: result?.items ?? [] });
      }
    });
    return () => controller.abort();
  }, [currentSkuId, loading, locale, product?.productId, productId]);

  const accessories = accessoryFeed?.skuId === currentSkuId ? accessoryFeed?.items ?? [] : [];
  const related = similarProducts.filter(
    (item) => !accessories.some((accessory) => accessory.productId === item.productId),
  );
  const otherShopProducts = sameShopProducts.filter(
    (item) => !accessories.some((accessory) => accessory.productId === item.productId),
  );
  const activeStockInfo = activeSku ? stockBySkuId[activeSku.skuId] : undefined;
  const stockRemaining = activeStockInfo ? activeStockInfo.available : 0;
  const isOutOfStock =
    !activeSku || activeSku.status !== "ACTIVE" || stockRemaining <= 0;

  const unitPrice = activeSku?.unitPriceVnd ?? product?.minPriceVnd ?? 0;
  const originalPrice =
    activeSku?.originalPriceVnd && activeSku.originalPriceVnd > unitPrice
      ? activeSku.originalPriceVnd
      : null;
  const discountPercent =
    originalPrice && originalPrice > unitPrice
      ? `-${Math.round(((originalPrice - unitPrice) / originalPrice) * 100)}%`
      : null;

  const displayRatingCount =
    reviewSummary?.totalCount !== undefined
      ? reviewSummary.totalCount
      : reviews.length;

  const displayRatingAvg =
    reviewSummary?.ratingAvg !== undefined
      ? reviewSummary.ratingAvg
      : reviews.length > 0
        ? Number(
          (
            reviews.reduce((acc, r) => acc + r.rating, 0) / reviews.length
          ).toFixed(1),
        )
        : (product?.ratingAvg ?? 0);

  const filteredReviews = useMemo(() => {
    return reviews.filter((r) => {
      if (reviewFilter === "all") return true;
      if (reviewFilter === "5star") return r.rating === 5;
      if (reviewFilter === "4star") return r.rating === 4;
      if (reviewFilter === "lowstar") return r.rating <= 3;
      if (reviewFilter === "media") return r.images && r.images.length > 0;
      return true;
    });
  }, [reviews, reviewFilter]);

  const resolveImgSrc = (url: string): string => {
    if (!url || failedImages[url]) return FALLBACK_PLACEHOLDER;
    return url;
  };

  const markImgFailed = (url: string) => {
    if (!url || url === FALLBACK_PLACEHOLDER) return;
    setFailedImages((prev) => ({ ...prev, [url]: true }));
  };

  const handleToggleFavorite = async () => {
    if (!product) return;
    const session = getStoredSession();
    if (!hasStoredAuthSession(session)) {
      triggerToast(
        tx(
          "Vui lòng đăng nhập để lưu sản phẩm yêu thích",
          "Please sign in to save favorite products",
        ),
      );
      return;
    }
    if (isTogglingFavorite) return;
    setIsTogglingFavorite(true);
    try {
      if (isSaved) {
        await removeFavorite(product.productId);
        setIsSaved(false);
        setSaveCount((c) => Math.max(0, c - 1));
        triggerToast(
          tx(
            "Đã bỏ sản phẩm khỏi danh sách yêu thích",
            "Removed from your favorites",
          ),
        );
      } else {
        await addFavorite({
          productId: product.productId,
          slug: product.productId,
          productName: product.name,
          imageUrl: galleryImages[0]?.url ?? FALLBACK_PLACEHOLDER,
          priceVnd: unitPrice,
          originalPriceVnd: originalPrice ?? unitPrice,
          inStock: !isOutOfStock,
        });
        setIsSaved(true);
        setSaveCount((c) => c + 1);
        triggerToast(
          tx(
            "Đã lưu sản phẩm vào danh sách yêu thích",
            "Saved to your favorites",
          ),
          {
            description: product.name,
            action: {
              label: tx("Xem yêu thích", "View favorites"),
              href: TAB_ROUTE_MAP.favorites,
            },
          },
        );
      }
    } catch {
      triggerToast(
        tx(
          "Không thể cập nhật danh sách yêu thích",
          "Unable to update favorites",
        ),
      );
    } finally {
      setIsTogglingFavorite(false);
    }
  };

  const handleToggleFollowShop = async () => {
    if (!product) return;
    const targetShopId = shop?.id ?? product.shopId;
    const session = getStoredSession();
    if (!hasStoredAuthSession(session)) {
      triggerToast(
        tx("Vui lòng đăng nhập để theo dõi cửa hàng", "Please sign in to follow shops"),
      );
      return;
    }
    if (togglingFollow) return;
    setTogglingFollow(true);
    try {
      const accessToken = getSessionAccessToken(session);
      const res = isFollowingShop
        ? await unfollowShop(targetShopId, accessToken)
        : await followShop(targetShopId, accessToken);
      setIsFollowingShop(res.following);
      setFollowerCount(res.followerCount);
      triggerToast(
        res.following
          ? tx("Đã theo dõi cửa hàng", "Following shop")
          : tx("Đã bỏ theo dõi cửa hàng", "Unfollowed shop"),
      );
    } catch {
      triggerToast(
        tx("Không thể cập nhật trạng thái theo dõi", "Unable to update follow status"),
      );
    } finally {
      setTogglingFollow(false);
    }
  };

  const handleClaimShopVoucher = async (voucher: VoucherRecord) => {
    const session = getStoredSession();
    if (!hasStoredAuthSession(session)) {
      triggerToast(
        tx("Vui lòng đăng nhập để lưu mã giảm giá", "Please sign in to claim vouchers"),
      );
      return;
    }
    if (claimingVoucherId || voucher.claimedByMe) return;
    setClaimingVoucherId(voucher.id);
    try {
      const updated = await claimVoucher(voucher.id, getSessionAccessToken(session));
      setShopVouchers((prev) =>
        prev.map((v) =>
          v.id === voucher.id ? { ...v, ...updated, claimedByMe: true } : v,
        ),
      );
      triggerToast(
        tx(`Đã lưu mã ${voucher.code} vào Kho Voucher`, `Saved ${voucher.code} to your wallet`),
      );
    } catch (err) {
      triggerToast(
        err instanceof Error
          ? err.message
          : tx("Không thể lưu mã giảm giá này", "Unable to claim voucher"),
      );
    } finally {
      setClaimingVoucherId(null);
    }
  };

  const handleAddToCart = async (redirectCheckout = false) => {
    if (!product || !activeSku) {
      triggerToast(
        tx("Vui lòng chọn phân loại sản phẩm!", "Please select a product variant!"),
      );
      return;
    }
    if (isOutOfStock) {
      triggerToast(
        tx(
          "Phân loại này hiện đang tạm hết hàng!",
          "This variant is currently out of stock!",
        ),
      );
      return;
    }

    setIsAdding(true);
    try {
      trackProductBehaviorEvent({
        type: "cart.add-clicked.v1",
        productId: product.productId,
        skuId: activeSku.skuId,
      });
      await addToCart(activeSku.skuId, quantity, {
        productId: product.productId,
        productName: product.name,
        variantName: activeSku.variantName,
        unitPriceVnd: unitPrice,
        imageUrl: galleryImages[0]?.url ?? FALLBACK_PLACEHOLDER,
        shopId: shop?.id ?? product.shopId,
        shopName: shop?.name ?? "",
        shopSlug: shop?.slug ?? product.shopId,
        shopLogoUrl: shop?.logoUrl ?? null,
      });

      if (redirectCheckout) {
        router.push("/checkout");
      } else {
        showCartToast({
          skuId: activeSku.skuId,
          productName: product.name,
          variantName: activeSku.variantName,
          quantity,
        });
      }
    } catch (err) {
      triggerToast(
        err instanceof Error
          ? err.message
          : tx(
            "Không thể thêm sản phẩm vào giỏ hàng.",
            "Could not add product to cart.",
          ),
      );
    } finally {
      setIsAdding(false);
    }
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    const session = getStoredSession();
    if (!session || !hasStoredAuthSession(session)) {
      triggerToast(
        tx(
          "Vui lòng đăng nhập để viết đánh giá sản phẩm",
          "Please sign in to write a review",
        ),
      );
      return;
    }
    if (!reviewEligibility?.canReview) {
      triggerToast(
        tx(
          "Bạn chỉ có thể đánh giá sau khi đã mua và đơn hàng được xác nhận/giao.",
          "You can only write a review after purchasing and confirming/receiving this item.",
        ),
      );
      setShowReviewForm(false);
      return;
    }
    if (!draftComment.trim()) {
      triggerToast(
        tx("Vui lòng nhập nội dung nhận xét", "Please enter your review comment"),
      );
      return;
    }

    setIsSubmittingReview(true);
    try {
      await submitProductReview(product.productId, {
        rating: draftRating,
        comment: draftComment.trim(),
        variantName:
          draftVariant ||
          reviewEligibility.purchasedVariants[0] ||
          activeSku?.variantName ||
          tx("Tiêu chuẩn", "Standard"),
        reviewerName: session.user?.fullName || undefined,
      });
      setDraftComment("");
      setShowReviewForm(false);
      triggerToast(
        tx(
          "Cảm ơn bạn! Đánh giá đã được lưu vào hệ thống.",
          "Thank you! Your review has been published.",
        ),
      );

      const [revRes, prodRes] = await Promise.allSettled([
        getProductReviews(product.productId, { page: 1, pageSize: 20 }),
        getProduct(product.productId),
      ]);
      if (revRes.status === "fulfilled") {
        setReviews(revRes.value.items ?? []);
        setReviewSummary(revRes.value.summary ?? null);
      }
      if (prodRes.status === "fulfilled" && prodRes.value) {
        setProduct(prodRes.value);
      }
    } catch (err) {
      const status = (err as { status?: number })?.status;
      if (status === 403) {
        triggerToast(
          tx(
            "Bạn chỉ có thể đánh giá sau khi đã mua sản phẩm này.",
            "Only verified buyers of this product can submit a review.",
          ),
        );
      } else if (status === 401) {
        triggerToast(
          tx(
            "Phiên đăng nhập đã hết hạn, vui lòng đăng nhập lại.",
            "Your session has expired, please sign in again.",
          ),
        );
      } else {
        triggerToast(
          tx(
            "Không thể gửi đánh giá lúc này, vui lòng thử lại.",
            "Could not submit your review right now, please try again.",
          ),
        );
      }
    } finally {
      setIsSubmittingReview(false);
    }
  };

  if (loading) {
    return (
      <div className="craft-pdp-wrapper">
        <div
          className="craft-pdp-card"
          style={{
            padding: "48px 24px",
            textAlign: "center",
            color: "#64748b",
            fontSize: 14,
          }}
        >
          {tx("Đang tải chi tiết sản phẩm...", "Loading product details...")}
        </div>
      </div>
    );
  }

  if (notFoundError || !product) {
    return (
      <div className="craft-pdp-wrapper">
        <div
          className="craft-pdp-card"
          style={{
            padding: "48px 24px",
            textAlign: "center",
            maxWidth: 540,
            margin: "24px auto",
          }}
        >
          <h1 style={{ fontSize: 19, fontWeight: 700, marginBottom: 8 }}>
            {tx("Không tìm thấy sản phẩm", "Product not found")}
          </h1>
          <p style={{ fontSize: 13.5, color: "#64748b", marginBottom: 20 }}>
            {tx(
              "Sản phẩm không tồn tại, đã ngừng kinh doanh hoặc gian hàng đang tạm khóa.",
              "This product does not exist, has been discontinued, or the shop is currently unavailable.",
            )}
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: 10 }}>
            <Link
              className="craft-shop-btn craft-shop-btn-primary"
              href="/"
            >
              {tx("Về trang chủ", "Back to home")}
            </Link>
            <Link
              className="craft-shop-btn craft-shop-btn-secondary"
              href="/shops"
            >
              {tx("Khám phá gian hàng", "Explore shops")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const specs = product.specifications ?? [];
  const sections = product.detailSections;
  const warranty = sections?.warranty;
  const warrantyLabel = warranty && (
    warranty.provider === "SHOP"
      ? tx(`Bảo hành tại shop ${warranty.months} tháng`, `Shop warranty: ${warranty.months} months`)
      : tx(`Bảo hành nhà sản xuất ${warranty.months} tháng`, `Manufacturer warranty: ${warranty.months} months`)
  );
  const details = sections?.story?.endsWith(
    "được phân phối chính thức trên sàn với quy trình đóng gói cẩn thận và chính sách đồng kiểm minh bạch khi nhận hàng COD.",
  ) ? undefined : sections;
  const shopDisplayName = shop?.name || tx("Gian hàng đối tác", "Partner Shop");
  const shopHref = shop?.slug ? `/shops/${shop.slug}` : "/shops";
  const star5Count =
    reviewSummary?.star5 ?? reviews.filter((r) => r.rating === 5).length;
  const star4Count =
    reviewSummary?.star4 ?? reviews.filter((r) => r.rating === 4).length;
  const lowStarCount =
    reviewSummary !== null
      ? (reviewSummary.star3 ?? 0) +
      (reviewSummary.star2 ?? 0) +
      (reviewSummary.star1 ?? 0)
      : reviews.filter((r) => r.rating <= 3).length;
  const mediaCount =
    reviewSummary?.withMedia ??
    reviews.filter((r) => r.images && r.images.length > 0).length;

  return (
    <div className="craft-pdp-wrapper">
      <CartAddedToast toast={cartToast} />

      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="craft-pdp-breadcrumb">
        <Link href="/">{tx("Trang chủ", "Home")}</Link>
        <span className="craft-crumb-sep">/</span>
        {product.categoryName ? (
          <>
            <Link
              href={`/products?search=${encodeURIComponent(product.categoryName)}`}
            >
              {translateCategoryName(product.categoryName, locale)}
            </Link>
            <span className="craft-crumb-sep">/</span>
          </>
        ) : null}
        <Link href={shopHref}>{shopDisplayName}</Link>
        <span className="craft-crumb-sep">/</span>
        <span className="craft-crumb-current">{product.name}</span>
      </nav>

      {/* Hero Product Card */}
      <div className="craft-pdp-hero-card">
        {/* Left Column: Gallery */}
        <div className="craft-pdp-gallery-col">
          <div className="craft-gallery-main-container">
            {product.originBadge && (
              <span className="craft-gallery-origin-badge">
                {product.originBadge}
              </span>
            )}
            <div className="craft-gallery-main-image-wrap" ref={galleryRef}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={galleryImages[safeActiveImageIndex].alt}
                className="craft-gallery-main-img"
                onError={() =>
                  markImgFailed(galleryImages[safeActiveImageIndex].url)
                }
                src={resolveImgSrc(galleryImages[safeActiveImageIndex].url)}
              />
            </div>
          </div>

          {galleryImages.length > 1 && (
            <div className="craft-gallery-thumbs-row">
              {galleryImages.map((img, idx) => (
                <button
                  aria-label={tx(`Xem ảnh ${idx + 1}`, `View photo ${idx + 1}`)}
                  className={`craft-gallery-thumb-btn ${safeActiveImageIndex === idx ? "active" : ""
                    }`}
                  key={img.id}
                  onClick={() => setActiveImageIndex(idx)}
                  onMouseEnter={() => setActiveImageIndex(idx)}
                  type="button"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    alt={img.alt}
                    className="craft-thumb-img"
                    onError={() => markImgFailed(img.url)}
                    src={resolveImgSrc(img.url)}
                  />
                </button>
              ))}
            </div>
          )}

          {/* Guarantee and Favorite row */}
          <div className="craft-gallery-subinfo">
            <div className="craft-gallery-cod-pill">
              <svg
                fill="none"
                height="15"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="15"
              >
                <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
              </svg>
              <span>
                {tx(
                  "Gửi yêu cầu đổi trả trong 21 ngày từ khi nhận hàng",
                  "Request a return within 21 days of delivery",
                )}
              </span>
            </div>

            {!isAdmin && (
              <button
                aria-label={tx("Lưu sản phẩm", "Save product")}
                className={`craft-gallery-fav-btn ${isSaved ? "saved" : ""}`}
                onClick={handleToggleFavorite}
                type="button"
              >
                <svg
                  fill={isSaved ? "#dc2626" : "none"}
                  height="16"
                  stroke={isSaved ? "#dc2626" : "currentColor"}
                  strokeWidth="1.8"
                  viewBox="0 0 24 24"
                  width="16"
                >
                  <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                </svg>
                <span>{tx(`Lưu (${saveCount})`, `Save (${saveCount})`)}</span>
              </button>
            )}
          </div>
        </div>

        {/* Right Column: Info & Purchase Form */}
        <div className="craft-pdp-info-col">
          {/* Trust Badges */}
          {(warranty || !!product.badges?.length) && (
            <div className="craft-pdp-badges-row">
              {warranty && (
                <a className="craft-pdp-badge badge-teal" href="#product-warranty">
                  {warrantyLabel}
                </a>
              )}
              {product.badges?.map((badge, idx) => (
                <span
                  className={`craft-pdp-badge ${idx === 0
                    ? "badge-blue"
                    : idx === 1
                      ? "badge-teal"
                      : "badge-amber"
                    }`}
                  key={badge}
                >
                  {badge}
                </span>
              ))}
            </div>
          )}

          {/* Product Title */}
          <h1 className="craft-pdp-title">{product.name}</h1>

          {/* Rating, Sold, Report */}
          <div className="craft-pdp-rating-row">
            <div className="craft-rating-stars-wrap">
              <span className="craft-rating-score">
                {Number(displayRatingAvg).toFixed(1)}
              </span>
              <div className="craft-stars-gold">
                {renderStars(Number(displayRatingAvg))}
              </div>
            </div>
            <span className="craft-rating-count">
              ({displayRatingCount} {tx("đánh giá", "reviews")})
            </span>
            <span className="craft-pdp-dot-sep">|</span>
            <span className="craft-sold-count">
              {formatCompactNumber(product.soldCount ?? 0)} {tx("Đã bán", "Sold")}
            </span>
            <span className="craft-pdp-dot-sep">|</span>
            <Link
              className="craft-report-btn"
              href={buildShopChatHref({
                shopId: shop?.id ?? product.shopId,
                shopName: shopDisplayName,
                shopSlug: shop?.slug,
                productId: product.productId,
                productName: product.name,
                productPriceVnd: activeSku?.unitPriceVnd ?? unitPrice,
                productImageUrl: product.imageUrls?.[0],
              })}
              style={{ textDecoration: "none" }}
            >
              <svg
                fill="none"
                height="13"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="13"
              >
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
              <span>{tx("Hỏi Shop về sản phẩm", "Ask Seller")}</span>
            </Link>
          </div>

          {/* Price Block */}
          <div className="craft-pdp-price-box">
            <div className="craft-price-left">
              <span className="craft-price-current">
                {formatVnd(unitPrice)}
              </span>
              {originalPrice && (
                <span className="craft-price-original">
                  {formatVnd(originalPrice)}
                </span>
              )}
              {discountPercent && (
                <span className="craft-price-discount-badge">
                  {discountPercent}
                </span>
              )}
            </div>
            {activeSku?.promoEndAt && (
              <div className="craft-price-deal-badge">
                <span>
                  {tx(
                    `Ưu đãi đến ${formatDateVi(activeSku.promoEndAt, locale)}`,
                    `Promo until ${formatDateVi(activeSku.promoEndAt, locale)}`,
                  )}
                </span>
              </div>
            )}
          </div>

          {/* Live Shop Vouchers from promotion-service */}
          {shopVouchers.length > 0 && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: 8,
                padding: "10px 12px",
                borderRadius: 8,
                background: "#f8fafc",
                border: "1px solid #e2e8f0",
              }}
            >
              <div style={{ fontSize: 12.5, fontWeight: 700, color: "#0f172a" }}>
                {tx("Mã ưu đãi của Shop", "Shop Vouchers")}
              </div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {shopVouchers.slice(0, 4).map((v) => (
                  <div
                    key={v.id}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 8,
                      padding: "6px 10px",
                      borderRadius: 7,
                      border: "1px dashed #0d9488",
                      background: "#f0fdfa",
                      fontSize: 12,
                    }}
                  >
                    <div>
                      <strong style={{ color: "#0f766e" }}>
                        {formatVoucherHeadline(v, locale)}
                      </strong>
                      <div style={{ fontSize: 11, color: "#475569" }}>
                        {v.code} · {formatVoucherSubtitle(v, locale)}
                      </div>
                    </div>
                    <button
                      disabled={Boolean(v.claimedByMe) || claimingVoucherId === v.id}
                      onClick={() => void handleClaimShopVoucher(v)}
                      style={{
                        border: "none",
                        borderRadius: 5,
                        padding: "4px 8px",
                        fontSize: 11.5,
                        fontWeight: 700,
                        cursor:
                          v.claimedByMe || claimingVoucherId === v.id
                            ? "default"
                            : "pointer",
                        background: v.claimedByMe ? "#cbd5e1" : "#0d9488",
                        color: v.claimedByMe ? "#334155" : "#fff",
                      }}
                      type="button"
                    >
                      {claimingVoucherId === v.id
                        ? tx("Đang lưu", "Saving")
                        : v.claimedByMe
                          ? tx("Đã lưu", "Claimed")
                          : tx("Lưu mã", "Claim")}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Dynamic Variant / SKU Selection */}
          {product.variantOptions && product.variantOptions.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {product.variantOptions.map((group, gIdx) => {
                const selectedAttrVal = activeSku?.attributes?.[group.name];
                return (
                  <div className="craft-variant-section" key={group.name}>
                    <div className="craft-variant-header">
                      <span className="craft-variant-title">
                        {gIdx + 1}. {group.name}:
                      </span>
                      <span className="craft-variant-selected-value">
                        {selectedAttrVal || activeSku?.variantName || tx("(Chưa chọn)", "(None selected)")}
                      </span>
                    </div>
                    <div className="craft-chips-group">
                      {group.values.map((val) => {
                        const isSelected = selectedAttrVal === val;
                        const matchingSkus = product.skus.filter(
                          (s) => s.attributes?.[group.name] === val,
                        );
                        const hasInStock = matchingSkus.some((s) => {
                          const st = stockBySkuId[s.skuId];
                          return s.status === "ACTIVE" && st && st.available > 0;
                        });
                        return (
                          <button
                            className={`craft-option-chip ${isSelected ? "active" : ""} ${!hasInStock ? "out-stock" : ""}`}
                            key={val}
                            onClick={() => {
                              const currentAttrs = activeSku?.attributes ?? {};
                              const exact = matchingSkus.find((s) =>
                                Object.entries(currentAttrs).every(
                                  ([k, v]) => k === group.name || s.attributes?.[k] === v,
                                ),
                              );
                              const target = exact ?? matchingSkus[0];
                              if (target) {
                                setSelectedSkuId(target.skuId);
                                setActiveImageIndex(0);
                                setQuantity(1);
                              }
                            }}
                            type="button"
                          >
                            {isSelected && <span className="craft-chip-check">✓</span>}
                            <span>{val}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="craft-variant-section">
              <div className="craft-variant-header">
                <span className="craft-variant-title">
                  {tx("1. Chọn phân loại:", "1. Select variant:")}
                </span>
                <span className="craft-variant-selected-value">
                  {activeSku?.variantName || tx("(Chưa chọn)", "(None selected)")}
                </span>
              </div>
              <div className="craft-chips-group">
                {product.skus.map((sku) => {
                  const isSelected = activeSku?.skuId === sku.skuId;
                  const st = stockBySkuId[sku.skuId];
                  const skuOutOfStock =
                    sku.status !== "ACTIVE" || !st || st.available <= 0;
                  return (
                    <button
                      className={`craft-option-chip ${isSelected ? "active" : ""
                        } ${skuOutOfStock ? "out-stock" : ""}`}
                      key={sku.skuId}
                      onClick={() => {
                        setSelectedSkuId(sku.skuId);
                        setActiveImageIndex(0);
                        setQuantity(1);
                      }}
                      type="button"
                    >
                      {isSelected && <span className="craft-chip-check">✓</span>}
                      <span>{sku.variantName}</span>
                      {sku.unitPriceVnd !== product.minPriceVnd && (
                        <span style={{ opacity: 0.8, fontSize: 11.5 }}>
                          • {formatVnd(sku.unitPriceVnd)}
                        </span>
                      )}
                      {skuOutOfStock && (
                        <span className="craft-chip-out-badge">
                          {tx("Hết hàng", "Out of stock")}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity Stepper & Real Inventory Stock */}
          {!isAdmin && (
            <div className="craft-variant-section">
              <div className="craft-variant-header">
                <span className="craft-variant-title">
                  {tx("2. Số lượng mua:", "2. Quantity:")}
                </span>
              </div>
              <div className="craft-qty-row">
                <div className="craft-qty-stepper">
                  <button
                    aria-label={tx("Giảm số lượng", "Decrease quantity")}
                    className="craft-qty-btn"
                    disabled={quantity <= 1 || isOutOfStock}
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    type="button"
                  >
                    -
                  </button>
                  <input
                    aria-label={tx("Số lượng", "Quantity")}
                    className="craft-qty-input"
                    disabled={isOutOfStock}
                    onChange={(e) => {
                      const v = parseInt(e.target.value, 10);
                      if (!isNaN(v) && v > 0) {
                        setQuantity(Math.min(v, Math.max(1, stockRemaining)));
                      }
                    }}
                    readOnly
                    type="text"
                    value={isOutOfStock ? 0 : quantity}
                  />
                  <button
                    aria-label={tx("Tăng số lượng", "Increase quantity")}
                    className="craft-qty-btn"
                    disabled={quantity >= stockRemaining || isOutOfStock}
                    onClick={() =>
                      setQuantity((q) => Math.min(stockRemaining, q + 1))
                    }
                    type="button"
                  >
                    +
                  </button>
                </div>

                <span className="craft-stock-note">
                  {isOutOfStock ? (
                    <strong className="craft-out-text">
                      {tx(
                        `Hết hàng trong kho ${shopDisplayName}`,
                        `Out of stock at ${shopDisplayName}`,
                      )}
                    </strong>
                  ) : (
                    <>
                      {tx(
                        `Còn ${stockRemaining} sản phẩm có sẵn trong kho ${shopDisplayName}`,
                        `${stockRemaining} units available in ${shopDisplayName}`,
                      )}
                    </>
                  )}
                </span>
              </div>
            </div>
          )}

          {/* Main Action Buttons */}
          {isAdmin ? (
            <div
              role="status"
              style={{
                padding: 16,
                border: "1px solid #e4e4e7",
                borderRadius: 4,
                background: "#f6f6f7",
                color: "#18181b",
                fontSize: 14,
                lineHeight: 1.5,
              }}
            >
              <p style={{ margin: "0 0 8px" }}>
                {tx(
                  "Tài khoản quản trị chỉ xem thông tin sản phẩm, không thể thêm vào giỏ hoặc đặt mua.",
                  "Administrator accounts can inspect product details in read-only mode and cannot place orders.",
                )}
              </p>
              <Link
                href="/admin"
                style={{
                  color: "var(--brand, #E5482D)",
                  fontWeight: 600,
                  textDecoration: "underline",
                }}
              >
                {tx("Về trang quản trị", "Back to Admin Portal")}
              </Link>
            </div>
          ) : (
            <div className="craft-pdp-actions-row">
              <button
                className="craft-btn-add-cart"
                disabled={isAdding || isOutOfStock}
                onClick={() => handleAddToCart(false)}
                type="button"
              >
                <svg
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="18"
                >
                  <circle cx="9" cy="21" r="1" />
                  <circle cx="20" cy="21" r="1" />
                  <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                </svg>
                <span>
                  {isOutOfStock
                    ? tx("Tạm hết hàng", "Out of stock")
                    : tx("Thêm vào giỏ", "Add to Cart")}
                </span>
              </button>

              <button
                className="craft-btn-buy-now"
                disabled={isAdding || isOutOfStock}
                onClick={() => handleAddToCart(true)}
                type="button"
              >
                <span>
                  {isOutOfStock
                    ? tx("Tạm hết hàng", "Out of stock")
                    : tx("Mua ngay", "Buy Now")}
                </span>
              </button>
            </div>
          )}

          {/* Dispatch Notice */}
          <div className="craft-dispatch-notice">
            <svg
              fill="none"
              height="14"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="14"
            >
              <circle cx="12" cy="12" r="10" />
              <polyline points="12 6 12 12 16 14" />
            </svg>
            <span>
              {product.shippingFrom ||
                policyDocs.shipping?.title ||
                tx(
                  "Thông tin giao hàng được tính tự động theo địa chỉ tại Thanh toán",
                  "Shipping rates and timeframes are calculated live at Checkout",
                )}
            </span>
          </div>
        </div>
      </div>

      {/* Shop Profile Banner Card */}
      <section
        aria-label={tx("Thông tin shop", "Shop information")}
        className="craft-pdp-shop-card"
      >
        <div className="craft-shop-left">
          <div
            className="craft-shop-avatar-wrap"
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "#0d6e63",
              color: "#ffffff",
              fontWeight: 700,
              fontSize: 20,
            }}
          >
            {shop?.logoUrl && !failedImages[shop.logoUrl] ? (
              /* eslint-disable-next-line @next/next/no-img-element */
              <img
                alt={`Logo ${shopDisplayName}`}
                className="craft-shop-avatar"
                onError={() => markImgFailed(shop.logoUrl!)}
                src={shop.logoUrl}
              />
            ) : (
              <span>{shopDisplayName.charAt(0).toUpperCase()}</span>
            )}
          </div>
          <div className="craft-shop-meta">
            <div className="craft-shop-name-row">
              <strong className="craft-shop-title">{shopDisplayName}</strong>
            </div>
            <p className="craft-shop-sub">
              {shop?.description ||
                tx(
                  "Gian hàng đối tác",
                  "Partner shop",
                )}
            </p>
            <div className="craft-shop-actions">
              <Link
                className="craft-shop-btn craft-shop-btn-primary"
                href={shopHref}
              >
                <svg
                  fill="none"
                  height="14"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="14"
                >
                  <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
                  <polyline points="9 22 9 12 15 12 15 22" />
                </svg>
                <span>{tx("Xem Shop", "Visit Shop")}</span>
              </Link>
              <Link
                className="craft-shop-btn craft-shop-btn-secondary"
                href={buildShopChatHref({
                  shopId: shop?.id ?? product.shopId,
                  shopName: shopDisplayName,
                  shopSlug: shop?.slug,
                  productId: product.productId,
                  productName: product.name,
                  productPriceVnd: activeSku?.unitPriceVnd ?? unitPrice,
                  productImageUrl: product.imageUrls?.[0],
                })}
                style={{ textDecoration: "none" }}
              >
                <svg
                  fill="none"
                  height="14"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="14"
                >
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                </svg>
                <span>{tx("Nhắn tin tư vấn", "Chat with Seller")}</span>
              </Link>
              <button
                className="craft-shop-btn craft-shop-btn-secondary"
                disabled={togglingFollow}
                onClick={() => void handleToggleFollowShop()}
                type="button"
              >
                <span>
                  {isFollowingShop
                    ? tx("✓ Đang theo dõi", "✓ Following")
                    : tx("+ Theo dõi", "+ Follow")}
                </span>
              </button>
            </div>
          </div>
        </div>

        <div className="craft-shop-stats-grid">
          <div className="craft-shop-stat-item">
            <span className="craft-stat-label">
              {tx("Đánh giá shop", "Shop Rating")}
            </span>
            <strong className="craft-stat-val">
              {Number(shop?.ratingAvg ?? displayRatingAvg).toFixed(1)} / 5{" "}
              <span className="craft-stat-sub">
                (
                {(shop?.ratingCount ?? displayRatingCount).toLocaleString(
                  locale === "en" ? "en-US" : "vi-VN",
                )}
                )
              </span>
            </strong>
          </div>
          <div className="craft-shop-stat-item">
            <span className="craft-stat-label">{tx("Sản phẩm", "Products")}</span>
            <strong className="craft-stat-val">
              {sameShopTotal} {tx("sản phẩm", "items")}
            </strong>
          </div>
          <div className="craft-shop-stat-item">
            <span className="craft-stat-label">
              {tx("Người theo dõi", "Followers")}
            </span>
            <strong className="craft-stat-val">
              {followerCount.toLocaleString(locale === "en" ? "en-US" : "vi-VN")}
            </strong>
          </div>
          <div className="craft-shop-stat-item">
            <span className="craft-stat-label">{tx("Tham gia sàn", "Joined")}</span>
            <strong className="craft-stat-val">
              {formatJoinedAge(shop?.createdAt, locale)}
            </strong>
          </div>
        </div>
      </section>

      {/* 2-Columns Lower Content Area */}
      <div className="craft-pdp-two-col-layout">
        {/* Left Column: Specs, Description & Reviews */}
        <div className="craft-pdp-main-column">
          {/* Section 1: Thông số & Chi tiết sản phẩm */}
          {warranty && (
            <section
              id="product-warranty"
              className="craft-pdp-card"
              style={{ scrollMarginTop: 120, overflowWrap: "anywhere" }}
            >
              <div className="craft-card-header">
                <h2>{warrantyLabel}</h2>
              </div>
              <div className="craft-specs-table">
                <div className="craft-spec-row">
                  <span className="craft-spec-label">{tx("Điều kiện", "Terms")}</span>
                  <span className="craft-spec-value" style={{ whiteSpace: "pre-line" }}>
                    {warranty.terms}
                  </span>
                </div>
                <div className="craft-spec-row">
                  <span className="craft-spec-label">{tx("Nơi tiếp nhận", "Service address")}</span>
                  <span className="craft-spec-value">{warranty.address}</span>
                </div>
              </div>
            </section>
          )}
          {specs.length > 0 && (
            <section
              aria-label={tx("Thông số kỹ thuật", "Product Specifications")}
              className="craft-pdp-card"
            >
              <div className="craft-card-header">
                <svg
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="18"
                >
                  <rect height="18" rx="2" width="18" x="3" y="3" />
                  <line x1="3" x2="21" y1="9" y2="9" />
                  <line x1="9" x2="9" y1="21" y2="9" />
                </svg>
                <h2>
                  {tx(
                    "Thông số & Chi tiết sản phẩm",
                    "Product Specifications & Details",
                  )}
                </h2>
              </div>

              <div className="craft-specs-table">
                {specs.map((row) => (
                  <div className="craft-spec-row" key={row.label}>
                    <span className="craft-spec-label">{row.label}</span>
                    <span className="craft-spec-value">{row.value}</span>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Section 2: Mô tả sản phẩm */}
          <section
            aria-label={tx("Mô tả sản phẩm", "Product Description")}
            className="craft-pdp-card"
          >
            <div className="craft-card-header">
              <svg
                fill="none"
                height="18"
                stroke="currentColor"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="18"
              >
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" x2="8" y1="13" y2="13" />
                <line x1="16" x2="8" y1="17" y2="17" />
                <polyline points="10 9 9 9 8 9" />
              </svg>
              <h2>{tx("Mô tả sản phẩm", "Product Description")}</h2>
            </div>

            <div className="craft-desc-content">
              {details?.richText ? (
                <ProductDescription document={details.richText} name={product.name} />
              ) : (
                <p style={{ whiteSpace: "pre-wrap" }}>
                  {details?.story || product.description || tx("Chưa có mô tả sản phẩm.", "No description yet.")}
                </p>
              )}
              {details?.showcaseImageUrl && (
                <div className="craft-desc-image-box">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    alt={details.showcaseCaption || product.name}
                    className="craft-desc-img"
                    onError={() => markImgFailed(details.showcaseImageUrl!)}
                    src={resolveImgSrc(details.showcaseImageUrl)}
                  />
                  {details.showcaseCaption && (
                    <p className="craft-desc-img-caption">
                      {details.showcaseCaption}
                    </p>
                  )}
                </div>
              )}

              {details?.highlights && details.highlights.length > 0 && (
                <div className="craft-flavor-box">
                  <strong className="craft-flavor-title">
                    {details.highlightsTitle ||
                      tx(
                        "Điểm nổi bật của sản phẩm:",
                        "Product Highlights:",
                      )}
                  </strong>
                  <ul className="craft-flavor-list">
                    {details.highlights.map((item) => (
                      <li key={item}>• {item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {details?.careGuide && (
                <div className="craft-storage-box">
                  <strong className="craft-storage-title">
                    {details.careTitle ||
                      tx(
                        "Hướng dẫn sử dụng & Bảo quản:",
                        "Usage & Care Instructions:",
                      )}
                  </strong>
                  <p>{details.careGuide}</p>
                </div>
              )}
            </div>
          </section>

          {/* Section 3: Đánh giá từ khách hàng */}
          <section
            aria-label={tx("Đánh giá từ khách hàng", "Customer Reviews")}
            className="craft-pdp-card"
          >
            <div
              className="craft-card-header"
              style={{ justifyContent: "space-between", flexWrap: "wrap" }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <svg
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="18"
                >
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
                <h2>{tx("Đánh giá từ khách hàng", "Customer Reviews")}</h2>
              </div>

              {reviewEligibility?.canReview ? (
                <button
                  className="craft-shop-btn craft-shop-btn-secondary"
                  onClick={() => setShowReviewForm((prev) => !prev)}
                  type="button"
                >
                  {showReviewForm
                    ? tx("Đóng form", "Close form")
                    : tx("Viết đánh giá", "Write a Review")}
                </button>
              ) : !hasAuthSession || reviewEligibility === null ? (
                <span
                  style={{
                    fontSize: 12.5,
                    color: "#64748b",
                    background: "#f8fafc",
                    border: "1px solid #e2e8f0",
                    borderRadius: 6,
                    padding: "5px 10px",
                  }}
                >
                  {hasAuthSession
                    ? tx(
                        "Đang kiểm tra quyền đánh giá...",
                        "Checking review eligibility...",
                      )
                    : tx(
                      "Đăng nhập & mua hàng để viết đánh giá",
                      "Sign in & purchase to write a review",
                    )}
                </span>
              ) : null}
            </div>

            {reviewEligibility?.canReview && showReviewForm && (
              <form
                onSubmit={handleSubmitReview}
                style={{
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: 8,
                  padding: 14,
                  marginBottom: 16,
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 10,
                    fontSize: 13,
                    flexWrap: "wrap",
                  }}
                >
                  <span style={{ fontWeight: 600 }}>
                    {tx("Chọn số sao:", "Select rating:")}
                  </span>
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      onClick={() => setDraftRating(star)}
                      style={{
                        padding: "4px 10px",
                        borderRadius: 6,
                        border:
                          draftRating === star
                            ? "1px solid #0d6e63"
                            : "1px solid #cbd5e1",
                        background:
                          draftRating === star ? "#0d6e63" : "#ffffff",
                        color: draftRating === star ? "#ffffff" : "#334155",
                        fontSize: 12.5,
                        fontWeight: 600,
                        cursor: "pointer",
                      }}
                      type="button"
                    >
                      {star} ★
                    </button>
                  ))}
                </div>
                {reviewEligibility.purchasedVariants.length > 0 && (
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 8,
                      fontSize: 12.5,
                      color: "#334155",
                    }}
                  >
                    <span style={{ fontWeight: 600 }}>
                      {tx("Phân loại đã mua:", "Purchased variant:")}
                    </span>
                    {reviewEligibility.purchasedVariants.length > 1 ? (
                      <select
                        onChange={(e) => setDraftVariant(e.target.value)}
                        style={{
                          padding: "4px 8px",
                          borderRadius: 6,
                          border: "1px solid #cbd5e1",
                          fontSize: 12.5,
                          background: "#ffffff",
                        }}
                        value={draftVariant}
                      >
                        {reviewEligibility.purchasedVariants.map((variant) => (
                          <option key={variant} value={variant}>
                            {variant}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span>{reviewEligibility.purchasedVariants[0]}</span>
                    )}
                  </div>
                )}
                <textarea
                  onChange={(e) => setDraftComment(e.target.value)}
                  placeholder={tx(
                    "Chia sẻ trải nghiệm thực tế của bạn về sản phẩm...",
                    "Share your actual experience with this product...",
                  )}
                  rows={3}
                  style={{
                    width: "100%",
                    padding: 10,
                    borderRadius: 6,
                    border: "1px solid #cbd5e1",
                    fontSize: 13,
                    fontFamily: "inherit",
                  }}
                  value={draftComment}
                />
                <div style={{ display: "flex", justifyContent: "flex-end" }}>
                  <button
                    className="craft-shop-btn craft-shop-btn-primary"
                    disabled={isSubmittingReview}
                    type="submit"
                  >
                    {isSubmittingReview
                      ? tx("Đang gửi...", "Submitting...")
                      : tx("Gửi đánh giá", "Submit Review")}
                  </button>
                </div>
              </form>
            )}

            {/* Score Summary Box */}
            <div className="craft-review-summary-box">
              <div className="craft-review-score-pane">
                <span className="craft-big-score">
                  {displayRatingCount > 0
                    ? Number(displayRatingAvg).toFixed(1)
                    : "0.0"}
                </span>
                <div className="craft-summary-stars-row">
                  <div className="craft-stars-gold">
                    {renderStars(displayRatingCount > 0 ? Number(displayRatingAvg) : 0)}
                  </div>
                  <span className="craft-review-total-count">
                    {displayRatingCount} {tx("lượt nhận xét", "reviews")}
                  </span>
                </div>
              </div>
              <p className="craft-summary-note">
                {displayRatingCount > 0
                  ? tx(
                    `Tổng hợp từ ${displayRatingCount} khách hàng đã mua sản phẩm`,
                    `Verified summary from ${displayRatingCount} customer purchases`,
                  )
                  : tx(
                    "Chưa có đánh giá nào từ khách hàng",
                    "No customer reviews yet",
                  )}
              </p>
            </div>

            {displayRatingCount >= 5 &&
              (loadingAiSummary ||
                (aiReviewSummary && aiReviewSummary.totalAnalyzed >= 5)) && (
              <div
                style={{
                  background: "#F6F6F7",
                  border: "1px solid #E4E4E7",
                  borderRadius: 4,
                  padding: "14px 16px",
                  marginBottom: 16,
                }}
              >
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 8,
                    marginBottom: 8,
                    flexWrap: "wrap",
                  }}
                >
                  <strong style={{ fontSize: 14, color: "#18181B" }}>
                    {tx(
                      "Tóm tắt đánh giá bằng AI",
                      "AI Review Summary",
                    )}
                  </strong>
                  {aiReviewSummary && (
                    <span
                      style={{
                        fontSize: 12,
                        color: "#71717A",
                      }}
                    >
                      {tx(
                        `Phân tích ${aiReviewSummary.totalAnalyzed} nhận xét`,
                        `Analyzed ${aiReviewSummary.totalAnalyzed} reviews`,
                      )}
                    </span>
                  )}
                </div>
                {loadingAiSummary && !aiReviewSummary ? (
                  <p style={{ fontSize: 13, color: "#71717A", margin: 0 }}>
                    {tx(
                      "Đang tổng hợp ưu điểm và nhược điểm từ nhận xét khách hàng...",
                      "Summarizing pros and cons from customer reviews...",
                    )}
                  </p>
                ) : aiReviewSummary ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                    <p
                      style={{
                        fontSize: 13.5,
                        color: "#18181B",
                        margin: 0,
                        lineHeight: 1.5,
                      }}
                    >
                      {aiReviewSummary.summary}
                    </p>
                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
                        gap: 12,
                      }}
                    >
                      <div>
                        <div
                          style={{
                            fontSize: 12.5,
                            fontWeight: 600,
                            color: "#18181B",
                            marginBottom: 4,
                          }}
                        >
                          {tx("Ưu điểm nổi bật", "Pros")}
                        </div>
                        <ul
                          style={{
                            margin: 0,
                            paddingLeft: 18,
                            fontSize: 13,
                            color: "#18181B",
                            lineHeight: 1.5,
                          }}
                        >
                          {aiReviewSummary.pros.map((pro, idx) => (
                            <li key={idx}>{pro}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <div
                          style={{
                            fontSize: 12.5,
                            fontWeight: 600,
                            color: "#71717A",
                            marginBottom: 4,
                          }}
                        >
                          {tx("Nhược điểm / Lưu ý", "Cons / Notes")}
                        </div>
                        {aiReviewSummary.cons.length > 0 ? (
                          <ul
                            style={{
                              margin: 0,
                              paddingLeft: 18,
                              fontSize: 13,
                              color: "#18181B",
                              lineHeight: 1.5,
                            }}
                          >
                            {aiReviewSummary.cons.map((con, idx) => (
                              <li key={idx}>{con}</li>
                            ))}
                          </ul>
                        ) : (
                          <p style={{ fontSize: 13, color: "#71717A", margin: 0 }}>
                            {tx(
                              "Chưa ghi nhận phản ánh tiêu cực đáng kể.",
                              "No notable negative feedback reported.",
                            )}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>
                ) : null}
              </div>
            )}

            {/* Review Filter Pills */}
            <div className="craft-review-filter-pills">
              <button
                className={`craft-review-pill ${reviewFilter === "all" ? "active" : ""}`}
                onClick={() => setReviewFilter("all")}
                type="button"
              >
                {tx("Tất cả", "All")} ({displayRatingCount})
              </button>
              <button
                className={`craft-review-pill ${reviewFilter === "5star" ? "active" : ""}`}
                onClick={() => setReviewFilter("5star")}
                type="button"
              >
                {tx("5 Sao", "5 Stars")} ({star5Count})
              </button>
              <button
                className={`craft-review-pill ${reviewFilter === "4star" ? "active" : ""}`}
                onClick={() => setReviewFilter("4star")}
                type="button"
              >
                {tx("4 Sao", "4 Stars")} ({star4Count})
              </button>
              <button
                className={`craft-review-pill ${reviewFilter === "lowstar" ? "active" : ""}`}
                onClick={() => setReviewFilter("lowstar")}
                type="button"
              >
                {tx("1-3 Sao", "1-3 Stars")} ({lowStarCount})
              </button>
              <button
                className={`craft-review-pill ${reviewFilter === "media" ? "active" : ""}`}
                onClick={() => setReviewFilter("media")}
                type="button"
              >
                {tx("Có hình ảnh", "With Photos")} ({mediaCount})
              </button>
            </div>

            {/* Reviews List */}
            <div className="craft-reviews-list">
              {filteredReviews.length === 0 ? (
                <div className="craft-reviews-empty">
                  {tx(
                    "Chưa có đánh giá nào cho bộ lọc này.",
                    "No reviews match this filter yet.",
                  )}
                </div>
              ) : (
                filteredReviews.map((rev) => (
                  <div className="craft-review-item" key={rev.id}>
                    <div className="craft-rev-user-header">
                      <div className="craft-rev-avatar-circle">
                        {rev.reviewerName.charAt(0).toUpperCase()}
                      </div>
                      <div className="craft-rev-user-info">
                        <strong className="craft-rev-user-name">
                          {rev.reviewerName}
                        </strong>
                        <div className="craft-rev-meta-line">
                          <div className="craft-stars-gold">
                            {"★".repeat(Math.max(1, Math.min(5, rev.rating)))}
                          </div>
                          <span className="craft-rev-meta-dot">•</span>
                          <span className="craft-rev-tag">{rev.verifiedTag}</span>
                          <span className="craft-rev-meta-dot">•</span>
                          <span className="craft-rev-date">
                            {formatDateVi(rev.createdAt, locale)}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="craft-rev-variant-line">
                      {rev.variantName}
                    </div>

                    <p className="craft-rev-comment-text">{rev.comment}</p>

                    {rev.images && rev.images.length > 0 && (
                      <div className="craft-rev-images-row">
                        {rev.images.map((imgUrl, i) => (
                          <div className="craft-rev-img-wrap" key={i}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              alt={tx(
                                `Ảnh đánh giá từ ${rev.reviewerName}`,
                                `Review photo by ${rev.reviewerName}`,
                              )}
                              className="craft-rev-thumb"
                              onError={() => markImgFailed(imgUrl)}
                              src={resolveImgSrc(imgUrl)}
                            />
                          </div>
                        ))}
                      </div>
                    )}

                    {rev.shopReply && (
                      <div className="craft-shop-reply-box">
                        <div className="craft-reply-header">
                          <svg
                            fill="none"
                            height="13"
                            stroke="currentColor"
                            strokeWidth="2"
                            viewBox="0 0 24 24"
                            width="13"
                          >
                            <polyline points="9 17 4 12 9 7" />
                            <path d="M20 18v-2a4 4 0 0 0-4-4H4" />
                          </svg>
                          <strong>
                            {tx(
                              `Phản hồi của ${shopDisplayName}:`,
                              `Reply from ${shopDisplayName}:`,
                            )}
                          </strong>
                        </div>
                        <p className="craft-reply-content">{rev.shopReply}</p>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        {/* Right Column: COD Policies & Related items from same shop */}
        <aside
          aria-label={tx(
            "Thông tin hỗ trợ & Cùng người bán",
            "Support & More from this Seller",
          )}
          className="craft-pdp-sidebar-column"
        >
          {/* Box 1: Chính sách giao hàng & Đổi trả (từ /v1/chatbot-knowledge) */}
          {(policyDocs.shipping || policyDocs.returns) && (
            <div className="craft-sidebar-card">
              <div className="craft-sidebar-title">
                <svg
                  fill="none"
                  height="17"
                  stroke="currentColor"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="17"
                >
                  <rect height="13" rx="2" width="16" x="1" y="3" />
                  <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                  <circle cx="5.5" cy="18.5" r="2.5" />
                  <circle cx="18.5" cy="18.5" r="2.5" />
                </svg>
                <h3>
                  {tx(
                    "Chính sách giao hàng & Đổi trả",
                    "Shipping & Return Policy",
                  )}
                </h3>
              </div>

              <ul className="craft-policy-checklist">
                {policyDocs.shipping && (
                  <li>
                    <div className="craft-check-bullet">✓</div>
                    <div>
                      <strong>{policyDocs.shipping.title}:</strong>{" "}
                      {policySummary(policyDocs.shipping)}
                    </div>
                  </li>
                )}
                {policyDocs.returns && (
                  <li>
                    <div className="craft-check-bullet">✓</div>
                    <div>
                      <strong>{policyDocs.returns.title}:</strong>{" "}
                      {policySummary(policyDocs.returns)}
                    </div>
                  </li>
                )}
              </ul>
            </div>
          )}

          {/* Box 2: Sản phẩm tương tự gợi ý từ recommendation-service */}
          {[
            {
              title: tx("Sản phẩm tương tự", "Similar products"),
              items: related.filter((item) => item.reasonKey !== "recommendations.category"),
            },
            {
              title: tx("Phụ kiện tương thích", "Compatible accessories"),
              items: accessories,
            },
            {
              title: tx("Cùng danh mục", "More in this category"),
              items: related.filter((item) => item.reasonKey === "recommendations.category"),
            },
          ].map(({ title, items }) => items.length > 0 && (
            <div className="craft-sidebar-card" key={title}>
              <div className="craft-sidebar-header-row">
                <h3>{title}</h3>
              </div>

              <div className="craft-related-products-list">
                {items.map((rel) => {
                  const thumbUrl = rel.imageUrls?.[0] ?? FALLBACK_PLACEHOLDER;
                  const attributedPosition =
                    items !== accessories && canTraceSimilar && typeof rel.position === "number"
                      ? rel.position
                      : undefined;
                  return (
                    <Link
                      className="craft-related-item"
                      href={`/products/${rel.productId}`}
                      key={rel.productId}
                      onClick={() =>
                        trackProductBehaviorEvent({
                          type: "product.clicked.v1",
                          productId: rel.productId,
                          skuId: rel.defaultSkuId,
                          recommendationRequestId:
                            attributedPosition !== undefined
                              ? similarRecMeta?.recommendationRequestId
                              : undefined,
                          position: attributedPosition,
                        })
                      }
                      ref={
                        attributedPosition !== undefined
                          ? getSimilarImpressionRef(
                              rel.productId,
                              attributedPosition,
                            )
                          : undefined
                      }
                      style={{ textDecoration: "none", color: "inherit" }}
                    >
                      <div className="craft-related-thumb-wrap">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          alt={rel.name}
                          className="craft-related-thumb"
                          onError={() => markImgFailed(thumbUrl)}
                          src={resolveImgSrc(thumbUrl)}
                        />
                      </div>
                      <div className="craft-related-info">
                        <strong className="craft-related-name">
                          {rel.name}
                        </strong>
                        {rel.reason && (
                          <div style={{ fontSize: 11, color: "#0f766e", marginTop: 2 }}>
                            {rel.reason}
                          </div>
                        )}
                        <div className="craft-related-price-row">
                          <span className="craft-rel-price">
                            {formatVnd(rel.minPriceVnd)}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}

          {/* Box 2: Cùng người bán */}
          <div className="craft-sidebar-card">
            <div className="craft-sidebar-header-row">
              <h3>
                {tx(
                  `Cùng người bán ${shopDisplayName}`,
                  `More from ${shopDisplayName}`,
                )}
              </h3>
              <Link className="craft-sidebar-more-link" href={shopHref}>
                {tx("Xem thêm", "View all")}
              </Link>
            </div>

            <div className="craft-related-products-list">
              {otherShopProducts.length === 0 ? (
                <p style={{ fontSize: 12.5, color: "#64748b", margin: 0 }}>
                  {tx(
                    `Chưa có thêm sản phẩm khác từ ${shopDisplayName}.`,
                    `No other products from ${shopDisplayName} yet.`,
                  )}
                </p>
              ) : (
                otherShopProducts.map((rel) => {
                  const thumbUrl = rel.imageUrls?.[0] ?? FALLBACK_PLACEHOLDER;
                  return (
                    <Link
                      className="craft-related-item"
                      href={`/products/${rel.productId}`}
                      key={rel.productId}
                      onClick={() =>
                        trackProductBehaviorEvent({
                          type: "product.clicked.v1",
                          productId: rel.productId,
                          skuId: rel.defaultSkuId,
                        })
                      }
                      style={{ textDecoration: "none", color: "inherit" }}
                    >
                      <div className="craft-related-thumb-wrap">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          alt={rel.name}
                          className="craft-related-thumb"
                          onError={() => markImgFailed(thumbUrl)}
                          src={resolveImgSrc(thumbUrl)}
                        />
                      </div>
                      <div className="craft-related-info">
                        <strong className="craft-related-name">
                          {rel.name}
                        </strong>
                        <div className="craft-related-price-row">
                          <span className="craft-rel-price">
                            {formatVnd(rel.minPriceVnd)}
                          </span>
                        </div>
                      </div>
                    </Link>
                  );
                })
              )}
            </div>
          </div>
        </aside>
      </div>

      {/* Sticky Mobile Bottom Bar */}
      {!isAdmin && (
        <div className="craft-pdp-mobile-bar">
          <button
            className="craft-mobile-btn-add"
            disabled={isAdding || isOutOfStock}
            onClick={() => handleAddToCart(false)}
            type="button"
          >
            <svg
              fill="none"
              height="18"
              stroke="currentColor"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="18"
            >
              <circle cx="9" cy="21" r="1" />
              <circle cx="20" cy="21" r="1" />
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
            </svg>
            <span>
              {isOutOfStock
                ? tx("Hết hàng", "Out of stock")
                : tx("Thêm giỏ", "Add to Cart")}
            </span>
          </button>
          <button
            className="craft-mobile-btn-buy"
            disabled={isAdding || isOutOfStock}
            onClick={() => handleAddToCart(true)}
            type="button"
          >
            <span>
              {isOutOfStock
                ? tx("Hết hàng", "Out of stock")
                : tx("Mua ngay", "Buy Now")}
            </span>
          </button>
        </div>
      )}
    </div>
  );
}
