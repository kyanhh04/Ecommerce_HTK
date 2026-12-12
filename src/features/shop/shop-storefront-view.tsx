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

import React, { useEffect, useMemo, useState } from "react";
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
  isFreeshipVoucher,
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
import { translateCategoryName, useI18n, type SupportedLocale } from "@/lib/i18n/client";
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

function formatShopTenure(createdAt?: string, locale: SupportedLocale = "vi"): string {
  if (!createdAt) return locale === "en" ? "New Store" : "Gian hàng mới";
  const diffDays = Math.max(
    1,
    Math.floor((Date.now() - Date.parse(createdAt)) / (24 * 3600 * 1000)),
  );
  if (diffDays < 30) {
    return locale === "en" ? `${diffDays}d` : `${diffDays} Ngày`;
  }
  if (diffDays < 365) {
    const months = Math.floor(diffDays / 30);
    return locale === "en" ? `${months} mo` : `${months} Tháng`;
  }
  const years = Math.floor(diffDays / 365);
  return locale === "en"
    ? `${years} ${years === 1 ? "Year" : "Years"}`
    : `${years} Năm`;
}

type SortMode = "POPULAR" | "BEST_SELLING" | "NEWEST";
type PriceOrder = "DEFAULT" | "ASC" | "DESC";

const PAGE_SIZE = 8;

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
  const [priceOrder, setPriceOrder] = useState<PriceOrder>("DEFAULT");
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
          fetchShopProducts(resolvedShop.id, 1, 60),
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
          const items = prodPage.items ?? [];
          setProducts(items);
          setTotalListedProducts(prodPage.total ?? items.length);
          setShopVouchers(voucherPage.items ?? []);
          if (followStatus) {
            setIsFollowing(Boolean(followStatus.following));
            setShop((prev) =>
              prev ? { ...prev, followerCount: followStatus.followerCount } : prev,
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
  }, [slugOrId]);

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
        categoryNameMap.get(categoryId) ?? tx("Sản phẩm khác", "Other Products"),
        locale,
      ),
      count,
    }));
  }, [products, categoryNameMap, locale, tx]);

  const vouchers = shopVouchers;

  const filteredProducts = useMemo(() => {
    const keyword = searchQuery.trim().toLowerCase();
    let list = products.filter((p) => {
      if (activeTab !== "ALL" && activeTab !== "PROFILE" && p.categoryId !== activeTab) {
        return false;
      }
      if (keyword && !p.name.toLowerCase().includes(keyword)) {
        return false;
      }
      return true;
    });

    if (priceOrder === "ASC") {
      list = [...list].sort((a, b) => a.minPriceVnd - b.minPriceVnd);
    } else if (priceOrder === "DESC") {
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
  }, [products, activeTab, searchQuery, sortMode, priceOrder]);

  const totalShopSold = useMemo(
    () => products.reduce((sum, item) => sum + (item.soldCount ?? 0), 0),
    [products],
  );

  const primaryShippingFrom = useMemo(
    () => products.find((p) => p.shippingFrom)?.shippingFrom ?? null,
    [products],
  );

  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedProducts = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredProducts.slice(start, start + PAGE_SIZE);
  }, [filteredProducts, safePage]);

  const coverImage =
    products[0]?.imageUrls?.[0] || shop?.logoUrl || "/images/hero-collection-clean.jpg";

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
      router.push(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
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
          : tx("Không thể cập nhật theo dõi shop.", "Could not update follow status."),
      );
    } finally {
      setIsFollowBusy(false);
    }
  };

  const handleSaveVoucher = async (voucher: VoucherRecord) => {
    if (voucher.claimedByMe) {
      navigator.clipboard?.writeText(voucher.code).catch(() => { });
      showToast(tx(`Đã sao chép mã ${voucher.code}`, `Copied code ${voucher.code}`));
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
      router.push(`/login?redirect=${encodeURIComponent(window.location.pathname)}`);
      return;
    }
    const token = getSessionAccessToken(session);
    setClaimingId(voucher.id);
    try {
      const updated = await claimVoucher(voucher.id, token);
      setShopVouchers((prev) =>
        prev.map((item) => (item.id === voucher.id ? updated : item)),
      );
      navigator.clipboard?.writeText(voucher.code).catch(() => { });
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
          : tx("Không thể lưu voucher lúc này.", "Unable to save voucher right now."),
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
            tag: shop.verifiedAt
              ? tx("Chính hãng", "Official")
              : tx("Shop Uy Tín", "Trusted Shop"),
          }
          : undefined,
      });
      showCartToast({
        productName: added.productName,
        variantName: added.variantName,
        quantity: added.quantity,
      });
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
      <div className="sf-page-root">
        <div className="sf-container">
          <div className="sf-empty-state">
            {tx(
              "Đang tải thông tin gian hàng từ cơ sở dữ liệu...",
              "Loading shop information...",
            )}
          </div>
        </div>
      </div>
    );
  }

  if (!shop) {
    return (
      <div className="sf-page-root">
        <div className="sf-container">
          <div className="sf-empty-state">
            <h1 style={{ fontSize: 20, margin: "0 0 8px", color: "#0f172a" }}>
              {tx("Không tìm thấy gian hàng", "Shop not found")}
            </h1>
            <p style={{ margin: "0 0 16px" }}>
              {tx(
                "Gian hàng bạn đang tìm không tồn tại hoặc tạm thời ngừng hoạt động.",
                "The shop you are looking for does not exist or is temporarily inactive.",
              )}
            </p>
            <Link className="sf-follow-btn" href="/shops" style={{ textDecoration: "none" }}>
              {tx("Xem danh sách gian hàng", "Browse all shops")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const displayedFollowers = shop.followerCount;

  return (
    <div className="sf-page-root">
      <CartAddedToast toast={cartToast} />

      <div className="sf-container">
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb" className="sf-breadcrumb">
          <Link href="/">{tx("Trang chủ", "Home")}</Link>
          <span>/</span>
          <Link href="/shops">{tx("Gian hàng chính hãng", "Official Shops")}</Link>
          <span>/</span>
          <span className="sf-breadcrumb-current">{shop.name}</span>
        </nav>

        {/* Shop Hero Banner + Stats Strip */}
        <section
          aria-label={tx("Thông tin gian hàng", "Shop information")}
          className="sf-hero-card"
        >
          <div className="sf-hero-cover">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img alt={shop.name} className="sf-hero-cover-img" src={coverImage} />
            <div className="sf-hero-scrim" />

            <div className="sf-hero-top-row">
              <div className="sf-hero-badges">
                <span className="sf-hero-badge">
                  <span className="sf-hero-badge-dot" />
                  <span>
                    {shop.verifiedAt
                      ? tx("Gian Hàng Chính Hãng", "Official Store")
                      : tx("Gian Hàng Đang Hoạt Động", "Active Store")}
                  </span>
                </span>
                {(shop.verifiedAt || primaryShippingFrom) && (
                  <span className="sf-hero-badge">
                    <svg fill="none" height="13" stroke="#0f766e" strokeWidth="2" viewBox="0 0 24 24" width="13">
                      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                      <polyline points="9 12 11 14 15 10" />
                    </svg>
                    <span>
                      {primaryShippingFrom
                        ? tx(`Giao từ ${primaryShippingFrom}`, `Ships from ${primaryShippingFrom}`)
                        : tx("Đã xác thực gian hàng", "Verified Merchant")}
                    </span>
                  </span>
                )}
              </div>
            </div>

            <div className="sf-hero-main-row">
              <div className="sf-hero-identity">
                <div className="sf-shop-avatar-box">
                  {shop.logoUrl && !logoError ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      alt={shop.name}
                      className="sf-shop-avatar-img"
                      onError={() => setLogoError(true)}
                      src={shop.logoUrl}
                    />
                  ) : (
                    <span>{shop.name.trim().charAt(0).toUpperCase()}</span>
                  )}
                </div>

                <div className="sf-shop-title-wrap">
                  <h1 className="sf-shop-name">{shop.name}</h1>
                  <p className="sf-shop-subline">
                    <span>@{shop.slug}</span>
                    <span>•</span>
                    <span>
                      {shop.description ||
                        tx(
                          "Gian hàng chính hãng với chính sách đồng kiểm COD minh bạch",
                          "Official store supporting transparent COD inspection",
                        )}
                    </span>
                  </p>
                </div>
              </div>

              <div className="sf-hero-actions">
                <button
                  className={`sf-follow-btn ${isFollowing ? "is-following" : ""}`}
                  disabled={isFollowBusy}
                  onClick={() => void handleToggleFollow()}
                  type="button"
                >
                  <svg fill="none" height="15" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" width="15">
                    {isFollowing ? (
                      <polyline points="20 6 9 17 4 12" />
                    ) : (
                      <>
                        <line x1="12" x2="12" y1="5" y2="19" />
                        <line x1="5" x2="19" y1="12" y2="12" />
                      </>
                    )}
                  </svg>
                  <span>
                    {isFollowing
                      ? tx("Đang theo dõi", "Following")
                      : tx("Theo dõi Shop", "Follow Shop")}
                  </span>
                  <span className="sf-follow-count">
                    {formatFollowerCount(displayedFollowers)}
                  </span>
                </button>

                <Link
                  className="sf-chat-btn"
                  href={buildShopChatHref({
                    shopId: shop.id,
                    shopName: shop.name,
                    shopSlug: shop.slug,
                  })}
                  style={{ textDecoration: "none" }}
                >
                  <svg fill="none" height="15" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="15">
                    <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  </svg>
                  <span>{tx("Chat với người bán", "Chat with Seller")}</span>
                </Link>
              </div>
            </div>
          </div>

          <div className="sf-stats-grid">
            <div className="sf-stat-cell">
              <div className="sf-stat-icon">
                <svg fill="none" height="17" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="17">
                  <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                </svg>
              </div>
              <div>
                <div className="sf-stat-val">
                  {shop.ratingAvg.toFixed(1)} <span>/ 5.0</span>
                </div>
                <div className="sf-stat-label">
                  {formatFollowerCount(shop.ratingCount)} {tx("đánh giá", "reviews")}
                </div>
              </div>
            </div>

            <div className="sf-stat-cell">
              <div className="sf-stat-icon">
                <svg fill="none" height="17" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="17">
                  <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                  <line x1="3" x2="21" y1="6" y2="6" />
                </svg>
              </div>
              <div>
                <div className="sf-stat-val">{formatFollowerCount(totalShopSold)}</div>
                <div className="sf-stat-label">
                  {tx("Lượt mua tích lũy", "Total Units Sold")}
                </div>
              </div>
            </div>

            <div className="sf-stat-cell">
              <div className="sf-stat-icon">
                <svg fill="none" height="17" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="17">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                </svg>
              </div>
              <div>
                <div className="sf-stat-val">{formatFollowerCount(shop.followerCount)}</div>
                <div className="sf-stat-label">
                  {tx("Người theo dõi", "Followers")}
                </div>
              </div>
            </div>

            <div className="sf-stat-cell">
              <div className="sf-stat-icon">
                <svg fill="none" height="17" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="17">
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                </svg>
              </div>
              <div>
                <div className="sf-stat-val">{formatShopTenure(shop.createdAt, locale)}</div>
                <div className="sf-stat-label">
                  {shop.verifiedAt
                    ? tx("Đã xác thực uy tín", "Verified Tenure")
                    : tx("Thời gian tham gia", "Joined Tenure")}
                </div>
              </div>
            </div>

            <div className="sf-stat-cell">
              <div className="sf-stat-icon">
                <svg fill="none" height="17" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="17">
                  <path d="M21 8v13H3V8" />
                  <path d="M1 3h22v5H1z" />
                </svg>
              </div>
              <div>
                <div className="sf-stat-val">{totalListedProducts}</div>
                <div className="sf-stat-label">
                  {tx(`${shopCategoryTabs.length} danh mục`, `${shopCategoryTabs.length} categories`)}
                </div>
              </div>
            </div>

            <div className="sf-stat-cell">
              <div className="sf-stat-icon">
                <svg fill="none" height="17" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="17">
                  <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                </svg>
              </div>
              <div>
                <div className="sf-stat-val">{vouchers.length}</div>
                <div className="sf-stat-label">
                  {tx("Mã ưu đãi đang mở", "Active Vouchers")}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Shop Vouchers */}
        <section
          aria-label={tx("Ưu đãi gian hàng", "Shop Promotions")}
          className="sf-voucher-card"
        >
          <div className="sf-section-head">
            <h2 className="sf-section-title">
              <svg fill="none" height="18" stroke="#0f766e" strokeWidth="2" viewBox="0 0 24 24" width="18">
                <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                <line x1="7" x2="7.01" y1="7" y2="7" />
              </svg>
              <span>
                {tx("Mã Giảm Giá & Ưu Đãi Gian Hàng", "Shop Vouchers & Deals")}
              </span>
            </h2>
            <span className="sf-section-hint">
              {tx(
                "Thu thập mã trước khi đặt đơn để tiết kiệm tối đa",
                "Claim vouchers before checkout for maximum savings",
              )}
            </span>
          </div>

          {vouchers.length === 0 ? (
            <div style={{ fontSize: 13.5, color: "#64748b", padding: "6px 0" }}>
              {tx(
                "Gian hàng hiện chưa có mã giảm giá nào đang mở phát.",
                "This shop does not have any active public vouchers right now.",
              )}
            </div>
          ) : (
            <div className="sf-voucher-grid">
              {vouchers.map((v) => {
                const saved = Boolean(v.claimedByMe);
                const shipping = isFreeshipVoucher(v);
                return (
                  <div className="sf-voucher-ticket" key={v.id}>
                    <div className="sf-voucher-left">
                      <div className={`sf-voucher-badge ${shipping ? "is-shipping" : ""}`}>
                        {shipping ? (
                          <svg fill="none" height="20" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" width="20">
                            <rect height="11" rx="1" width="13" x="1" y="4" />
                            <path d="M14 8h4l3 3v4h-7V8z" />
                            <circle cx="5.5" cy="17.5" r="2.5" />
                            <circle cx="17.5" cy="17.5" r="2.5" />
                          </svg>
                        ) : (
                          <svg fill="none" height="20" stroke="currentColor" strokeWidth="1.9" viewBox="0 0 24 24" width="20">
                            <rect height="14" rx="2" width="20" x="2" y="5" />
                            <line x1="8" x2="8" y1="5" y2="19" />
                          </svg>
                        )}
                      </div>
                      <div>
                        <div className="sf-voucher-headline">
                          <span className="sf-voucher-amount">
                            {formatVoucherHeadline(v, locale)}
                          </span>
                          <span
                            className={`sf-voucher-code-pill ${shipping ? "is-shipping" : ""}`}
                          >
                            {tx("MÃ:", "CODE:")} {v.code}
                          </span>
                        </div>
                        <div className="sf-voucher-desc">
                          {formatVoucherSubtitle(v, locale)} · {tx("HSD:", "EXP:")}{" "}
                          {formatVoucherExpiry(v.endsAt, locale)}
                          {typeof v.remainingTotal === "number"
                            ? tx(
                              ` · Còn ${v.remainingTotal} lượt`,
                              ` · ${v.remainingTotal} left`,
                            )
                            : ""}
                        </div>
                      </div>
                    </div>
                    {!isAdmin && (
                      <button
                        className={`sf-voucher-save-btn ${saved ? "is-saved" : ""}`}
                        disabled={claimingId === v.id}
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
            </div>
          )}
        </section>

        {/* Category Tabs + Search */}
        <div className="sf-toolbar-card">
          <div className="sf-cat-tabs">
            <button
              className={`sf-cat-tab ${activeTab === "ALL" ? "is-active" : ""}`}
              onClick={() => {
                setActiveTab("ALL");
                setPage(1);
              }}
              type="button"
            >
              {tx("Tất cả sản phẩm", "All Products")} ({products.length})
            </button>

            {shopCategoryTabs.map((cat) => (
              <button
                className={`sf-cat-tab ${activeTab === cat.categoryId ? "is-active" : ""}`}
                key={cat.categoryId}
                onClick={() => {
                  setActiveTab(cat.categoryId);
                  setPage(1);
                }}
                type="button"
              >
                {cat.name} ({cat.count})
              </button>
            ))}

            <button
              className={`sf-cat-tab ${activeTab === "PROFILE" ? "is-active" : ""}`}
              onClick={() => setActiveTab("PROFILE")}
              type="button"
            >
              {tx("Hồ sơ & Cam kết chất lượng", "Profile & Quality Guarantee")}
            </button>
          </div>

          <div className="sf-inshop-search">
            <svg fill="none" height="15" stroke="#64748b" strokeWidth="2" viewBox="0 0 24 24" width="15">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" x2="16.65" y1="21" y2="16.65" />
            </svg>
            <input
              aria-label={tx("Tìm kiếm tại gian hàng này", "Search in this shop")}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
                if (activeTab === "PROFILE") setActiveTab("ALL");
              }}
              placeholder={tx("Tìm kiếm tại gian hàng này...", "Search in this shop...")}
              type="text"
              value={searchQuery}
            />
          </div>
        </div>

        {activeTab === "PROFILE" ? (
          <section className="sf-profile-card">
            <div className="sf-profile-item">
              <div className="sf-profile-label">{tx("Tên gian hàng", "Shop Name")}</div>
              <div className="sf-profile-value">{shop.name}</div>
            </div>
            <div className="sf-profile-item">
              <div className="sf-profile-label">{tx("Đường dẫn gian hàng", "Shop URL")}</div>
              <div className="sf-profile-value">/shops/{shop.slug}</div>
            </div>
            <div className="sf-profile-item">
              <div className="sf-profile-label">{tx("Đánh giá trung bình", "Average Rating")}</div>
              <div className="sf-profile-value">
                {shop.ratingAvg.toFixed(1)} / 5.0 ({shop.ratingCount}{" "}
                {tx("lượt đánh giá", "reviews")})
              </div>
            </div>
            <div className="sf-profile-item">
              <div className="sf-profile-label">{tx("Trạng thái xác thực", "Verification Status")}</div>
              <div className="sf-profile-value">
                {shop.status === "ACTIVE"
                  ? tx("Đang hoạt động & đã xác thực", "Active & Verified")
                  : shop.status}
              </div>
            </div>
            <div className="sf-profile-item" style={{ gridColumn: "1 / -1" }}>
              <div className="sf-profile-label">{tx("Giới thiệu gian hàng", "About Shop")}</div>
              <div className="sf-profile-value" style={{ fontWeight: 500, lineHeight: 1.6 }}>
                {shop.description ||
                  tx(
                    "Gian hàng chính hãng cung cấp sản phẩm kiểm duyệt nguồn gốc, hỗ trợ kiểm tra kiện hàng trước khi thanh toán.",
                    "Official store offering origin-verified products with open-box package inspection before payment.",
                  )}
              </div>
            </div>
          </section>
        ) : (
          <>
            {/* Sort Toolbar */}
            <div className="sf-sort-bar">
              <div className="sf-sort-left">
                <span className="sf-sort-label">{tx("Sắp xếp theo:", "Sort by:")}</span>
                <button
                  className={`sf-sort-pill ${sortMode === "POPULAR" && priceOrder === "DEFAULT" ? "is-active" : ""}`}
                  onClick={() => {
                    setSortMode("POPULAR");
                    setPriceOrder("DEFAULT");
                  }}
                  type="button"
                >
                  {tx("Phổ biến nhất", "Popular")}
                </button>
                <button
                  className={`sf-sort-pill ${sortMode === "BEST_SELLING" && priceOrder === "DEFAULT" ? "is-active" : ""}`}
                  onClick={() => {
                    setSortMode("BEST_SELLING");
                    setPriceOrder("DEFAULT");
                  }}
                  type="button"
                >
                  {tx("Bán chạy", "Best Sellers")}
                </button>
                <button
                  className={`sf-sort-pill ${sortMode === "NEWEST" && priceOrder === "DEFAULT" ? "is-active" : ""}`}
                  onClick={() => {
                    setSortMode("NEWEST");
                    setPriceOrder("DEFAULT");
                  }}
                  type="button"
                >
                  {tx("Hàng mới về", "New Arrivals")}
                </button>
              </div>

              <div className="sf-sort-right">
                <select
                  aria-label={tx("Sắp xếp theo giá", "Sort by price")}
                  className="sf-price-select"
                  onChange={(e) => setPriceOrder(e.target.value as PriceOrder)}
                  value={priceOrder}
                >
                  <option value="DEFAULT">{tx("Giá: Mặc định", "Price: Default")}</option>
                  <option value="ASC">{tx("Giá: Thấp đến Cao", "Price: Low to High")}</option>
                  <option value="DESC">{tx("Giá: Cao đến Thấp", "Price: High to Low")}</option>
                </select>
                <span className="sf-count-note">
                  {tx(
                    `Hiển thị ${pagedProducts.length} trên ${filteredProducts.length} sản phẩm`,
                    `Showing ${pagedProducts.length} of ${filteredProducts.length} products`,
                  )}
                </span>
              </div>
            </div>

            {/* Product Grid */}
            {pagedProducts.length === 0 ? (
              <div className="sf-empty-state">
                {tx(
                  "Không tìm thấy sản phẩm phù hợp trong gian hàng này.",
                  "No matching products found in this shop.",
                )}
              </div>
            ) : (
              <div className="sf-product-grid">
                {pagedProducts.map((product) => {
                  const sold = product.soldCount ?? 0;
                  const productRating = product.ratingAvg ?? shop.ratingAvg;
                  const productRatingCount = product.ratingCount ?? 0;
                  const hasDiscount =
                    typeof product.originalPriceVnd === "number" &&
                    product.originalPriceVnd > product.minPriceVnd;
                  const catName = translateCategoryName(
                    categoryNameMap.get(product.categoryId) || shop.name,
                    locale,
                  );
                  return (
                    <article className="sf-product-card" key={product.productId}>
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
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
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
                        <span className="sf-prod-cat-chip">
                          <svg fill="none" height="11" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="11">
                            <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
                          </svg>
                          <span>{catName}</span>
                        </span>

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
                          <svg fill="#f59e0b" height="13" stroke="#f59e0b" viewBox="0 0 24 24" width="13">
                            <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                          </svg>
                          <span style={{ color: "#0f172a", fontWeight: 600 }}>
                            {productRating.toFixed(1)}
                          </span>
                          {productRatingCount > 0 && (
                            <span>({productRatingCount})</span>
                          )}
                          <span>•</span>
                          <span>
                            {tx("Đã bán", "Sold")} {sold.toLocaleString(locale === "en" ? "en-US" : "vi-VN")}
                          </span>
                        </div>

                        <div className="sf-prod-footer">
                          <div>
                            <div className="sf-price-caption">
                              {product.shippingFrom || tx("Giá niêm yết", "Listed Price")}
                            </div>
                            <div style={{ display: "flex", alignItems: "baseline", gap: 6, flexWrap: "wrap" }}>
                              <div className="sf-price-value">
                                {formatVnd(product.minPriceVnd)}
                              </div>
                              {hasDiscount && (
                                <span
                                  style={{
                                    fontSize: 11.5,
                                    color: "#94a3b8",
                                    textDecoration: "line-through",
                                  }}
                                >
                                  {formatVnd(product.originalPriceVnd!)}
                                </span>
                              )}
                            </div>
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
                              <svg fill="none" height="16" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24" width="16">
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
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  type="button"
                >
                  ‹
                </button>
                {Array.from({ length: totalPages }, (_, idx) => idx + 1).map(
                  (num) => (
                    <button
                      className={`sf-page-btn ${safePage === num ? "is-active" : ""}`}
                      key={num}
                      onClick={() => setPage(num)}
                      type="button"
                    >
                      {num}
                    </button>
                  ),
                )}
                <button
                  aria-label={tx("Trang sau", "Next page")}
                  className="sf-page-btn"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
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

