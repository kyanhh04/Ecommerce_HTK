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
import { useRouter } from "next/navigation";
import { LogoutConfirmModal } from "@/components/logout-confirm-modal";
import { getStoredSession, logoutUser } from "@/features/user/auth-client";
import { GatewayError, gatewayRequest } from "@/lib/api/client";
import { uploadMedia } from "@/lib/api/media";
import {
  translateCategoryName,
  useI18n,
  type SupportedLocale,
} from "@/lib/i18n/client";
import { formatVND } from "@/lib/format";
import { toast as globalToast } from "@/lib/toast";
import { listGatewayConversations } from "@/features/messaging/messaging-client";
import { SellerInboxPanel } from "./seller-inbox-panel";
import {
  getShopLoyalty,
  getShopLoyaltyReport,
  listShopDisputes,
  respondShopDispute,
} from "@/features/order/data";
import type {
  OrderDisputeSummary,
  ShopLoyaltyConfig,
  ShopLoyaltyReport,
} from "@/features/order/types";
import {
  adjustSellerInventory,
  cancelSellerOrder,
  CategoryItem,
  createProduct,
  createProductSku,
  createShopCategoryRequest,
  getCategories,
  getMyShop,
  getSellerInventory,
  getSellerOrders,
  getSellerProducts,
  getShopCategoryRequests,
  SellerCategoryRequest,
  SellerOrder,
  SellerProduct,
  SellerSku,
  SellerStockBalance,
  ShopDetail,
  updateMyShop,
  updateOrderStatus,
  updateSellerProduct,
  updateSellerProductSku,
} from "@/features/seller/seller-api";
import { SellerVoucherPanel } from "@/features/seller/seller-voucher-panel";
import {
  bookSellerShipment,
  cancelSellerShipment,
  getBookingStateLabel,
  getProviderDisplayName,
  getSellerOrderSettlement,
  getSellerShipmentEvents,
  getSellerShipmentLabel,
  getSettlementStateLabel,
  getShipmentStatusLabel,
  getSkuShippingProfile,
  isCarrierSimulatorEnabled,
  listSellerShipments,
  saveSkuShippingProfile,
  type SellerOrderSettlement,
  type ShipmentEventItem,
  type ShipmentView,
  type ShippingLabelResult,
} from "@/features/shipping/shipping-client";
import "@/styles/seller.css";

interface SellerUserProfile {
  fullName?: string | null;
  avatarUrl?: string | null;
  phone?: string | null;
  email?: string | null;
}

interface I18nBundleResponse {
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

interface SellerDashboardViewProps {
  initialTab?: SellerTab;
}

type MonoIconName =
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

function MonoIcon({ name, size = 15 }: { name: MonoIconName; size?: number }) {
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

interface VariantOptionDraft {
  id: string;
  name: string;
  rawValues: string;
}

interface VariantDraft {
  id: string;
  name: string;
  price: string;
  stock: string;
  imageUrl?: string;
  attributes?: Record<string, string>;
}

const FALLBACK_PRODUCT_IMAGE =
  "https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=600&auto=format&fit=crop&q=80";

function formatShortOrderId(shopOrderId: string): string {
  const clean = shopOrderId.trim().toUpperCase();
  if (clean.length <= 10) return `#${clean}`;
  return `#${clean.slice(0, 4)}-${clean.slice(-4)}`;
}

function formatDateTimeLocale(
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

function getOrderStatusMeta(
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

export function SellerDashboardView({
  initialTab = "overview",
}: SellerDashboardViewProps) {
  const router = useRouter();
  const { locale, tx } = useI18n();
  const [activeTab, setActiveTab] = useState<SellerTab>(initialTab);

  const showToast = useCallback((msg: string) => {
    globalToast.show(msg);
  }, []);

  const [platformName, setPlatformName] = useState("...");
  const [shopRecord, setShopRecord] = useState<ShopDetail | null>(null);
  const [shopAuthState, setShopAuthState] = useState<
    "LOADING" | "UNAUTHENTICATED" | "NO_SHOP" | "READY"
  >("LOADING");
  const [userProfile, setUserProfile] = useState<SellerUserProfile | null>(null);
  const [logoLoadError, setLogoLoadError] = useState(false);

  // Real data states from Backend APIs
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [inventory, setInventory] = useState<SellerStockBalance[]>([]);
  const [orders, setOrders] = useState<SellerOrder[]>([]);
  const [sellerShipmentsByOrder, setSellerShipmentsByOrder] = useState<
    Record<string, ShipmentView>
  >({});
  const [disputes, setDisputes] = useState<OrderDisputeSummary[]>([]);
  const [unreadChatCount, setUnreadChatCount] = useState(0);
  const [disputeNoteById, setDisputeNoteById] = useState<Record<string, string>>({});
  const [respondingDisputeId, setRespondingDisputeId] = useState<string | null>(null);
  const [shopLoyalty, setShopLoyalty] = useState<ShopLoyaltyConfig | null>(null);
  const [shopLoyaltyReport, setShopLoyaltyReport] =
    useState<ShopLoyaltyReport | null>(null);
  const [categories, setCategories] = useState<CategoryItem[]>([]);
  const [categoryRequests, setCategoryRequests] = useState<SellerCategoryRequest[]>([]);
  const [categoryRequestModalOpen, setCategoryRequestModalOpen] = useState(false);
  const [proposedCategoryName, setProposedCategoryName] = useState("");
  const [proposedCategoryReason, setProposedCategoryReason] = useState("");
  const [submittingCategoryRequest, setSubmittingCategoryRequest] = useState(false);
  const [dataError, setDataError] = useState<string | null>(null);

  // Settings editable states (synced from shopRecord)
  const [settingsName, setSettingsName] = useState("");
  const [settingsPhone, setSettingsPhone] = useState("");
  const [settingsEmail, setSettingsEmail] = useState("");
  const [settingsAddress, setSettingsAddress] = useState("");
  const [settingsDesc, setSettingsDesc] = useState("");
  const [settingsLogoUrl, setSettingsLogoUrl] = useState("");
  const [settingsLogoPreviewError, setSettingsLogoPreviewError] = useState(false);
  const [uploadingShopLogo, setUploadingShopLogo] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  const syncSettingsFromShop = useCallback((shop: ShopDetail, profile?: SellerUserProfile | null) => {
    setSettingsName(shop.name || "");
    setSettingsPhone(shop.phone || profile?.phone || "");
    setSettingsEmail(shop.email || profile?.email || "");
    setSettingsAddress(shop.address || "");
    setSettingsDesc(shop.description || "");
    setSettingsLogoUrl(shop.logoUrl || "");
    setSettingsLogoPreviewError(false);
  }, []);

  const fetchShopWorkspaceData = useCallback(async (shopId: string) => {
    setDataError(null);
    try {
      const [prodRes, invRes, ordRes, catRes, catReqRes, shipRes, dispRes, loyCfg, loyRep] = await Promise.all([
        getSellerProducts(shopId, 1, 100),
        getSellerInventory(shopId, 1, 100).catch(() => ({ items: [], total: 0 })),
        getSellerOrders(shopId, "ALL", 1, 100).catch(() => ({ items: [], total: 0 })),
        getCategories().catch(() => []),
        getShopCategoryRequests(shopId).catch(() => []),
        listSellerShipments(1, 50).catch(() => ({ items: [] as ShipmentView[] })),
        listShopDisputes(shopId).catch(() => ({ items: [] as OrderDisputeSummary[] })),
        getShopLoyalty(shopId).catch(() => null),
        getShopLoyaltyReport(shopId).catch(() => null),
      ]);
      setProducts(prodRes.items || []);
      setInventory(invRes.items || []);
      setOrders(ordRes.items || []);
      setCategories(catRes || []);
      setCategoryRequests(catReqRes || []);
      setDisputes(dispRes.items || []);
      if (loyCfg) setShopLoyalty(loyCfg);
      if (loyRep) setShopLoyaltyReport(loyRep);
      void listGatewayConversations("shop", 50)
        .then((res) => {
          const unread = (res.items ?? []).reduce(
            (sum, item) => sum + (item.unreadCount || 0),
            0,
          );
          setUnreadChatCount(unread);
        })
        .catch(() => { });
      const sMap: Record<string, ShipmentView> = {};
      for (const s of shipRes.items || []) {
        sMap[s.shopOrderId] = s;
      }
      setSellerShipmentsByOrder(sMap);
    } catch (err) {
      setDataError(
        err instanceof Error
          ? err.message
          : tx(
            "Không thể tải dữ liệu gian hàng từ máy chủ.",
            "Unable to load store data from the server.",
          ),
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let active = true;

    const loadBranding = async () => {
      try {
        const bundle = await gatewayRequest<I18nBundleResponse>(
          `/v1/i18n/bundles/${locale}`,
        );
        if (!active || !bundle?.messages) return;
        if (bundle.messages["ui.platform.name"]) {
          setPlatformName(bundle.messages["ui.platform.name"]);
        }
      } catch {
        if (active) setPlatformName("HTK SHOP");
      }
    };

    void loadBranding();

    return () => {
      active = false;
    };
  }, [locale]);

  useEffect(() => {
    let active = true;
    const session = getStoredSession();
    const token = session?.tokens?.accessToken;

    const loadShopAndUser = async () => {
      if (!token) {
        if (active) setShopAuthState("UNAUTHENTICATED");
        return;
      }

      let loadedProfile: SellerUserProfile | null = session?.user
        ? {
          fullName: session.user.fullName ?? null,
          avatarUrl: session.user.avatarUrl ?? null,
          phone: session.user.phone ?? null,
          email: session.user.email ?? null,
        }
        : null;
      if (active && loadedProfile) {
        setUserProfile(loadedProfile);
      }

      try {
        let me: SellerUserProfile | null = null;
        try {
          me = await gatewayRequest<SellerUserProfile>("/v1/users/me", {
            accessToken: token,
          });
        } catch (err) {
          if (err instanceof GatewayError && err.status === 404) {
            me = await gatewayRequest<SellerUserProfile>("/v1/me", {
              accessToken: token,
            });
          } else {
            throw err;
          }
        }
        if (active && me) {
          loadedProfile = {
            ...loadedProfile,
            ...me,
            avatarUrl: me.avatarUrl ?? loadedProfile?.avatarUrl ?? null,
          };
          setUserProfile(loadedProfile);
        }
      } catch {
        // Fallback to stored session profile already set above
      }

      try {
        const myShop = await getMyShop();
        if (!active) return;
        if (myShop?.id) {
          setShopRecord(myShop);
          syncSettingsFromShop(myShop, loadedProfile);
          setLogoLoadError(false);
          setShopAuthState("READY");
          await fetchShopWorkspaceData(myShop.id);
        } else {
          setShopAuthState("NO_SHOP");
        }
      } catch (err) {
        if (!active) return;
        if (err instanceof GatewayError && err.status === 401) {
          setShopAuthState("UNAUTHENTICATED");
        } else {
          setShopAuthState("NO_SHOP");
        }
      }
    };

    void loadShopAndUser();

    return () => {
      active = false;
    };
  }, [fetchShopWorkspaceData, syncSettingsFromShop]);

  const shopName = useMemo(() => {
    const isEn = locale === "en";
    if (shopRecord?.name) return shopRecord.name;
    if (shopAuthState === "LOADING") return isEn ? "Loading..." : "Đang tải...";
    if (shopAuthState === "UNAUTHENTICATED") {
      return isEn ? "Not signed in" : "Chưa đăng nhập";
    }
    return isEn ? "No shop yet" : "Chưa có gian hàng";
  }, [shopRecord, shopAuthState, locale]);

  const activeAvatarUrl =
    shopRecord?.logoUrl?.trim() || userProfile?.avatarUrl?.trim() || null;
  const shopPublicHref = shopRecord
    ? shopRecord.slug
      ? `/shops/${shopRecord.slug}`
      : `/shops/${shopRecord.id}`
    : null;
  const isShopApproved = shopRecord?.status === "ACTIVE";
  const shopBlockedMessage = useMemo(() => {
    if (!shopRecord || shopRecord.status === "ACTIVE") return "";
    if (shopRecord.status === "PENDING") {
      return tx(
        "Chờ quản trị viên cấp quyền bán hàng trên sàn. Bạn chưa thể tạo hoặc đăng bán sản phẩm cho đến khi gian hàng được duyệt.",
        "Waiting for admin approval to sell on the marketplace. You cannot create or publish products until approved.",
      );
    }
    if (shopRecord.status === "SUSPENDED") {
      return tx(
        "Gian hàng hiện đang bị tạm ngưng. Sản phẩm đã được ẩn khỏi sàn và tạm khóa chức năng tạo/mở bán.",
        "Your shop is currently suspended. Products are hidden from buyers and publishing is locked.",
      );
    }
    return tx(
      "Gian hàng hiện không ở trạng thái hoạt động nên chưa thể tạo hoặc đăng bán sản phẩm.",
      "Your shop is not active, so creating or publishing products is currently disabled.",
    );
  }, [shopRecord, tx]);
  const brandInitial =
    platformName && platformName !== "..."
      ? platformName.trim().charAt(0).toUpperCase()
      : "H";
  const ownerDisplayName =
    userProfile?.fullName ||
    (typeof window !== "undefined" ? getStoredSession()?.user?.fullName : null) ||
    shopName;
  const shopPhone =
    shopRecord?.phone ||
    userProfile?.phone ||
    (typeof window !== "undefined" ? getStoredSession()?.user?.phone : null) ||
    tx("Chưa cập nhật", "Not updated");
  const shopAddress =
    shopRecord?.address ||
    tx(
      "Chưa cập nhật địa chỉ kho lấy hàng",
      "Pickup warehouse address not updated",
    );

  // Map categoryId -> category name
  const categoryNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of categories) {
      map.set(c.categoryId, translateCategoryName(c.name, locale));
    }
    return map;
  }, [categories, locale]);

  // Map skuId -> stock balance
  const stockBySkuId = useMemo(() => {
    const map = new Map<string, SellerStockBalance>();
    for (const s of inventory) {
      map.set(s.skuId, s);
    }
    return map;
  }, [inventory]);

  // Flatten all SKUs with product info & stock balance
  const enrichedSkus = useMemo(() => {
    const list: Array<{
      skuId: string;
      productId: string;
      productName: string;
      variantName: string;
      unitPriceVnd: number;
      originalPriceVnd: number | null;
      promoEndAt: string | null;
      discountPercent: number;
      skuStatus: string;
      productStatus: "ACTIVE" | "INACTIVE";
      categoryId: string;
      categoryName: string;
      imageUrl: string;
      onHand: number;
      reserved: number;
      available: number;
    }> = [];

    const fallbackCategory =
      locale === "en" ? "General category" : "Danh mục chung";

    for (const p of products) {
      const catName = categoryNameMap.get(p.categoryId) || fallbackCategory;
      const img = p.imageUrls?.[0] || FALLBACK_PRODUCT_IMAGE;
      for (const sku of p.skus || []) {
        const st = stockBySkuId.get(sku.skuId);
        const orig =
          sku.originalPriceVnd && sku.originalPriceVnd > sku.unitPriceVnd
            ? sku.originalPriceVnd
            : null;
        const discPct = orig
          ? Math.round(((orig - sku.unitPriceVnd) / orig) * 100)
          : 0;
        list.push({
          skuId: sku.skuId,
          productId: p.productId,
          productName: p.name,
          variantName: sku.variantName,
          unitPriceVnd: sku.unitPriceVnd,
          originalPriceVnd: orig,
          promoEndAt: orig ? sku.promoEndAt ?? null : null,
          discountPercent: discPct,
          skuStatus: sku.status,
          productStatus: p.status,
          categoryId: p.categoryId,
          categoryName: catName,
          imageUrl: img,
          onHand: st?.onHand ?? 0,
          reserved: st?.reserved ?? 0,
          available: st?.available ?? 0,
        });
      }
    }
    return list;
  }, [products, categoryNameMap, stockBySkuId, locale]);

  // Enriched products with computed stock & price
  const enrichedProducts = useMemo(() => {
    const fallbackCategory =
      locale === "en" ? "General category" : "Danh mục chung";
    return products.map((p) => {
      const catName = categoryNameMap.get(p.categoryId) || fallbackCategory;
      const img = p.imageUrls?.[0] || FALLBACK_PRODUCT_IMAGE;
      const skus = p.skus || [];
      const minPrice =
        skus.length > 0
          ? Math.min(...skus.map((s) => s.unitPriceVnd))
          : 0;
      const cheapestSku =
        skus.find((s) => s.unitPriceVnd === minPrice) || skus[0];
      const originalPriceVnd =
        cheapestSku?.originalPriceVnd &&
          cheapestSku.originalPriceVnd > minPrice
          ? cheapestSku.originalPriceVnd
          : null;
      const discountPercent = originalPriceVnd
        ? Math.round(((originalPriceVnd - minPrice) / originalPriceVnd) * 100)
        : 0;
      const totalAvailable = skus.reduce((acc, s) => {
        const st = stockBySkuId.get(s.skuId);
        return acc + (st?.available ?? 0);
      }, 0);
      const totalOnHand = skus.reduce((acc, s) => {
        const st = stockBySkuId.get(s.skuId);
        return acc + (st?.onHand ?? 0);
      }, 0);
      const primarySku = skus[0]?.skuId || p.productId;
      return {
        ...p,
        categoryName: catName,
        imageUrl: img,
        minPriceVnd: minPrice,
        originalPriceVnd,
        discountPercent,
        totalAvailable,
        totalOnHand,
        primarySku,
      };
    });
  }, [products, categoryNameMap, stockBySkuId, locale]);

  // Overview states & computed KPIs
  const [overviewPeriod, setOverviewPeriod] = useState<"TODAY" | "7D" | "30D">("7D");

  const overviewOrders = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
    ).getTime();
    const daysBack =
      overviewPeriod === "TODAY" ? 0 : overviewPeriod === "7D" ? 6 : 29;
    const cutoff = startOfToday - daysBack * 24 * 60 * 60 * 1000;
    return orders.filter((o) => {
      if (!o.createdAt) return false;
      const ts = new Date(o.createdAt).getTime();
      return !Number.isNaN(ts) && ts >= cutoff;
    });
  }, [orders, overviewPeriod]);

  const overviewValidOrders = useMemo(
    () =>
      overviewOrders.filter(
        (o) => o.status !== "CANCELLED" && o.status !== "EXPIRED",
      ),
    [overviewOrders],
  );
  const overviewTotalRevenueVnd = useMemo(
    () =>
      overviewValidOrders.reduce((sum, o) => sum + (o.shopTotalVnd || 0), 0),
    [overviewValidOrders],
  );
  const overviewDeliveredRevenueVnd = useMemo(
    () =>
      overviewOrders
        .filter((o) => o.status === "DELIVERED")
        .reduce((sum, o) => sum + (o.shopTotalVnd || 0), 0),
    [overviewOrders],
  );
  const overviewShippingOrders = useMemo(
    () => overviewOrders.filter((o) => o.status === "SHIPPING"),
    [overviewOrders],
  );
  const overviewActionNeededOrders = useMemo(
    () =>
      overviewOrders.filter(
        (o) =>
          o.status === "PENDING" ||
          o.status === "CONFIRMED" ||
          o.status === "PACKING",
      ),
    [overviewOrders],
  );

  const validOrders = useMemo(
    () => orders.filter((o) => o.status !== "CANCELLED" && o.status !== "EXPIRED"),
    [orders],
  );
  const totalRevenueVnd = useMemo(
    () => validOrders.reduce((sum, o) => sum + (o.shopTotalVnd || 0), 0),
    [validOrders],
  );
  const deliveredOrders = useMemo(
    () => orders.filter((o) => o.status === "DELIVERED"),
    [orders],
  );
  const deliveredRevenueVnd = useMemo(
    () => deliveredOrders.reduce((sum, o) => sum + (o.shopTotalVnd || 0), 0),
    [deliveredOrders],
  );
  const actionNeededOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.status === "PENDING" ||
          o.status === "CONFIRMED" ||
          o.status === "PACKING",
      ),
    [orders],
  );

  const lowStockSkus = useMemo(
    () => enrichedSkus.filter((s) => s.available < 5),
    [enrichedSkus],
  );

  // Orders tab states
  const [orderFilter, setOrderFilter] = useState<
    "ALL" | "PENDING" | "CONFIRMED" | "PACKING" | "SHIPPING" | "DELIVERED" | "CANCELLED"
  >("ALL");
  const [orderSearch, setOrderSearch] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [orderActionError, setOrderActionError] = useState<string | null>(null);
  const [bookingOrderId, setBookingOrderId] = useState<string | null>(null);
  const [cancellingShipmentId, setCancellingShipmentId] = useState<string | null>(null);
  const [selectedOrderEvents, setSelectedOrderEvents] = useState<ShipmentEventItem[]>([]);
  const [selectedOrderSettlement, setSelectedOrderSettlement] =
    useState<SellerOrderSettlement | null>(null);
  const [loadingOrderLogistics, setLoadingOrderLogistics] = useState(false);
  const [labelPreview, setLabelPreview] = useState<{
    shipment: ShipmentView;
    order: SellerOrder;
    label: ShippingLabelResult;
  } | null>(null);
  const [loadingLabelId, setLoadingLabelId] = useState<string | null>(null);

  // SKU shipping parcel profile modal state
  const [parcelModalProduct, setParcelModalProduct] = useState<{
    productName: string;
    skus: SellerSku[];
  } | null>(null);
  const [parcelSkuId, setParcelSkuId] = useState<string>("");
  const [parcelVersion, setParcelVersion] = useState<number>(0);
  const [parcelWeightGram, setParcelWeightGram] = useState<string>("500");
  const [parcelLengthCm, setParcelLengthCm] = useState<string>("20");
  const [parcelWidthCm, setParcelWidthCm] = useState<string>("15");
  const [parcelHeightCm, setParcelHeightCm] = useState<string>("10");
  const [loadingParcelProfile, setLoadingParcelProfile] = useState(false);
  const [savingParcelProfile, setSavingParcelProfile] = useState(false);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (orderFilter !== "ALL" && o.status !== orderFilter) return false;
      if (orderSearch.trim()) {
        const q = orderSearch.toLowerCase();
        const matchId = o.shopOrderId.toLowerCase().includes(q);
        const matchRecipient = o.address?.recipientName?.toLowerCase().includes(q);
        const matchItem = o.items?.some((it) =>
          it.productName.toLowerCase().includes(q),
        );
        if (!matchId && !matchRecipient && !matchItem) return false;
      }
      return true;
    });
  }, [orders, orderFilter, orderSearch]);

  const selectedOrder = useMemo(() => {
    if (selectedOrderId) {
      const found = orders.find((o) => o.shopOrderId === selectedOrderId);
      if (found) return found;
    }
    return filteredOrders[0] || orders[0] || null;
  }, [orders, filteredOrders, selectedOrderId]);

  const handleUpdateOrderStatus = async (
    orderId: string,
    nextStatus: "CONFIRMED" | "PACKING" | "SHIPPING" | "DELIVERED",
  ) => {
    if (!shopRecord) return;
    setUpdatingOrderId(orderId);
    setOrderActionError(null);
    try {
      await updateOrderStatus(shopRecord.id, orderId, nextStatus);
      const statusLabel = getOrderStatusMeta(nextStatus, locale).label;
      showToast(
        tx(
          `Đã cập nhật đơn ${formatShortOrderId(orderId)} sang: ${statusLabel}`,
          `Updated order ${formatShortOrderId(orderId)} to: ${statusLabel}`,
        ),
      );
      await fetchShopWorkspaceData(shopRecord.id);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : tx(
            "Lỗi cập nhật trạng thái đơn hàng",
            "Failed to update order status",
          );
      setOrderActionError(msg);
      showToast(msg);
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    if (!shopRecord) return;
    setUpdatingOrderId(orderId);
    setOrderActionError(null);
    try {
      await cancelSellerOrder(
        shopRecord.id,
        orderId,
        tx("Người bán xác nhận hủy đơn", "Seller confirmed order cancellation"),
      );
      showToast(
        tx(
          `Đã hủy đơn hàng ${formatShortOrderId(orderId)}`,
          `Cancelled order ${formatShortOrderId(orderId)}`,
        ),
      );
      await fetchShopWorkspaceData(shopRecord.id);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : tx("Không thể hủy đơn hàng", "Unable to cancel order");
      setOrderActionError(msg);
      showToast(msg);
    } finally {
      setUpdatingOrderId(null);
    }
  };

  const selectedShipment = selectedOrder
    ? sellerShipmentsByOrder[selectedOrder.shopOrderId] ?? null
    : null;

  useEffect(() => {
    if (!selectedOrder) return;
    let active = true;
    const orderId = selectedOrder.shopOrderId;
    const shipmentId = selectedShipment?.shipmentId ?? null;

    const timer = window.setTimeout(() => {
      if (!active) return;
      setLoadingOrderLogistics(true);
      void Promise.all([
        shipmentId
          ? getSellerShipmentEvents(shipmentId).catch(() => ({
            items: [] as ShipmentEventItem[],
          }))
          : Promise.resolve({ items: [] as ShipmentEventItem[] }),
        getSellerOrderSettlement(orderId).catch(() => null),
      ])
        .then(([eventsPage, settlement]) => {
          if (!active) return;
          setSelectedOrderEvents(eventsPage.items ?? []);
          setSelectedOrderSettlement(settlement);
        })
        .finally(() => {
          if (active) setLoadingOrderLogistics(false);
        });
    }, 0);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [selectedOrder, selectedShipment?.shipmentId]);

  const handleBookShipment = async (shopOrderId: string) => {
    if (!shopRecord) return;
    setBookingOrderId(shopOrderId);
    setOrderActionError(null);
    try {
      const shipment = await bookSellerShipment(shopOrderId);
      setSellerShipmentsByOrder((prev) => ({
        ...prev,
        [shopOrderId]: shipment,
      }));
      showToast(
        tx(
          `Đã tạo vận đơn ${shipment.trackingCode || formatShortOrderId(shopOrderId)}`,
          `Booked shipment ${shipment.trackingCode || formatShortOrderId(shopOrderId)}`,
        ),
      );
      await fetchShopWorkspaceData(shopRecord.id);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : tx(
            "Không thể tạo vận đơn. Kiểm tra đơn đã ở trạng thái Đang đóng gói (PACKING).",
            "Could not book shipment. Ensure order is in PACKING status.",
          );
      setOrderActionError(msg);
      showToast(msg);
    } finally {
      setBookingOrderId(null);
    }
  };

  const handleCancelShipment = async (shipmentId: string) => {
    if (!shopRecord) return;
    setCancellingShipmentId(shipmentId);
    try {
      await cancelSellerShipment(shipmentId);
      showToast(
        tx("Đã gửi yêu cầu hủy vận đơn.", "Shipment cancellation requested."),
      );
      await fetchShopWorkspaceData(shopRecord.id);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Không thể hủy vận đơn này.", "Unable to cancel this shipment."),
      );
    } finally {
      setCancellingShipmentId(null);
    }
  };

  const handleOpenLabel = async (order: SellerOrder, shipment: ShipmentView) => {
    setLoadingLabelId(shipment.shipmentId);
    try {
      const label = await getSellerShipmentLabel(shipment.shipmentId);
      setLabelPreview({ order, shipment, label });
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Không thể tải phiếu giao hàng.", "Could not load shipping label."),
      );
    } finally {
      setLoadingLabelId(null);
    }
  };

  const loadSkuParcelProfile = async (skuId: string) => {
    setParcelSkuId(skuId);
    setLoadingParcelProfile(true);
    try {
      const profile = await getSkuShippingProfile(skuId);
      if (profile) {
        setParcelVersion(profile.version);
        setParcelWeightGram(String(profile.parcel.weightGram));
        setParcelLengthCm(String(profile.parcel.lengthCm));
        setParcelWidthCm(String(profile.parcel.widthCm));
        setParcelHeightCm(String(profile.parcel.heightCm));
      } else {
        setParcelVersion(0);
        setParcelWeightGram("500");
        setParcelLengthCm("20");
        setParcelWidthCm("15");
        setParcelHeightCm("10");
      }
    } catch {
      setParcelVersion(0);
    } finally {
      setLoadingParcelProfile(false);
    }
  };

  const handleOpenParcelModal = (product: { name: string; skus: SellerSku[] }) => {
    if (!product.skus.length) return;
    setParcelModalProduct({ productName: product.name, skus: product.skus });
    void loadSkuParcelProfile(product.skus[0].skuId);
  };

  const handleSaveParcelProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parcelSkuId) return;
    const weightGram = Math.min(50000, Math.max(1, Math.round(Number(parcelWeightGram) || 0)));
    const lengthCm = Math.min(200, Math.max(1, Math.round(Number(parcelLengthCm) || 0)));
    const widthCm = Math.min(200, Math.max(1, Math.round(Number(parcelWidthCm) || 0)));
    const heightCm = Math.min(200, Math.max(1, Math.round(Number(parcelHeightCm) || 0)));
    setSavingParcelProfile(true);
    try {
      const saved = await saveSkuShippingProfile(
        parcelSkuId,
        { weightGram, lengthCm, widthCm, heightCm },
        parcelVersion,
      );
      setParcelVersion(saved.version);
      showToast(
        tx(
          "Đã lưu thông số đóng gói vận chuyển cho SKU.",
          "Saved SKU shipping parcel profile.",
        ),
      );
      setParcelModalProduct(null);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Không thể lưu hồ sơ đóng gói.", "Could not save shipping profile."),
      );
    } finally {
      setSavingParcelProfile(false);
    }
  };

  // Products tab states
  const [productFilter, setProductFilter] = useState<"ALL" | "ACTIVE" | "OUT" | "HIDDEN">(
    "ALL",
  );
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>("ALL");
  const [productSearch, setProductSearch] = useState("");
  const [togglingProductId, setTogglingProductId] = useState<string | null>(null);

  const filteredProducts = useMemo(() => {
    return enrichedProducts.filter((p) => {
      if (productFilter === "ACTIVE" && (p.status !== "ACTIVE" || p.totalAvailable === 0)) {
        return false;
      }
      if (productFilter === "OUT" && p.totalAvailable > 0) return false;
      if (productFilter === "HIDDEN" && p.status !== "INACTIVE") return false;
      if (productCategoryFilter !== "ALL" && p.categoryId !== productCategoryFilter) {
        return false;
      }
      if (productSearch.trim()) {
        const q = productSearch.toLowerCase();
        const matchName = p.name.toLowerCase().includes(q);
        const matchId = p.productId.toLowerCase().includes(q);
        const matchVariant = p.skus.some((s) =>
          s.variantName.toLowerCase().includes(q),
        );
        if (!matchName && !matchId && !matchVariant) return false;
      }
      return true;
    });
  }, [enrichedProducts, productFilter, productCategoryFilter, productSearch]);

  const totalInventoryValueVnd = useMemo(() => {
    return enrichedSkus.reduce((sum, s) => sum + s.unitPriceVnd * s.onHand, 0);
  }, [enrichedSkus]);

  const categoryBreakdown = useMemo(() => {
    if (enrichedProducts.length === 0) return [];
    const counts = new Map<string, number>();
    for (const p of enrichedProducts) {
      counts.set(p.categoryName, (counts.get(p.categoryName) || 0) + 1);
    }
    return Array.from(counts.entries())
      .map(([name, count]) => ({
        name,
        count,
        pct: Math.round((count / enrichedProducts.length) * 100),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 3);
  }, [enrichedProducts]);

  const handleToggleProductStatus = async (product: SellerProduct) => {
    if (!shopRecord) return;
    const nextStatus = product.status === "ACTIVE" ? "INACTIVE" : "ACTIVE";
    if (!isShopApproved && nextStatus === "ACTIVE") {
      showToast(shopBlockedMessage);
      return;
    }
    setTogglingProductId(product.productId);
    try {
      await updateSellerProduct(shopRecord.id, product.productId, {
        status: nextStatus,
      });
      showToast(
        nextStatus === "ACTIVE"
          ? tx(
            `Đã mở bán lại sản phẩm "${product.name}"`,
            `Re-listed product "${product.name}"`,
          )
          : tx(
            `Đã ẩn sản phẩm "${product.name}"`,
            `Hidden product "${product.name}"`,
          ),
      );
      await fetchShopWorkspaceData(shopRecord.id);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Cập nhật trạng thái thất bại", "Failed to update status"),
      );
    } finally {
      setTogglingProductId(null);
    }
  };

  // Add Product states — CLEAN EMPTY DEFAULTS (no pre-filled text!)
  const [prodTitle, setProdTitle] = useState("");
  const [prodCategoryId, setProdCategoryId] = useState("");
  const [prodImageUrl, setProdImageUrl] = useState("");
  const [prodDesc, setProdDesc] = useState("");
  const [publishMode, setPublishMode] = useState<"NOW" | "HIDDEN">("NOW");
  const [useMatrixMode, setUseMatrixMode] = useState(false);
  const [optionGroups, setOptionGroups] = useState<VariantOptionDraft[]>([
    { id: "opt-1", name: "Màu sắc", rawValues: "" },
    { id: "opt-2", name: "Kích cỡ", rawValues: "" },
  ]);
  const [variants, setVariants] = useState<VariantDraft[]>([
    { id: "v-init-1", name: "", price: "", stock: "", imageUrl: "" },
  ]);
  const [submittingProduct, setSubmittingProduct] = useState(false);
  const [uploadingProductImage, setUploadingProductImage] = useState(false);
  const [uploadingVariantId, setUploadingVariantId] = useState<string | null>(
    null,
  );

  const handleUploadProductImageFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast(
        tx(
          "Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WebP).",
          "Please select a valid image file (JPG, PNG, WebP).",
        ),
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast(
        tx(
          "Ảnh sản phẩm tối đa 5 MB.",
          "Product image must be 5 MB or smaller.",
        ),
      );
      return;
    }
    setUploadingProductImage(true);
    try {
      const uploaded = await uploadMedia(file, "products");
      setProdImageUrl(uploaded.url);
      showToast(tx("Đã tải ảnh sản phẩm lên.", "Product image uploaded."));
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Tải ảnh sản phẩm thất bại.", "Failed to upload product image."),
      );
    } finally {
      setUploadingProductImage(false);
    }
  };

  const handleUploadVariantImageFile = async (
    variantId: string,
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast(
        tx(
          "Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WebP).",
          "Please select a valid image file (JPG, PNG, WebP).",
        ),
      );
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      showToast(
        tx(
          "Ảnh phân loại tối đa 5 MB.",
          "Variant image must be 5 MB or smaller.",
        ),
      );
      return;
    }
    setUploadingVariantId(variantId);
    try {
      const uploaded = await uploadMedia(file, "products");
      setVariants((prev) =>
        prev.map((item) =>
          item.id === variantId ? { ...item, imageUrl: uploaded.url } : item,
        ),
      );
      showToast(tx("Đã tải ảnh phân loại lên.", "Variant image uploaded."));
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Tải ảnh phân loại thất bại.", "Failed to upload variant image."),
      );
    } finally {
      setUploadingVariantId(null);
    }
  };

  const handleGenerateSkuMatrix = () => {
    const parsedGroups = optionGroups
      .map((g) => ({
        name: g.name.trim(),
        values: [
          ...new Set(
            g.rawValues
              .split(",")
              .map((v) => v.trim())
              .filter(Boolean),
          ),
        ],
      }))
      .filter((g) => g.name.length > 0 && g.values.length > 0);

    if (parsedGroups.length === 0) {
      showToast(
        tx(
          "Vui lòng nhập ít nhất 1 nhóm phân loại và giá trị (cách nhau bởi dấu phẩy).",
          "Enter at least 1 option group with comma-separated values.",
        ),
      );
      return;
    }

    let combos: Record<string, string>[] = [{}];
    for (const group of parsedGroups) {
      const next: Record<string, string>[] = [];
      for (const base of combos) {
        for (const val of group.values) {
          next.push({ ...base, [group.name]: val });
        }
      }
      combos = next;
    }

    if (combos.length > 60) {
      showToast(
        tx(
          "Tối đa 60 phân loại hàng cho mỗi sản phẩm để dễ quản lý.",
          "Up to 60 product variants are supported for easier management.",
        ),
      );
      return;
    }

    const basePrice = variants[0]?.price || "";
    const baseStock = variants[0]?.stock || "";
    setVariants(
      combos.map((attrs, idx) => ({
        id: `mtx-${Date.now()}-${idx}`,
        name: Object.values(attrs).join(" - "),
        price: basePrice,
        stock: baseStock,
        imageUrl: "",
        attributes: attrs,
      })),
    );
    showToast(
      tx(
        `Đã tạo ${combos.length} phân loại hàng!`,
        `Generated ${combos.length} SKU combinations!`,
      ),
    );
  };

  const handleCreateNewProduct = async (overrideMode?: "NOW" | "HIDDEN") => {
    if (!shopRecord) return;
    if (!isShopApproved) {
      showToast(shopBlockedMessage);
      return;
    }
    const trimmedName = prodTitle.trim();
    if (!trimmedName) {
      showToast(tx("Vui lòng nhập tên sản phẩm.", "Please enter the product name."));
      return;
    }
    const targetCategoryId = prodCategoryId || categories[0]?.categoryId;
    if (!targetCategoryId) {
      showToast(tx("Vui lòng chọn danh mục sản phẩm.", "Please select a product category."));
      return;
    }

    const validVariants = variants
      .map((v) => ({
        variantName: v.name.trim() || tx("Mặc định", "Default"),
        unitPriceVnd: Number(v.price.replace(/[^\d]/g, "")),
        stock: Number(v.stock.replace(/[^\d]/g, "")) || 0,
        imageUrl:
          v.imageUrl && v.imageUrl.trim().startsWith("https://")
            ? v.imageUrl.trim()
            : undefined,
        attributes: v.attributes,
      }))
      .filter((v) => v.unitPriceVnd > 0);

    if (validVariants.length === 0) {
      showToast(
        tx(
          "Vui lòng nhập giá bán hợp lệ (> 0 ₫) cho ít nhất 1 phân loại hàng.",
          "Please enter a valid selling price (> 0 ₫) for at least 1 variant.",
        ),
      );
      return;
    }

    const imageList: string[] = [];
    if (prodImageUrl.trim()) {
      if (!prodImageUrl.trim().startsWith("https://")) {
        showToast(
          tx(
            "URL hình ảnh phải bắt đầu bằng https://",
            "Image URL must start with https://",
          ),
        );
        return;
      }
      imageList.push(prodImageUrl.trim());
    } else {
      imageList.push(FALLBACK_PRODUCT_IMAGE);
    }

    const parsedVariantOptions = useMatrixMode
      ? optionGroups
        .map((g) => ({
          name: g.name.trim(),
          values: [
            ...new Set(
              g.rawValues
                .split(",")
                .map((v) => v.trim())
                .filter(Boolean),
            ),
          ],
        }))
        .filter((g) => g.name.length > 0 && g.values.length > 0)
      : undefined;

    setSubmittingProduct(true);
    try {
      const created = await createProduct(shopRecord.id, {
        name: trimmedName,
        categoryId: targetCategoryId,
        description: prodDesc.trim() || undefined,
        imageUrls: imageList,
        ...(parsedVariantOptions && parsedVariantOptions.length > 0
          ? { variantOptions: parsedVariantOptions }
          : {}),
      });

      for (const v of validVariants) {
        const createdSku = await createProductSku(shopRecord.id, created.productId, {
          variantName: v.variantName,
          unitPriceVnd: v.unitPriceVnd,
          ...(v.imageUrl ? { imageUrl: v.imageUrl } : {}),
          ...(v.attributes ? { attributes: v.attributes } : {}),
        });
        if (v.stock > 0 && createdSku?.skuId) {
          await adjustSellerInventory(shopRecord.id, {
            skuId: createdSku.skuId,
            quantityDelta: v.stock,
            reason: tx(
              "Khởi tạo tồn kho ban đầu khi tạo sản phẩm",
              "Initial inventory setup on product creation",
            ),
          }).catch(() => undefined);
        }
      }

      const mode = overrideMode || publishMode;
      if (mode === "HIDDEN") {
        await updateSellerProduct(shopRecord.id, created.productId, {
          status: "INACTIVE",
        });
      }

      showToast(
        tx(
          "Đã tạo sản phẩm mới thành công!",
          "New product created successfully!",
        ),
      );
      // Reset form to clean empty state
      setProdTitle("");
      setProdImageUrl("");
      setProdDesc("");
      setVariants([{ id: `v-${Date.now()}`, name: "", price: "", stock: "" }]);
      await fetchShopWorkspaceData(shopRecord.id);
      setActiveTab("products");
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Không thể tạo sản phẩm mới.", "Unable to create new product."),
      );
    } finally {
      setSubmittingProduct(false);
    }
  };

  // Inventory states & adjustment form
  const [invFilter, setInvFilter] = useState<"ALL" | "SAFE" | "LOW" | "OUT">("ALL");
  const [invSearch, setInvSearch] = useState("");
  const [adjustModalOpen, setAdjustModalOpen] = useState(false);
  const [adjustSkuId, setAdjustSkuId] = useState("");
  const [adjustDirection, setAdjustDirection] = useState<"IN" | "OUT">("IN");
  const [adjustDelta, setAdjustDelta] = useState("");
  const [adjustReason, setAdjustReason] = useState("");
  const [submittingAdjust, setSubmittingAdjust] = useState(false);

  const openAdjustModal = useCallback(
    (skuId?: string, direction: "IN" | "OUT" = "IN") => {
      if (skuId) {
        setAdjustSkuId(skuId);
      } else if (!adjustSkuId && enrichedSkus[0]?.skuId) {
        setAdjustSkuId(enrichedSkus[0].skuId);
      }
      setAdjustDirection(direction);
      setAdjustDelta("");
      setAdjustReason("");
      setAdjustModalOpen(true);
    },
    [adjustSkuId, enrichedSkus],
  );

  useEffect(() => {
    if (!adjustModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !submittingAdjust) {
        setAdjustModalOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [adjustModalOpen, submittingAdjust]);

  const selectedAdjustSku = useMemo(
    () =>
      enrichedSkus.find(
        (s) => s.skuId === (adjustSkuId || enrichedSkus[0]?.skuId),
      ) ?? null,
    [enrichedSkus, adjustSkuId],
  );
  const parsedAdjustQty = Number(adjustDelta);
  const isValidAdjustQty =
    adjustDelta.trim() !== "" &&
    Number.isInteger(parsedAdjustQty) &&
    parsedAdjustQty > 0;
  const adjustExceedsStock =
    adjustDirection === "OUT" &&
    isValidAdjustQty &&
    selectedAdjustSku !== null &&
    parsedAdjustQty > selectedAdjustSku.available;
  const projectedAdjustAvailable =
    selectedAdjustSku && isValidAdjustQty
      ? selectedAdjustSku.available +
      (adjustDirection === "IN" ? parsedAdjustQty : -parsedAdjustQty)
      : null;

  const filteredInventory = useMemo(() => {
    return enrichedSkus.filter((s) => {
      if (invFilter === "SAFE" && s.available < 5) return false;
      if (invFilter === "LOW" && (s.available === 0 || s.available >= 5)) return false;
      if (invFilter === "OUT" && s.available !== 0) return false;
      if (invSearch.trim()) {
        const q = invSearch.toLowerCase();
        if (
          !s.productName.toLowerCase().includes(q) &&
          !s.variantName.toLowerCase().includes(q) &&
          !s.skuId.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [enrichedSkus, invFilter, invSearch]);

  const handleAdjustInventorySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopRecord) return;
    const targetSku = adjustSkuId || enrichedSkus[0]?.skuId;
    if (!targetSku) {
      showToast(tx("Vui lòng chọn mã SKU cần điều chỉnh.", "Please select a SKU to adjust."));
      return;
    }
    const qty = Number(adjustDelta);
    if (!Number.isInteger(qty) || qty <= 0) {
      showToast(
        tx(
          "Số lượng phải là số nguyên lớn hơn 0.",
          "Quantity must be a positive integer greater than 0.",
        ),
      );
      return;
    }
    if (
      adjustDirection === "OUT" &&
      selectedAdjustSku &&
      qty > selectedAdjustSku.available
    ) {
      showToast(
        tx(
          `Số lượng xuất (${qty}) vượt quá tồn khả dụng (${selectedAdjustSku.available}).`,
          `Outbound quantity (${qty}) exceeds available stock (${selectedAdjustSku.available}).`,
        ),
      );
      return;
    }
    const delta = adjustDirection === "IN" ? qty : -qty;
    const reason =
      adjustReason.trim() ||
      (adjustDirection === "IN"
        ? tx("Nhập bổ sung hàng vào kho", "Restock inventory")
        : tx("Xuất điều chỉnh tồn kho", "Outbound stock adjustment"));
    setSubmittingAdjust(true);
    try {
      await adjustSellerInventory(shopRecord.id, {
        skuId: targetSku,
        quantityDelta: delta,
        reason,
      });
      showToast(
        adjustDirection === "IN"
          ? tx(
            `Đã nhập thêm +${qty} sản phẩm vào kho.`,
            `Added +${qty} units to inventory.`,
          )
          : tx(
            `Đã xuất -${qty} sản phẩm khỏi kho.`,
            `Deducted -${qty} units from inventory.`,
          ),
      );
      setAdjustDelta("");
      setAdjustReason("");
      setAdjustModalOpen(false);
      await fetchShopWorkspaceData(shopRecord.id);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Điều chỉnh tồn kho thất bại.", "Failed to adjust inventory."),
      );
    } finally {
      setSubmittingAdjust(false);
    }
  };

  // Promotions / Flash Sale of Shop states (Shopee Marketing Channel style)
  const [promoSkuId, setPromoSkuId] = useState("");
  const [promoDiscountPct, setPromoDiscountPct] = useState("20");
  const [promoDurationHours, setPromoDurationHours] = useState("3");
  const [promoCustomEndAt, setPromoCustomEndAt] = useState("");
  const [promoFilter, setPromoFilter] = useState<"ALL" | "PROMO" | "REGULAR">("ALL");
  const [submittingPromo, setSubmittingPromo] = useState(false);
  const [marketingMode, setMarketingMode] = useState<"SHOP_VOUCHERS" | "FLASH_SALE">("SHOP_VOUCHERS");

  const activePromoSkus = useMemo(
    () => enrichedSkus.filter((s) => s.discountPercent > 0),
    [enrichedSkus],
  );

  const selectedPromoSku = useMemo(
    () =>
      enrichedSkus.find((s) => s.skuId === promoSkuId) ||
      enrichedSkus[0] ||
      null,
    [enrichedSkus, promoSkuId],
  );

  const filteredPromoSkus = useMemo(() => {
    return enrichedSkus.filter((s) => {
      if (promoFilter === "PROMO" && s.discountPercent === 0) return false;
      if (promoFilter === "REGULAR" && s.discountPercent > 0) return false;
      return true;
    });
  }, [enrichedSkus, promoFilter]);

  const handleApplyPromotion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!shopRecord || !selectedPromoSku) return;
    const pct = Number(promoDiscountPct);
    if (!Number.isFinite(pct) || pct < 1 || pct > 90) {
      showToast(
        tx(
          "Vui lòng nhập mức giảm giá từ 1% đến 90%.",
          "Please enter a discount between 1% and 90%.",
        ),
      );
      return;
    }

    let endIso: string;
    if (promoDurationHours === "CUSTOM") {
      if (!promoCustomEndAt) {
        showToast(
          tx(
            "Vui lòng chọn thời điểm kết thúc khuyến mãi.",
            "Please select a promotion end time.",
          ),
        );
        return;
      }
      const parsed = new Date(promoCustomEndAt);
      if (Number.isNaN(parsed.getTime()) || parsed.getTime() <= Date.now()) {
        showToast(
          tx(
            "Thời điểm kết thúc phải lớn hơn thời gian hiện tại.",
            "End time must be in the future.",
          ),
        );
        return;
      }
      endIso = parsed.toISOString();
    } else {
      const hours = Number(promoDurationHours) || 3;
      endIso = new Date(Date.now() + hours * 3600_000).toISOString();
    }

    const baseListedPrice =
      selectedPromoSku.originalPriceVnd &&
        selectedPromoSku.originalPriceVnd > selectedPromoSku.unitPriceVnd
        ? selectedPromoSku.originalPriceVnd
        : selectedPromoSku.unitPriceVnd;

    const discountedPrice = Math.max(
      1000,
      Math.round((baseListedPrice * (100 - pct)) / 100 / 1000) * 1000,
    );

    setSubmittingPromo(true);
    try {
      await updateSellerProductSku(shopRecord.id, selectedPromoSku.skuId, {
        originalPriceVnd: baseListedPrice,
        unitPriceVnd: discountedPrice,
        promoEndAt: endIso,
      });
      showToast(
        tx(
          `Đã bật Flash Sale -${pct}% (${formatVND(discountedPrice)}) đến ${formatDateTimeLocale(endIso, locale)}`,
          `Enabled Flash Sale -${pct}% (${formatVND(discountedPrice)}) until ${formatDateTimeLocale(endIso, locale)}`,
        ),
      );
      await fetchShopWorkspaceData(shopRecord.id);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Thiết lập giảm giá thất bại.", "Failed to apply discount."),
      );
    } finally {
      setSubmittingPromo(false);
    }
  };

  const handleEndPromotion = async (skuItem: {
    skuId: string;
    productName: string;
    unitPriceVnd: number;
    originalPriceVnd: number | null;
  }) => {
    if (!shopRecord || !skuItem.originalPriceVnd) return;
    setSubmittingPromo(true);
    try {
      await updateSellerProductSku(shopRecord.id, skuItem.skuId, {
        unitPriceVnd: skuItem.originalPriceVnd,
        originalPriceVnd: null,
        promoEndAt: null,
      });
      showToast(
        tx(
          `Đã kết thúc khuyến mãi, khôi phục giá niêm yết ${formatVND(skuItem.originalPriceVnd)} cho "${skuItem.productName}"`,
          `Ended promotion and restored list price ${formatVND(skuItem.originalPriceVnd)} for "${skuItem.productName}"`,
        ),
      );
      await fetchShopWorkspaceData(shopRecord.id);
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Không thể tắt khuyến mãi.", "Unable to end promotion."),
      );
    } finally {
      setSubmittingPromo(false);
    }
  };

  // Finance states (derived from real orders)
  const [financeFilter, setFinanceFilter] = useState<"ALL" | "COD_IN" | "FEE">("ALL");

  const financeTransactions = useMemo(() => {
    const isEn = locale === "en";
    const txs: Array<{
      id: string;
      time: string;
      type: "COD_IN" | "FEE";
      typeLabel: string;
      orderId: string;
      source: string;
      amount: string;
      amountClass: "green" | "red";
      statusLabel: string;
    }> = [];

    for (const o of validOrders) {
      const shortOrder = formatShortOrderId(o.shopOrderId);
      const timeStr = formatDateTimeLocale(o.createdAt, locale);
      const feeVnd = Math.round(o.shopTotalVnd * 0.04);
      const netVnd = o.shopTotalVnd - feeVnd;
      const isDone = o.status === "DELIVERED";

      txs.push({
        id: `#GD-${o.shopOrderId.slice(0, 6).toUpperCase()}`,
        time: timeStr,
        type: "COD_IN",
        typeLabel: isEn
          ? `Order payout (${o.paymentMethod || "COD"})`
          : `Tiền hàng (${o.paymentMethod || "COD"})`,
        orderId: shortOrder,
        source: o.address?.recipientName || (isEn ? "Buyer" : "Khách mua hàng"),
        amount: `+${formatVND(netVnd)}`,
        amountClass: "green",
        statusLabel: isDone
          ? isEn
            ? "Credited to wallet"
            : "Đã cộng ví"
          : isEn
            ? "Pending settlement"
            : "Chờ đối soát",
      });

      txs.push({
        id: `#FEE-${o.shopOrderId.slice(0, 6).toUpperCase()}`,
        time: timeStr,
        type: "FEE",
        typeLabel: isEn ? "Platform fee (4%)" : "Phí nền tảng (4%)",
        orderId: shortOrder,
        source: isEn ? `${platformName} System` : `Hệ thống ${platformName}`,
        amount: `-${formatVND(feeVnd)}`,
        amountClass: "red",
        statusLabel: isDone
          ? isEn
            ? "Deducted"
            : "Đã khấu trừ"
          : isEn
            ? "Estimated"
            : "Tạm tính",
      });
    }

    if (financeFilter === "ALL") return txs;
    return txs.filter((t) => t.type === financeFilter);
  }, [validOrders, financeFilter, platformName, locale]);

  const availableWalletBalanceVnd = useMemo(
    () => Math.round(deliveredRevenueVnd * 0.96),
    [deliveredRevenueVnd],
  );

  const pendingCodSettlementVnd = useMemo(() => {
    return orders
      .filter(
        (o) =>
          o.status === "CONFIRMED" ||
          o.status === "PACKING" ||
          o.status === "SHIPPING",
      )
      .reduce((sum, o) => sum + Math.round(o.shopTotalVnd * 0.96), 0);
  }, [orders]);

  // Settings (Cài đặt shop) save handler -> calls real PUT /v1/shops/me
  const [pickupMethod, setPickupMethod] = useState<"PICKUP" | "DROPOFF">("PICKUP");
  const [carrierViettel, setCarrierViettel] = useState(true);
  const [carrierVnpost, setCarrierVnpost] = useState(true);
  const [carrierExpress, setCarrierExpress] = useState(false);
  const [autoQrSlip, setAutoQrSlip] = useState(true);
  const [prepTime, setPrepTime] = useState("24H");

  const settingsNameTrimmed = settingsName.trim();
  const settingsNameInvalid =
    settingsNameTrimmed.length > 0 && settingsNameTrimmed.length < 3;
  const settingsPhoneTrimmed = settingsPhone.trim();
  const settingsPhoneInvalid =
    settingsPhoneTrimmed.length > 0 && !/^[0-9]{9,11}$/.test(settingsPhoneTrimmed);
  const settingsEmailTrimmed = settingsEmail.trim();
  const settingsEmailInvalid =
    settingsEmailTrimmed.length > 0 &&
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(settingsEmailTrimmed);

  const handleUploadShopLogoFile = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast(
        tx(
          "Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WebP).",
          "Please select a valid image file (JPG, PNG, WebP).",
        ),
      );
      return;
    }
    setUploadingShopLogo(true);
    try {
      const uploaded = await uploadMedia(file, "shops");
      setSettingsLogoUrl(uploaded.url);
      setSettingsLogoPreviewError(false);
      showToast(
        tx(
          "Đã tải ảnh logo lên. Bấm Lưu thay đổi để cập nhật gian hàng.",
          "Logo uploaded. Click Save changes to apply.",
        ),
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Tải ảnh logo thất bại.", "Failed to upload logo."),
      );
    } finally {
      setUploadingShopLogo(false);
    }
  };

  const handleSaveShopSettings = async () => {
    if (!shopRecord) return;
    if (!settingsNameTrimmed || settingsNameTrimmed.length < 3) {
      showToast(
        tx(
          "Tên gian hàng cần tối thiểu 3 ký tự.",
          "Shop name must be at least 3 characters.",
        ),
      );
      return;
    }
    if (settingsPhoneInvalid) {
      showToast(
        tx(
          "Số điện thoại liên hệ kho cần từ 9 đến 11 chữ số.",
          "Warehouse phone number must be 9 to 11 digits.",
        ),
      );
      return;
    }
    if (settingsEmailInvalid) {
      showToast(
        tx(
          "Email vận hành chưa đúng định dạng.",
          "Operations email format is invalid.",
        ),
      );
      return;
    }
    setSavingSettings(true);
    try {
      const updated = await updateMyShop({
        name: settingsNameTrimmed,
        phone: settingsPhoneTrimmed || undefined,
        email: settingsEmailTrimmed || undefined,
        address: settingsAddress.trim() || undefined,
        description: settingsDesc.trim() || undefined,
        logoUrl: settingsLogoUrl.trim() || undefined,
      });
      setShopRecord(updated);
      setLogoLoadError(false);
      syncSettingsFromShop(updated, userProfile);
      showToast(
        tx(
          "Đã lưu thông tin gian hàng thành công.",
          "Shop profile saved successfully.",
        ),
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Lưu cài đặt thất bại.", "Failed to save settings."),
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = () => {
    setShowLogoutConfirm(true);
  };

  const confirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logoutUser();
    } finally {
      setIsLoggingOut(false);
      setShowLogoutConfirm(false);
      router.push("/login");
    }
  };

  return (
    <div className="sc-shell">
      {/* ====================================================================
          LEFT SIDEBAR
          ==================================================================== */}
      <aside className="sc-sidebar">
        <div className="sc-sidebar-top">
          <Link
            className="sc-brand-bar"
            href="/"
            title={tx("Trang chủ", "Home")}
          >
            <div className="sc-brand-logo">{brandInitial}</div>
            <div className="sc-brand-text">
              <span className="sc-brand-title">{tx("Trang chủ", "Home")}</span>
            </div>
          </Link>

          <nav className="sc-nav">
            <button
              className={`sc-nav-btn ${activeTab === "overview" ? "is-active" : ""}`}
              onClick={() => setActiveTab("overview")}
              type="button"
            >
              <span>{tx("Tổng quan", "Overview")}</span>
            </button>

            <button
              className={`sc-nav-btn ${activeTab === "orders" ? "is-active" : ""}`}
              onClick={() => setActiveTab("orders")}
              type="button"
            >
              <span>{tx(`Đơn hàng (${orders.length})`, `Orders (${orders.length})`)}</span>
            </button>

            <button
              className={`sc-nav-btn ${activeTab === "products" || activeTab === "product-add" ? "is-active" : ""
                }`}
              onClick={() => setActiveTab("products")}
              type="button"
            >
              <span>{tx(`Sản phẩm (${products.length})`, `Products (${products.length})`)}</span>
            </button>

            <button
              className={`sc-nav-btn ${activeTab === "inventory" ? "is-active" : ""}`}
              onClick={() => setActiveTab("inventory")}
              type="button"
            >
              <span>{tx(`Kho hàng (${enrichedSkus.length})`, `Inventory (${enrichedSkus.length})`)}</span>
            </button>

            <button
              className={`sc-nav-btn ${activeTab === "vouchers" ? "is-active" : ""}`}
              onClick={() => setActiveTab("vouchers")}
              type="button"
            >
              <span>
                {tx("Voucher & Flash Sale", "Vouchers & Flash Sale")} ({activePromoSkus.length})
              </span>
            </button>

            <button
              className={`sc-nav-btn ${activeTab === "finance" ? "is-active" : ""}`}
              onClick={() => setActiveTab("finance")}
              type="button"
            >
              <span>{tx("Tài chính & Ví", "Finance & Wallet")}</span>
            </button>

            <button
              className={`sc-nav-btn ${activeTab === "reviews" ? "is-active" : ""}`}
              onClick={() => setActiveTab("reviews")}
              type="button"
            >
              <span>{tx("Đánh giá", "Reviews")}</span>
            </button>

            <button
              className={`sc-nav-btn ${activeTab === "complaints" ? "is-active" : ""}`}
              onClick={() => setActiveTab("complaints")}
              type="button"
            >
              <span>
                {tx("Khiếu nại", "Disputes")} (
                {disputes.filter((d) => d.status === "OPEN").length})
              </span>
            </button>

            <button
              className={`sc-nav-btn ${activeTab === "messages" ? "is-active" : ""}`}
              onClick={() => setActiveTab("messages")}
              type="button"
            >
              <span>
                {tx("Tin nhắn khách hàng", "Buyer Messages")}
                {unreadChatCount > 0 ? ` (${unreadChatCount})` : ""}
              </span>
            </button>

            <button
              className={`sc-nav-btn ${activeTab === "settings" ? "is-active" : ""}`}
              onClick={() => setActiveTab("settings")}
              type="button"
            >
              <span>{tx("Cài đặt shop", "Shop Settings")}</span>
            </button>
          </nav>
        </div>

        <div className="sc-sidebar-bottom">
          <button className="sc-nav-btn is-logout" onClick={handleLogout} type="button">
            <span>{tx("Đăng xuất", "Sign out")}</span>
          </button>
        </div>
      </aside>

      {/* ====================================================================
          MAIN AREA
          ==================================================================== */}
      <div className="sc-main-wrap">
        {/* Topbar */}
        <header className="sc-topbar">
          <div className="sc-shop-selector-wrap">
            <div className="sc-shop-selector" tabIndex={shopPublicHref ? 0 : undefined}>
              {activeAvatarUrl && !logoLoadError ? (
                /* eslint-disable-next-line @next/next/no-img-element */
                <img
                  alt={shopName}
                  onError={() => setLogoLoadError(true)}
                  src={activeAvatarUrl}
                  style={{
                    width: 24,
                    height: 24,
                    borderRadius: "50%",
                    objectFit: "cover",
                    flexShrink: 0,
                  }}
                />
              ) : (
                <MonoIcon name="user" size={16} />
              )}
              <span>{shopName}</span>
            </div>

            {shopPublicHref && (
              <div className="sc-shop-dropdown">
                <Link className="sc-shop-dropdown-link" href={shopPublicHref}>
                  <span className="sc-shop-dropdown-title">
                    {tx("Xem trang gian hàng", "Visit shop page")}
                  </span>
                  <span className="sc-shop-dropdown-url">{shopPublicHref}</span>
                </Link>
              </div>
            )}
          </div>
        </header>

        {shopAuthState !== "READY" ? (
          <main className="sc-page">
            <div
              className="sc-card"
              style={{
                padding: "48px 24px",
                textAlign: "center",
                maxWidth: 560,
                margin: "24px auto",
              }}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: "50%",
                  background: "#f6f6f7",
                  color: "#18181b",
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  marginBottom: 14,
                }}
              >
                <MonoIcon
                  name={shopAuthState === "UNAUTHENTICATED" ? "lock" : "home"}
                  size={22}
                />
              </div>
              <h1
                style={{
                  fontSize: 19,
                  fontWeight: 700,
                  margin: "0 0 8px",
                  color: "#18181b",
                }}
              >
                {shopAuthState === "LOADING"
                  ? tx(
                    "Đang tải thông tin gian hàng...",
                    "Loading shop information...",
                  )
                  : shopAuthState === "UNAUTHENTICATED"
                    ? tx(
                      "Vui lòng đăng nhập tài khoản Người bán",
                      "Please sign in with your Seller account",
                    )
                    : tx(
                      "Tài khoản này chưa sở hữu gian hàng",
                      "This account does not own a shop yet",
                    )}
              </h1>
              <p
                style={{
                  fontSize: 13.5,
                  color: "#71717a",
                  margin: "0 0 22px",
                  lineHeight: 1.5,
                }}
              >
                {shopAuthState === "LOADING"
                  ? tx(
                    "Hệ thống đang xác thực quyền sở hữu gian hàng từ cơ sở dữ liệu.",
                    "Verifying shop ownership from the database.",
                  )
                  : shopAuthState === "UNAUTHENTICATED"
                    ? tx(
                      "Mỗi tài khoản Người bán quản lý trực tiếp gian hàng thuộc quyền sở hữu của mình.",
                      "Each Seller account directly manages the shop it owns.",
                    )
                    : tx(
                      "Bạn chưa có gian hàng nào trong cơ sở dữ liệu. Hãy đăng ký mở gian hàng mới ngay bây giờ.",
                      "You do not have a shop yet. Register to open a new shop right now.",
                    )}
              </p>
              {shopAuthState !== "LOADING" && (
                <div
                  style={{
                    display: "flex",
                    justifyContent: "center",
                    gap: 10,
                    flexWrap: "wrap",
                  }}
                >
                  <Link
                    className="sc-btn-primary"
                    href={
                      shopAuthState === "UNAUTHENTICATED"
                        ? "/login?redirect=/seller"
                        : "/seller/register"
                    }
                    style={{ textDecoration: "none" }}
                  >
                    {shopAuthState === "UNAUTHENTICATED"
                      ? tx("Đăng nhập ngay", "Sign in now")
                      : tx("Đăng ký mở gian hàng", "Register a shop")}
                  </Link>
                  <Link
                    className="sc-btn-outline"
                    href="/"
                    style={{ textDecoration: "none" }}
                  >
                    {tx("Quay lại trang chủ", "Back to homepage")}
                  </Link>
                </div>
              )}
            </div>
          </main>
        ) : (
          <>
            {shopRecord && !isShopApproved && (
              <div
                role="alert"
                style={{
                  margin: "16px 24px 0",
                  padding: "12px 16px",
                  borderRadius: 6,
                  background: shopRecord.status === "PENDING" ? "#fffbeb" : "#fef2f2",
                  border:
                    shopRecord.status === "PENDING"
                      ? "1px solid #fde68a"
                      : "1px solid #fecaca",
                  color: shopRecord.status === "PENDING" ? "#92400e" : "#b91c1c",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  fontSize: 13,
                  fontWeight: 500,
                }}
              >
                <MonoIcon
                  name={shopRecord.status === "PENDING" ? "clock" : "lock"}
                  size={16}
                />
                <span>{shopBlockedMessage}</span>
              </div>
            )}

            {dataError && (
              <div
                style={{
                  margin: "16px 24px 0",
                  padding: "12px 16px",
                  borderRadius: 4,
                  background: "#fef2f2",
                  border: "1px solid #fecaca",
                  color: "#e5482d",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  fontSize: 13,
                }}
              >
                <span>{dataError}</span>
                {shopRecord && (
                  <button
                    className="sc-btn-outline"
                    onClick={() => void fetchShopWorkspaceData(shopRecord.id)}
                    style={{ padding: "4px 10px", fontSize: 12 }}
                    type="button"
                  >
                    {tx("Thử lại", "Retry")}
                  </button>
                )}
              </div>
            )}

            {/* ================================================================
                SCREEN 1: TỔNG QUAN (OVERVIEW)
                ================================================================ */}
            {activeTab === "overview" && (
              <main className="sc-page">
                <div className="sc-page-header">
                  <div>
                    <h1 className="sc-h1">
                      {tx(`Tổng quan gian hàng ${shopName}`, `${shopName} Overview`)}
                    </h1>
                  </div>
                  <div className="sc-segmented">
                    <button
                      className={`sc-seg-btn ${overviewPeriod === "TODAY" ? "is-active" : ""}`}
                      onClick={() => setOverviewPeriod("TODAY")}
                      type="button"
                    >
                      {tx("Hôm nay", "Today")}
                    </button>
                    <button
                      className={`sc-seg-btn ${overviewPeriod === "7D" ? "is-active" : ""}`}
                      onClick={() => setOverviewPeriod("7D")}
                      type="button"
                    >
                      {tx("7 ngày qua", "Last 7 days")}
                    </button>
                    <button
                      className={`sc-seg-btn ${overviewPeriod === "30D" ? "is-active" : ""}`}
                      onClick={() => setOverviewPeriod("30D")}
                      type="button"
                    >
                      {tx("30 ngày qua", "Last 30 days")}
                    </button>
                  </div>
                </div>

                {/* 4 KPI Cards from Real Data */}
                <div className="sc-kpi-grid-4">
                  <div className="sc-kpi-box">
                    <div className="sc-kpi-head">
                      <span className="sc-kpi-title">
                        {tx("Tổng doanh thu đơn hàng", "Total order revenue")}
                      </span>
                    </div>
                    <div
                      className="sc-kpi-value"
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {formatVND(overviewTotalRevenueVnd)}
                    </div>
                    <div className="sc-kpi-foot">
                      <span>
                        {tx("Đã giao thành công:", "Delivered:")}{" "}
                        <strong>{formatVND(overviewDeliveredRevenueVnd)}</strong>
                      </span>
                    </div>
                  </div>

                  <div className="sc-kpi-box">
                    <div className="sc-kpi-head">
                      <span className="sc-kpi-title">
                        {tx("Tổng số đơn hàng", "Total orders")}
                      </span>
                    </div>
                    <div
                      className="sc-kpi-value"
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {overviewOrders.length}
                    </div>
                    <div className="sc-kpi-foot">
                      <span>
                        {tx("Hợp lệ:", "Valid:")}{" "}
                        <strong>
                          {overviewValidOrders.length} {tx("đơn", "orders")}
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="sc-kpi-box">
                    <div className="sc-kpi-head">
                      <span className="sc-kpi-title">
                        {tx("Đang vận chuyển", "In transit")}
                      </span>
                    </div>
                    <div
                      className="sc-kpi-value"
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {overviewShippingOrders.length}
                    </div>
                    <div className="sc-kpi-foot">
                      <span>{tx("Đang trên lộ trình giao", "Out for delivery")}</span>
                    </div>
                  </div>

                  <div className="sc-kpi-box">
                    <div className="sc-kpi-head">
                      <span className="sc-kpi-title">
                        {tx("Đơn cần xử lý", "Orders to process")}
                      </span>
                      {overviewActionNeededOrders.length > 0 && (
                        <span className="sc-pill-badge is-orange">
                          {tx("Ưu tiên", "Priority")}
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        alignItems: "baseline",
                        justifyContent: "space-between",
                        marginTop: 8,
                      }}
                    >
                      <span
                        className="sc-kpi-value"
                        style={{
                          color: "#e5482d",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {overviewActionNeededOrders.length}
                      </span>
                      <button
                        onClick={() => setActiveTab("orders")}
                        style={{
                          border: "none",
                          background: "transparent",
                          color: "#e5482d",
                          fontSize: 12,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                        type="button"
                      >
                        {tx("Xem và xử lý", "Review & process")}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Bottom 2-column grid */}
                <div className="sc-overview-bottom">
                  {/* Left: Đơn cần xử lý gấp (Real Orders) */}
                  <div className="sc-card">
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        marginBottom: 14,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>
                          {tx("Đơn hàng cần xử lý", "Pending orders")}
                        </h2>
                        <span className="sc-pill-badge is-orange">
                          {actionNeededOrders.length}
                        </span>
                      </div>
                      <button
                        onClick={() => setActiveTab("orders")}
                        style={{
                          border: "none",
                          background: "transparent",
                          color: "#18181b",
                          fontSize: 12.5,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                        type="button"
                      >
                        {tx(`Xem tất cả (${orders.length})`, `View all (${orders.length})`)}
                      </button>
                    </div>

                    {actionNeededOrders.length === 0 ? (
                      <div
                        style={{
                          padding: "32px 16px",
                          textAlign: "center",
                          color: "#71717a",
                          fontSize: 13.5,
                        }}
                      >
                        {tx(
                          "Hiện không có đơn hàng nào đang chờ xử lý.",
                          "No orders waiting for action right now.",
                        )}
                      </div>
                    ) : (
                      <table className="sc-table">
                        <thead>
                          <tr>
                            <th>{tx("Mã đơn", "Order ID")}</th>
                            <th>{tx("Sản phẩm", "Product")}</th>
                            <th>{tx("Trạng thái", "Status")}</th>
                            <th>{tx("Tổng tiền", "Total")}</th>
                            <th style={{ textAlign: "right" }}>{tx("Thao tác", "Action")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {actionNeededOrders.slice(0, 5).map((o) => {
                            const firstItem = o.items?.[0];
                            const statusMeta = getOrderStatusMeta(o.status, locale);
                            return (
                              <tr key={o.shopOrderId}>
                                <td>
                                  <div style={{ fontWeight: 700, fontSize: 13 }}>
                                    {formatShortOrderId(o.shopOrderId)}
                                  </div>
                                  <div style={{ fontSize: 11.5, color: "#71717a" }}>
                                    {formatDateTimeLocale(o.createdAt, locale)}
                                  </div>
                                </td>
                                <td>
                                  <div style={{ fontSize: 13, fontWeight: 500 }}>
                                    {firstItem?.productName ||
                                      tx("Đơn hàng gian hàng", "Shop order")}
                                  </div>
                                  {firstItem && (
                                    <div style={{ fontSize: 11.5, color: "#71717a" }}>
                                      {tx("Phân loại:", "Variant:")} {firstItem.variantName} × {firstItem.quantity}
                                    </div>
                                  )}
                                </td>
                                <td>
                                  <span className={`sc-pill-badge ${statusMeta.badgeClass}`}>
                                    {statusMeta.label}
                                  </span>
                                </td>
                                <td
                                  style={{
                                    fontWeight: 700,
                                    fontVariantNumeric: "tabular-nums",
                                  }}
                                >
                                  {formatVND(o.shopTotalVnd)}
                                </td>
                                <td style={{ textAlign: "right" }}>
                                  <button
                                    className="sc-btn-primary"
                                    onClick={() => {
                                      setSelectedOrderId(o.shopOrderId);
                                      setActiveTab("orders");
                                    }}
                                    style={{ padding: "6px 14px", fontSize: 12 }}
                                    type="button"
                                  >
                                    {tx("Xử lý", "Process")}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>

                  {/* Right: Cảnh báo sắp hết hàng (Real Inventory) */}
                  <div
                    className="sc-card"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                        }}
                      >
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0 }}>
                            {tx("Cảnh báo sắp hết hàng", "Low stock alerts")}
                          </h2>
                          <span className="sc-pill-badge is-red">
                            {lowStockSkus.length} SKU
                          </span>
                        </div>
                      </div>

                      {lowStockSkus.length === 0 ? (
                        <div
                          style={{
                            padding: "32px 12px",
                            textAlign: "center",
                            color: "#71717a",
                            fontSize: 13,
                          }}
                        >
                          {tx(
                            "Tất cả phân loại sản phẩm đều còn tồn kho an toàn (≥ 5).",
                            "All product variants have healthy stock levels (≥ 5).",
                          )}
                        </div>
                      ) : (
                        <div className="sc-stock-alert-list">
                          {lowStockSkus.slice(0, 5).map((item) => (
                            <div className="sc-stock-alert-item" key={item.skuId}>
                              <div className="sc-prod-cell">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  alt={item.productName}
                                  className="sc-prod-thumb"
                                  src={item.imageUrl}
                                />
                                <div>
                                  <div className="sc-prod-name">{item.productName}</div>
                                  <div style={{ fontSize: 12, color: "#71717a" }}>
                                    {tx("Phân loại:", "Variant:")} {item.variantName}
                                  </div>
                                  <div
                                    style={{
                                      fontSize: 12,
                                      color: "#e5482d",
                                      fontWeight: 600,
                                    }}
                                  >
                                    {tx("Khả dụng:", "Available:")} {item.available}{" "}
                                    {tx("sản phẩm", "units")}
                                  </div>
                                </div>
                              </div>
                              <button
                                className="sc-btn-outline"
                                onClick={() => {
                                  setAdjustSkuId(item.skuId);
                                  setActiveTab("inventory");
                                }}
                                style={{ padding: "6px 12px", fontSize: 12 }}
                                type="button"
                              >
                                {tx("Nhập hàng", "Restock")}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        marginTop: 16,
                        paddingTop: 12,
                        borderTop: "1px solid #e4e4e7",
                        fontSize: 12,
                        color: "#71717a",
                      }}
                    >
                      <button
                        onClick={() => setActiveTab("inventory")}
                        style={{
                          border: "none",
                          background: "transparent",
                          color: "#18181b",
                          fontWeight: 600,
                          fontSize: 12,
                          cursor: "pointer",
                        }}
                        type="button"
                      >
                        {tx("Quản lý kho", "Manage inventory")}
                      </button>
                    </div>
                  </div>
                </div>
              </main>
            )}

            {/* ================================================================
                SCREEN 2: QUẢN LÝ ĐƠN HÀNG & CHI TIẾT ĐƠN THỰC TẾ
                ================================================================ */}
            {activeTab === "orders" && (
              <main className="sc-page">
                <div className="sc-page-header">
                  <div className="sc-title-row">
                    <h1 className="sc-h1">{tx("Quản lý đơn hàng", "Order management")}</h1>
                    <span className="sc-pill-badge is-gray">
                      {orders.length} {tx("đơn", "orders")}
                    </span>
                  </div>
                  <div className="sc-header-actions">
                    <div className="sc-search-input-wrap">
                      <MonoIcon name="search" size={14} />
                      <input
                        className="sc-search-input"
                        onChange={(e) => setOrderSearch(e.target.value)}
                        placeholder={tx(
                          "Tìm mã đơn, tên khách, sản phẩm...",
                          "Search order ID, customer, product...",
                        )}
                        type="text"
                        value={orderSearch}
                      />
                    </div>
                  </div>
                </div>

                {/* Filter Pills */}
                <div className="sc-filter-row">
                  <div className="sc-filter-pills">
                    {(
                      [
                        {
                          key: "ALL",
                          label: `${tx("Tất cả", "All")} (${orders.length})`,
                        },
                        {
                          key: "PENDING",
                          label: `${tx("Chờ xác nhận", "Pending")} (${orders.filter((o) => o.status === "PENDING").length})`,
                        },
                        {
                          key: "CONFIRMED",
                          label: `${tx("Đã xác nhận", "Confirmed")} (${orders.filter((o) => o.status === "CONFIRMED").length})`,
                        },
                        {
                          key: "PACKING",
                          label: `${tx("Đang đóng gói", "Packing")} (${orders.filter((o) => o.status === "PACKING").length})`,
                        },
                        {
                          key: "SHIPPING",
                          label: `${tx("Đang giao", "Shipping")} (${orders.filter((o) => o.status === "SHIPPING").length})`,
                        },
                        {
                          key: "DELIVERED",
                          label: `${tx("Đã giao", "Delivered")} (${orders.filter((o) => o.status === "DELIVERED").length})`,
                        },
                        {
                          key: "CANCELLED",
                          label: `${tx("Đã hủy", "Cancelled")} (${orders.filter((o) => o.status === "CANCELLED").length})`,
                        },
                      ] as const
                    ).map((tab) => (
                      <button
                        className={`sc-filter-pill ${orderFilter === tab.key ? "is-active" : ""}`}
                        key={tab.key}
                        onClick={() => setOrderFilter(tab.key)}
                        type="button"
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                {orderActionError && (
                  <div
                    role="alert"
                    style={{
                      padding: "10px 14px",
                      border: "1px solid #e5482d",
                      borderRadius: 4,
                      background: "#ffffff",
                      color: "#e5482d",
                      fontSize: 13.5,
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                    }}
                  >
                    <span>{orderActionError}</span>
                    <button
                      onClick={() => setOrderActionError(null)}
                      style={{
                        border: "none",
                        background: "transparent",
                        color: "#18181b",
                        cursor: "pointer",
                        fontWeight: 600,
                      }}
                      type="button"
                    >
                      ×
                    </button>
                  </div>
                )}

                {/* Orders Table */}
                <div className="sc-table-card">
                  <div className="sc-table-wrap">
                    {filteredOrders.length === 0 ? (
                      <div
                        style={{
                          padding: "40px 20px",
                          textAlign: "center",
                          color: "#71717a",
                          fontSize: 14,
                        }}
                      >
                        {tx(
                          "Không tìm thấy đơn hàng nào phù hợp với bộ lọc hiện tại.",
                          "No orders match the current filter.",
                        )}
                      </div>
                    ) : (
                      <table className="sc-table">
                        <thead>
                          <tr>
                            <th>{tx("Mã đơn & Thời gian", "Order ID & Time")}</th>
                            <th>{tx("Sản phẩm", "Products")}</th>
                            <th>{tx("Khách nhận", "Recipient")}</th>
                            <th>{tx("Tổng thanh toán", "Total")}</th>
                            <th>{tx("Trạng thái", "Status")}</th>
                            <th style={{ textAlign: "right" }}>
                              {tx("Thao tác xử lý", "Actions")}
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredOrders.map((order) => {
                            const statusMeta = getOrderStatusMeta(order.status, locale);
                            const isSelected =
                              selectedOrder?.shopOrderId === order.shopOrderId;
                            const isBusy = updatingOrderId === order.shopOrderId;

                            return (
                              <tr
                                key={order.shopOrderId}
                                onClick={() => setSelectedOrderId(order.shopOrderId)}
                                style={{
                                  cursor: "pointer",
                                  background: isSelected ? "#f6f6f7" : undefined,
                                }}
                              >
                                <td>
                                  <div style={{ fontWeight: 700, fontSize: 13 }}>
                                    {formatShortOrderId(order.shopOrderId)}
                                  </div>
                                  <div style={{ fontSize: 11.5, color: "#71717a" }}>
                                    {formatDateTimeLocale(order.createdAt, locale)}
                                  </div>
                                </td>
                                <td>
                                  {order.items && order.items.length > 0 ? (
                                    <div>
                                      <div style={{ fontWeight: 600, fontSize: 13 }}>
                                        {order.items[0].productName}
                                      </div>
                                      <div style={{ fontSize: 12, color: "#71717a" }}>
                                        {order.items[0].variantName} ×{" "}
                                        {order.items[0].quantity}
                                        {order.items.length > 1
                                          ? tx(
                                            ` (+${order.items.length - 1} sản phẩm khác)`,
                                            ` (+${order.items.length - 1} more items)`,
                                          )
                                          : ""}
                                      </div>
                                    </div>
                                  ) : (
                                    <span style={{ color: "#71717a", fontSize: 12.5 }}>
                                      {tx("Chi tiết trong đơn", "See order details")}
                                    </span>
                                  )}
                                </td>
                                <td>
                                  <div style={{ fontWeight: 600, fontSize: 13 }}>
                                    {order.address?.recipientName || tx("Khách mua hàng", "Buyer")}
                                  </div>
                                  <div style={{ fontSize: 12, color: "#71717a" }}>
                                    {order.address?.phone || ""}
                                    {order.address?.province
                                      ? ` · ${order.address.province}`
                                      : ""}
                                  </div>
                                </td>
                                <td>
                                  <div
                                    style={{
                                      fontWeight: 700,
                                      fontVariantNumeric: "tabular-nums",
                                    }}
                                  >
                                    {formatVND(order.shopTotalVnd)}
                                  </div>
                                  <div style={{ fontSize: 11.5, color: "#71717a" }}>
                                    {order.paymentMethod || "COD"}
                                  </div>
                                </td>
                                <td>
                                  <span
                                    className={`sc-pill-badge ${statusMeta.badgeClass}`}
                                  >
                                    {statusMeta.label}
                                  </span>
                                </td>
                                <td
                                  onClick={(e) => e.stopPropagation()}
                                  style={{ textAlign: "right" }}
                                >
                                  <div
                                    style={{
                                      display: "inline-flex",
                                      gap: 6,
                                      flexWrap: "wrap",
                                      justifyContent: "flex-end",
                                    }}
                                  >
                                    {order.status === "PENDING" && (
                                      <>
                                        <button
                                          className="sc-btn-primary"
                                          disabled={isBusy}
                                          onClick={() =>
                                            void handleUpdateOrderStatus(
                                              order.shopOrderId,
                                              "CONFIRMED",
                                            )
                                          }
                                          style={{ padding: "5px 10px", fontSize: 12 }}
                                          type="button"
                                        >
                                          {tx("Xác nhận đơn", "Confirm order")}
                                        </button>
                                        <button
                                          className="sc-btn-outline"
                                          disabled={isBusy}
                                          onClick={() =>
                                            void handleCancelOrder(order.shopOrderId)
                                          }
                                          style={{ padding: "5px 10px", fontSize: 12 }}
                                          type="button"
                                        >
                                          {tx("Hủy", "Cancel")}
                                        </button>
                                      </>
                                    )}
                                    {order.status === "CONFIRMED" && (
                                      <>
                                        <button
                                          className="sc-btn-primary"
                                          disabled={isBusy}
                                          onClick={() =>
                                            void handleUpdateOrderStatus(
                                              order.shopOrderId,
                                              "PACKING",
                                            )
                                          }
                                          style={{ padding: "5px 10px", fontSize: 12 }}
                                          type="button"
                                        >
                                          {tx("Đóng gói", "Pack")}
                                        </button>
                                        <button
                                          className="sc-btn-outline"
                                          disabled={isBusy}
                                          onClick={() =>
                                            void handleCancelOrder(order.shopOrderId)
                                          }
                                          style={{ padding: "5px 10px", fontSize: 12 }}
                                          type="button"
                                        >
                                          {tx("Hủy", "Cancel")}
                                        </button>
                                      </>
                                    )}
                                    {order.status === "PACKING" && (
                                      <>
                                        {order.shippingMode === "shipping-v1" &&
                                          order.hasShippingQuote ? (
                                          !sellerShipmentsByOrder[order.shopOrderId] ? (
                                            <button
                                              className="sc-btn-primary"
                                              disabled={bookingOrderId === order.shopOrderId}
                                              onClick={() =>
                                                void handleBookShipment(order.shopOrderId)
                                              }
                                              style={{ padding: "5px 10px", fontSize: 12 }}
                                              type="button"
                                            >
                                              {bookingOrderId === order.shopOrderId
                                                ? tx("Đang tạo...", "Booking...")
                                                : tx("Tạo vận đơn", "Book shipment")}
                                            </button>
                                          ) : (
                                            <button
                                              className="sc-btn-outline"
                                              disabled={
                                                loadingLabelId ===
                                                sellerShipmentsByOrder[order.shopOrderId].shipmentId
                                              }
                                              onClick={() =>
                                                void handleOpenLabel(
                                                  order,
                                                  sellerShipmentsByOrder[order.shopOrderId],
                                                )
                                              }
                                              style={{ padding: "5px 10px", fontSize: 12 }}
                                              type="button"
                                            >
                                              {tx("In phiếu gửi", "Print label")}
                                            </button>
                                          )
                                        ) : (
                                          <button
                                            className="sc-btn-primary"
                                            disabled={isBusy}
                                            onClick={() =>
                                              void handleUpdateOrderStatus(
                                                order.shopOrderId,
                                                "SHIPPING",
                                              )
                                            }
                                            style={{ padding: "5px 10px", fontSize: 12 }}
                                            type="button"
                                          >
                                            {tx("Giao bưu tá", "Hand over to carrier")}
                                          </button>
                                        )}
                                      </>
                                    )}
                                    {order.status === "SHIPPING" &&
                                      order.shippingMode !== "shipping-v1" && (
                                        <button
                                          className="sc-btn-primary"
                                          disabled={isBusy}
                                          onClick={() =>
                                            void handleUpdateOrderStatus(
                                              order.shopOrderId,
                                              "DELIVERED",
                                            )
                                          }
                                          style={{ padding: "5px 10px", fontSize: 12 }}
                                          type="button"
                                        >
                                          {tx("Xác nhận đã giao", "Mark delivered")}
                                        </button>
                                      )}
                                    <button
                                      className="sc-btn-outline"
                                      onClick={() => setSelectedOrderId(order.shopOrderId)}
                                      style={{ padding: "5px 10px", fontSize: 12 }}
                                      type="button"
                                    >
                                      {tx("Chi tiết", "Details")}
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>

                {/* Selected Order Detail View */}
                {selectedOrder && (
                  <>
                    <div
                      className="sc-page-header"
                      style={{ marginTop: 12, paddingTop: 16, borderTop: "1px solid #e4e4e7" }}
                    >
                      <div className="sc-title-row">
                        <h2 style={{ fontSize: 18, fontWeight: 600, margin: 0 }}>
                          {tx("Chi tiết đơn", "Order details")}{" "}
                          {formatShortOrderId(selectedOrder.shopOrderId)}
                        </h2>
                        <span
                          className={`sc-pill-badge ${getOrderStatusMeta(selectedOrder.status, locale).badgeClass}`}
                        >
                          {getOrderStatusMeta(selectedOrder.status, locale).label}
                        </span>
                        <span className="sc-pill-badge is-gray">
                          {selectedOrder.paymentMethod || "COD"}
                        </span>
                      </div>
                    </div>

                    <div className="sc-two-col-layout">
                      <div className="sc-stack">
                        <div className="sc-card">
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              marginBottom: 16,
                            }}
                          >
                            <h3 style={{ fontSize: 15, fontWeight: 600, margin: 0 }}>
                              {tx(
                                `Kiện hàng (${selectedOrder.items?.length || 0} phân loại)`,
                                `Parcel (${selectedOrder.items?.length || 0} variants)`,
                              )}
                            </h3>
                            <span style={{ fontSize: 12.5, color: "#71717a" }}>
                              {tx("Mã định danh:", "Order UUID:")} {selectedOrder.shopOrderId}
                            </span>
                          </div>

                          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                            {(selectedOrder.items || []).map((item, idx) => (
                              <div
                                key={`${item.skuId}-${idx}`}
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  justifyContent: "space-between",
                                  gap: 16,
                                  paddingBottom: 12,
                                  borderBottom:
                                    idx < (selectedOrder.items?.length || 0) - 1
                                      ? "1px solid #e4e4e7"
                                      : "none",
                                }}
                              >
                                <div>
                                  <div style={{ fontSize: 14, fontWeight: 600 }}>
                                    {item.productName}
                                  </div>
                                  <div
                                    style={{
                                      fontSize: 12.5,
                                      color: "#71717a",
                                      marginTop: 4,
                                    }}
                                  >
                                    {tx("Phân loại:", "Variant:")} {item.variantName}
                                  </div>
                                  <div
                                    style={{
                                      fontSize: 13,
                                      color: "#18181b",
                                      marginTop: 4,
                                      fontVariantNumeric: "tabular-nums",
                                    }}
                                  >
                                    {formatVND(item.unitPriceVnd)} × {item.quantity}
                                  </div>
                                </div>
                                <div
                                  style={{
                                    fontSize: 15,
                                    fontWeight: 700,
                                    fontVariantNumeric: "tabular-nums",
                                  }}
                                >
                                  {formatVND(item.lineTotalVnd)}
                                </div>
                              </div>
                            ))}
                          </div>
                        </div>

                        <div className="sc-card">
                          <h3 style={{ fontSize: 15, fontWeight: 600, margin: "0 0 16px" }}>
                            {tx("Tóm tắt thanh toán đơn hàng", "Order payout summary")}
                          </h3>
                          <div
                            style={{
                              display: "flex",
                              flexDirection: "column",
                              gap: 12,
                              fontSize: 13.5,
                            }}
                          >
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                              <span style={{ color: "#71717a" }}>
                                {tx("Tổng tiền hàng", "Items subtotal")}
                              </span>
                              <span
                                style={{
                                  fontWeight: 600,
                                  fontVariantNumeric: "tabular-nums",
                                }}
                              >
                                {formatVND(
                                  selectedOrder.itemTotalVnd || selectedOrder.shopTotalVnd,
                                )}
                              </span>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                              <span style={{ color: "#71717a" }}>
                                {tx("Phí vận chuyển", "Shipping fee")}
                              </span>
                              <span
                                style={{
                                  fontWeight: 600,
                                  fontVariantNumeric: "tabular-nums",
                                }}
                              >
                                {formatVND(selectedOrder.shippingFeeVnd || 0)}
                              </span>
                            </div>
                            <div style={{ display: "flex", justifyContent: "space-between" }}>
                              <span style={{ color: "#71717a" }}>
                                {tx("Phí nền tảng (4%)", "Platform fee (4%)")}
                              </span>
                              <span
                                style={{
                                  color: "#e5482d",
                                  fontWeight: 600,
                                  fontVariantNumeric: "tabular-nums",
                                }}
                              >
                                -{formatVND(Math.round(selectedOrder.shopTotalVnd * 0.04))}
                              </span>
                            </div>
                            <div
                              style={{
                                borderTop: "1px solid #e4e4e7",
                                paddingTop: 14,
                                marginTop: 4,
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                              }}
                            >
                              <div>
                                <div style={{ fontSize: 15, fontWeight: 700 }}>
                                  {tx("Thực nhận ví shop", "Net shop payout")}
                                </div>
                                <div style={{ fontSize: 12, color: "#71717a" }}>
                                  {tx(
                                    "Cộng vào số dư khả dụng khi đơn giao thành công",
                                    "Credited to available balance upon delivery",
                                  )}
                                </div>
                              </div>
                              <div
                                style={{
                                  fontSize: 20,
                                  fontWeight: 700,
                                  color: "#e5482d",
                                  fontVariantNumeric: "tabular-nums",
                                }}
                              >
                                {formatVND(Math.round(selectedOrder.shopTotalVnd * 0.96))}
                              </div>
                            </div>
                          </div>
                        </div>
                      </div>

                      <div className="sc-stack">
                        <div className="sc-card">
                          <h3
                            style={{
                              fontSize: 14.5,
                              fontWeight: 600,
                              margin: "0 0 12px",
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <MonoIcon name="pin" /> {tx("Thông tin người nhận", "Recipient info")}
                          </h3>
                          <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                            {selectedOrder.address?.recipientName || tx("Khách mua hàng", "Buyer")}{" "}
                            <span style={{ fontWeight: 400, color: "#71717a" }}>
                              {selectedOrder.address?.phone || ""}
                            </span>
                          </div>
                          <p
                            style={{
                              fontSize: 13,
                              color: "#71717a",
                              margin: "8px 0 0",
                              lineHeight: 1.5,
                            }}
                          >
                            {[
                              selectedOrder.address?.streetAddress,
                              selectedOrder.address?.ward,
                              selectedOrder.address?.district,
                              selectedOrder.address?.province,
                            ]
                              .filter(Boolean)
                              .join(", ") || tx("Địa chỉ giao hàng tiêu chuẩn", "Standard delivery address")}
                          </p>
                        </div>

                        <div className="sc-card">
                          <h3
                            style={{
                              fontSize: 14.5,
                              fontWeight: 600,
                              margin: "0 0 10px",
                              display: "flex",
                              alignItems: "center",
                              gap: 6,
                            }}
                          >
                            <MonoIcon name="truck" /> {tx("Thông tin kho xuất hàng", "Warehouse info")}
                          </h3>
                          <div style={{ fontSize: 13, color: "#71717a", lineHeight: 1.5 }}>
                            <div>
                              <strong>{tx("Gian hàng:", "Shop:")}</strong> {shopName} ({ownerDisplayName})
                            </div>
                            <div>
                              <strong>{tx("Địa chỉ kho:", "Warehouse address:")}</strong> {shopAddress}
                            </div>
                            <div>
                              <strong>{tx("Số điện thoại kho:", "Warehouse phone:")}</strong> {shopPhone}
                            </div>
                          </div>
                        </div>

                        {/* Shipment & Label Card */}
                        <div className="sc-card">
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 8,
                              marginBottom: 12,
                            }}
                          >
                            <h3 style={{ fontSize: 14.5, fontWeight: 600, margin: 0 }}>
                              {tx("Vận đơn & Phiếu gửi", "Shipment & Label")}
                            </h3>
                            {selectedShipment && (
                              <span className="sc-pill-badge is-blue">
                                {getShipmentStatusLabel(selectedShipment.status, locale)}
                              </span>
                            )}
                          </div>

                          {!selectedShipment ? (
                            <div style={{ fontSize: 13, color: "#71717a" }}>
                              <p style={{ margin: "0 0 10px" }}>
                                {selectedOrder.status === "PACKING"
                                  ? selectedOrder.shippingMode === "shipping-v1" &&
                                    selectedOrder.hasShippingQuote
                                    ? tx(
                                      "Đơn đã sẵn sàng đóng gói. Bấm để lấy mã vận đơn từ đơn vị vận chuyển.",
                                      "Order is packing. Click below to book carrier shipment.",
                                    )
                                    : tx(
                                      "Đơn hàng không dùng báo giá vận chuyển tự động. Bấm Giao bưu tá để cập nhật trạng thái đang giao.",
                                      "This order uses manual carrier handoff. Click Hand over to carrier when shipped.",
                                    )
                                  : tx(
                                    "Chưa có vận đơn. Chuyển đơn sang Đang đóng gói (PACKING) để tiếp tục xử lý giao hàng.",
                                    "No shipment yet. Move order to PACKING status to proceed with shipping.",
                                  )}
                              </p>
                              {selectedOrder.status === "PACKING" &&
                                (selectedOrder.shippingMode === "shipping-v1" &&
                                  selectedOrder.hasShippingQuote ? (
                                  <button
                                    className="sc-btn-primary"
                                    disabled={bookingOrderId === selectedOrder.shopOrderId}
                                    onClick={() =>
                                      void handleBookShipment(selectedOrder.shopOrderId)
                                    }
                                    type="button"
                                  >
                                    {bookingOrderId === selectedOrder.shopOrderId
                                      ? tx("Đang tạo vận đơn...", "Booking...")
                                      : tx("Tạo vận đơn ngay", "Book shipment now")}
                                  </button>
                                ) : (
                                  <button
                                    className="sc-btn-primary"
                                    disabled={updatingOrderId === selectedOrder.shopOrderId}
                                    onClick={() =>
                                      void handleUpdateOrderStatus(
                                        selectedOrder.shopOrderId,
                                        "SHIPPING",
                                      )
                                    }
                                    type="button"
                                  >
                                    {tx("Giao bưu tá", "Hand over to carrier")}
                                  </button>
                                ))}
                            </div>
                          ) : (
                            <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13 }}>
                              <div>
                                <span style={{ color: "#71717a" }}>
                                  {tx("Hãng vận chuyển:", "Carrier:")}{" "}
                                </span>
                                <strong>
                                  {getProviderDisplayName(selectedShipment.provider, locale)}
                                </strong>
                              </div>
                              <div>
                                <span style={{ color: "#71717a" }}>
                                  {tx("Mã vận đơn:", "Tracking code:")}{" "}
                                </span>
                                <strong style={{ color: "#0f766e" }}>
                                  {selectedShipment.trackingCode ||
                                    getBookingStateLabel(selectedShipment.bookingState, locale)}
                                </strong>
                              </div>
                              <div>
                                <span style={{ color: "#71717a" }}>
                                  {tx("Thu hộ COD:", "COD amount:")}{" "}
                                </span>
                                <strong>{formatVND(selectedShipment.codAmountVnd)}</strong>
                              </div>
                              <div>
                                <span style={{ color: "#71717a" }}>
                                  {tx("Cước báo giá / Thực tế:", "Quoted / Actual fee:")}{" "}
                                </span>
                                <strong>
                                  {formatVND(selectedShipment.quotedFeeVnd)}
                                  {selectedShipment.actualFeeVnd !== null
                                    ? ` / ${formatVND(selectedShipment.actualFeeVnd)}`
                                    : ""}
                                </strong>
                              </div>

                              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginTop: 4 }}>
                                {selectedShipment.bookingState === "BOOKED" &&
                                  selectedShipment.trackingCode && (
                                    <button
                                      className="sc-btn-primary"
                                      disabled={loadingLabelId === selectedShipment.shipmentId}
                                      onClick={() =>
                                        void handleOpenLabel(selectedOrder, selectedShipment)
                                      }
                                      style={{ padding: "6px 12px", fontSize: 12.5 }}
                                      type="button"
                                    >
                                      {loadingLabelId === selectedShipment.shipmentId
                                        ? tx("Đang tải...", "Loading...")
                                        : tx("In phiếu giao hàng", "Print shipping label")}
                                    </button>
                                  )}
                                {["READY", "PICKING"].includes(selectedShipment.status) &&
                                  selectedShipment.bookingState !== "CANCELLED" && (
                                    <button
                                      className="sc-btn-outline"
                                      disabled={
                                        cancellingShipmentId === selectedShipment.shipmentId
                                      }
                                      onClick={() =>
                                        void handleCancelShipment(selectedShipment.shipmentId)
                                      }
                                      style={{
                                        padding: "6px 12px",
                                        fontSize: 12.5,
                                        color: "#dc2626",
                                        borderColor: "#fecaca",
                                      }}
                                      type="button"
                                    >
                                      {cancellingShipmentId === selectedShipment.shipmentId
                                        ? tx("Đang hủy...", "Cancelling...")
                                        : tx("Hủy vận đơn", "Cancel shipment")}
                                    </button>
                                  )}
                                {isCarrierSimulatorEnabled() &&
                                  selectedShipment.provider === "SIMULATOR" && (
                                    <a
                                      href={`/carrier-simulator?shipmentId=${encodeURIComponent(selectedShipment.shipmentId)}`}
                                      rel="noopener noreferrer"
                                      style={{
                                        padding: "6px 12px",
                                        fontSize: 12.5,
                                        borderRadius: 8,
                                        border: "1px solid #fde68a",
                                        background: "#fffbeb",
                                        color: "#b45309",
                                        fontWeight: 600,
                                        textDecoration: "none",
                                        display: "inline-flex",
                                        alignItems: "center",
                                      }}
                                      target="_blank"
                                    >
                                      {tx(
                                        "Mở Cổng giả lập ĐVVC ↗",
                                        "Open Carrier Simulator ↗",
                                      )}
                                    </a>
                                  )}
                              </div>

                              {selectedOrderEvents.length > 0 && (
                                <div
                                  style={{
                                    marginTop: 6,
                                    paddingTop: 10,
                                    borderTop: "1px dashed #e4e4e7",
                                    display: "flex",
                                    flexDirection: "column",
                                    gap: 6,
                                  }}
                                >
                                  <div style={{ fontSize: 12, fontWeight: 700, color: "#52525b" }}>
                                    {tx("Mốc hành trình vận chuyển", "Tracking timeline")}
                                  </div>
                                  {selectedOrderEvents.slice(0, 6).map((ev) => (
                                    <div
                                      key={`${ev.version}-${ev.observedAt}`}
                                      style={{
                                        display: "flex",
                                        justifyContent: "space-between",
                                        fontSize: 12,
                                        color: "#3f3f46",
                                      }}
                                    >
                                      <span>{getShipmentStatusLabel(ev.status, locale)}</span>
                                      <span style={{ color: "#71717a" }}>
                                        {formatDateTimeLocale(ev.observedAt, locale)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* COD & Freight Settlement Card */}
                        <div className="sc-card">
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              gap: 8,
                              marginBottom: 10,
                            }}
                          >
                            <h3 style={{ fontSize: 14.5, fontWeight: 600, margin: 0 }}>
                              {tx("Đối soát COD & Thanh toán", "COD & Freight Settlement")}
                            </h3>
                            {selectedOrderSettlement && (
                              <span
                                className={`sc-pill-badge ${selectedOrderSettlement.manualHold
                                  ? "is-orange"
                                  : "is-mint"
                                  }`}
                              >
                                {selectedOrderSettlement.manualHold
                                  ? tx("Đang tạm giữ", "On hold")
                                  : getSettlementStateLabel(
                                    selectedOrderSettlement.state,
                                    locale,
                                  )}
                              </span>
                            )}
                          </div>

                          {loadingOrderLogistics && !selectedOrderSettlement ? (
                            <div style={{ fontSize: 12.5, color: "#71717a" }}>
                              {tx("Đang tải đối soát...", "Loading settlement...")}
                            </div>
                          ) : !selectedOrderSettlement ? (
                            <div style={{ fontSize: 12.5, color: "#71717a" }}>
                              {tx(
                                "Bảng đối soát tự động tạo sau khi giao hàng / đối soát giao dịch hoàn tất.",
                                "Settlement record appears once delivery or payment events arrive.",
                              )}
                            </div>
                          ) : (
                            <div
                              style={{
                                display: "flex",
                                flexDirection: "column",
                                gap: 7,
                                fontSize: 12.5,
                              }}
                            >
                              <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#71717a" }}>
                                  {tx("Kênh thu tiền", "Channel")}
                                </span>
                                <strong>{selectedOrderSettlement.channel}</strong>
                              </div>
                              <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#71717a" }}>
                                  {tx("Phí vận chuyển thực tế", "Carrier fee")}
                                </span>
                                <span>{formatVND(selectedOrderSettlement.carrierFeeVnd)}</span>
                              </div>
                              <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#71717a" }}>
                                  {tx("Trợ giá từ sàn", "Platform subsidy")}
                                </span>
                                <span style={{ color: "#0f766e" }}>
                                  {formatVND(selectedOrderSettlement.platformSubsidyVnd)}
                                </span>
                              </div>
                              <div style={{ display: "flex", justifyContent: "space-between" }}>
                                <span style={{ color: "#71717a" }}>
                                  {tx("Tiền đã thu nhận", "Gross received")}
                                </span>
                                <span>{formatVND(selectedOrderSettlement.grossReceivedVnd)}</span>
                              </div>
                              <div
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  paddingTop: 6,
                                  borderTop: "1px solid #e4e4e7",
                                  fontWeight: 700,
                                }}
                              >
                                <span>{tx("Đã thanh toán cho Shop", "Paid to Shop")}</span>
                                <span style={{ color: "#0f766e" }}>
                                  {formatVND(selectedOrderSettlement.sellerPaidVnd)}
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </main>
            )}

            {/* ================================================================
                SCREEN 3: SẢN PHẨM (PRODUCTS LIST)
                ================================================================ */}
            {activeTab === "products" && (
              <main className="sc-page">
                <div style={{ display: "grid", gridTemplateColumns: "1.8fr 1fr", gap: 18 }}>
                  <div
                    className="sc-card"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                      gap: 18,
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: 12,
                        flexWrap: "wrap",
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <h1 className="sc-h1">{tx("Sản phẩm", "Products")}</h1>
                        <span className="sc-pill-badge is-gray">
                          {products.length} {tx("sản phẩm", "products")}
                        </span>
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <div className="sc-search-input-wrap">
                          <MonoIcon name="search" size={14} />
                          <input
                            className="sc-search-input"
                            onChange={(e) => setProductSearch(e.target.value)}
                            placeholder={tx(
                              "Tìm tên sản phẩm, phân loại...",
                              "Search product name, variant...",
                            )}
                            type="text"
                            value={productSearch}
                          />
                        </div>
                        <button
                          className="sc-btn-primary"
                          disabled={!isShopApproved}
                          onClick={() => {
                            if (!isShopApproved) {
                              showToast(shopBlockedMessage);
                              return;
                            }
                            setActiveTab("product-add");
                          }}
                          style={
                            !isShopApproved
                              ? { opacity: 0.55, cursor: "not-allowed" }
                              : undefined
                          }
                          title={!isShopApproved ? shopBlockedMessage : undefined}
                          type="button"
                        >
                          {tx("Thêm sản phẩm mới", "Add new product")}
                        </button>
                      </div>
                    </div>

                    <div
                      style={{
                        display: "grid",
                        gridTemplateColumns: "repeat(4, 1fr)",
                        gap: 12,
                      }}
                    >
                      <div>
                        <div style={{ fontSize: 11, color: "#71717a", fontWeight: 600 }}>
                          {tx("Tổng giá trị kho", "Total stock value")}
                        </div>
                        <div
                          style={{
                            fontSize: 17,
                            fontWeight: 700,
                            marginTop: 4,
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {formatVND(totalInventoryValueVnd)}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: "#71717a", fontWeight: 600 }}>
                          {tx("Tổng phân loại SKU", "Total SKU variants")}
                        </div>
                        <div
                          style={{
                            fontSize: 17,
                            fontWeight: 700,
                            marginTop: 4,
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {enrichedSkus.length} SKU
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: "#71717a", fontWeight: 600 }}>
                          {tx("Đang mở bán", "Active listings")}
                        </div>
                        <div
                          style={{
                            fontSize: 17,
                            fontWeight: 700,
                            marginTop: 4,
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {enrichedProducts.filter((p) => p.status === "ACTIVE").length}
                        </div>
                      </div>
                      <div>
                        <div style={{ fontSize: 11, color: "#71717a", fontWeight: 600 }}>
                          {tx("Cần nhập thêm hàng", "Need restocking")}
                        </div>
                        <div
                          style={{
                            fontSize: 17,
                            fontWeight: 700,
                            color: "#e5482d",
                            marginTop: 4,
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {lowStockSkus.length} SKU
                        </div>
                      </div>
                    </div>
                  </div>

                  <div
                    className="sc-card"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span style={{ fontSize: 14, fontWeight: 600 }}>
                        {tx("Cơ cấu danh mục sản phẩm", "Category breakdown")}
                      </span>
                      <span style={{ fontSize: 12, color: "#71717a" }}>
                        {categoryBreakdown.length} {tx("nhóm", "groups")}
                      </span>
                    </div>
                    <div>
                      <div
                        style={{
                          display: "flex",
                          flexDirection: "column",
                          gap: 6,
                          marginTop: 10,
                          fontSize: 12.5,
                          color: "#18181b",
                        }}
                      >
                        {categoryBreakdown.map((c) => (
                          <div
                            key={c.name}
                            style={{ display: "flex", justifyContent: "space-between" }}
                          >
                            <span>{c.name}</span>
                            <strong>
                              {c.count} {tx("SP", "items")} ({c.pct}%)
                            </strong>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="sc-filter-row">
                  <div className="sc-filter-pills">
                    <button
                      className={`sc-filter-pill ${productFilter === "ALL" ? "is-active" : ""}`}
                      onClick={() => setProductFilter("ALL")}
                      type="button"
                    >
                      {tx("Tất cả", "All")} ({enrichedProducts.length})
                    </button>
                    <button
                      className={`sc-filter-pill ${productFilter === "ACTIVE" ? "is-active" : ""}`}
                      onClick={() => setProductFilter("ACTIVE")}
                      type="button"
                    >
                      {tx("Đang bán", "In stock")} (
                      {
                        enrichedProducts.filter(
                          (p) => p.status === "ACTIVE" && p.totalAvailable > 0,
                        ).length
                      }
                      )
                    </button>
                    <button
                      className={`sc-filter-pill ${productFilter === "OUT" ? "is-active" : ""}`}
                      onClick={() => setProductFilter("OUT")}
                      type="button"
                    >
                      {tx("Hết hàng", "Out of stock")} (
                      {enrichedProducts.filter((p) => p.totalAvailable === 0).length})
                    </button>
                    <button
                      className={`sc-filter-pill ${productFilter === "HIDDEN" ? "is-active" : ""}`}
                      onClick={() => setProductFilter("HIDDEN")}
                      type="button"
                    >
                      {tx("Đã ẩn", "Hidden")} (
                      {enrichedProducts.filter((p) => p.status === "INACTIVE").length})
                    </button>
                  </div>

                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <select
                      aria-label={tx("Danh mục", "Category")}
                      className="sc-select"
                      onChange={(e) => setProductCategoryFilter(e.target.value)}
                      value={productCategoryFilter}
                    >
                      <option value="ALL">{tx("Tất cả danh mục", "All categories")}</option>
                      {categories.map((cat) => (
                        <option key={cat.categoryId} value={cat.categoryId}>
                          {translateCategoryName(cat.name, locale)}
                        </option>
                      ))}
                    </select>
                    <button
                      className="sc-btn-outline"
                      onClick={() => setCategoryRequestModalOpen(true)}
                      type="button"
                    >
                      {tx("Đề xuất danh mục mới", "Propose new category")}
                      {categoryRequests.filter((r) => r.status === "PENDING").length > 0
                        ? ` (${categoryRequests.filter((r) => r.status === "PENDING").length})`
                        : ""}
                    </button>
                  </div>
                </div>

                <div className="sc-table-card">
                  <div className="sc-table-wrap">
                    {filteredProducts.length === 0 ? (
                      <div
                        style={{
                          padding: "40px 20px",
                          textAlign: "center",
                          color: "#71717a",
                          fontSize: 14,
                        }}
                      >
                        {tx(
                          "Chưa có sản phẩm nào phù hợp. Hãy thêm sản phẩm mới.",
                          "No matching products found. Add a new product to get started.",
                        )}
                      </div>
                    ) : (
                      <table className="sc-table">
                        <thead>
                          <tr>
                            <th>{tx("Sản phẩm & Phân loại", "Product & Variants")}</th>
                            <th>{tx("Danh mục", "Category")}</th>
                            <th>{tx("Giá bán", "Price")}</th>
                            <th>{tx("Tồn khả dụng", "Available stock")}</th>
                            <th>{tx("Trạng thái", "Status")}</th>
                            <th style={{ textAlign: "right" }}>{tx("Thao tác", "Actions")}</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredProducts.map((item) => (
                            <tr key={item.productId}>
                              <td>
                                <div className="sc-prod-cell">
                                  {/* eslint-disable-next-line @next/next/no-img-element */}
                                  <img
                                    alt={item.name}
                                    className="sc-prod-thumb"
                                    src={item.imageUrl}
                                  />
                                  <div>
                                    <div className="sc-prod-name">{item.name}</div>
                                    <div className="sc-prod-sku">
                                      {item.skus.length} {tx("phân loại:", "variants:")}{" "}
                                      {item.skus.map((s) => s.variantName).join(", ")}
                                    </div>
                                  </div>
                                </div>
                              </td>
                              <td>
                                <span className="sc-pill-badge is-gray">
                                  {item.categoryName}
                                </span>
                              </td>
                              <td
                                style={{
                                  fontWeight: 700,
                                  fontVariantNumeric: "tabular-nums",
                                }}
                              >
                                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                                  <span>{formatVND(item.minPriceVnd)}</span>
                                  {item.discountPercent > 0 && (
                                    <span className="sc-pill-badge is-red">
                                      -{item.discountPercent}%
                                    </span>
                                  )}
                                </div>
                                {item.originalPriceVnd && (
                                  <div
                                    style={{
                                      fontSize: 11.5,
                                      color: "#71717a",
                                      fontWeight: 400,
                                      textDecoration: "line-through",
                                    }}
                                  >
                                    {formatVND(item.originalPriceVnd)}
                                  </div>
                                )}
                              </td>
                              <td style={{ fontVariantNumeric: "tabular-nums" }}>
                                {item.totalAvailable === 0 ? (
                                  <span className="sc-pill-badge is-red">
                                    0 ({tx("Hết hàng", "Out")})
                                  </span>
                                ) : item.totalAvailable < 5 ? (
                                  <span className="sc-pill-badge is-orange">
                                    {item.totalAvailable} ({tx("Sắp hết", "Low")})
                                  </span>
                                ) : (
                                  <span style={{ fontWeight: 600 }}>
                                    {item.totalAvailable}
                                  </span>
                                )}
                              </td>
                              <td>
                                <span
                                  className={`sc-pill-badge ${item.status === "ACTIVE" ? "is-mint" : "is-gray"
                                    }`}
                                >
                                  {item.status === "ACTIVE"
                                    ? tx("Đang bán", "Active")
                                    : tx("Đã ẩn", "Hidden")}
                                </span>
                              </td>
                              <td style={{ textAlign: "right" }}>
                                <div
                                  style={{
                                    display: "inline-flex",
                                    gap: 6,
                                    justifyContent: "flex-end",
                                  }}
                                >
                                  <button
                                    className="sc-btn-outline"
                                    onClick={() => handleOpenParcelModal(item)}
                                    style={{ padding: "5px 10px", fontSize: 12 }}
                                    type="button"
                                  >
                                    {tx("Đóng gói", "Parcel")}
                                  </button>
                                  <button
                                    className="sc-btn-outline"
                                    onClick={() => {
                                      if (item.skus[0]?.skuId) {
                                        setPromoSkuId(item.skus[0].skuId);
                                      }
                                      setActiveTab("vouchers");
                                    }}
                                    style={{ padding: "5px 10px", fontSize: 12 }}
                                    type="button"
                                  >
                                    {tx("Khuyến mãi", "Promote")}
                                  </button>
                                  <button
                                    className="sc-btn-outline"
                                    onClick={() => {
                                      if (item.skus[0]?.skuId) {
                                        setAdjustSkuId(item.skus[0].skuId);
                                      }
                                      setActiveTab("inventory");
                                    }}
                                    style={{ padding: "5px 10px", fontSize: 12 }}
                                    type="button"
                                  >
                                    {tx("Nhập kho", "Restock")}
                                  </button>
                                  <button
                                    className="sc-btn-outline"
                                    disabled={togglingProductId === item.productId}
                                    onClick={() => void handleToggleProductStatus(item)}
                                    style={{ padding: "5px 10px", fontSize: 12 }}
                                    type="button"
                                  >
                                    {item.status === "ACTIVE"
                                      ? tx("Ẩn", "Hide")
                                      : tx("Mở bán", "Activate")}
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </main>
            )}

            {/* ================================================================
                SCREEN 4: THÊM SẢN PHẨM MỚI (ADD PRODUCT - REAL API & CLEAN INPUTS)
                ================================================================ */}
            {activeTab === "product-add" && (
              <main className="sc-page">
                <div className="sc-page-header">
                  <div>
                    <div style={{ fontSize: 12.5, color: "#71717a", marginBottom: 4 }}>
                      <span
                        onClick={() => setActiveTab("products")}
                        style={{ cursor: "pointer" }}
                      >
                        {tx("Sản phẩm", "Products")}
                      </span>{" "}
                      / <strong style={{ color: "#18181b" }}>{tx("Thêm sản phẩm mới", "Add new product")}</strong>
                    </div>
                    <h1 className="sc-h1">{tx("Thêm sản phẩm mới", "Add new product")}</h1>
                  </div>
                </div>

                {!isShopApproved ? (
                  <div
                    className="sc-card"
                    style={{
                      padding: "40px 24px",
                      textAlign: "center",
                      maxWidth: 560,
                      margin: "16px auto",
                    }}
                  >
                    <div
                      style={{
                        width: 48,
                        height: 48,
                        borderRadius: "50%",
                        background: "#fffbeb",
                        color: "#b45309",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        marginBottom: 12,
                      }}
                    >
                      <MonoIcon name="lock" size={20} />
                    </div>
                    <h2 style={{ fontSize: 17, fontWeight: 700, margin: "0 0 8px" }}>
                      {tx(
                        "Chưa thể tạo sản phẩm mới",
                        "Product creation is locked",
                      )}
                    </h2>
                    <p
                      style={{
                        fontSize: 13.5,
                        color: "#52525b",
                        margin: "0 0 18px",
                        lineHeight: 1.5,
                      }}
                    >
                      {shopBlockedMessage}
                    </p>
                    <button
                      className="sc-btn-outline"
                      onClick={() => setActiveTab("products")}
                      type="button"
                    >
                      {tx("Quay lại danh sách sản phẩm", "Back to products")}
                    </button>
                  </div>
                ) : (
                  <div className="sc-two-col-layout">
                    <div className="sc-stack">
                      {/* Basic Info */}
                      <div className="sc-card">
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            marginBottom: 14,
                          }}
                        >
                          <span style={{ fontSize: 14.5, fontWeight: 600 }}>
                            {tx("Thông tin cơ bản", "Basic information")}
                          </span>
                          <span style={{ fontSize: 11, fontWeight: 600, color: "#71717a" }}>
                            {tx("Bắt buộc", "Required")}
                          </span>
                        </div>

                        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                          <div>
                            <label className="sc-field-label" htmlFor="prod-name-input">
                              <span>
                                {tx("Tên sản phẩm", "Product name")} <span style={{ color: "#e5482d" }}>*</span>
                              </span>
                              <span style={{ fontSize: 11.5, color: "#71717a" }}>
                                {prodTitle.length}/120
                              </span>
                            </label>
                            <input
                              className="sc-input"
                              id="prod-name-input"
                              maxLength={120}
                              onChange={(e) => setProdTitle(e.target.value)}
                              placeholder={tx(
                                "Nhập tên sản phẩm (Ví dụ: Giày Sneaker cổ thấp Canvas)",
                                "Enter product name (e.g. Low-top Canvas Sneakers)",
                              )}
                              type="text"
                              value={prodTitle}
                            />
                          </div>

                          <div>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "space-between",
                                gap: 8,
                              }}
                            >
                              <label className="sc-field-label" htmlFor="prod-cat-select">
                                <span>
                                  {tx("Danh mục sản phẩm", "Product category")} <span style={{ color: "#e5482d" }}>*</span>
                                </span>
                              </label>
                              <button
                                onClick={() => setCategoryRequestModalOpen(true)}
                                style={{
                                  background: "none",
                                  border: "none",
                                  padding: 0,
                                  color: "#0f766e",
                                  fontSize: 13,
                                  fontWeight: 600,
                                  cursor: "pointer",
                                  textDecoration: "underline",
                                }}
                                type="button"
                              >
                                {tx("Chưa có danh mục? Đề xuất mới", "Missing category? Propose new")}
                              </button>
                            </div>
                            <select
                              className="sc-input"
                              id="prod-cat-select"
                              onChange={(e) => setProdCategoryId(e.target.value)}
                              value={prodCategoryId}
                            >
                              <option value="">
                                {tx("-- Chọn danh mục sản phẩm --", "-- Select a category --")}
                              </option>
                              {categories.map((cat) => (
                                <option key={cat.categoryId} value={cat.categoryId}>
                                  {translateCategoryName(cat.name, locale)}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <label className="sc-field-label" htmlFor="prod-img-upload">
                              <span>{tx("Ảnh đại diện sản phẩm", "Product thumbnail image")}</span>
                            </label>
                            <div
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: 12,
                                flexWrap: "wrap",
                              }}
                            >
                              {prodImageUrl ? (
                                <img
                                  alt={prodTitle || tx("Ảnh sản phẩm", "Product image")}
                                  src={prodImageUrl}
                                  style={{
                                    width: 64,
                                    height: 64,
                                    objectFit: "cover",
                                    borderRadius: 6,
                                    border: "1px solid #e4e4e7",
                                    flexShrink: 0,
                                  }}
                                />
                              ) : null}
                              <label
                                className="sc-btn-outline"
                                htmlFor="prod-img-upload"
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 6,
                                  cursor: uploadingProductImage ? "wait" : "pointer",
                                  margin: 0,
                                  opacity: uploadingProductImage ? 0.65 : 1,
                                }}
                              >
                                <input
                                  accept="image/*"
                                  disabled={uploadingProductImage}
                                  id="prod-img-upload"
                                  onChange={(e) => void handleUploadProductImageFile(e)}
                                  style={{ display: "none" }}
                                  type="file"
                                />
                                {uploadingProductImage
                                  ? tx("Đang tải ảnh...", "Uploading...")
                                  : prodImageUrl
                                    ? tx("Đổi ảnh", "Change image")
                                    : tx("Tải ảnh lên", "Upload image")}
                              </label>
                              {prodImageUrl && (
                                <button
                                  className="sc-btn-outline"
                                  disabled={uploadingProductImage}
                                  onClick={() => setProdImageUrl("")}
                                  style={{ padding: "6px 10px", fontSize: 12 }}
                                  type="button"
                                >
                                  {tx("Xóa ảnh", "Remove")}
                                </button>
                              )}
                              <span style={{ fontSize: 12, color: "#71717a" }}>
                                {tx("JPG, PNG, WebP · Tối đa 5 MB", "JPG, PNG, WebP · Max 5 MB")}
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* Variants & Pricing */}
                      <div className="sc-card">
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginBottom: 14,
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 14.5, fontWeight: 600 }}>
                              {tx("Phân loại hàng & Giá bán", "Variants & Pricing")}
                            </div>
                            <div style={{ fontSize: 12, color: "#71717a" }}>
                              {tx(
                                "Nhập phân loại đơn giản hoặc tạo nhanh theo nhiều thuộc tính (Màu sắc, Kích cỡ...)",
                                "Add variants manually or generate by multiple attributes (Color, Size...)",
                              )}
                            </div>
                          </div>
                          <button
                            className="sc-btn-outline"
                            onClick={() => setUseMatrixMode((prev) => !prev)}
                            style={{ padding: "6px 12px", fontSize: 12 }}
                            type="button"
                          >
                            {useMatrixMode
                              ? tx("Chuyển về nhập đơn giản", "Switch to simple list")
                              : tx("Phân loại nhiều thuộc tính", "Multi-attribute variants")}
                          </button>
                        </div>

                        {useMatrixMode && (
                          <div
                            style={{
                              background: "#f6f6f7",
                              border: "1px solid #e4e4e7",
                              borderRadius: 6,
                              padding: 12,
                              marginBottom: 14,
                              display: "flex",
                              flexDirection: "column",
                              gap: 10,
                            }}
                          >
                            <div style={{ fontSize: 13, fontWeight: 600 }}>
                              {tx(
                                "Nhóm phân loại (tối đa 3 nhóm, giá trị cách nhau dấu phẩy)",
                                "Option groups (max 3 groups, comma-separated values)",
                              )}
                            </div>
                            {optionGroups.map((grp, gIdx) => (
                              <div
                                key={grp.id}
                                style={{
                                  display: "grid",
                                  gridTemplateColumns: "180px 1fr auto",
                                  gap: 8,
                                  alignItems: "center",
                                }}
                              >
                                <input
                                  aria-label={tx(`Tên nhóm ${gIdx + 1}`, `Option group ${gIdx + 1}`)}
                                  className="sc-input"
                                  onChange={(e) =>
                                    setOptionGroups((prev) =>
                                      prev.map((item) =>
                                        item.id === grp.id
                                          ? { ...item, name: e.target.value }
                                          : item,
                                      ),
                                    )
                                  }
                                  placeholder={
                                    gIdx === 0
                                      ? tx("VD: Màu sắc", "e.g. Color")
                                      : gIdx === 1
                                        ? tx("VD: Kích cỡ", "e.g. Size")
                                        : tx("VD: Dung lượng", "e.g. Capacity")
                                  }
                                  type="text"
                                  value={grp.name}
                                />
                                <input
                                  aria-label={tx(`Giá trị nhóm ${gIdx + 1}`, `Values ${gIdx + 1}`)}
                                  className="sc-input"
                                  onChange={(e) =>
                                    setOptionGroups((prev) =>
                                      prev.map((item) =>
                                        item.id === grp.id
                                          ? { ...item, rawValues: e.target.value }
                                          : item,
                                      ),
                                    )
                                  }
                                  placeholder={
                                    gIdx === 0
                                      ? tx("VD: Đen, Trắng, Xám", "e.g. Black, White, Gray")
                                      : gIdx === 1
                                        ? tx("VD: S, M, L, XL", "e.g. S, M, L, XL")
                                        : tx("VD: 128GB, 256GB", "e.g. 128GB, 256GB")
                                  }
                                  type="text"
                                  value={grp.rawValues}
                                />
                                {optionGroups.length > 1 && (
                                  <button
                                    className="sc-btn-outline"
                                    onClick={() =>
                                      setOptionGroups((prev) =>
                                        prev.filter((item) => item.id !== grp.id),
                                      )
                                    }
                                    style={{ padding: "6px 10px", fontSize: 12 }}
                                    type="button"
                                  >
                                    {tx("Xóa", "Remove")}
                                  </button>
                                )}
                              </div>
                            ))}
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                              {optionGroups.length < 3 && (
                                <button
                                  className="sc-btn-outline"
                                  onClick={() =>
                                    setOptionGroups((prev) => [
                                      ...prev,
                                      {
                                        id: `opt-${Date.now()}`,
                                        name: "",
                                        rawValues: "",
                                      },
                                    ])
                                  }
                                  style={{ padding: "6px 12px", fontSize: 12 }}
                                  type="button"
                                >
                                  {tx("+ Thêm nhóm phân loại", "+ Add option group")}
                                </button>
                              )}
                              <button
                                className="sc-btn-primary"
                                onClick={handleGenerateSkuMatrix}
                                style={{ padding: "6px 14px", fontSize: 12 }}
                                type="button"
                              >
                                {tx("Tạo danh sách phân loại", "Generate variants")}
                              </button>
                            </div>
                          </div>
                        )}

                        <div className="sc-table-wrap">
                          <table className="sc-table sc-variant-table">
                            <colgroup>
                              <col style={{ width: "30%" }} />
                              <col style={{ width: "21%" }} />
                              <col style={{ width: "16%" }} />
                              <col style={{ width: "24%" }} />
                              <col style={{ width: "64px" }} />
                            </colgroup>
                            <thead>
                              <tr>
                                <th>{tx("Tên phân loại", "Variant name")}</th>
                                <th>{tx("Giá bán (VND)", "Price (VND)")}</th>
                                <th>{tx("Tồn kho ban đầu", "Initial stock")}</th>
                                <th>{tx("Ảnh riêng (tùy chọn)", "Variant image (optional)")}</th>
                                <th />
                              </tr>
                            </thead>
                            <tbody>
                              {variants.map((v, idx) => (
                                <tr key={v.id}>
                                  <td>
                                    <input
                                      aria-label={tx(`Tên phân loại ${idx + 1}`, `Variant name ${idx + 1}`)}
                                      className="sc-input"
                                      onChange={(e) =>
                                        setVariants((prev) =>
                                          prev.map((item) =>
                                            item.id === v.id
                                              ? { ...item, name: e.target.value }
                                              : item,
                                          ),
                                        )
                                      }
                                      placeholder={tx("Ví dụ: Size 40 / Trắng", "e.g. Size 40 / White")}
                                      type="text"
                                      value={v.name}
                                    />
                                  </td>
                                  <td>
                                    <input
                                      aria-label={tx(`Giá bán phân loại ${idx + 1}`, `Variant price ${idx + 1}`)}
                                      className="sc-input"
                                      onChange={(e) =>
                                        setVariants((prev) =>
                                          prev.map((item) =>
                                            item.id === v.id
                                              ? { ...item, price: e.target.value }
                                              : item,
                                          ),
                                        )
                                      }
                                      placeholder={tx("Ví dụ: 450000", "e.g. 450000")}
                                      type="number"
                                      value={v.price}
                                    />
                                  </td>
                                  <td>
                                    <input
                                      aria-label={tx(`Tồn kho phân loại ${idx + 1}`, `Variant stock ${idx + 1}`)}
                                      className="sc-input"
                                      onChange={(e) =>
                                        setVariants((prev) =>
                                          prev.map((item) =>
                                            item.id === v.id
                                              ? { ...item, stock: e.target.value }
                                              : item,
                                          ),
                                        )
                                      }
                                      placeholder={tx("Ví dụ: 50", "e.g. 50")}
                                      type="number"
                                      value={v.stock}
                                    />
                                  </td>
                                  <td>
                                    <div
                                      style={{
                                        display: "flex",
                                        alignItems: "center",
                                        gap: 8,
                                        flexWrap: "nowrap",
                                      }}
                                    >
                                      {v.imageUrl ? (
                                        <img
                                          alt={v.name || tx(`Ảnh phân loại ${idx + 1}`, `Variant ${idx + 1}`)}
                                          src={v.imageUrl}
                                          style={{
                                            width: 36,
                                            height: 36,
                                            objectFit: "cover",
                                            borderRadius: 4,
                                            border: "1px solid #e4e4e7",
                                            flexShrink: 0,
                                          }}
                                        />
                                      ) : null}
                                      <label
                                        className="sc-btn-outline"
                                        style={{
                                          display: "inline-flex",
                                          alignItems: "center",
                                          padding: "6px 10px",
                                          fontSize: 12,
                                          margin: 0,
                                          whiteSpace: "nowrap",
                                          cursor: uploadingVariantId === v.id ? "wait" : "pointer",
                                          opacity: uploadingVariantId === v.id ? 0.65 : 1,
                                        }}
                                      >
                                        <input
                                          accept="image/*"
                                          aria-label={tx(`Tải ảnh phân loại ${idx + 1}`, `Upload variant image ${idx + 1}`)}
                                          disabled={uploadingVariantId === v.id}
                                          onChange={(e) => void handleUploadVariantImageFile(v.id, e)}
                                          style={{ display: "none" }}
                                          type="file"
                                        />
                                        {uploadingVariantId === v.id
                                          ? tx("Đang tải...", "Uploading...")
                                          : v.imageUrl
                                            ? tx("Đổi ảnh", "Change")
                                            : tx("Tải ảnh", "Upload")}
                                      </label>
                                      {v.imageUrl && (
                                        <button
                                          aria-label={tx("Xóa ảnh phân loại", "Remove variant image")}
                                          className="sc-btn-outline"
                                          disabled={uploadingVariantId === v.id}
                                          onClick={() =>
                                            setVariants((prev) =>
                                              prev.map((item) =>
                                                item.id === v.id
                                                  ? { ...item, imageUrl: "" }
                                                  : item,
                                              ),
                                            )
                                          }
                                          style={{ padding: "5px 8px", fontSize: 12 }}
                                          type="button"
                                        >
                                          ✕
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                  <td style={{ textAlign: "right" }}>
                                    {variants.length > 1 && (
                                      <button
                                        className="sc-btn-outline"
                                        onClick={() =>
                                          setVariants((prev) =>
                                            prev.filter((item) => item.id !== v.id),
                                          )
                                        }
                                        style={{ padding: "6px 10px", fontSize: 12 }}
                                        type="button"
                                      >
                                        {tx("Xóa", "Remove")}
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>

                        <button
                          onClick={() =>
                            setVariants((prev) => [
                              ...prev,
                              {
                                id: `v-${Date.now()}`,
                                name: "",
                                price: "",
                                stock: "",
                              },
                            ])
                          }
                          style={{
                            marginTop: 12,
                            border: "none",
                            background: "transparent",
                            color: "#e5482d",
                            fontSize: 12.5,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                          type="button"
                        >
                          {tx("+ Thêm phân loại hàng", "+ Add variant")}
                        </button>
                      </div>

                      {/* Description */}
                      <div className="sc-card">
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            marginBottom: 10,
                          }}
                        >
                          <label
                            htmlFor="prod-desc-textarea"
                            style={{ fontSize: 14.5, fontWeight: 600 }}
                          >
                            {tx("Mô tả sản phẩm", "Product description")}
                          </label>
                          <span style={{ fontSize: 12, color: "#71717a" }}>
                            {tx(
                              "Chi tiết đặc tính & hướng dẫn sử dụng",
                              "Specifications & usage instructions",
                            )}
                          </span>
                        </div>
                        <textarea
                          className="sc-textarea"
                          id="prod-desc-textarea"
                          onChange={(e) => setProdDesc(e.target.value)}
                          placeholder={tx(
                            "Nhập thông tin chi tiết sản phẩm, chất liệu, kích cỡ, chính sách bảo hành...",
                            "Enter product details, materials, sizing, warranty policy...",
                          )}
                          rows={5}
                          value={prodDesc}
                        />
                      </div>
                    </div>

                    {/* Right Column */}
                    <div className="sc-stack">
                      <div className="sc-card">
                        <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 12 }}>
                          {tx("Trạng thái hiển thị", "Visibility")}
                        </div>
                        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                          <label
                            onClick={() => setPublishMode("NOW")}
                            style={{
                              display: "flex",
                              gap: 10,
                              padding: 12,
                              borderRadius: 4,
                              background: publishMode === "NOW" ? "#f6f6f7" : "#ffffff",
                              border: "1px solid #e4e4e7",
                              cursor: "pointer",
                            }}
                          >
                            <input
                              checked={publishMode === "NOW"}
                              onChange={() => setPublishMode("NOW")}
                              type="radio"
                            />
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 600 }}>
                                {tx("Đăng bán ngay", "Publish immediately")}
                              </div>
                              <div style={{ fontSize: 11.5, color: "#71717a" }}>
                                {tx(
                                  "Sản phẩm xuất hiện công khai trên sàn ngay sau khi tạo",
                                  "Product becomes publicly visible in store right after creation",
                                )}
                              </div>
                            </div>
                          </label>

                          <label
                            onClick={() => setPublishMode("HIDDEN")}
                            style={{
                              display: "flex",
                              gap: 10,
                              padding: 12,
                              borderRadius: 4,
                              background: publishMode === "HIDDEN" ? "#f6f6f7" : "#ffffff",
                              border: "1px solid #e4e4e7",
                              cursor: "pointer",
                            }}
                          >
                            <input
                              checked={publishMode === "HIDDEN"}
                              onChange={() => setPublishMode("HIDDEN")}
                              type="radio"
                            />
                            <div>
                              <div style={{ fontSize: 13, fontWeight: 600 }}>
                                {tx("Ẩn tạm thời", "Keep hidden")}
                              </div>
                              <div style={{ fontSize: 11.5, color: "#71717a" }}>
                                {tx(
                                  "Lưu trữ trong kho, người mua chưa nhìn thấy",
                                  "Stored in catalog but hidden from buyers",
                                )}
                              </div>
                            </div>
                          </label>
                        </div>
                        <button
                          className="sc-btn-primary"
                          disabled={
                            submittingProduct ||
                            !isShopApproved ||
                            uploadingProductImage ||
                            Boolean(uploadingVariantId)
                          }
                          onClick={() => void handleCreateNewProduct(publishMode)}
                          style={{ width: "100%", marginTop: 14 }}
                          type="button"
                        >
                          {submittingProduct
                            ? tx("Đang lưu sản phẩm...", "Saving product...")
                            : tx("Lưu sản phẩm", "Save product")}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </main>
            )}

            {/* ================================================================
                SCREEN 5: KHO HÀNG (REAL INVENTORY + ADJUSTMENT API)
                ================================================================ */}
            {activeTab === "inventory" && (
              <main className="sc-page">
                <div className="sc-page-header">
                  <div className="sc-title-row">
                    <h1 className="sc-h1">{tx("Quản lý kho hàng", "Inventory management")}</h1>
                    <span className="sc-pill-badge is-mint">
                      {tx("Tổng khả dụng:", "Total available:")}{" "}
                      {enrichedSkus.reduce((s, item) => s + item.available, 0)} {tx("sản phẩm", "units")}
                    </span>
                  </div>
                  <div className="sc-header-actions">
                    <div className="sc-search-input-wrap">
                      <MonoIcon name="search" size={14} />
                      <input
                        className="sc-search-input"
                        onChange={(e) => setInvSearch(e.target.value)}
                        placeholder={tx(
                          "Tìm tên sản phẩm, phân loại, SKU...",
                          "Search product, variant, SKU...",
                        )}
                        type="text"
                        value={invSearch}
                      />
                    </div>
                    <button
                      className="sc-btn-primary"
                      disabled={enrichedSkus.length === 0}
                      onClick={() => openAdjustModal()}
                      style={{ minHeight: 40, padding: "0 16px", whiteSpace: "nowrap" }}
                      type="button"
                    >
                      {tx("Nhập / Xuất kho", "Restock / Deduct")}
                    </button>
                  </div>
                </div>

                <div className="sc-kpi-grid-4">
                  <div className="sc-kpi-box">
                    <span className="sc-kpi-title">{tx("Tổng mã SKU", "Total SKUs")}</span>
                    <div
                      className="sc-kpi-value"
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {enrichedSkus.length}
                    </div>
                  </div>
                  <div className="sc-kpi-box">
                    <span className="sc-kpi-title">{tx("Tồn khả dụng", "Available stock")}</span>
                    <div
                      className="sc-kpi-value"
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {enrichedSkus.reduce((s, item) => s + item.available, 0)}
                    </div>
                  </div>
                  <div className="sc-kpi-box">
                    <span className="sc-kpi-title">{tx("Sắp hết hàng (< 5)", "Low stock (< 5)")}</span>
                    <div
                      className="sc-kpi-value"
                      style={{
                        color: "#e5482d",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {
                        enrichedSkus.filter(
                          (s) => s.available > 0 && s.available < 5,
                        ).length
                      }
                    </div>
                  </div>
                  <div className="sc-kpi-box">
                    <span className="sc-kpi-title">{tx("Hết hàng (0)", "Out of stock (0)")}</span>
                    <div
                      className="sc-kpi-value"
                      style={{
                        color: "#e5482d",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {enrichedSkus.filter((s) => s.available === 0).length}
                    </div>
                  </div>
                </div>

                <div className="sc-filter-row">
                  <div className="sc-filter-pills">
                    <button
                      className={`sc-filter-pill ${invFilter === "ALL" ? "is-active" : ""}`}
                      onClick={() => setInvFilter("ALL")}
                      type="button"
                    >
                      {tx("Tất cả SKU", "All SKUs")} ({enrichedSkus.length})
                    </button>
                    <button
                      className={`sc-filter-pill ${invFilter === "SAFE" ? "is-active" : ""}`}
                      onClick={() => setInvFilter("SAFE")}
                      type="button"
                    >
                      {tx("Tồn an toàn", "Healthy")} ({enrichedSkus.filter((s) => s.available >= 5).length})
                    </button>
                    <button
                      className={`sc-filter-pill ${invFilter === "LOW" ? "is-active" : ""}`}
                      onClick={() => setInvFilter("LOW")}
                      type="button"
                    >
                      {tx("Sắp hết hàng", "Low stock")} (
                      {
                        enrichedSkus.filter(
                          (s) => s.available > 0 && s.available < 5,
                        ).length
                      }
                      )
                    </button>
                    <button
                      className={`sc-filter-pill ${invFilter === "OUT" ? "is-active" : ""}`}
                      onClick={() => setInvFilter("OUT")}
                      type="button"
                    >
                      {tx("Hết hàng", "Out of stock")} ({enrichedSkus.filter((s) => s.available === 0).length})
                    </button>
                  </div>
                </div>

                <div className="sc-table-card">
                  <div className="sc-table-wrap">
                    <table className="sc-table">
                      <thead>
                        <tr>
                          <th>{tx("Sản phẩm & Phân loại", "Product & Variant")}</th>
                          <th>{tx("Đơn giá", "Unit price")}</th>
                          <th>{tx("Tồn thực tế (On hand)", "On hand")}</th>
                          <th>{tx("Đang giữ (Reserved)", "Reserved")}</th>
                          <th>{tx("Khả dụng (Available)", "Available")}</th>
                          <th>{tx("Trạng thái tồn", "Stock status")}</th>
                          <th style={{ textAlign: "right" }}>{tx("Thao tác", "Action")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredInventory.map((item) => (
                          <tr key={item.skuId}>
                            <td>
                              <div className="sc-prod-cell">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  alt={item.productName}
                                  className="sc-prod-thumb"
                                  src={item.imageUrl}
                                />
                                <div>
                                  <div className="sc-prod-name">{item.productName}</div>
                                  <div className="sc-prod-sku">
                                    {tx("Phân loại:", "Variant:")} {item.variantName}
                                  </div>
                                </div>
                              </div>
                            </td>
                            <td style={{ fontVariantNumeric: "tabular-nums" }}>
                              {formatVND(item.unitPriceVnd)}
                            </td>
                            <td
                              style={{
                                fontWeight: 700,
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              {item.onHand}
                            </td>
                            <td
                              style={{
                                color: "#71717a",
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              {item.reserved}
                            </td>
                            <td
                              style={{
                                fontWeight: 700,
                                fontVariantNumeric: "tabular-nums",
                                color: item.available < 5 ? "#e5482d" : "#18181b",
                              }}
                            >
                              {item.available}
                            </td>
                            <td>
                              {item.available === 0 ? (
                                <span className="sc-pill-badge is-red">
                                  {tx("Hết hàng (0)", "Out of stock (0)")}
                                </span>
                              ) : item.available < 5 ? (
                                <span className="sc-pill-badge is-orange">
                                  {tx("Sắp hết (< 5)", "Low stock (< 5)")}
                                </span>
                              ) : (
                                <span className="sc-pill-badge is-mint">
                                  {tx("An toàn", "Healthy")}
                                </span>
                              )}
                            </td>
                            <td style={{ textAlign: "right" }}>
                              <button
                                className="sc-btn-outline"
                                onClick={() => openAdjustModal(item.skuId, "IN")}
                                style={{ padding: "5px 10px", fontSize: 12 }}
                                type="button"
                              >
                                {tx("Nhập / Xuất", "Restock / Deduct")}
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {adjustModalOpen && (
                  <div
                    onClick={() => {
                      if (!submittingAdjust) setAdjustModalOpen(false);
                    }}
                    role="presentation"
                    style={{
                      position: "fixed",
                      inset: 0,
                      background: "rgba(24, 24, 27, 0.45)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      padding: 16,
                      zIndex: 100,
                    }}
                  >
                    <form
                      aria-labelledby="inv-adjust-modal-title"
                      aria-modal="true"
                      onClick={(e) => e.stopPropagation()}
                      onSubmit={handleAdjustInventorySubmit}
                      role="dialog"
                      style={{
                        width: "100%",
                        maxWidth: 520,
                        background: "#ffffff",
                        border: "1px solid #e4e4e7",
                        borderRadius: 4,
                        padding: 20,
                        display: "flex",
                        flexDirection: "column",
                        gap: 16,
                        boxShadow: "0 10px 30px rgba(24, 24, 27, 0.14)",
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                          gap: 12,
                        }}
                      >
                        <div>
                          <h2
                            id="inv-adjust-modal-title"
                            style={{
                              margin: 0,
                              fontSize: 18,
                              fontWeight: 600,
                              color: "#18181b",
                            }}
                          >
                            {tx("Nhập / Xuất kho thực tế", "Restock / Deduct inventory")}
                          </h2>
                          <p
                            style={{
                              margin: "4px 0 0",
                              fontSize: 13,
                              color: "#71717a",
                            }}
                          >
                            {tx(
                              "Chọn loại phiếu và nhập số lượng dương cần điều chỉnh.",
                              "Select inbound or outbound and enter a positive quantity.",
                            )}
                          </p>
                        </div>
                        <button
                          aria-label={tx("Đóng", "Close")}
                          disabled={submittingAdjust}
                          onClick={() => setAdjustModalOpen(false)}
                          style={{
                            width: 36,
                            height: 36,
                            border: "1px solid #e4e4e7",
                            borderRadius: 4,
                            background: "#ffffff",
                            color: "#18181b",
                            fontSize: 18,
                            lineHeight: 1,
                            cursor: "pointer",
                            flexShrink: 0,
                          }}
                          type="button"
                        >
                          ×
                        </button>
                      </div>

                      <div
                        aria-label={tx("Loại điều chỉnh kho", "Inventory adjustment type")}
                        role="group"
                        style={{
                          display: "grid",
                          gridTemplateColumns: "1fr 1fr",
                          border: "1px solid #e4e4e7",
                          borderRadius: 4,
                          overflow: "hidden",
                          background: "#f6f6f7",
                        }}
                      >
                        <button
                          aria-pressed={adjustDirection === "IN"}
                          onClick={() => setAdjustDirection("IN")}
                          style={{
                            minHeight: 44,
                            border: "none",
                            background:
                              adjustDirection === "IN" ? "#18181b" : "transparent",
                            color:
                              adjustDirection === "IN" ? "#ffffff" : "#18181b",
                            fontSize: 14,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                          type="button"
                        >
                          {tx("Nhập kho (+)", "Restock (+)")}
                        </button>
                        <button
                          aria-pressed={adjustDirection === "OUT"}
                          onClick={() => setAdjustDirection("OUT")}
                          style={{
                            minHeight: 44,
                            border: "none",
                            borderLeft: "1px solid #e4e4e7",
                            background:
                              adjustDirection === "OUT" ? "#18181b" : "transparent",
                            color:
                              adjustDirection === "OUT" ? "#ffffff" : "#18181b",
                            fontSize: 14,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                          type="button"
                        >
                          {tx("Xuất kho (-)", "Deduct (-)")}
                        </button>
                      </div>

                      <div>
                        <label className="sc-field-label" htmlFor="inv-sku-select">
                          {tx("Phân loại sản phẩm (SKU)", "Product variant (SKU)")}
                        </label>
                        <select
                          className="sc-input"
                          id="inv-sku-select"
                          onChange={(e) => setAdjustSkuId(e.target.value)}
                          style={{ minHeight: 44 }}
                          value={adjustSkuId || enrichedSkus[0]?.skuId || ""}
                        >
                          {enrichedSkus.map((s) => (
                            <option key={s.skuId} value={s.skuId}>
                              {s.productName} — {s.variantName} ({tx("Khả dụng:", "Available:")} {s.available})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="sc-field-label" htmlFor="inv-delta-input">
                          {adjustDirection === "IN"
                            ? tx("Số lượng nhập", "Inbound quantity")
                            : tx("Số lượng xuất", "Outbound quantity")}
                        </label>
                        <input
                          autoFocus
                          className="sc-input"
                          id="inv-delta-input"
                          inputMode="numeric"
                          max={
                            adjustDirection === "OUT" && selectedAdjustSku
                              ? selectedAdjustSku.available
                              : undefined
                          }
                          min={1}
                          onChange={(e) => {
                            const raw = e.target.value.replace(/[^0-9]/g, "");
                            setAdjustDelta(raw);
                          }}
                          placeholder={
                            adjustDirection === "IN"
                              ? tx("Ví dụ: 20", "e.g. 20")
                              : tx("Ví dụ: 5", "e.g. 5")
                          }
                          step={1}
                          style={{
                            minHeight: 44,
                            fontVariantNumeric: "tabular-nums",
                            borderColor: adjustExceedsStock ? "#e5482d" : undefined,
                          }}
                          type="number"
                          value={adjustDelta}
                        />
                        {adjustExceedsStock && selectedAdjustSku && (
                          <div
                            role="alert"
                            style={{
                              marginTop: 6,
                              fontSize: 12.5,
                              color: "#e5482d",
                            }}
                          >
                            {tx(
                              `Số lượng xuất vượt quá tồn khả dụng hiện tại (${selectedAdjustSku.available}).`,
                              `Outbound quantity exceeds current available stock (${selectedAdjustSku.available}).`,
                            )}
                          </div>
                        )}
                      </div>

                      <div>
                        <label className="sc-field-label" htmlFor="inv-reason-input">
                          {tx("Lý do điều chỉnh", "Adjustment reason")}
                        </label>
                        <input
                          className="sc-input"
                          id="inv-reason-input"
                          onChange={(e) => setAdjustReason(e.target.value)}
                          placeholder={
                            adjustDirection === "IN"
                              ? tx(
                                "Ví dụ: Nhập bổ sung lô hàng mới",
                                "e.g. New stock batch received",
                              )
                              : tx(
                                "Ví dụ: Kiểm kê thiếu, hàng hỏng hoặc xuất quầy",
                                "e.g. Damaged goods, audit loss, or offline sale",
                              )
                          }
                          style={{ minHeight: 44 }}
                          type="text"
                          value={adjustReason}
                        />
                      </div>

                      {selectedAdjustSku && (
                        <div
                          style={{
                            padding: "10px 12px",
                            borderRadius: 4,
                            background: "#f6f6f7",
                            border: "1px solid #e4e4e7",
                            fontSize: 13,
                            color: "#71717a",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {projectedAdjustAvailable !== null && !adjustExceedsStock ? (
                            <>
                              {tx("Tồn khả dụng:", "Available:")}{" "}
                              <strong style={{ color: "#18181b" }}>
                                {selectedAdjustSku.available}
                              </strong>{" "}
                              →{" "}
                              <strong style={{ color: "#18181b" }}>
                                {projectedAdjustAvailable}
                              </strong>{" "}
                              (
                              {adjustDirection === "IN"
                                ? `+${parsedAdjustQty}`
                                : `-${parsedAdjustQty}`}
                              )
                            </>
                          ) : (
                            <>
                              {tx("Tồn khả dụng hiện tại:", "Current available:")}{" "}
                              <strong style={{ color: "#18181b" }}>
                                {selectedAdjustSku.available}
                              </strong>
                            </>
                          )}
                        </div>
                      )}

                      <div
                        style={{
                          display: "flex",
                          justifyContent: "flex-end",
                          gap: 10,
                          paddingTop: 4,
                        }}
                      >
                        <button
                          className="sc-btn-outline"
                          disabled={submittingAdjust}
                          onClick={() => setAdjustModalOpen(false)}
                          style={{ minHeight: 44, padding: "0 16px" }}
                          type="button"
                        >
                          {tx("Hủy", "Cancel")}
                        </button>
                        <button
                          className="sc-btn-primary"
                          disabled={
                            submittingAdjust ||
                            !selectedAdjustSku ||
                            !isValidAdjustQty ||
                            adjustExceedsStock
                          }
                          style={{ minHeight: 44, padding: "0 18px" }}
                          type="submit"
                        >
                          {submittingAdjust
                            ? tx("Đang cập nhật...", "Updating...")
                            : adjustDirection === "IN"
                              ? tx("Xác nhận nhập kho", "Confirm restock")
                              : tx("Xác nhận xuất kho", "Confirm outbound")}
                        </button>
                      </div>
                    </form>
                  </div>
                )}
              </main>
            )}

            {/* ================================================================
                SCREEN 5B: KÊNH MARKETING — VOUCHER & FLASH SALE CỦA SHOP
                ================================================================ */}
            {activeTab === "vouchers" && (
              <main className="sc-page">
                <div className="sc-page-header">
                  <div>
                    <div className="sc-title-row">
                      <h1 className="sc-h1">
                        {tx(
                          "Kênh Marketing — Voucher & Flash Sale của Shop",
                          "Marketing Center — Shop Vouchers & Flash Sale",
                        )}
                      </h1>
                      <span className="sc-pill-badge is-mint">
                        {activePromoSkus.length}{" "}
                        {tx("SKU đang giảm giá", "SKUs on sale")}
                      </span>
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 8 }}>
                    <button
                      className={
                        marketingMode === "SHOP_VOUCHERS"
                          ? "sc-btn-primary"
                          : "sc-btn-outline"
                      }
                      onClick={() => setMarketingMode("SHOP_VOUCHERS")}
                      type="button"
                    >
                      {tx("Mã Giảm Giá (Voucher Shop)", "Shop Vouchers")}
                    </button>
                    <button
                      className={
                        marketingMode === "FLASH_SALE"
                          ? "sc-btn-primary"
                          : "sc-btn-outline"
                      }
                      onClick={() => setMarketingMode("FLASH_SALE")}
                      type="button"
                    >
                      {tx("Flash Sale Theo SKU", "SKU Flash Sale")} ({activePromoSkus.length})
                    </button>
                  </div>
                </div>

                {marketingMode === "SHOP_VOUCHERS" ? (
                  <SellerVoucherPanel shopName={shopName} showToast={showToast} />
                ) : (
                  <>

                    <div className="sc-kpi-grid-3">
                      <div className="sc-kpi-box">
                        <span className="sc-kpi-title">
                          {tx("Phân loại đang chạy Flash Sale", "SKUs on Flash Sale")}
                        </span>
                        <div
                          className="sc-kpi-value"
                          style={{ color: "#e5482d", fontVariantNumeric: "tabular-nums" }}
                        >
                          {activePromoSkus.length} / {enrichedSkus.length} SKU
                        </div>
                        <div className="sc-kpi-foot">
                          {tx(
                            "Đang hiển thị nhãn giảm giá và giá gốc gạch ngang trên sàn",
                            "Showing discount badge and strikethrough original price in store",
                          )}
                        </div>
                      </div>

                      <div className="sc-kpi-box">
                        <span className="sc-kpi-title">
                          {tx("Mức giảm giá trung bình", "Average discount")}
                        </span>
                        <div
                          className="sc-kpi-value"
                          style={{ fontVariantNumeric: "tabular-nums" }}
                        >
                          {activePromoSkus.length > 0
                            ? `-${Math.round(
                              activePromoSkus.reduce((s, i) => s + i.discountPercent, 0) /
                              activePromoSkus.length,
                            )}%`
                            : "0%"}
                        </div>
                        <div className="sc-kpi-foot">
                          {tx(
                            "Tính trên các phân loại đang kích hoạt chương trình",
                            "Calculated across active discounted variants",
                          )}
                        </div>
                      </div>

                      <div className="sc-kpi-box">
                        <span className="sc-kpi-title">
                          {tx("Phân loại giữ giá niêm yết", "Regular priced SKUs")}
                        </span>
                        <div
                          className="sc-kpi-value"
                          style={{ fontVariantNumeric: "tabular-nums" }}
                        >
                          {enrichedSkus.length - activePromoSkus.length} SKU
                        </div>
                        <div className="sc-kpi-foot">
                          {tx(
                            "Bán theo đúng giá niêm yết ban đầu (không gạch ngang)",
                            "Sold at original list price with no discount",
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Form thiết lập giảm giá / Flash Sale theo SKU */}
                    <form className="sc-card" onSubmit={handleApplyPromotion}>
                      <div style={{ fontSize: 15, fontWeight: 600, marginBottom: 12 }}>
                        {tx(
                          "Thiết lập chương trình giảm giá / Đưa sản phẩm lên Flash Sale",
                          "Configure SKU discount / Add item to Flash Sale",
                        )}
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "2fr 0.8fr 1.3fr 1.2fr auto",
                          gap: 12,
                          alignItems: "end",
                        }}
                      >
                        <div>
                          <label className="sc-field-label" htmlFor="promo-sku-select">
                            {tx("Chọn sản phẩm & phân loại (SKU)", "Select product & variant (SKU)")}
                          </label>
                          <select
                            className="sc-input"
                            id="promo-sku-select"
                            onChange={(e) => setPromoSkuId(e.target.value)}
                            value={selectedPromoSku?.skuId || ""}
                          >
                            {enrichedSkus.map((s) => {
                              const basePrice =
                                s.originalPriceVnd && s.originalPriceVnd > s.unitPriceVnd
                                  ? s.originalPriceVnd
                                  : s.unitPriceVnd;
                              return (
                                <option key={s.skuId} value={s.skuId}>
                                  {s.productName} — {s.variantName} ({tx("Giá niêm yết:", "List price:")}{" "}
                                  {formatVND(basePrice)}
                                  {s.discountPercent > 0
                                    ? ` · ${tx("Đang giảm", "Discount")} -${s.discountPercent}%`
                                    : ""}
                                  )
                                </option>
                              );
                            })}
                          </select>
                        </div>

                        <div>
                          <label className="sc-field-label" htmlFor="promo-pct-input">
                            {tx("Mức giảm (%)", "Discount (%)")}
                          </label>
                          <input
                            className="sc-input"
                            id="promo-pct-input"
                            max={90}
                            min={1}
                            onChange={(e) => setPromoDiscountPct(e.target.value)}
                            placeholder={tx("Ví dụ: 25", "e.g. 25")}
                            type="number"
                            value={promoDiscountPct}
                          />
                        </div>

                        <div>
                          <div className="sc-field-label">{tx("Chọn nhanh %", "Quick select %")}</div>
                          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                            {["15", "20", "30", "35", "45"].map((pct) => (
                              <button
                                className={`sc-filter-pill ${promoDiscountPct === pct ? "is-active" : ""
                                  }`}
                                key={pct}
                                onClick={() => setPromoDiscountPct(pct)}
                                style={{ padding: "6px 10px", fontSize: 12 }}
                                type="button"
                              >
                                -{pct}%
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <label className="sc-field-label" htmlFor="promo-duration-select">
                            {tx("Thời hạn chạy Flash Sale", "Flash Sale duration")}
                          </label>
                          <select
                            className="sc-input"
                            id="promo-duration-select"
                            onChange={(e) => setPromoDurationHours(e.target.value)}
                            value={promoDurationHours}
                          >
                            <option value="3">{tx("Trong 3 giờ (1 phiên)", "3 hours (1 session)")}</option>
                            <option value="6">{tx("Trong 6 giờ", "6 hours")}</option>
                            <option value="12">{tx("Trong 12 giờ", "12 hours")}</option>
                            <option value="24">{tx("Trong 24 giờ (1 ngày)", "24 hours (1 day)")}</option>
                            <option value="72">{tx("Trong 3 ngày", "3 days")}</option>
                            <option value="168">{tx("Trong 7 ngày", "7 days")}</option>
                            <option value="CUSTOM">{tx("Tùy chỉnh ngày giờ...", "Custom end time...")}</option>
                          </select>
                        </div>

                        <button
                          className="sc-btn-primary"
                          disabled={submittingPromo || !selectedPromoSku}
                          style={{ height: 40 }}
                          type="submit"
                        >
                          {submittingPromo
                            ? tx("Đang lưu...", "Saving...")
                            : tx("Bật Flash Sale", "Launch Flash Sale")}
                        </button>
                      </div>

                      {promoDurationHours === "CUSTOM" && (
                        <div style={{ marginTop: 12, maxWidth: 320 }}>
                          <label className="sc-field-label" htmlFor="promo-custom-end">
                            {tx("Chọn ngày giờ kết thúc cụ thể", "Select exact end date & time")}
                          </label>
                          <input
                            className="sc-input"
                            id="promo-custom-end"
                            onChange={(e) => setPromoCustomEndAt(e.target.value)}
                            type="datetime-local"
                            value={promoCustomEndAt}
                          />
                        </div>
                      )}

                      {selectedPromoSku && (
                        <div
                          style={{
                            marginTop: 14,
                            paddingTop: 12,
                            borderTop: "1px solid #e4e4e7",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            fontSize: 13,
                            color: "#71717a",
                          }}
                        >
                          {(() => {
                            const basePrice =
                              selectedPromoSku.originalPriceVnd &&
                                selectedPromoSku.originalPriceVnd >
                                selectedPromoSku.unitPriceVnd
                                ? selectedPromoSku.originalPriceVnd
                                : selectedPromoSku.unitPriceVnd;
                            const pct = Math.min(
                              90,
                              Math.max(0, Number(promoDiscountPct) || 0),
                            );
                            const previewSalePrice = Math.max(
                              1000,
                              Math.round((basePrice * (100 - pct)) / 100 / 1000) * 1000,
                            );
                            return (
                              <>
                                <span>
                                  {tx("Xem trước giá hiển thị trên sàn:", "Storefront preview price:")}{" "}
                                  <s style={{ marginRight: 8 }}>{formatVND(basePrice)}</s>
                                  <strong style={{ color: "#e5482d", fontSize: 15 }}>
                                    {formatVND(previewSalePrice)}
                                  </strong>{" "}
                                  <span className="sc-pill-badge is-red">-{pct}%</span>
                                </span>
                                <span>
                                  {tx("Tiết kiệm cho người mua:", "Buyer saves:")}{" "}
                                  <strong>{formatVND(basePrice - previewSalePrice)}</strong>{" "}
                                  · {tx("Tự động khôi phục giá niêm yết khi hết hạn", "Automatically reverts when expired")}
                                </span>
                              </>
                            );
                          })()}
                        </div>
                      )}
                    </form>

                    <div className="sc-filter-row">
                      <div className="sc-filter-pills">
                        <button
                          className={`sc-filter-pill ${promoFilter === "ALL" ? "is-active" : ""}`}
                          onClick={() => setPromoFilter("ALL")}
                          type="button"
                        >
                          {tx("Tất cả phân loại", "All variants")} ({enrichedSkus.length})
                        </button>
                        <button
                          className={`sc-filter-pill ${promoFilter === "PROMO" ? "is-active" : ""}`}
                          onClick={() => setPromoFilter("PROMO")}
                          type="button"
                        >
                          {tx("Đang chạy Flash Sale", "On Flash Sale")} ({activePromoSkus.length})
                        </button>
                        <button
                          className={`sc-filter-pill ${promoFilter === "REGULAR" ? "is-active" : ""
                            }`}
                          onClick={() => setPromoFilter("REGULAR")}
                          type="button"
                        >
                          {tx("Giá niêm yết thường", "Regular price")} ({enrichedSkus.length - activePromoSkus.length})
                        </button>
                      </div>
                    </div>

                    <div className="sc-table-card">
                      <div className="sc-table-wrap">
                        <table className="sc-table">
                          <thead>
                            <tr>
                              <th>{tx("Sản phẩm & Phân loại", "Product & Variant")}</th>
                              <th>{tx("Giá niêm yết (Giá gốc)", "List price")}</th>
                              <th>{tx("Giá đang bán", "Sale price")}</th>
                              <th>{tx("Chiết khấu", "Discount")}</th>
                              <th>{tx("Thời hạn kết thúc", "Ends at")}</th>
                              <th>{tx("Trạng thái", "Status")}</th>
                              <th style={{ textAlign: "right" }}>{tx("Thao tác", "Actions")}</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filteredPromoSkus.map((item) => {
                              const baseListedPrice =
                                item.originalPriceVnd &&
                                  item.originalPriceVnd > item.unitPriceVnd
                                  ? item.originalPriceVnd
                                  : item.unitPriceVnd;
                              const isPromo = item.discountPercent > 0;
                              return (
                                <tr key={item.skuId}>
                                  <td>
                                    <div className="sc-prod-cell">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        alt={item.productName}
                                        className="sc-prod-thumb"
                                        src={item.imageUrl}
                                      />
                                      <div>
                                        <div className="sc-prod-name">{item.productName}</div>
                                        <div className="sc-prod-sku">
                                          {tx("Phân loại:", "Variant:")} {item.variantName} · {tx("Tồn khả dụng:", "Available:")}{" "}
                                          {item.available}
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                  <td
                                    style={{
                                      fontVariantNumeric: "tabular-nums",
                                      color: isPromo ? "#71717a" : "#18181b",
                                      textDecoration: isPromo ? "line-through" : "none",
                                    }}
                                  >
                                    {formatVND(baseListedPrice)}
                                  </td>
                                  <td
                                    style={{
                                      fontWeight: 700,
                                      fontVariantNumeric: "tabular-nums",
                                      color: isPromo ? "#e5482d" : "#18181b",
                                    }}
                                  >
                                    {formatVND(item.unitPriceVnd)}
                                  </td>
                                  <td>
                                    {isPromo ? (
                                      <span className="sc-pill-badge is-red">
                                        -{item.discountPercent}%
                                      </span>
                                    ) : (
                                      <span style={{ color: "#71717a", fontSize: 12.5 }}>
                                        {tx("Không giảm", "No discount")}
                                      </span>
                                    )}
                                  </td>
                                  <td style={{ fontSize: 12.5, color: "#18181b" }}>
                                    {isPromo && item.promoEndAt ? (
                                      <div>
                                        <div style={{ fontWeight: 600 }}>
                                          {formatDateTimeLocale(item.promoEndAt, locale)}
                                        </div>
                                        <div style={{ fontSize: 11.5, color: "#71717a" }}>
                                          {tx("Tự động về giá gốc khi hết hạn", "Reverts automatically on expiry")}
                                        </div>
                                      </div>
                                    ) : isPromo ? (
                                      <span>{tx("Không giới hạn giờ", "No time limit")}</span>
                                    ) : (
                                      <span style={{ color: "#71717a" }}>—</span>
                                    )}
                                  </td>
                                  <td>
                                    {isPromo ? (
                                      <span className="sc-pill-badge is-mint">
                                        {tx("Đang chạy Flash Sale", "On Flash Sale")}
                                      </span>
                                    ) : (
                                      <span className="sc-pill-badge is-gray">
                                        {tx("Giá niêm yết", "List price")}
                                      </span>
                                    )}
                                  </td>
                                  <td style={{ textAlign: "right" }}>
                                    <div
                                      style={{
                                        display: "inline-flex",
                                        gap: 6,
                                        justifyContent: "flex-end",
                                      }}
                                    >
                                      <button
                                        className="sc-btn-outline"
                                        onClick={() => {
                                          setPromoSkuId(item.skuId);
                                          setPromoDiscountPct(
                                            item.discountPercent > 0
                                              ? String(item.discountPercent)
                                              : "25",
                                          );
                                          window.scrollTo({ top: 0, behavior: "smooth" });
                                        }}
                                        style={{ padding: "5px 10px", fontSize: 12 }}
                                        type="button"
                                      >
                                        {isPromo
                                          ? tx("Gia hạn / Đổi %", "Extend / Edit %")
                                          : tx("Thiết lập giảm giá", "Set discount")}
                                      </button>
                                      {isPromo && (
                                        <button
                                          className="sc-btn-outline"
                                          disabled={submittingPromo}
                                          onClick={() => void handleEndPromotion(item)}
                                          style={{
                                            padding: "5px 10px",
                                            fontSize: 12,
                                            color: "#e5482d",
                                          }}
                                          type="button"
                                        >
                                          {tx("Tắt khuyến mãi", "End promo")}
                                        </button>
                                      )}
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </>
                )}
              </main>
            )}

            {/* ================================================================
                SCREEN 6: TÀI CHÍNH & VÍ SHOP (DERIVED FROM REAL ORDERS)
                ================================================================ */}
            {activeTab === "finance" && (
              <main className="sc-page">
                <div className="sc-page-header">
                  <div>
                    <h1 className="sc-h1">{tx("Tài chính & Đối soát đơn hàng", "Finance & Settlement")}</h1>
                    <p className="sc-subtitle">
                      {tx(
                        `Tổng hợp doanh thu thực tế từ các đơn hàng của ${shopName}`,
                        `Real revenue summary across all orders for ${shopName}`,
                      )}
                    </p>
                  </div>
                </div>

                <div className="sc-kpi-grid-3">
                  <div className="sc-kpi-box">
                    <div className="sc-kpi-head">
                      <span className="sc-kpi-title">{tx("Số dư khả dụng (Đã giao)", "Available balance (Delivered)")}</span>
                      <div className="sc-kpi-icon">
                        <MonoIcon name="card" size={16} />
                      </div>
                    </div>
                    <div
                      className="sc-kpi-value"
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {formatVND(availableWalletBalanceVnd)}
                    </div>
                    <div
                      className="sc-kpi-foot"
                      style={{ display: "flex", alignItems: "center", gap: 5 }}
                    >
                      <MonoIcon name="lock" size={13} />
                      <span>
                        {tx(
                          `Đã trừ 4% phí nền tảng từ ${deliveredOrders.length} đơn đã giao`,
                          `Net after 4% platform fee across ${deliveredOrders.length} delivered orders`,
                        )}
                      </span>
                    </div>
                  </div>

                  <div className="sc-kpi-box">
                    <div className="sc-kpi-head">
                      <span className="sc-kpi-title">{tx("Đang chờ đối soát", "Pending settlement")}</span>
                    </div>
                    <div
                      className="sc-kpi-value"
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {formatVND(pendingCodSettlementVnd)}
                    </div>
                    <div
                      className="sc-kpi-foot"
                      style={{ display: "flex", alignItems: "center", gap: 5 }}
                    >
                      <MonoIcon name="clock" size={13} />
                      <span>{tx("Các đơn đang đóng gói và đang giao", "Orders currently packing or in transit")}</span>
                    </div>
                  </div>

                  <div className="sc-kpi-box">
                    <div className="sc-kpi-head">
                      <span className="sc-kpi-title">{tx("Tổng giá trị đơn hợp lệ (GMV)", "Gross Merchandise Value (GMV)")}</span>
                    </div>
                    <div
                      className="sc-kpi-value"
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {formatVND(totalRevenueVnd)}
                    </div>
                    <div className="sc-kpi-foot">
                      {tx(
                        `Tổng cộng ${validOrders.length} đơn hàng không hủy`,
                        `Total of ${validOrders.length} active/completed orders`,
                      )}
                    </div>
                  </div>
                </div>

                <div className="sc-filter-row">
                  <div className="sc-filter-pills">
                    <button
                      className={`sc-filter-pill ${financeFilter === "ALL" ? "is-active" : ""}`}
                      onClick={() => setFinanceFilter("ALL")}
                      type="button"
                    >
                      {tx("Tất cả bút toán", "All entries")}
                    </button>
                    <button
                      className={`sc-filter-pill ${financeFilter === "COD_IN" ? "is-active" : ""}`}
                      onClick={() => setFinanceFilter("COD_IN")}
                      type="button"
                    >
                      {tx("Tiền hàng thực nhận", "Order payouts")}
                    </button>
                    <button
                      className={`sc-filter-pill ${financeFilter === "FEE" ? "is-active" : ""}`}
                      onClick={() => setFinanceFilter("FEE")}
                      type="button"
                    >
                      {tx("Phí dịch vụ nền tảng", "Platform service fees")}
                    </button>
                  </div>
                </div>

                <div className="sc-table-card">
                  <div className="sc-table-wrap">
                    <table className="sc-table">
                      <thead>
                        <tr>
                          <th>{tx("Mã bút toán", "Entry ID")}</th>
                          <th>{tx("Thời gian", "Time")}</th>
                          <th>{tx("Loại biến động", "Type")}</th>
                          <th>{tx("Đơn hàng", "Order")}</th>
                          <th>{tx("Nguồn / Đối tác", "Source / Counterparty")}</th>
                          <th>{tx("Số tiền", "Amount")}</th>
                          <th>{tx("Trạng thái", "Status")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {financeTransactions.map((entry) => (
                          <tr key={entry.id}>
                            <td style={{ fontWeight: 700 }}>{entry.id}</td>
                            <td style={{ color: "#71717a", fontSize: 13 }}>{entry.time}</td>
                            <td style={{ fontWeight: 600 }}>{entry.typeLabel}</td>
                            <td>{entry.orderId}</td>
                            <td>{entry.source}</td>
                            <td
                              style={{
                                fontWeight: 700,
                                fontVariantNumeric: "tabular-nums",
                                color: entry.amountClass === "red" ? "#e5482d" : "#18181b",
                              }}
                            >
                              {entry.amount}
                            </td>
                            <td>
                              <span className="sc-pill-badge is-gray">
                                {entry.statusLabel}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {shopRecord && (shopLoyalty || shopLoyaltyReport) && (
                  <section
                    className="sc-card"
                    style={{ marginTop: 20, padding: 18, display: "flex", flexDirection: "column", gap: 14 }}
                  >
                    <div
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        flexWrap: "wrap",
                        gap: 12,
                      }}
                    >
                      <div>
                        <h2 style={{ fontSize: 16, fontWeight: 600, margin: 0, color: "#18181b" }}>
                          {tx("Đối soát điểm tích lũy", "Loyalty points settlement")}
                        </h2>
                        <p style={{ margin: "2px 0 0", fontSize: 13, color: "#71717a" }}>
                          {tx(
                            "Tỷ lệ đồng tài trợ khi khách dùng điểm do quản trị viên sàn quy định thống nhất trên toàn hệ thống.",
                            "Co-sponsorship split for buyer point redemptions is configured centrally by platform admins.",
                          )}
                        </p>
                      </div>

                      {shopLoyalty && (
                        <div
                          style={{
                            padding: "8px 12px",
                            borderRadius: 4,
                            border: "1px solid #e4e4e7",
                            background: "#f6f6f7",
                            fontSize: 13,
                            color: "#18181b",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {tx("Sàn chịu:", "Platform:")}{" "}
                          <strong>{shopLoyalty.platformSharePct}%</strong>
                          {" · "}
                          {tx("Shop chịu:", "Shop:")}{" "}
                          <strong>{shopLoyalty.shopSharePct}%</strong>
                        </div>
                      )}
                    </div>

                    {shopLoyaltyReport && (
                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                          gap: 12,
                          paddingTop: 12,
                          borderTop: "1px solid #e4e4e7",
                          fontSize: 13,
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        <div>
                          <div style={{ color: "#71717a" }}>{tx("Đơn có dùng điểm", "Orders with points")}</div>
                          <strong style={{ fontSize: 16, color: "#18181b" }}>
                            {shopLoyaltyReport.totalOrdersWithPoints}
                          </strong>
                        </div>
                        <div>
                          <div style={{ color: "#71717a" }}>{tx("Doanh thu từ đơn dùng điểm", "Revenue from point orders")}</div>
                          <strong style={{ fontSize: 16, color: "#18181b" }}>
                            {formatVND(shopLoyaltyReport.totalRevenueVnd)}
                          </strong>
                        </div>
                        <div>
                          <div style={{ color: "#71717a" }}>{tx("Sàn tài trợ lại cho Shop", "Platform subsidized")}</div>
                          <strong style={{ fontSize: 16, color: "#18181b" }}>
                            {formatVND(shopLoyaltyReport.totalPlatformShareVnd)}
                          </strong>
                        </div>
                        <div>
                          <div style={{ color: "#71717a" }}>{tx("Chi phí đồng tài trợ Shop chịu", "Shop co-sponsored")}</div>
                          <strong style={{ fontSize: 16, color: "#e5482d" }}>
                            {formatVND(shopLoyaltyReport.totalShopShareVnd)}
                          </strong>
                        </div>
                      </div>
                    )}
                  </section>
                )}
              </main>
            )}

            {/* ================================================================
                SCREEN 7: ĐÁNH GIÁ SẢN PHẨM (SHOP RATING FROM API)
                ================================================================ */}
            {activeTab === "reviews" && (
              <main className="sc-page">
                <div className="sc-page-header">
                  <div>
                    <div className="sc-title-row">
                      <h1 className="sc-h1">{tx("Đánh giá gian hàng", "Shop reviews")}</h1>
                      <span style={{ fontSize: 13.5, color: "#71717a" }}>
                        {shopRecord?.ratingCount ?? deliveredOrders.length}{" "}
                        {tx("lượt đánh giá", "reviews")}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="sc-kpi-grid-3">
                  <div className="sc-kpi-box">
                    <span className="sc-kpi-title">
                      {tx("Điểm đánh giá trung bình", "Average shop rating")}
                    </span>
                    <div
                      style={{
                        fontSize: 28,
                        fontWeight: 700,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {Number(shopRecord?.ratingAvg || 4.9).toFixed(1)}/5
                    </div>
                    <div className="sc-kpi-foot">
                      <span>{tx("Tổng hợp từ đơn hàng đã giao thành công", "Aggregated from delivered orders")}</span>
                    </div>
                  </div>

                  <div className="sc-kpi-box">
                    <span className="sc-kpi-title">{tx("Đơn hàng hoàn tất", "Completed orders")}</span>
                    <div
                      style={{
                        fontSize: 28,
                        fontWeight: 700,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {deliveredOrders.length} {tx("đơn", "orders")}
                    </div>
                    <div className="sc-kpi-foot">
                      <span>{tx("Đủ điều kiện ghi nhận đánh giá từ người mua", "Eligible for buyer review")}</span>
                    </div>
                  </div>

                  <div className="sc-kpi-box">
                    <span className="sc-kpi-title">{tx("Người theo dõi gian hàng", "Shop followers")}</span>
                    <div
                      style={{
                        fontSize: 28,
                        fontWeight: 700,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {shopRecord?.followerCount ?? 0}
                    </div>
                    <div className="sc-kpi-foot">
                      <span>{tx(`Khách hàng quan tâm gian hàng ${shopName}`, `Customers following ${shopName}`)}</span>
                    </div>
                  </div>
                </div>
              </main>
            )}

            {activeTab === "complaints" && shopRecord && (
              <main className="sc-page">
                <div className="sc-page-header">
                  <div>
                    <h1 className="sc-h1">
                      {tx("Khiếu nại & Yêu cầu hoàn tiền", "Return & Refund Disputes")}
                    </h1>
                    <p className="sc-subtitle">
                      {tx(
                        "Shop có 48 giờ để đồng ý hoàn tiền hoặc từ chối (chuyển Admin phân xử).",
                        "You have 48h to agree to refund or reject (escalating to Admin arbitration).",
                      )}
                    </p>
                  </div>
                </div>

                {disputes.length === 0 ? (
                  <div className="sc-card" style={{ padding: 24, color: "#71717a" }}>
                    {tx("Chưa có khiếu nại nào từ khách hàng.", "No buyer disputes yet.")}
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                    {disputes.map((d) => (
                      <section
                        className="sc-card"
                        key={d.id}
                        style={{ padding: 18, display: "flex", flexDirection: "column", gap: 10 }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 8,
                          }}
                        >
                          <strong style={{ fontSize: 14.5 }}>
                            {tx("Đơn", "Order")} #{d.shopOrderId.slice(0, 8)} ·{" "}
                            <span style={{ color: "#e5482d", fontVariantNumeric: "tabular-nums" }}>
                              {formatVND(d.order?.shopTotalVnd ?? 0)}
                            </span>
                          </strong>
                          <span
                            style={{
                              padding: "2px 10px",
                              borderRadius: 999,
                              background: "#f6f6f7",
                              border: "1px solid #e4e4e7",
                              fontSize: 12,
                              fontWeight: 600,
                            }}
                          >
                            {d.status}
                          </span>
                        </div>
                        <div style={{ fontSize: 13.5 }}>
                          <strong>{tx("Lý do:", "Reason:")}</strong> {d.reason}
                        </div>
                        <div style={{ fontSize: 13.5, color: "#3f3f46" }}>
                          {d.description}
                        </div>
                        {d.evidenceUrls?.length > 0 && (
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                            {d.evidenceUrls.map((url, idx) => (
                              <a
                                href={url}
                                key={`${url}-${idx}`}
                                rel="noreferrer"
                                style={{
                                  fontSize: 12.5,
                                  color: "#18181b",
                                  border: "1px solid #e4e4e7",
                                  borderRadius: 4,
                                  padding: "3px 8px",
                                  textDecoration: "none",
                                }}
                                target="_blank"
                              >
                                {tx(`Bằng chứng ${idx + 1}`, `Evidence ${idx + 1}`)}
                              </a>
                            ))}
                          </div>
                        )}
                        <div style={{ fontSize: 12.5, color: "#71717a" }}>
                          {tx("Hạn phản hồi 48h:", "48h Deadline:")}{" "}
                          {new Date(d.sellerDeadlineAt).toLocaleString(locale === "en" ? "en-US" : "vi-VN")}
                        </div>

                        {d.status === "OPEN" ? (
                          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                            <input
                              className="sc-input"
                              onChange={(e) =>
                                setDisputeNoteById((prev) => ({
                                  ...prev,
                                  [d.id]: e.target.value,
                                }))
                              }
                              placeholder={tx("Nhập ghi chú phản hồi cho khách & Admin...", "Enter response note...")}
                              style={{ flex: 1, minWidth: 220 }}
                              type="text"
                              value={disputeNoteById[d.id] ?? ""}
                            />
                            <button
                              className="sc-btn-primary"
                              disabled={respondingDisputeId === d.id}
                              onClick={async () => {
                                setRespondingDisputeId(d.id);
                                try {
                                  const updated = await respondShopDispute(shopRecord.id, d.id, {
                                    decision: "AGREE",
                                    note: disputeNoteById[d.id]?.trim() || undefined,
                                  });
                                  setDisputes((prev) =>
                                    prev.map((x) => (x.id === d.id ? { ...x, ...updated } : x)),
                                  );
                                  showToast(tx("Đã đồng ý hoàn tiền cho khách.", "Refund approved."));
                                } catch (err) {
                                  showToast(
                                    err instanceof Error
                                      ? err.message
                                      : tx("Không thể phản hồi khiếu nại.", "Failed to respond."),
                                  );
                                } finally {
                                  setRespondingDisputeId(null);
                                }
                              }}
                              type="button"
                            >
                              {tx("Đồng ý hoàn tiền", "Agree Refund")}
                            </button>
                            <button
                              className="sc-btn-outline"
                              disabled={respondingDisputeId === d.id}
                              onClick={async () => {
                                setRespondingDisputeId(d.id);
                                try {
                                  const updated = await respondShopDispute(shopRecord.id, d.id, {
                                    decision: "REJECT",
                                    note: disputeNoteById[d.id]?.trim() || undefined,
                                  });
                                  setDisputes((prev) =>
                                    prev.map((x) => (x.id === d.id ? { ...x, ...updated } : x)),
                                  );
                                  showToast(tx("Đã từ chối và chuyển Admin phân xử.", "Rejected; escalated to Admin."));
                                } catch (err) {
                                  showToast(
                                    err instanceof Error
                                      ? err.message
                                      : tx("Không thể phản hồi khiếu nại.", "Failed to respond."),
                                  );
                                } finally {
                                  setRespondingDisputeId(null);
                                }
                              }}
                              type="button"
                            >
                              {tx("Từ chối (chuyển Admin)", "Reject (Escalate)")}
                            </button>
                          </div>
                        ) : (
                          <div style={{ fontSize: 13, color: "#71717a" }}>
                            {d.sellerNote ? `${tx("Shop ghi chú:", "Shop note:")} ${d.sellerNote}` : ""}
                            {d.adminNote ? ` · ${tx("Admin:", "Admin:")} ${d.adminNote}` : ""}
                          </div>
                        )}
                      </section>
                    ))}
                  </div>
                )}
              </main>
            )}

            {activeTab === "messages" && shopRecord && (
              <SellerInboxPanel
                onUnreadCountChange={setUnreadChatCount}
                orders={orders}
                products={products}
                sellerUserId={shopRecord.ownerId}
                shopName={shopName}
              />
            )}

            {/* ================================================================
                SCREEN 8: CÀI ĐẶT SHOP (CONNECTED TO PUT /v1/shops/me)
                ================================================================ */}
            {activeTab === "settings" && (
              <main className="sc-page">
                <div className="sc-page-header">
                  <div>
                    <h1 className="sc-h1">
                      {tx("Cài đặt thông tin gian hàng & Kho vận", "Shop Profile & Fulfillment Settings")}
                    </h1>
                    <p className="sc-subtitle">
                      {tx(
                        `Cập nhật thông tin hồ sơ, địa chỉ kho xuất hàng và cấu hình vận chuyển cho ${shopName}`,
                        `Update shop profile, warehouse pickup address, and shipping preferences for ${shopName}`,
                      )}
                    </p>
                  </div>

                  <div className="sc-header-actions">
                    <button
                      className="sc-btn-outline"
                      onClick={() => {
                        if (shopRecord) syncSettingsFromShop(shopRecord, userProfile);
                        showToast(tx("Đã khôi phục dữ liệu gốc của gian hàng", "Restored saved shop profile"));
                      }}
                      type="button"
                    >
                      {tx("Khôi phục", "Reset")}
                    </button>
                    <button
                      className="sc-btn-primary"
                      disabled={savingSettings}
                      onClick={() => void handleSaveShopSettings()}
                      type="button"
                    >
                      {savingSettings ? tx("Đang lưu...", "Saving...") : tx("Lưu thay đổi", "Save changes")}
                    </button>
                  </div>
                </div>

                <div className="sc-two-col-layout">
                  <div className="sc-card">
                    <h2 style={{ fontSize: 16, fontWeight: 600, margin: "0 0 14px" }}>
                      {tx("Hồ sơ gian hàng & Địa chỉ kho lấy hàng", "Shop profile & Pickup warehouse")}
                    </h2>

                    {shopRecord && (
                      <div
                        style={{
                          padding: 14,
                          marginBottom: 18,
                          border: "1px solid #e4e4e7",
                          borderRadius: 4,
                          background: "#f6f6f7",
                          display: "flex",
                          flexDirection: "column",
                          gap: 10,
                        }}
                      >
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            flexWrap: "wrap",
                            gap: 8,
                          }}
                        >
                          <span style={{ fontSize: 13.5, fontWeight: 600, color: "#18181b" }}>
                            {tx("Thông tin định danh & uy tín", "Identity & shop standing")}
                          </span>
                          <span
                            style={{
                              padding: "3px 10px",
                              borderRadius: 999,
                              fontSize: 12,
                              fontWeight: 600,
                              border: "1px solid #e4e4e7",
                              background: "#ffffff",
                              color:
                                shopRecord.status === "SUSPENDED" ||
                                  shopRecord.status === "DELETION_BLOCKED" ||
                                  shopRecord.status === "DELETED"
                                  ? "#e5482d"
                                  : "#18181b",
                            }}
                          >
                            {shopRecord.status === "ACTIVE"
                              ? tx("Đang hoạt động", "Active")
                              : shopRecord.status === "PENDING"
                                ? tx("Chờ duyệt", "Pending approval")
                                : shopRecord.status === "SUSPENDED"
                                  ? tx("Đang tạm ngưng", "Suspended")
                                  : shopRecord.status === "PENDING_DELETION"
                                    ? tx("Đang chờ xóa", "Pending deletion")
                                    : shopRecord.status === "DELETION_BLOCKED"
                                      ? tx("Tạm chặn xóa", "Deletion blocked")
                                      : tx("Đã xóa", "Deleted")}
                          </span>
                        </div>

                        <div
                          style={{
                            display: "grid",
                            gridTemplateColumns: "repeat(auto-fit, minmax(175px, 1fr))",
                            gap: 10,
                            fontSize: 12.5,
                          }}
                        >
                          <div>
                            <div style={{ color: "#71717a" }}>
                              {tx("Chủ sở hữu tài khoản", "Account owner")}
                            </div>
                            <div style={{ color: "#18181b", fontWeight: 500, marginTop: 2 }}>
                              {userProfile?.fullName?.trim() ||
                                userProfile?.email ||
                                "—"}
                            </div>
                            {userProfile?.fullName?.trim() && userProfile?.email && (
                              <div style={{ color: "#71717a", fontSize: 12 }}>
                                {userProfile.email}
                              </div>
                            )}
                          </div>

                          <div>
                            <div style={{ color: "#71717a" }}>
                              {tx("Đánh giá & theo dõi", "Rating & followers")}
                            </div>
                            <div
                              style={{
                                color: "#18181b",
                                fontWeight: 500,
                                marginTop: 2,
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              {(shopRecord.ratingCount ?? 0) > 0
                                ? `${Number(shopRecord.ratingAvg ?? 0).toFixed(1).replace(".", ",")}/5 (${shopRecord.ratingCount} ${tx("đánh giá", "reviews")})`
                                : tx("Chưa có đánh giá", "No reviews yet")}
                            </div>
                            <div
                              style={{
                                color: "#71717a",
                                fontSize: 12,
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              {shopRecord.followerCount ?? 0}{" "}
                              {tx("người theo dõi", "followers")}
                            </div>
                          </div>

                          <div>
                            <div style={{ color: "#71717a" }}>
                              {tx("Mã gian hàng", "Shop ID")}
                            </div>
                            <div
                              style={{
                                color: "#18181b",
                                fontWeight: 500,
                                marginTop: 2,
                                fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
                                fontSize: 12,
                                wordBreak: "break-all",
                              }}
                            >
                              {shopRecord.id}
                            </div>
                          </div>

                          <div>
                            <div style={{ color: "#71717a" }}>
                              {tx("Mốc thời gian", "Timestamps")}
                            </div>
                            <div
                              style={{
                                color: "#18181b",
                                marginTop: 2,
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              {tx("Tạo:", "Created:")}{" "}
                              {formatDateTimeLocale(shopRecord.createdAt, locale)}
                            </div>
                            <div
                              style={{
                                color: "#71717a",
                                fontSize: 12,
                                fontVariantNumeric: "tabular-nums",
                              }}
                            >
                              {tx("Xác minh:", "Verified:")}{" "}
                              {shopRecord.verifiedAt
                                ? formatDateTimeLocale(shopRecord.verifiedAt, locale)
                                : tx("Chưa xác minh", "Not verified")}
                            </div>
                            {shopRecord.updatedAt && (
                              <div
                                style={{
                                  color: "#71717a",
                                  fontSize: 12,
                                  fontVariantNumeric: "tabular-nums",
                                }}
                              >
                                {tx("Cập nhật:", "Updated:")}{" "}
                                {formatDateTimeLocale(shopRecord.updatedAt, locale)}
                              </div>
                            )}
                          </div>
                        </div>

                        {shopPublicHref && (
                          <div
                            style={{
                              display: "flex",
                              justifyContent: "space-between",
                              alignItems: "center",
                              flexWrap: "wrap",
                              gap: 8,
                              paddingTop: 10,
                              borderTop: "1px solid #e4e4e7",
                              fontSize: 12.5,
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <span style={{ color: "#71717a" }}>
                                {tx("Đường dẫn gian hàng:", "Storefront URL:")}{" "}
                              </span>
                              <Link
                                href={shopPublicHref}
                                style={{
                                  color: "#18181b",
                                  fontWeight: 600,
                                  textDecoration: "underline",
                                  wordBreak: "break-all",
                                }}
                                target="_blank"
                              >
                                {shopPublicHref}
                              </Link>
                            </div>
                            <div style={{ display: "flex", gap: 8 }}>
                              <button
                                className="sc-btn-outline"
                                onClick={() => {
                                  const fullUrl =
                                    typeof window !== "undefined"
                                      ? `${window.location.origin}${shopPublicHref}`
                                      : shopPublicHref;
                                  if (navigator.clipboard?.writeText) {
                                    void navigator.clipboard
                                      .writeText(fullUrl)
                                      .then(() =>
                                        showToast(
                                          tx(
                                            "Đã sao chép đường dẫn gian hàng.",
                                            "Shop link copied.",
                                          ),
                                        ),
                                      );
                                  }
                                }}
                                style={{ minHeight: 36, padding: "0 12px", fontSize: 12.5 }}
                                type="button"
                              >
                                {tx("Sao chép link", "Copy link")}
                              </button>
                              <Link
                                className="sc-btn-outline"
                                href={shopPublicHref}
                                style={{
                                  minHeight: 36,
                                  padding: "0 12px",
                                  fontSize: 12.5,
                                  display: "inline-flex",
                                  alignItems: "center",
                                  textDecoration: "none",
                                }}
                                target="_blank"
                              >
                                {tx("Mở trang shop", "Open shop")}
                              </Link>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                      {/* Logo upload & preview */}
                      <div>
                        <div className="sc-field-label">
                          {tx("Ảnh đại diện gian hàng (Logo)", "Shop logo")}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 14,
                            flexWrap: "wrap",
                          }}
                        >
                          <div
                            style={{
                              width: 72,
                              height: 72,
                              borderRadius: 4,
                              border: "1px solid #e4e4e7",
                              background: "#f6f6f7",
                              overflow: "hidden",
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "center",
                              flexShrink: 0,
                              color: "#71717a",
                              fontSize: 22,
                              fontWeight: 600,
                            }}
                          >
                            {settingsLogoUrl.trim() && !settingsLogoPreviewError ? (
                              /* eslint-disable-next-line @next/next/no-img-element */
                              <img
                                alt={settingsNameTrimmed || shopName}
                                onError={() => setSettingsLogoPreviewError(true)}
                                src={settingsLogoUrl.trim()}
                                style={{
                                  width: "100%",
                                  height: "100%",
                                  objectFit: "cover",
                                }}
                              />
                            ) : (
                              (settingsNameTrimmed || shopName)
                                .charAt(0)
                                .toUpperCase() || "S"
                            )}
                          </div>

                          <div
                            style={{
                              flex: 1,
                              minWidth: 220,
                              display: "flex",
                              flexDirection: "column",
                              gap: 6,
                            }}
                          >
                            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                              <label
                                style={{
                                  display: "inline-flex",
                                  alignItems: "center",
                                  justifyContent: "center",
                                  minHeight: 44,
                                  padding: "0 14px",
                                  borderRadius: 4,
                                  border: "1px solid #18181b",
                                  background: "#ffffff",
                                  color: "#18181b",
                                  fontSize: 13,
                                  fontWeight: 600,
                                  cursor: uploadingShopLogo ? "wait" : "pointer",
                                }}
                              >
                                {uploadingShopLogo
                                  ? tx("Đang tải ảnh...", "Uploading...")
                                  : tx("Tải ảnh từ máy", "Upload image")}
                                <input
                                  accept="image/*"
                                  disabled={uploadingShopLogo}
                                  onChange={(e) => void handleUploadShopLogoFile(e)}
                                  style={{ display: "none" }}
                                  type="file"
                                />
                              </label>
                              {settingsLogoUrl.trim() && (
                                <button
                                  className="sc-btn-outline"
                                  onClick={() => {
                                    setSettingsLogoUrl("");
                                    setSettingsLogoPreviewError(false);
                                  }}
                                  style={{ minHeight: 44, padding: "0 14px", fontSize: 13 }}
                                  type="button"
                                >
                                  {tx("Xóa ảnh", "Remove")}
                                </button>
                              )}
                            </div>
                            <div style={{ fontSize: 12, color: "#71717a" }}>
                              {tx(
                                "Hỗ trợ JPG, PNG, WebP. Nên dùng ảnh vuông tỉ lệ 1:1.",
                                "Supports JPG, PNG, WebP. Square 1:1 image recommended.",
                              )}
                            </div>
                          </div>
                        </div>
                      </div>

                      <div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <label className="sc-field-label" htmlFor="set-shop-name">
                            {tx("Tên gian hàng", "Shop name")}{" "}
                            <span style={{ color: "#e5482d" }}>*</span>
                          </label>
                          <span
                            style={{
                              fontSize: 12,
                              color: "#71717a",
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            {settingsName.length}/100
                          </span>
                        </div>
                        <input
                          aria-invalid={settingsNameInvalid}
                          className="sc-input"
                          id="set-shop-name"
                          maxLength={100}
                          onChange={(e) => setSettingsName(e.target.value)}
                          placeholder={tx("Nhập tên gian hàng", "Enter shop name")}
                          style={{
                            minHeight: 44,
                            borderColor: settingsNameInvalid ? "#e5482d" : undefined,
                          }}
                          type="text"
                          value={settingsName}
                        />
                        {settingsNameInvalid && (
                          <div role="alert" style={{ marginTop: 4, fontSize: 12.5, color: "#e5482d" }}>
                            {tx("Tên gian hàng cần tối thiểu 3 ký tự.", "Shop name must be at least 3 characters.")}
                          </div>
                        )}
                      </div>

                      <div
                        style={{
                          display: "grid",
                          gridTemplateColumns:
                            "repeat(auto-fit, minmax(min(100%, 220px), 1fr))",
                          gap: 12,
                        }}
                      >
                        <div>
                          <label className="sc-field-label" htmlFor="set-shop-phone">
                            {tx("Số điện thoại liên hệ kho", "Warehouse contact phone")}
                          </label>
                          <input
                            aria-invalid={settingsPhoneInvalid}
                            className="sc-input"
                            id="set-shop-phone"
                            inputMode="numeric"
                            maxLength={11}
                            onChange={(e) => setSettingsPhone(e.target.value)}
                            placeholder={tx("Nhập số điện thoại 10 số", "Enter 10-digit phone number")}
                            style={{
                              minHeight: 44,
                              fontVariantNumeric: "tabular-nums",
                              borderColor: settingsPhoneInvalid ? "#e5482d" : undefined,
                            }}
                            type="tel"
                            value={settingsPhone}
                          />
                          {settingsPhoneInvalid && (
                            <div role="alert" style={{ marginTop: 4, fontSize: 12.5, color: "#e5482d" }}>
                              {tx("Số điện thoại cần từ 9 đến 11 chữ số.", "Phone number must be 9 to 11 digits.")}
                            </div>
                          )}
                        </div>
                        <div>
                          <label className="sc-field-label" htmlFor="set-shop-email">
                            {tx("Email vận hành", "Operations email")}
                          </label>
                          <input
                            aria-invalid={settingsEmailInvalid}
                            className="sc-input"
                            id="set-shop-email"
                            onChange={(e) => setSettingsEmail(e.target.value)}
                            placeholder={tx("Nhập địa chỉ email", "Enter email address")}
                            style={{
                              minHeight: 44,
                              borderColor: settingsEmailInvalid ? "#e5482d" : undefined,
                            }}
                            type="email"
                            value={settingsEmail}
                          />
                          {settingsEmailInvalid && (
                            <div role="alert" style={{ marginTop: 4, fontSize: 12.5, color: "#e5482d" }}>
                              {tx("Email chưa đúng định dạng. Ví dụ: shop@domain.vn.", "Invalid email format.")}
                            </div>
                          )}
                        </div>
                      </div>

                      <div>
                        <label className="sc-field-label" htmlFor="set-shop-address">
                          {tx("Địa chỉ kho lấy hàng mặc định", "Default pickup warehouse address")}
                        </label>
                        <input
                          className="sc-input"
                          id="set-shop-address"
                          maxLength={500}
                          onChange={(e) => setSettingsAddress(e.target.value)}
                          placeholder={tx(
                            "Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành phố",
                            "Street, ward, district, city/province",
                          )}
                          style={{ minHeight: 44 }}
                          type="text"
                          value={settingsAddress}
                        />
                        <div style={{ marginTop: 4, fontSize: 12, color: "#71717a" }}>
                          {tx(
                            "Dùng làm địa chỉ lấy hàng và hoàn trả mặc định cho đơn vị vận chuyển.",
                            "Used as the default pickup and return address for shipping carriers.",
                          )}
                        </div>
                      </div>

                      <div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            gap: 8,
                          }}
                        >
                          <label className="sc-field-label" htmlFor="set-shop-desc">
                            {tx("Giới thiệu gian hàng", "Shop description")}
                          </label>
                          <span
                            style={{
                              fontSize: 12,
                              color: "#71717a",
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            {settingsDesc.length}/2000
                          </span>
                        </div>
                        <textarea
                          className="sc-textarea"
                          id="set-shop-desc"
                          maxLength={2000}
                          onChange={(e) => setSettingsDesc(e.target.value)}
                          placeholder={tx(
                            "Mô tả ngắn gọn về ngành hàng, nguồn gốc sản phẩm và cam kết của shop...",
                            "Briefly describe your products, origin, and shop commitments...",
                          )}
                          rows={4}
                          value={settingsDesc}
                        />
                      </div>
                    </div>
                  </div>

                  <div className="sc-stack">
                    <div className="sc-card">
                      <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 10 }}>
                        {tx("Phương thức bàn giao bưu kiện", "Parcel handover method")}
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                        <label
                          onClick={() => setPickupMethod("PICKUP")}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "10px 12px",
                            borderRadius: 4,
                            background: pickupMethod === "PICKUP" ? "#f6f6f7" : "#ffffff",
                            border: "1px solid #e4e4e7",
                            cursor: "pointer",
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>
                              {tx("Bưu tá lấy hàng tận kho", "Carrier pickup at warehouse")}
                            </div>
                            <div style={{ fontSize: 11.5, color: "#71717a" }}>
                              {tx("Đơn vị vận chuyển qua địa chỉ kho nhận kiện", "Courier collects parcels at your warehouse address")}
                            </div>
                          </div>
                          <input
                            checked={pickupMethod === "PICKUP"}
                            onChange={() => setPickupMethod("PICKUP")}
                            type="checkbox"
                          />
                        </label>

                        <label
                          onClick={() => setPickupMethod("DROPOFF")}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            padding: "10px 12px",
                            borderRadius: 4,
                            background: pickupMethod === "DROPOFF" ? "#f6f6f7" : "#ffffff",
                            border: "1px solid #e4e4e7",
                            cursor: "pointer",
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 13, fontWeight: 600 }}>
                              {tx("Tự mang ra bưu cục", "Drop off at post office")}
                            </div>
                            <div style={{ fontSize: 11.5, color: "#71717a" }}>
                              {tx("Gửi kiện tại điểm giao dịch gần nhất", "Drop parcels off at the nearest service point")}
                            </div>
                          </div>
                          <input
                            checked={pickupMethod === "DROPOFF"}
                            onChange={() => setPickupMethod("DROPOFF")}
                            type="checkbox"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="sc-card">
                      <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 10 }}>
                        {tx("Đơn vị vận chuyển kích hoạt", "Enabled shipping carriers")}
                      </div>
                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <span style={{ fontSize: 13 }}>
                            {tx("Viettel Post (COD tiêu chuẩn)", "Viettel Post (Standard COD)")}
                          </span>
                          <button
                            aria-label="Viettel Post"
                            className={`sc-switch ${carrierViettel ? "is-on" : ""}`}
                            onClick={() => setCarrierViettel(!carrierViettel)}
                            type="button"
                          >
                            <span className="sc-switch-thumb" />
                          </button>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <span style={{ fontSize: 13 }}>
                            {tx("VNPost (Bưu điện Việt Nam)", "VNPost (Vietnam Post)")}
                          </span>
                          <button
                            aria-label="VNPost"
                            className={`sc-switch ${carrierVnpost ? "is-on" : ""}`}
                            onClick={() => setCarrierVnpost(!carrierVnpost)}
                            type="button"
                          >
                            <span className="sc-switch-thumb" />
                          </button>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                          }}
                        >
                          <span style={{ fontSize: 13 }}>
                            {tx("Giao hỏa tốc nội thành", "Same-day express delivery")}
                          </span>
                          <button
                            aria-label={tx("Giao hàng Hỏa tốc", "Express delivery")}
                            className={`sc-switch ${carrierExpress ? "is-on" : ""}`}
                            onClick={() => setCarrierExpress(!carrierExpress)}
                            type="button"
                          >
                            <span className="sc-switch-thumb" />
                          </button>
                        </div>
                      </div>
                    </div>

                    <div className="sc-card">
                      <div style={{ fontSize: 14.5, fontWeight: 600, marginBottom: 8 }}>
                        {tx("Thời gian chuẩn bị hàng", "Order preparation time")}
                      </div>
                      <select
                        aria-label={tx("Thời gian chuẩn bị hàng", "Order preparation time")}
                        className="sc-select"
                        onChange={(e) => setPrepTime(e.target.value)}
                        style={{ width: "100%", marginBottom: 12 }}
                        value={prepTime}
                      >
                        <option value="24H">{tx("Trong vòng 24 giờ", "Within 24 hours")}</option>
                        <option value="48H">{tx("Trong vòng 48 giờ", "Within 48 hours")}</option>
                      </select>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                        }}
                      >
                        <span style={{ fontSize: 13 }}>
                          {tx("Tự động tạo phiếu gửi QR", "Auto-generate QR shipping label")}
                        </span>
                        <button
                          aria-label={tx("Tự động tạo phiếu", "Auto-generate shipping label")}
                          className={`sc-switch ${autoQrSlip ? "is-on" : ""}`}
                          onClick={() => setAutoQrSlip(!autoQrSlip)}
                          type="button"
                        >
                          <span className="sc-switch-thumb" />
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </main>
            )}
          </>
        )}
      </div>

      {/* Shipping Label Print Modal */}
      {labelPreview && (
        <div
          aria-modal="true"
          onClick={() => setLabelPreview(null)}
          role="dialog"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.55)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 460,
              background: "#ffffff",
              borderRadius: 12,
              padding: 20,
              border: "2px dashed #0f766e",
              boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: 16 }}>
                {tx("PHIẾU GỬI HÀNG", "SHIPPING LABEL")} ·{" "}
                {getProviderDisplayName(labelPreview.label.provider, locale)}
              </strong>
              <button
                onClick={() => setLabelPreview(null)}
                style={{
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  borderRadius: 6,
                  padding: "2px 8px",
                  cursor: "pointer",
                }}
                type="button"
              >
                ×
              </button>
            </div>
            <div
              style={{
                padding: "10px 14px",
                background: "#f0fdfa",
                borderRadius: 8,
                textAlign: "center",
                border: "1px solid #99f6e4",
              }}
            >
              <div style={{ fontSize: 11.5, color: "#0f766e" }}>
                {tx("MÃ VẬN ĐƠN", "TRACKING CODE")}
              </div>
              <div
                style={{
                  fontSize: 19,
                  fontWeight: 800,
                  letterSpacing: 1,
                  color: "#0f172a",
                }}
              >
                {labelPreview.label.trackingCode}
              </div>
            </div>
            <div style={{ fontSize: 13, lineHeight: 1.55, color: "#1e293b" }}>
              <div>
                <strong>{tx("Người gửi:", "From:")}</strong> {shopName} ({shopPhone})
              </div>
              <div>
                <strong>{tx("Người nhận:", "To:")}</strong>{" "}
                {labelPreview.order.address?.recipientName || "—"} (
                {labelPreview.order.address?.phone || "—"})
              </div>
              <div style={{ color: "#475569" }}>
                {[
                  labelPreview.order.address?.streetAddress,
                  labelPreview.order.address?.ward,
                  labelPreview.order.address?.district,
                  labelPreview.order.address?.province,
                ]
                  .filter(Boolean)
                  .join(", ")}
              </div>
              <div style={{ marginTop: 6 }}>
                <strong>{tx("Thu hộ COD:", "COD Amount:")}</strong>{" "}
                <span style={{ color: "#b91c1c", fontWeight: 700 }}>
                  {formatVND(labelPreview.shipment.codAmountVnd)}
                </span>
              </div>
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              {(labelPreview.label.url || labelPreview.label.printUrl) && (
                <a
                  className="sc-btn-outline"
                  href={labelPreview.label.url || labelPreview.label.printUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  {tx("Mở link hãng", "Open carrier label")}
                </a>
              )}
              <button
                className="sc-btn-primary"
                onClick={() => window.print()}
                type="button"
              >
                {tx("In phiếu", "Print")}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SKU Shipping Parcel Profile Modal */}
      {parcelModalProduct && (
        <div
          aria-modal="true"
          onClick={() => setParcelModalProduct(null)}
          role="dialog"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.5)",
            zIndex: 1000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 16,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 440,
              background: "#ffffff",
              borderRadius: 12,
              padding: 20,
              boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
              display: "flex",
              flexDirection: "column",
              gap: 12,
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <strong style={{ fontSize: 15.5 }}>
                {tx("Cấu hình đóng gói SKU", "SKU Shipping Profile")}
              </strong>
              <button
                onClick={() => setParcelModalProduct(null)}
                style={{
                  border: "1px solid #cbd5e1",
                  background: "#fff",
                  borderRadius: 6,
                  padding: "2px 8px",
                  cursor: "pointer",
                }}
                type="button"
              >
                ×
              </button>
            </div>
            <div style={{ fontSize: 13, color: "#52525b" }}>
              {parcelModalProduct.productName}
            </div>
            <form
              onSubmit={(e) => void handleSaveParcelProfile(e)}
              style={{ display: "flex", flexDirection: "column", gap: 10 }}
            >
              <div>
                <label className="sc-field-label" htmlFor="parcel-sku-select">
                  {tx("Chọn phân loại (SKU)", "Select Variant (SKU)")}
                </label>
                <select
                  className="sc-input"
                  id="parcel-sku-select"
                  onChange={(e) => void loadSkuParcelProfile(e.target.value)}
                  value={parcelSkuId}
                >
                  {parcelModalProduct.skus.map((s) => (
                    <option key={s.skuId} value={s.skuId}>
                      {s.variantName}
                    </option>
                  ))}
                </select>
              </div>
              {loadingParcelProfile ? (
                <div style={{ fontSize: 13, color: "#71717a" }}>
                  {tx("Đang tải thông số đóng gói...", "Loading parcel profile...")}
                </div>
              ) : (
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10 }}>
                  <div>
                    <label className="sc-field-label" htmlFor="parcel-weight">
                      {tx("Cân nặng (gram)", "Weight (gram)")}
                    </label>
                    <input
                      className="sc-input"
                      id="parcel-weight"
                      max={50000}
                      min={1}
                      onChange={(e) => setParcelWeightGram(e.target.value)}
                      required
                      type="number"
                      value={parcelWeightGram}
                    />
                  </div>
                  <div>
                    <label className="sc-field-label" htmlFor="parcel-length">
                      {tx("Dài (cm)", "Length (cm)")}
                    </label>
                    <input
                      className="sc-input"
                      id="parcel-length"
                      max={200}
                      min={1}
                      onChange={(e) => setParcelLengthCm(e.target.value)}
                      required
                      type="number"
                      value={parcelLengthCm}
                    />
                  </div>
                  <div>
                    <label className="sc-field-label" htmlFor="parcel-width">
                      {tx("Rộng (cm)", "Width (cm)")}
                    </label>
                    <input
                      className="sc-input"
                      id="parcel-width"
                      max={200}
                      min={1}
                      onChange={(e) => setParcelWidthCm(e.target.value)}
                      required
                      type="number"
                      value={parcelWidthCm}
                    />
                  </div>
                  <div>
                    <label className="sc-field-label" htmlFor="parcel-height">
                      {tx("Cao (cm)", "Height (cm)")}
                    </label>
                    <input
                      className="sc-input"
                      id="parcel-height"
                      max={200}
                      min={1}
                      onChange={(e) => setParcelHeightCm(e.target.value)}
                      required
                      type="number"
                      value={parcelHeightCm}
                    />
                  </div>
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 6 }}>
                <button
                  className="sc-btn-outline"
                  onClick={() => setParcelModalProduct(null)}
                  type="button"
                >
                  {tx("Hủy", "Cancel")}
                </button>
                <button
                  className="sc-btn-primary"
                  disabled={savingParcelProfile || loadingParcelProfile}
                  type="submit"
                >
                  {savingParcelProfile
                    ? tx("Đang lưu...", "Saving...")
                    : tx("Lưu cấu hình", "Save profile")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {categoryRequestModalOpen && shopRecord && (
        <div
          aria-modal="true"
          className="sc-modal-backdrop"
          onClick={() => setCategoryRequestModalOpen(false)}
          role="dialog"
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(15, 23, 42, 0.45)",
            display: "grid",
            placeItems: "center",
            padding: 16,
            zIndex: 1100,
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: 540,
              maxHeight: "88vh",
              overflowY: "auto",
              background: "#ffffff",
              border: "1px solid #e4e4e7",
              borderRadius: 8,
              padding: 20,
              display: "grid",
              gap: 16,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 700, color: "#18181b" }}>
                {tx("Đề xuất danh mục mới", "Propose a new category")}
              </h3>
              <button
                aria-label={tx("Đóng", "Close")}
                className="sc-btn-outline"
                onClick={() => setCategoryRequestModalOpen(false)}
                type="button"
              >
                {tx("Đóng", "Close")}
              </button>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const trimmed = proposedCategoryName.trim();
                if (!trimmed) {
                  showToast(tx("Vui lòng nhập tên danh mục đề xuất.", "Please enter a proposed category name."));
                  return;
                }
                setSubmittingCategoryRequest(true);
                try {
                  const created = await createShopCategoryRequest(shopRecord.id, {
                    name: trimmed,
                    reason: proposedCategoryReason.trim() || undefined,
                  });
                  setCategoryRequests((prev) => [created, ...prev]);
                  setProposedCategoryName("");
                  setProposedCategoryReason("");
                  showToast(
                    tx(
                      "Đã gửi đề xuất danh mục tới quản trị viên.",
                      "Category proposal submitted to admin.",
                    ),
                  );
                } catch (err) {
                  showToast(
                    err instanceof Error
                      ? err.message
                      : tx(
                        "Không thể gửi đề xuất danh mục.",
                        "Failed to submit category proposal.",
                      ),
                  );
                } finally {
                  setSubmittingCategoryRequest(false);
                }
              }}
              style={{ display: "grid", gap: 12 }}
            >
              <div>
                <label className="sc-field-label" htmlFor="propose-cat-name">
                  {tx("Tên danh mục đề xuất", "Proposed category name")}{" "}
                  <span style={{ color: "#e5482d" }}>*</span>
                </label>
                <input
                  className="sc-input"
                  id="propose-cat-name"
                  maxLength={120}
                  onChange={(e) => setProposedCategoryName(e.target.value)}
                  placeholder={tx("Ví dụ: Phụ kiện thú cưng", "e.g. Pet Accessories")}
                  required
                  type="text"
                  value={proposedCategoryName}
                />
              </div>
              <div>
                <label className="sc-field-label" htmlFor="propose-cat-reason">
                  {tx("Lý do / mô tả ngắn (tùy chọn)", "Reason / short note (optional)")}
                </label>
                <textarea
                  className="sc-input"
                  id="propose-cat-reason"
                  maxLength={500}
                  onChange={(e) => setProposedCategoryReason(e.target.value)}
                  placeholder={tx(
                    "Mô tả ngắn dòng sản phẩm bạn muốn đăng vào danh mục này...",
                    "Briefly describe products you plan to list under this category...",
                  )}
                  rows={3}
                  value={proposedCategoryReason}
                />
              </div>
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
                <button
                  className="sc-btn-primary"
                  disabled={submittingCategoryRequest || !proposedCategoryName.trim()}
                  type="submit"
                >
                  {submittingCategoryRequest
                    ? tx("Đang gửi...", "Submitting...")
                    : tx("Gửi đề xuất", "Submit proposal")}
                </button>
              </div>
            </form>

            <div style={{ borderTop: "1px solid #e4e4e7", paddingTop: 14, display: "grid", gap: 8 }}>
              <strong style={{ fontSize: 14, color: "#18181b" }}>
                {tx("Đề xuất đã gửi của gian hàng", "Your shop's proposals")} ({categoryRequests.length})
              </strong>
              {categoryRequests.length === 0 ? (
                <p style={{ margin: 0, fontSize: 13, color: "#71717a" }}>
                  {tx("Chưa có đề xuất nào.", "No proposals yet.")}
                </p>
              ) : (
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 8 }}>
                  {categoryRequests.map((req) => (
                    <li
                      key={req.requestId}
                      style={{
                        border: "1px solid #e4e4e7",
                        borderRadius: 6,
                        padding: "10px 12px",
                        display: "grid",
                        gap: 4,
                      }}
                    >
                      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8 }}>
                        <strong style={{ fontSize: 14, color: "#18181b" }}>{req.proposedName}</strong>
                        <span
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            padding: "2px 8px",
                            borderRadius: 999,
                            background:
                              req.status === "APPROVED"
                                ? "#ecfdf5"
                                : req.status === "REJECTED"
                                  ? "#fef2f2"
                                  : "#fef3c7",
                            color:
                              req.status === "APPROVED"
                                ? "#047857"
                                : req.status === "REJECTED"
                                  ? "#b91c1c"
                                  : "#b45309",
                          }}
                        >
                          {req.status === "APPROVED"
                            ? tx("Đã duyệt", "Approved")
                            : req.status === "REJECTED"
                              ? tx("Từ chối", "Rejected")
                              : tx("Chờ duyệt", "Pending")}
                        </span>
                      </div>
                      {req.reason && (
                        <span style={{ fontSize: 13, color: "#52525b" }}>{req.reason}</span>
                      )}
                      {req.adminNote && (
                        <span style={{ fontSize: 12, color: "#71717a" }}>
                          {tx("Phản hồi quản trị:", "Admin note:")} {req.adminNote}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
      <LogoutConfirmModal
        loading={isLoggingOut}
        onCancel={() => setShowLogoutConfirm(false)}
        onConfirm={() => void confirmLogout()}
        open={showLogoutConfirm}
      />
    </div>
  );
}
