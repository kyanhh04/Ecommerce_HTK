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

import React, { useEffect, useMemo, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import type { Category, ProductSummary } from "@/features/catalog/types";
import { trackProductBehaviorEvent } from "@/features/catalog/recommendation-client";
import { addProductSummaryToCart } from "@/features/order/cart-client";
import { CartAddedToast, useCartToast } from "@/features/order/cart-toast";
import {
  claimVoucher,
  formatVoucherExpiry,
  formatVoucherHeadline,
  formatVoucherSubtitle,
  listShopPublicVouchers,
  type VoucherRecord,
} from "@/features/promotion/voucher-client";
import { buildShopChatHref } from "@/features/messaging/messaging-client";
import {
  getSessionAccessToken,
  getStoredSession,
  hasAuthSession,
} from "@/features/user/auth-client";
import { useIsAdminSession } from "@/features/user/use-role-policy";
import { formatVnd } from "@/lib/format";
import { toast as globalToast } from "@/lib/toast";
import {
  translateCategoryName,
  useI18n,
  type SupportedLocale,
} from "@/lib/i18n/client";
import {
  fetchCatalogCategories,
  fetchShopBySlugOrId,
  fetchShopProducts,
  followShop,
  getShopFollowStatus,
  unfollowShop,
  type PublicShopRecord,
} from "./shop-storefront-client";
import "@/styles/shop-storefront.css";

interface ShopStorefrontViewProps {
  slugOrId: string;
}

function formatShopTenure(
  createdAt?: string,
  locale: SupportedLocale = "vi",
): string {
  if (!createdAt) return locale === "en" ? "New Store" : "Gian hàng mới";
  const diffDays = Math.max(
    1,
    Math.floor((Date.now() - Date.parse(createdAt)) / (24 * 3600 * 1000)),
  );
  if (diffDays < 30) {
    return locale === "en" ? `${diffDays}d` : `${diffDays} ngày`;
  }
  if (diffDays < 365) {
    const months = Math.floor(diffDays / 30);
    return locale === "en" ? `${months} mo` : `${months} tháng`;
  }
  const years = Math.floor(diffDays / 365);
  return locale === "en"
    ? `${years} ${years === 1 ? "Year" : "Years"}`
    : `${years} năm`;
}

type SortMode = "POPULAR" | "BEST_SELLING" | "NEWEST" | "ASC" | "DESC";

const PAGE_SIZE = 10;

function formatFollowerCount(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1).replace(/\.0$/, "")}k`;
  }
  return String(count);
}

export function ShopStorefrontView({ slugOrId }: ShopStorefrontViewProps) {
  const router = useRouter();
  const { locale, tx } = useI18n();
  const isAdmin = useIsAdminSession();
  const [shop, setShop] = useState<PublicShopRecord | null>(null);
  const [products, setProducts] = useState<ProductSummary[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [logoError, setLogoError] = useState(false);

  const [isFollowing, setIsFollowing] = useState(false);
  const [isFollowBusy, setIsFollowBusy] = useState(false);
  const [totalListedProducts, setTotalListedProducts] = useState(0);
  const [shopVouchers, setShopVouchers] = useState<VoucherRecord[]>([]);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<string>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortMode, setSortMode] = useState<SortMode>("POPULAR");
  const [showProfile, setShowProfile] = useState(false);
  const [productsFailed, setProductsFailed] = useState(false);
  const [retry, setRetry] = useState(0);
  const [page, setPage] = useState(1);

  const { cartToast, showCartToast } = useCartToast();

  const showToast = (msg: string) => {
    globalToast.show(msg);
  };

  useEffect(() => {
    let active = true;
    const load = async () => {
      setIsLoading(true);
      const [resolvedShop, cats] = await Promise.all([
        fetchShopBySlugOrId(slugOrId),
        fetchCatalogCategories(),
      ]);
      if (!active) return;

      setCategories(cats);
      setShop(resolvedShop);
      setLogoError(false);
      setIsFollowing(false);

      if (resolvedShop?.id) {
        const session = getStoredSession();
        const isSignedIn = hasAuthSession(session);
        const token = getSessionAccessToken(session);
        const [prodPage, voucherPage, followStatus] = await Promise.all([
          fetchShopProducts(resolvedShop.id, 1, 60, {
            throwOnError: true,
          }).catch(() => null),
          listShopPublicVouchers(resolvedShop.id, 1, 20, token).catch(() => ({
            items: [],
            total: 0,
            page: 1,
            pageSize: 20,
          })),
          isSignedIn
            ? getShopFollowStatus(resolvedShop.id, token).catch(() => null)
            : Promise.resolve(null),
        ]);
        if (active) {
          setProductsFailed(!prodPage);
          const items = prodPage?.items ?? [];
          setProducts(items);
          setTotalListedProducts(prodPage?.total ?? items.length);
          setShopVouchers(voucherPage.items ?? []);
          if (followStatus) {
            setIsFollowing(Boolean(followStatus.following));
            setShop((prev) =>
              prev
                ? { ...prev, followerCount: followStatus.followerCount }
                : prev,
            );
          }
        }
      } else if (active) {
        setProducts([]);
        setTotalListedProducts(0);
        setShopVouchers([]);
      }
      if (active) setIsLoading(false);
    };

    void load();
    return () => {
      active = false;
    };
  }, [slugOrId, retry]);

  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.categoryId, c.name);
    }
    return map;
  }, [categories]);

  const shopCategoryTabs = useMemo(() => {
    const counts = new Map<string, number>();
    for (const p of products) {
      counts.set(p.categoryId, (counts.get(p.categoryId) ?? 0) + 1);
    }
    return [...counts.entries()].map(([categoryId, count]) => ({
      categoryId,
      name: translateCategoryName(
        categoryNameMap.get(categoryId) ??
          tx("Sản phẩm khác", "Other Products"),
        locale,
      ),
      count,
    }));
  }, [products, categoryNameMap, locale, tx]);

  const vouchers = shopVouchers;

  const filteredProducts = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    let list = products.filter((p) => {
      if (activeTab !== "ALL" && p.categoryId !== activeTab) {
        return false;
      }
      if (keyword && !p.name.toLowerCase().includes(keyword)) {
        return false;
      }
      return true;
    });

    if (sortMode === "ASC") {
      list = [...list].sort((a, b) => a.minPriceVnd - b.minPriceVnd);
    } else if (sortMode === "DESC") {
      list = [...list].sort((a, b) => b.minPriceVnd - a.minPriceVnd);
    } else if (sortMode === "BEST_SELLING") {
      list = [...list].sort((a, b) => (b.soldCount ?? 0) - (a.soldCount ?? 0));
    } else if (sortMode === "NEWEST") {
      list = [...list].sort((a, b) => {
        const tB = b.createdAt ? Date.parse(b.createdAt) : 0;
        const tA = a.createdAt ? Date.parse(a.createdAt) : 0;
        return tB - tA;
      });
    } else {
      list = [...list].sort(
        (a, b) =>
          (b.ratingAvg ?? 0) * 100 +
          (b.soldCount ?? 0) -
          ((a.ratingAvg ?? 0) * 100 + (a.soldCount ?? 0)),
      );
    }

    return list;
  }, [products, activeTab, searchQuery, sortMode]);

  const totalShopSold = useMemo(
    () => products.reduce((sum, item) => sum + (item.soldCount ?? 0), 0),
    [products],
  );

  const primaryShippingFrom = useMemo(
    () => products.find((p) => p.shippingFrom)?.shippingFrom ?? null,
    [products],
  );

  const totalPages = Math.max(
    1,
    Math.ceil(filteredProducts.length / PAGE_SIZE),
  );
  const safePage = Math.min(page, totalPages);
  const toolbar = useRef<HTMLDivElement>(null);
  const firstPage = Math.max(1, Math.min(safePage - 2, totalPages - 3));
  const changePage = (next: number) => {
    setPage(next);
    toolbar.current?.scrollIntoView({ block: "start" });
  };
  const pagedProducts = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, safePage]);

  const coverImage =
    products[0]?.imageUrls?.[0] ||
    shop?.logoUrl ||
    "/images/hero-collection-clean.jpg";

  const handleToggleFollow = async () => {
    if (!shop || isFollowBusy) return;
    const session = getStoredSession();
    if (!hasAuthSession(session)) {
      showToast(
        tx(
          "Vui lòng đăng nhập để theo dõi gian hàng.",
          "Please sign in to follow this shop.",
        ),
      );
      router.push(
        `/login?redirect=${encodeURIComponent(window.location.pathname)}`,
      );
      return;
    }
    const token = getSessionAccessToken(session);

    setIsFollowBusy(true);
    try {
      const result = isFollowing
        ? await unfollowShop(shop.id, token)
        : await followShop(shop.id, token);
      setIsFollowing(Boolean(result.following));
      setShop((prev) =>
        prev ? { ...prev, followerCount: result.followerCount } : prev,
      );
      showToast(
        result.following
          ? tx(`Đã theo dõi ${shop.name}`, `Following ${shop.name}`)
          : tx(`Đã bỏ theo dõi ${shop.name}`, `Unfollowed ${shop.name}`),
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx(
              "Không thể cập nhật theo dõi shop.",
              "Could not update follow status.",
            ),
      );
    } finally {
      setIsFollowBusy(false);
    }
  };

  const handleSaveVoucher = async (voucher: VoucherRecord) => {
    if (voucher.claimedByMe) {
      navigator.clipboard?.writeText(voucher.code).catch(() => {});
      showToast(
        tx(`Đã sao chép mã ${voucher.code}`, `Copied code ${voucher.code}`),
      );
      return;
    }
    const session = getStoredSession();
    if (!hasAuthSession(session)) {
      showToast(
        tx(
          "Vui lòng đăng nhập để lưu voucher vào ví.",
          "Please sign in to save this voucher to your wallet.",
        ),
      );
      router.push(
        `/login?redirect=${encodeURIComponent(window.location.pathname)}`,
      );
      return;
    }
    const token = getSessionAccessToken(session);
    setClaimingId(voucher.id);
    try {
      const updated = await claimVoucher(voucher.id, token);
      setShopVouchers((prev) =>
        prev.map((item) => (item.id === voucher.id ? updated : item)),
      );
      navigator.clipboard?.writeText(voucher.code).catch(() => {});
      showToast(
        tx(
          `Đã lưu mã ưu đãi ${voucher.code} vào Kho Voucher!`,
          `Saved voucher ${voucher.code} to your Voucher Wallet!`,
        ),
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx(
              "Không thể lưu voucher lúc này.",
              "Unable to save voucher right now.",
            ),
      );
    } finally {
      setClaimingId(null);
    }
  };

  const handleAddToCart = async (product: ProductSummary) => {
    trackProductBehaviorEvent({
      type: "cart.add-clicked.v1",
      productId: product.productId,
      skuId: product.defaultSkuId,
    });
    try {
      const added = await addProductSummaryToCart(product, {
        shop: shop
          ? {
              id: shop.id,
              name: shop.name,
              slug: shop.slug,
              logoUrl: shop.logoUrl,
            }
          : undefined,
      });
      showCartToast(added);
    } catch {
      showToast(
        tx(
          "Không thể thêm sản phẩm vào giỏ hàng",
          "Could not add product to cart",
        ),
      );
    }
  };

  if (isLoading) {
    return (
      <div className="sf-page-root sf-storefront">
        <div className="sf-container">
          <div
            className="sf-loading"
            role="status"
            aria-label={tx("Đang tải gian hàng", "Loading shop")}
          >
            <div />
            <div className="sf-product-grid">
              {Array.from({ length: 5 }, (_, i) => (
                <span key={i} />
              ))}
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="sf-page-root sf-storefront">
        <div className="sf-container">
          <div className="sf-empty-state">
            <h1>{tx("Không tìm thấy gian hàng", "Shop not found")}</h1>
            <p style={{ margin: "0 0 16px" }}>
              {tx(
                "Gian hàng bạn đang tìm không tồn tại hoặc tạm thời ngừng hoạt động.",
                "The shop you are looking for does not exist or is temporarily inactive.",
              )}
            </p>
            <button
              className="sf-action"
              type="button"
              onClick={() => setRetry(retry + 1)}
            >
              {tx("Thử lại", "Retry")}
            </button>{" "}
            <Link className="sf-action" href="/shops">
              {tx("Xem danh sách gian hàng", "Browse all shops")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const rating = (value: number) =>
    value.toLocaleString(locale === "en" ? "en-US" : "vi-VN", {
      minimumFractionDigits: 1,
      maximumFractionDigits: 1,
    });
  const resetFilters = () => {
    setActiveTab("ALL");
    setSearchQuery("");
    setPage(1);
  };

  return (
    <div className="sf-page-root sf-storefront">
      <CartAddedToast toast={cartToast} />

      <div className="sf-container">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="sf-breadcrumb">
          <Link href="/">{tx("Trang chủ", "Home")}</Link>
          <span>/</span>
          <Link href="/shops">{tx("Gian hàng", "Shops")}</Link>
          <span>/</span>
          <span className="sf-breadcrumb-current">{shop.name}</span>
        </nav>

        {/* Shop Hero Banner + Stats Strip */}
        <section
          aria-label={tx("Thông tin gian hàng", "Shop information")}
          className="sf-hero-card"
        >
          <Image
            alt=""
            className="sf-hero-cover-img"
            src={coverImage}
            fill
            unoptimized
            loading="eager"
          />
          <div className="sf-hero-identity">
            <div className="sf-avatar">
              {shop.logoUrl && !logoError ? (
                <Image
                  alt=""
                  fill
                  unoptimized
                  onError={() => setLogoError(true)}
                  src={shop.logoUrl}
                />
              ) : (
                shop.name.trim().charAt(0).toUpperCase()
              )}
            </div>
            <div className="sf-shop-title-wrap">
              <h1>{shop.name}</h1>
              <div className="sf-shop-subline">
                <span className={primaryShippingFrom ? "sf-handle" : undefined}>
                  @{shop.slug}
                  {primaryShippingFrom && " · "}
                </span>
                {primaryShippingFrom && (
                  <>
                    {tx(
                      `Giao từ ${primaryShippingFrom}`,
                      `Ships from ${primaryShippingFrom}`,
                    )}
                  </>
                )}
              </div>
            </div>
            {shop.description && <p>{shop.description}</p>}
          </div>
          <div className="sf-hero-actions">
            <button
              className="sf-action"
              aria-pressed={isFollowing}
              disabled={isFollowBusy}
              onClick={() => void handleToggleFollow()}
              type="button"
            >
              {isFollowing
                ? tx("Đang theo dõi", "Following")
                : tx("Theo dõi", "Follow")}
            </button>
            <Link
              className="sf-action sf-chat-btn"
              href={buildShopChatHref({
                shopId: shop.id,
                shopName: shop.name,
                shopSlug: shop.slug,
              })}
            >
              {tx("Nhắn tin", "Message")}
            </Link>
          </div>
          <div className="sf-stats-grid">
            <span>
              <strong>{rating(shop.ratingAvg)}/5</strong>{" "}
              {formatFollowerCount(shop.ratingCount)}{" "}
              {tx("đánh giá", "reviews")}
            </span>
            {!productsFailed && (
              <span>
                <strong>{formatFollowerCount(totalShopSold)}</strong>{" "}
                {tx("đã bán", "sold")}
              </span>
            )}
            <span>
              <strong>{formatFollowerCount(shop.followerCount)}</strong>{" "}
              {tx("người theo dõi", "followers")}
            </span>
            <span className="sf-tenure">
              {tx("Tham gia", "Joined")}{" "}
              <strong>{formatShopTenure(shop.createdAt, locale)}</strong>
            </span>
          </div>
        </section>

        {/* Shop Vouchers */}
        {vouchers.length > 0 && (
          <section
            aria-label={tx("Ưu đãi gian hàng", "Shop promotions")}
            className="sf-voucher-grid"
          >
            {vouchers.map((v) => {
              const saved = Boolean(v.claimedByMe);
              return (
                <div className="sf-voucher-ticket" key={v.id}>
                  <div className="sf-voucher-headline">
                    <strong>{formatVoucherHeadline(v, locale)}</strong>
                    <span>{v.code}</span>
                  </div>
                  <div className="sf-voucher-desc">
                    <div>{formatVoucherSubtitle(v, locale)}</div>
                    {tx("HSD:", "Expires:")}{" "}
                    {formatVoucherExpiry(v.endsAt, locale)}
                    {typeof v.remainingTotal === "number" &&
                      tx(
                        ` · Còn ${v.remainingTotal} lượt`,
                        ` · ${v.remainingTotal} left`,
                      )}
                  </div>
                  {!isAdmin && (
                    <button
                      className={`sf-action ${saved ? "is-saved" : ""}`}
                      disabled={claimingId !== null}
                      onClick={() => void handleSaveVoucher(v)}
                      type="button"
                    >
                      {claimingId === v.id
                        ? tx("Đang lưu...", "Saving...")
                        : saved
                          ? tx("Đã lưu", "Saved")
                          : tx("Lưu mã", "Save")}
                    </button>
                  )}
                </div>
              );
            })}
          </section>
        )}

        {/* Category Tabs + Search */}
        <div className="sf-toolbar-card" ref={toolbar}>
          <div className="sf-tabs">
            <button
              type="button"
              aria-pressed={!showProfile}
              onClick={() => setShowProfile(false)}
            >
              {tx("Sản phẩm", "Products")}{" "}
              {!productsFailed && <span>({totalListedProducts})</span>}
            </button>
            <button
              type="button"
              aria-pressed={showProfile}
              onClick={() => setShowProfile(true)}
            >
              {tx("Giới thiệu", "About")}
            </button>
          </div>
          {!showProfile && !productsFailed && (
            <div className="sf-controls">
              <label className="sf-inshop-search">
                <svg
                  aria-hidden="true"
                  fill="none"
                  height="18"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  viewBox="0 0 24 24"
                  width="18"
                >
                  <circle cx="11" cy="11" r="8" />
                  <path d="m21 21-4.35-4.35" />
                </svg>
                <input
                  aria-label={tx(
                    "Tìm kiếm tại gian hàng này",
                    "Search in this shop",
                  )}
                  onChange={(e) => {
                    setSearchQuery(e.target.value);
                    setPage(1);
                  }}
                  placeholder={tx("Tìm trong shop", "Search shop")}
                  type="search"
                  value={searchQuery}
                />
              </label>
              {/* Sort Toolbar */}
              <select
                aria-label={tx("Sắp xếp theo", "Sort by")}
                value={sortMode}
                onChange={(e) => {
                  setSortMode(e.target.value as SortMode);
                  setPage(1);
                }}
              >
                <option value="POPULAR">{tx("Phổ biến", "Popular")}</option>
                <option value="BEST_SELLING">
                  {tx("Bán chạy", "Best sellers")}
                </option>
                <option value="NEWEST">{tx("Mới nhất", "Newest")}</option>
                <option value="ASC">
                  {tx("Giá tăng dần", "Price: low to high")}
                </option>
                <option value="DESC">
                  {tx("Giá giảm dần", "Price: high to low")}
                </option>
              </select>
            </div>
          )}
        </div>

        {showProfile ? (
          <section className="sf-profile-card">
            <div className="sf-profile-item">
              <div className="sf-profile-label">
                {tx("Tên gian hàng", "Shop Name")}
              </div>
              <div className="sf-profile-value">{shop.name}</div>
            </div>
            <div className="sf-profile-item">
              <div className="sf-profile-label">
                {tx("Đường dẫn gian hàng", "Shop URL")}
              </div>
              <div className="sf-profile-value">/shops/{shop.slug}</div>
            </div>
            <div className="sf-profile-item">
              <div className="sf-profile-label">
                {tx("Đánh giá trung bình", "Average Rating")}
              </div>
              <div className="sf-profile-value">
                {rating(shop.ratingAvg)} / 5 ({shop.ratingCount}{" "}
                {tx("lượt đánh giá", "reviews")})
              </div>
            </div>
            <div className="sf-profile-item">
              <div className="sf-profile-label">
                {tx("Trạng thái xác thực", "Verification Status")}
              </div>
              <div className="sf-profile-value">
                {shop.verifiedAt
                  ? tx("Đã xác thực", "Verified")
                  : tx("Chưa xác thực", "Not verified")}
              </div>
            </div>
            <div className="sf-profile-item">
              <div className="sf-profile-label">
                {tx("Thời gian tham gia", "Member for")}
              </div>
              <div className="sf-profile-value">
                {formatShopTenure(shop.createdAt, locale)}
              </div>
            </div>
            <div className="sf-profile-item" style={{ gridColumn: "1 / -1" }}>
              <div className="sf-profile-label">
                {tx("Giới thiệu gian hàng", "About Shop")}
              </div>
              <div
                className="sf-profile-value"
                style={{ fontWeight: 500, lineHeight: 1.6 }}
              >
                {shop.description ||
                  tx(
                    "Gian hàng chưa cập nhật giới thiệu.",
                    "This shop has not added a description yet.",
                  )}
              </div>
            </div>
          </section>
        ) : productsFailed ? (
          <div className="sf-empty-state">
            <p>{tx("Không tải được sản phẩm.", "Could not load products.")}</p>
            <button
              type="button"
              className="sf-action"
              onClick={() => setRetry(retry + 1)}
            >
              {tx("Thử lại", "Retry")}
            </button>
          </div>
        ) : (
          <>
            {shopCategoryTabs.length > 0 && (
              <div
                className="sf-cat-tabs"
                role="group"
                aria-label={tx("Danh mục", "Categories")}
              >
                {[
                  {
                    categoryId: "ALL",
                    name: tx("Tất cả", "All"),
                    count: products.length,
                  },
                  ...shopCategoryTabs,
                ].map((cat) => (
                  <button
                    key={cat.categoryId}
                    type="button"
                    aria-pressed={activeTab === cat.categoryId}
                    onClick={() => {
                      setActiveTab(cat.categoryId);
                      setPage(1);
                    }}
                  >
                    {cat.name} <span>({cat.count})</span>
                  </button>
                ))}
              </div>
            )}
            {searchQuery.trim() && (
              <div className="sf-results" role="status">
                {tx(
                  `${filteredProducts.length} sản phẩm`,
                  `${filteredProducts.length} products`,
                )}
                <button type="button" onClick={resetFilters}>
                  {tx("Xóa bộ lọc", "Clear filters")}
                </button>
              </div>
            )}

            {/* Product Grid */}
            {pagedProducts.length === 0 ? (
              <div className="sf-empty-state">
                {products.length
                  ? tx("Không có sản phẩm phù hợp.", "No matching products.")
                  : tx(
                      "Gian hàng chưa có sản phẩm.",
                      "This shop has no products yet.",
                    )}
              </div>
            ) : (
              <div className="sf-product-grid">
                {pagedProducts.map((product) => {
                  const sold = product.soldCount ?? 0;
                  const hasDiscount =
                    typeof product.originalPriceVnd === "number" &&
                    product.originalPriceVnd > product.minPriceVnd;
                  return (
                    <article
                      className="sf-product-card"
                      key={product.productId}
                    >
                      <Link
                        className="sf-prod-img-link"
                        href={`/products/${product.productId}`}
                        onClick={() =>
                          trackProductBehaviorEvent({
                            type: "product.clicked.v1",
                            productId: product.productId,
                            skuId: product.defaultSkuId,
                          })
                        }
                      >
                        {product.originBadge && (
                          <span className="sf-prod-badge">
                            {product.originBadge}
                          </span>
                        )}
                        <Image
                          fill
                          unoptimized
                          alt={product.name}
                          className="sf-prod-img"
                          loading="lazy"
                          src={
                            product.imageUrls?.[0] ||
                            "/images/banner-craft-ceramics.jpg"
                          }
                        />
                      </Link>

                      <div className="sf-prod-body">
                        <Link
                          className="sf-prod-title"
                          href={`/products/${product.productId}`}
                          onClick={() =>
                            trackProductBehaviorEvent({
                              type: "product.clicked.v1",
                              productId: product.productId,
                              skuId: product.defaultSkuId,
                            })
                          }
                          title={product.name}
                        >
                          {product.name}
                        </Link>

                        <div className="sf-prod-meta">
                          {product.ratingAvg != null &&
                            !!product.ratingCount && (
                              <span>{rating(product.ratingAvg)}/5 · </span>
                            )}
                          {tx("Đã bán", "Sold")}{" "}
                          {sold.toLocaleString(
                            locale === "en" ? "en-US" : "vi-VN",
                          )}
                        </div>
                        <div className="sf-prod-footer">
                          <div className="sf-price-value">
                            {formatVnd(product.minPriceVnd)}
                            {hasDiscount && (
                              <del>{formatVnd(product.originalPriceVnd!)}</del>
                            )}
                          </div>
                          {!isAdmin && (
                            <button
                              aria-label={tx(
                                `Thêm ${product.name} vào giỏ hàng`,
                                `Add ${product.name} to cart`,
                              )}
                              className="sf-add-cart-btn"
                              onClick={() => void handleAddToCart(product)}
                              title={tx("Thêm vào giỏ hàng", "Add to cart")}
                              type="button"
                            >
                              <svg
                                fill="none"
                                height="18"
                                stroke="currentColor"
                                strokeWidth="1.5"
                                viewBox="0 0 24 24"
                                width="18"
                              >
                                <circle cx="9" cy="21" r="1" />
                                <circle cx="20" cy="21" r="1" />
                                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                              </svg>
                            </button>
                          )}
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="sf-pagination">
                <button
                  aria-label={tx("Trang trước", "Previous page")}
                  className="sf-page-btn"
                  disabled={safePage <= 1}
                  onClick={() => changePage(safePage - 1)}
                  type="button"
                >
                  ‹
                </button>
                {Array.from(
                  { length: Math.min(totalPages, 4) },
                  (_, idx) => idx + firstPage,
                ).map((num) => (
                  <button
                    className={`sf-page-btn ${safePage === num ? "is-active" : ""}`}
                    aria-current={safePage === num ? "page" : undefined}
                    key={num}
                    onClick={() => changePage(num)}
                    type="button"
                  >
                    {num}
                  </button>
                ))}
                <button
                  aria-label={tx("Trang sau", "Next page")}
                  className="sf-page-btn"
                  disabled={safePage >= totalPages}
                  onClick={() => changePage(safePage + 1)}
                  type="button"
                >
                  ›
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
