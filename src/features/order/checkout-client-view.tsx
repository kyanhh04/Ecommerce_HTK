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
} from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  getCheckoutPaymentOptions,
  type CheckoutPaymentOptionId,
} from "@/features/payment/methods";
import { savePendingOrderSnapshot } from "@/features/payment/payment-client";
import type { AuthSession } from "@/features/user/auth-client";
import { authFetch, GatewayError } from "@/lib/api/client";
import { formatVnd } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import { normalizePhone, validatePhone } from "@/lib/validation";
import {
  clearCart,
  getCartServerSnapshot,
  getCartSnapshot,
  resolveCartDetails,
  subscribeToCart,
  syncCartFromBackend,
  syncSelectedCartToBackend,
} from "./cart-client";
import {
  applyCheckoutPoints,
  applyCheckoutVouchers,
  cancelCheckout,
  confirmCheckout,
  createCheckout,
  getCheckout,
  getMyLoyaltyWallet,
  refreshCheckoutShippingQuotes,
} from "./data";
import {
  getProviderDisplayName,
  loadVietnamLocations,
  VIETNAM_PROVINCES,
  type VietnamProvinceNode,
} from "@/features/shipping/shipping-client";
import {
  formatVoucherHeadline,
  formatVoucherSubtitle,
  getMyVoucherWallet,
  listPublicPlatformVouchers,
  listShopPublicVouchers,
  type VoucherRecord,
} from "@/features/promotion/voucher-client";
import type {
  CartItem,
  CheckoutReview,
  LoyaltyWalletSummary,
  RichCartItem,
} from "./types";

function estimateVoucherDiscount(v: VoucherRecord | undefined, basis: number): number {
  if (!v || v.type === "SHIPPING" || basis <= 0 || basis < v.minSpendVnd) return 0;
  const raw =
    v.type === "PERCENT"
      ? v.maxDiscountVnd && v.maxDiscountVnd > 0
        ? Math.min(Math.floor((basis * (v.percentage ?? 0)) / 100), v.maxDiscountVnd)
        : Math.floor((basis * (v.percentage ?? 0)) / 100)
      : v.amountVnd ?? 0;
  return Math.min(raw, basis);
}

function estimateShippingBenefitDiscount(
  v: VoucherRecord | undefined,
  shippingBasis: number,
  spendBasis: number,
): number {
  if (!v || !v.shippingBenefit || shippingBasis <= 0 || spendBasis < v.minSpendVnd) {
    return 0;
  }
  const b = v.shippingBenefit;
  const raw =
    b.type === "PERCENT"
      ? Math.min(
        Math.floor((shippingBasis * (b.percentage ?? 0)) / 100),
        b.maxDiscountVnd ?? shippingBasis,
      )
      : b.amountVnd ?? 0;
  return Math.min(raw, shippingBasis);
}

function mergeVouchers(...lists: VoucherRecord[][]): VoucherRecord[] {
  const map = new Map<string, VoucherRecord>();
  for (const list of lists) {
    for (const v of list) {
      if (v.walletStatus && v.walletStatus !== "AVAILABLE") continue;
      if (!map.has(v.id)) map.set(v.id, v);
    }
  }
  return [...map.values()];
}

function subscribeToAuth(callback: () => void) {
  if (typeof window === "undefined") return () => { };
  window.addEventListener("auth-changed", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("auth-changed", callback);
    window.removeEventListener("storage", callback);
  };
}

function getAuthSnapshot(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("app_auth_session");
}

function getAuthServerSnapshot(): null {
  return null;
}

interface SavedAddressItem {
  id: string;
  receiverName: string;
  phone: string;
  streetAddress: string;
  ward: string;
  district: string;
  province: string;
  isDefault: boolean;
}

interface ApiAddressRecord {
  id?: string;
  addressId?: string;
  receiverName?: string;
  recipientName?: string;
  phone?: string;
  streetAddress?: string;
  addressLine?: string;
  ward?: string;
  district?: string;
  province?: string;
  isDefault?: boolean;
}

interface CheckoutShopGroup {
  shopId: string;
  shopName: string;
  shippingFeeVnd: number;
  shippingProvider?: string;
  quoteExpiresAt?: string;
  itemsSum: number;
  items: RichCartItem[];
}

const SHIPPING_FEE_PER_SHOP_VND = 18000;

function normalizeAddressRecord(rec: ApiAddressRecord): SavedAddressItem | null {
  const id = rec.id || rec.addressId;
  if (!id) return null;
  return {
    id,
    receiverName: rec.receiverName || rec.recipientName || "",
    phone: rec.phone || "",
    streetAddress: rec.streetAddress || rec.addressLine || "",
    ward: rec.ward || "",
    district: rec.district || "",
    province: rec.province || "",
    isDefault: Boolean(rec.isDefault),
  };
}

function formatFullAddress(addr: SavedAddressItem): string {
  return [addr.streetAddress, addr.ward, addr.district, addr.province]
    .filter(Boolean)
    .join(", ");
}

export function CheckoutClientView() {
  const { locale, tx } = useI18n();
  // Saved addresses from user-service
  const [savedAddresses, setSavedAddresses] = useState<SavedAddressItem[]>([]);
  const [selectedAddressId, setSelectedAddressId] = useState<string>("");
  const [deliveryNote, setDeliveryNote] = useState("");

  // Modal state for choosing / creating address
  const [isEditAddressOpen, setIsEditAddressOpen] = useState(false);
  const [vnLocations, setVnLocations] = useState<VietnamProvinceNode[]>([]);
  const [tempName, setTempName] = useState("");
  const [tempPhone, setTempPhone] = useState("");
  const [tempProvince, setTempProvince] = useState("");
  const [tempDistrict, setTempDistrict] = useState("");
  const [tempWard, setTempWard] = useState("");
  const [tempStreet, setTempStreet] = useState("");
  const [isSavingAddress, setIsSavingAddress] = useState(false);
  const [addressFormError, setAddressFormError] = useState<string | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  useEffect(() => {
    if (!isEditAddressOpen || vnLocations.length > 0) return;
    let active = true;
    void loadVietnamLocations().then((data) => {
      if (active && data.length > 0) setVnLocations(data);
    });
    return () => {
      active = false;
    };
  }, [isEditAddressOpen, vnLocations.length]);

  const provinceOptions = useMemo(
    () =>
      vnLocations.length > 0
        ? vnLocations.map((p) => p.name)
        : [...VIETNAM_PROVINCES],
    [vnLocations],
  );

  const selectedProvinceNode = useMemo(() => {
    const target = tempProvince.trim().toLowerCase();
    if (!target) return null;
    return (
      vnLocations.find((p) => p.name.toLowerCase() === target) ??
      vnLocations.find(
        (p) =>
          p.name.toLowerCase().includes(target) ||
          target.includes(p.name.toLowerCase()),
      ) ??
      null
    );
  }, [vnLocations, tempProvince]);

  const districtOptions = useMemo(
    () => selectedProvinceNode?.districts ?? [],
    [selectedProvinceNode],
  );

  const selectedDistrictNode = useMemo(() => {
    const target = tempDistrict.trim().toLowerCase();
    if (!target) return null;
    return (
      districtOptions.find((d) => d.name.toLowerCase() === target) ??
      districtOptions.find(
        (d) =>
          d.name.toLowerCase().includes(target) ||
          target.includes(d.name.toLowerCase()),
      ) ??
      null
    );
  }, [districtOptions, tempDistrict]);

  const wardOptions = useMemo(
    () => selectedDistrictNode?.wards ?? [],
    [selectedDistrictNode],
  );

  const router = useRouter();

  // Payment Method State (COD, BANK_TRANSFER, MOMO, VNPAY)
  const [selectedOptionId, setSelectedOptionId] =
    useState<CheckoutPaymentOptionId>("COD");

  // Cart & Order Placement State
  const [resolvedItems, setResolvedItems] = useState<RichCartItem[]>([]);
  const [isLoadingItems, setIsLoadingItems] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (!isSubmitting) return;
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
    };
  }, [isSubmitting]);
  const [liveQuoteReview, setLiveQuoteReview] = useState<CheckoutReview | null>(
    null,
  );
  const [isQuotingShipping, setIsQuotingShipping] = useState(false);
  const [loyaltyWallet, setLoyaltyWallet] =
    useState<LoyaltyWalletSummary | null>(null);
  const [useLoyaltyPoints, setUseLoyaltyPoints] = useState(false);
  const [customPointsInput, setCustomPointsInput] = useState<number | null>(
    null,
  );

  // Auth session snapshot
  const rawSession = useSyncExternalStore(
    subscribeToAuth,
    getAuthSnapshot,
    getAuthServerSnapshot,
  );

  const activeSession = useMemo<AuthSession | null>(() => {
    if (!rawSession) return null;
    try {
      return JSON.parse(rawSession) as AuthSession;
    } catch {
      return null;
    }
  }, [rawSession]);

  const isLoggedIn = Boolean(
    activeSession?.tokens?.accessToken && activeSession?.user,
  );

  // Sync backend cart once signed in
  useEffect(() => {
    if (isLoggedIn) {
      void syncCartFromBackend();
    }
  }, [isLoggedIn]);

  // Cart snapshot
  const rawCart = useSyncExternalStore(
    subscribeToCart,
    getCartSnapshot,
    getCartServerSnapshot,
  );

  useEffect(() => {
    let active = true;
    const items = (() => {
      try {
        return JSON.parse(rawCart) as CartItem[];
      } catch {
        return [];
      }
    })();

    if (items.length === 0) {
      Promise.resolve().then(() => {
        if (!active) return;
        setResolvedItems([]);
        setIsLoadingItems(false);
      });
      return () => {
        active = false;
      };
    }

    void resolveCartDetails(items)
      .then((details) => {
        if (active) setResolvedItems(details);
      })
      .finally(() => {
        if (active) setIsLoadingItems(false);
      });

    return () => {
      active = false;
    };
  }, [rawCart]);

  // Fetch saved addresses from user-service when signed in
  useEffect(() => {
    let active = true;
    const token = activeSession?.tokens?.accessToken;
    if (!token) {
      return;
    }

    void authFetch("/v1/users/me/addresses", {
      headers: { Authorization: `Bearer ${token}` },
      cache: "no-store",
    })
      .then(async (res) => {
        if (!res.ok) return null;
        return res.json();
      })
      .then((data) => {
        if (!active || !data) return;
        const rawList = (
          Array.isArray(data) ? data : data.items || []
        ) as ApiAddressRecord[];
        const normalized = rawList
          .map(normalizeAddressRecord)
          .filter((item): item is SavedAddressItem => item !== null);
        setSavedAddresses(normalized);
        const picked =
          normalized.find((a) => a.isDefault) || normalized[0] || null;
        if (picked) {
          setSelectedAddressId((prev) =>
            prev && normalized.some((a) => a.id === prev) ? prev : picked.id,
          );
        }
      })
      .catch(() => {
        // Ignore transient network error
      });

    return () => {
      active = false;
    };
  }, [activeSession]);

  const effectiveSavedAddresses = useMemo(
    () => (isLoggedIn ? savedAddresses : []),
    [isLoggedIn, savedAddresses],
  );

  const selectedAddress = useMemo(
    () =>
      effectiveSavedAddresses.find((a) => a.id === selectedAddressId) ??
      effectiveSavedAddresses[0] ??
      null,
    [effectiveSavedAddresses, selectedAddressId],
  );

  // Group items by shop matching order-service ShopOrder breakdown
  const shopGroups: CheckoutShopGroup[] = useMemo(() => {
    const groups = new Map<string, CheckoutShopGroup>();
    for (const item of resolvedItems) {
      const shopKey = item.shopId || "partner-shop";
      let group = groups.get(shopKey);
      if (!group) {
        const quotedShop = liveQuoteReview?.acceptedShops.find(
          (s) => s.shopId === shopKey,
        );
        group = {
          shopId: shopKey,
          shopName: item.shopName || tx("Gian hàng đối tác", "Partner shop"),
          shippingFeeVnd: quotedShop
            ? quotedShop.shippingFeeVnd
            : SHIPPING_FEE_PER_SHOP_VND,
          shippingProvider: quotedShop?.shippingQuote?.provider,
          quoteExpiresAt: quotedShop?.shippingQuote?.expiresAt,
          itemsSum: 0,
          items: [],
        };
        groups.set(shopKey, group);
      }
      group.items.push(item);
      group.itemsSum += (item.unitPriceVnd ?? 0) * item.quantity;
    }
    return [...groups.values()];
  }, [resolvedItems, liveQuoteReview, tx]);

  const totalItemCount = useMemo(
    () => resolvedItems.reduce((sum, item) => sum + item.quantity, 0),
    [resolvedItems],
  );

  const totalItemPrice = useMemo(
    () => shopGroups.reduce((sum, g) => sum + g.itemsSum, 0),
    [shopGroups],
  );

  const totalShippingFee = useMemo(
    () => shopGroups.reduce((sum, g) => sum + g.shippingFeeVnd, 0),
    [shopGroups],
  );

  const [platformVoucherOptions, setPlatformVoucherOptions] = useState<VoucherRecord[]>([]);
  const [shopVoucherOptions, setShopVoucherOptions] = useState<Record<string, VoucherRecord[]>>({});
  const [selectedPlatformCode, setSelectedPlatformCode] = useState("");
  const [selectedPlatformShipCode, setSelectedPlatformShipCode] = useState("");
  const [selectedShopCodes, setSelectedShopCodes] = useState<Record<string, string>>({});
  const [isVoucherModalOpen, setIsVoucherModalOpen] = useState(false);
  const hasAutoSelectedVouchersRef = useRef(false);

  const shopIdsKey = shopGroups.map((g) => g.shopId).join(",");
  useEffect(() => {
    let active = true;
    const token = activeSession?.tokens?.accessToken;
    const shopIds = shopIdsKey ? shopIdsKey.split(",") : [];
    const empty = { items: [] as VoucherRecord[], total: 0, page: 1, pageSize: 0 };
    void Promise.all([
      token
        ? getMyVoucherWallet({ page: 1, pageSize: 100 }, token).catch(() => empty)
        : Promise.resolve(empty),
      listPublicPlatformVouchers(1, 50, token).catch(() => empty),
      ...shopIds.map((id) =>
        /^[a-f0-9-]{36}$/i.test(id)
          ? listShopPublicVouchers(id, 1, 20, token).catch(() => empty)
          : Promise.resolve(empty),
      ),
    ]).then(([wallet, pub, ...shopPages]) => {
      if (!active) return;
      const walletItems = wallet.items ?? [];
      setPlatformVoucherOptions(
        mergeVouchers(
          walletItems.filter((v) => v.issuer === "PLATFORM"),
          pub.items ?? [],
        ),
      );
      const byShop: Record<string, VoucherRecord[]> = {};
      shopIds.forEach((id, i) => {
        byShop[id] = mergeVouchers(
          walletItems.filter((v) => v.issuer === "SHOP" && v.ownerShopId === id),
          shopPages[i]?.items ?? [],
        ).filter((v) => v.type !== "SHIPPING");
      });
      setShopVoucherOptions(byShop);
    });
    if (token) {
      void getMyLoyaltyWallet(token)
        .then((wallet) => {
          if (active) setLoyaltyWallet(wallet);
        })
        .catch(() => { });
    }
    return () => {
      active = false;
    };
  }, [activeSession, shopIdsKey]);

  const platformMerchOptions = useMemo(
    () => platformVoucherOptions.filter((v) => v.type !== "SHIPPING"),
    [platformVoucherOptions],
  );
  const platformShipOptions = useMemo(
    () =>
      platformVoucherOptions.filter(
        (v) => v.type === "SHIPPING" || Boolean(v.shippingBenefit),
      ),
    [platformVoucherOptions],
  );

  const shopDiscountByShop = useMemo(() => {
    const result: Record<string, number> = {};
    for (const g of shopGroups) {
      const code = selectedShopCodes[g.shopId];
      const v = shopVoucherOptions[g.shopId]?.find((o) => o.code === code);
      result[g.shopId] = estimateVoucherDiscount(v, g.itemsSum);
    }
    return result;
  }, [shopGroups, selectedShopCodes, shopVoucherOptions]);

  const estimatedShopDiscount = Object.values(shopDiscountByShop).reduce((a, b) => a + b, 0);

  const estimatedPlatformDiscount = useMemo(() => {
    const v = platformVoucherOptions.find((o) => o.code === selectedPlatformCode);
    if (!v) return 0;
    const basis = shopGroups
      .filter((g) => !v.shopIds?.length || v.shopIds.includes(g.shopId))
      .reduce((s, g) => s + g.itemsSum - (shopDiscountByShop[g.shopId] ?? 0), 0);
    return estimateVoucherDiscount(v, basis);
  }, [platformVoucherOptions, selectedPlatformCode, shopGroups, shopDiscountByShop]);

  const estimatedPlatformShippingDiscount = useMemo(() => {
    const shipCode = selectedPlatformShipCode || selectedPlatformCode;
    const v = platformVoucherOptions.find((o) => o.code === shipCode);
    if (!v || !v.shippingBenefit) return 0;
    const eligibleGroups = shopGroups.filter(
      (g) => !v.shopIds?.length || v.shopIds.includes(g.shopId),
    );
    const spendBasis = eligibleGroups.reduce(
      (s, g) => s + g.itemsSum - (shopDiscountByShop[g.shopId] ?? 0),
      0,
    );
    const residualShip = eligibleGroups.reduce(
      (s, g) => s + g.shippingFeeVnd,
      0,
    );
    return estimateShippingBenefitDiscount(v, residualShip, spendBasis);
  }, [
    platformVoucherOptions,
    selectedPlatformShipCode,
    selectedPlatformCode,
    shopGroups,
    shopDiscountByShop,
  ]);

  const totalShippingDiscount = estimatedPlatformShippingDiscount;

  const prePointsTotal = Math.max(
    0,
    totalItemPrice +
    totalShippingFee -
    estimatedShopDiscount -
    estimatedPlatformDiscount -
    totalShippingDiscount,
  );
  const availableLoyaltyPoints = Math.max(
    0,
    loyaltyWallet?.balancePoints ?? 0,
  );
  const pointValueVnd = loyaltyWallet?.pointValueVnd ?? 1;
  const minRedeemPoints = loyaltyWallet?.limits?.minRedeemPoints ?? 10;
  const maxRedeemPercent = loyaltyWallet?.limits?.maxRedeemPercent ?? 30;
  const maxOrderRedeemVnd = Math.floor((prePointsTotal * maxRedeemPercent) / 100);
  const maxUsablePoints = Math.min(
    availableLoyaltyPoints,
    Math.floor(maxOrderRedeemVnd / pointValueVnd),
  );
  const canUseLoyalty = maxUsablePoints >= minRedeemPoints;
  const effectiveSelectedPoints = canUseLoyalty
    ? Math.min(
      maxUsablePoints,
      Math.max(
        minRedeemPoints,
        Math.floor(customPointsInput ?? maxUsablePoints),
      ),
    )
    : 0;
  const estimatedPointsUsed =
    useLoyaltyPoints && canUseLoyalty ? effectiveSelectedPoints : 0;
  const estimatedPointsDiscount = estimatedPointsUsed * pointValueVnd;

  const finalTotal = Math.max(0, prePointsTotal - estimatedPointsDiscount);
  const totalSavingsVnd =
    estimatedShopDiscount +
    estimatedPlatformDiscount +
    totalShippingDiscount +
    estimatedPointsDiscount;

  const netMerchandiseVnd = Math.max(
    0,
    totalItemPrice -
    estimatedShopDiscount -
    estimatedPlatformDiscount -
    estimatedPointsDiscount,
  );
  const earnRatePercent = loyaltyWallet?.earnRatePercent ?? 1;
  const tierMultiplier = loyaltyWallet?.tier?.multiplier ?? 1;
  const estimatedEarnedPoints = Math.floor(
    ((netMerchandiseVnd * (earnRatePercent / 100)) / pointValueVnd) *
    tierMultiplier,
  );

  const platformSpendAfterShopDiscount = Math.max(
    0,
    totalItemPrice - estimatedShopDiscount,
  );
  const platformResidualShipping = shopGroups.reduce(
    (sum, g) => sum + g.shippingFeeVnd,
    0,
  );

  const handleAutoBestVouchers = useCallback(() => {
    const nextShopMerch: Record<string, string> = {};
    let shopDiscTotal = 0;

    for (const g of shopGroups) {
      const opts = shopVoucherOptions[g.shopId] ?? [];
      let bestMerchCode = "";
      let bestMerchVal = 0;
      for (const v of opts.filter((o) => o.type !== "SHIPPING")) {
        const val = estimateVoucherDiscount(v, g.itemsSum);
        if (val > bestMerchVal) {
          bestMerchVal = val;
          bestMerchCode = v.code;
        }
      }
      if (bestMerchCode) nextShopMerch[g.shopId] = bestMerchCode;
      shopDiscTotal += bestMerchVal;
    }

    const platformSpend = Math.max(0, totalItemPrice - shopDiscTotal);
    let bestPlatCode = "";
    let bestPlatVal = 0;
    for (const v of platformMerchOptions) {
      const val = estimateVoucherDiscount(v, platformSpend);
      if (val > bestPlatVal) {
        bestPlatVal = val;
        bestPlatCode = v.code;
      }
    }

    const residualShipTotal = shopGroups.reduce((a, g) => a + g.shippingFeeVnd, 0);
    let bestPlatShipCode = "";
    let bestPlatShipVal = 0;
    for (const v of platformShipOptions) {
      const val = estimateShippingBenefitDiscount(v, residualShipTotal, platformSpend);
      if (val > bestPlatShipVal) {
        bestPlatShipVal = val;
        bestPlatShipCode = v.code;
      }
    }

    setSelectedShopCodes(nextShopMerch);
    setSelectedPlatformCode(bestPlatCode);
    setSelectedPlatformShipCode(bestPlatShipCode);
  }, [
    shopGroups,
    shopVoucherOptions,
    totalItemPrice,
    platformMerchOptions,
    platformShipOptions,
  ]);

  useEffect(() => {
    if (hasAutoSelectedVouchersRef.current) return;
    const hasShopVouchers = Object.values(shopVoucherOptions).some((list) => list.length > 0);
    if (
      shopGroups.length > 0 &&
      (platformVoucherOptions.length > 0 || hasShopVouchers)
    ) {
      hasAutoSelectedVouchersRef.current = true;
      const timer = setTimeout(() => {
        handleAutoBestVouchers();
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [
    shopGroups.length,
    platformVoucherOptions.length,
    shopVoucherOptions,
    handleAutoBestVouchers,
  ]);

  const localizedPaymentOptions = useMemo(
    () => getCheckoutPaymentOptions(locale),
    [locale],
  );

  const selectedMethodInfo = useMemo(
    () =>
      localizedPaymentOptions.find((m) => m.id === selectedOptionId) ||
      localizedPaymentOptions[0],
    [localizedPaymentOptions, selectedOptionId],
  );

  const handleOpenEditAddress = () => {
    setTempName(
      selectedAddress?.receiverName || activeSession?.user?.fullName || "",
    );
    setTempPhone(
      selectedAddress?.phone || activeSession?.user?.phone || "",
    );
    setTempProvince(selectedAddress?.province || "");
    setTempDistrict(selectedAddress?.district || "");
    setTempWard(selectedAddress?.ward || "");
    setTempStreet("");
    setAddressFormError(null);
    setIsEditAddressOpen(true);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isLoggedIn) {
      router.push("/login?redirect=/checkout");
      return;
    }

    const cleanName = tempName.trim();
    const cleanProvince = tempProvince.trim();
    const cleanDistrict = tempDistrict.trim();
    const cleanWard = tempWard.trim();
    const cleanStreet = tempStreet.trim();

    if (!cleanName) {
      setAddressFormError(
        tx(
          "Vui lòng nhập họ tên người nhận.",
          "Please enter recipient full name.",
        ),
      );
      return;
    }
    const phoneErr = validatePhone(tempPhone, locale);
    if (phoneErr) {
      setAddressFormError(phoneErr);
      return;
    }
    if (!cleanProvince || !cleanDistrict || !cleanWard || !cleanStreet) {
      setAddressFormError(
        tx(
          "Vui lòng nhập đầy đủ Tỉnh/Thành phố, Quận/Huyện, Phường/Xã và Địa chỉ cụ thể.",
          "Please enter complete Province/City, District, Ward, and Street Address.",
        ),
      );
      return;
    }

    setIsSavingAddress(true);
    setAddressFormError(null);
    try {
      const res = await authFetch("/v1/users/me/addresses", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receiverName: cleanName,
          phone: normalizePhone(tempPhone),
          province: cleanProvince,
          district: cleanDistrict,
          ward: cleanWard,
          streetAddress: cleanStreet,
          isDefault: savedAddresses.length === 0,
        }),
      });
      const payload = (await res.json().catch(() => null)) as
        | (ApiAddressRecord & { message?: string })
        | null;
      if (!res.ok || !payload) {
        setAddressFormError(
          payload?.message ||
          tx(
            "Không thể lưu địa chỉ lúc này. Vui lòng thử lại.",
            "Unable to save address right now. Please try again.",
          ),
        );
        return;
      }
      const created = normalizeAddressRecord(payload);
      if (created) {
        setSavedAddresses((prev) => [created, ...prev]);
        setSelectedAddressId(created.id);
      }
      setCheckoutError(null);
      setIsEditAddressOpen(false);
    } catch {
      setAddressFormError(
        tx(
          "Lỗi kết nối khi lưu địa chỉ nhận hàng.",
          "Network error while saving shipping address.",
        ),
      );
    } finally {
      setIsSavingAddress(false);
    }
  };

  const handleRefreshLiveShippingQuote = async (targetAddressId?: string) => {
    const addrId = targetAddressId || selectedAddress?.id;
    if (!isLoggedIn || !addrId || resolvedItems.length === 0) return;
    setIsQuotingShipping(true);
    try {
      await syncSelectedCartToBackend(
        resolvedItems.map((i) => ({ skuId: i.skuId, quantity: i.quantity })),
      );
      if (liveQuoteReview?.checkoutId) {
        await cancelCheckout(liveQuoteReview.checkoutId).catch(() => { });
      }
      const payload = {
        addressId: addrId,
        paymentMethod: selectedMethodInfo.method,
        ...(selectedMethodInfo.provider === "MOMO" ||
          selectedMethodInfo.provider === "VNPAY"
          ? { paymentProvider: selectedMethodInfo.provider }
          : {}),
      };
      let preview: CheckoutReview;
      try {
        preview = await createCheckout(payload);
      } catch (err) {
        if (
          err instanceof GatewayError &&
          err.code === "ACTIVE_CHECKOUT_EXISTS" &&
          err.details &&
          typeof err.details === "object" &&
          "checkoutId" in err.details &&
          typeof (err.details as { checkoutId?: unknown }).checkoutId === "string"
        ) {
          const priorId = (err.details as { checkoutId: string }).checkoutId;
          const prior = await getCheckout(priorId).catch(() => null);
          if (
            prior &&
            prior.paymentStatus !== "SUCCEEDED" &&
            (prior.orderStatus === "READY_TO_CONFIRM" ||
              prior.orderStatus === "AWAITING_PAYMENT")
          ) {
            await cancelCheckout(priorId);
            preview = await createCheckout(payload);
          } else {
            return;
          }
        } else {
          return;
        }
      }
      setLiveQuoteReview(preview);
    } catch {
      // Keep estimated fallback shipping fee on transient network error
    } finally {
      setIsQuotingShipping(false);
    }
  };

  const resolvedCartSignature = resolvedItems
    .map((i) => `${i.skuId}:${i.quantity}`)
    .join(",");

  useEffect(() => {
    if (!isLoggedIn || !selectedAddress?.id || !resolvedCartSignature) return;
    const timer = window.setTimeout(() => {
      void handleRefreshLiveShippingQuote(selectedAddress.id);
    }, 80);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoggedIn, selectedAddress?.id, resolvedCartSignature]);

  const handlePlaceOrder = async () => {
    if (!isLoggedIn) {
      router.push("/login?redirect=/checkout");
      return;
    }
    if (!selectedAddress) {
      setCheckoutError(
        tx(
          "Vui lòng chọn hoặc thêm địa chỉ nhận hàng trước khi đặt hàng.",
          "Please select or add a delivery address before placing your order.",
        ),
      );
      handleOpenEditAddress();
      return;
    }
    if (resolvedItems.length === 0) {
      setCheckoutError(tx("Giỏ hàng đang trống.", "Your cart is empty."));
      return;
    }

    setCheckoutError(null);
    setIsSubmitting(true);
    try {
      await syncSelectedCartToBackend(
        resolvedItems.map((i) => ({ skuId: i.skuId, quantity: i.quantity })),
      );

      const checkoutPayload = {
        addressId: selectedAddress.id,
        paymentMethod: selectedMethodInfo.method,
        ...(selectedMethodInfo.provider === "MOMO" ||
          selectedMethodInfo.provider === "VNPAY"
          ? { paymentProvider: selectedMethodInfo.provider }
          : {}),
      };

      let review: CheckoutReview;
      if (
        liveQuoteReview &&
        liveQuoteReview.orderStatus === "READY_TO_CONFIRM" &&
        liveQuoteReview.paymentMethod === selectedMethodInfo.method &&
        (liveQuoteReview.paymentProvider ?? undefined) ===
        (selectedMethodInfo.provider === "MOMO" ||
          selectedMethodInfo.provider === "VNPAY"
          ? selectedMethodInfo.provider
          : undefined)
      ) {
        review = liveQuoteReview;
      } else {
        if (liveQuoteReview?.checkoutId) {
          await cancelCheckout(liveQuoteReview.checkoutId).catch(() => { });
        }
        try {
          review = await createCheckout(checkoutPayload);
        } catch (err) {
          if (
            err instanceof GatewayError &&
            err.code === "ACTIVE_CHECKOUT_EXISTS" &&
            err.details &&
            typeof err.details === "object" &&
            "checkoutId" in err.details &&
            typeof (err.details as { checkoutId?: unknown }).checkoutId === "string"
          ) {
            const priorId = (err.details as { checkoutId: string }).checkoutId;
            const prior = await getCheckout(priorId).catch(() => null);
            if (
              prior &&
              prior.paymentStatus !== "SUCCEEDED" &&
              (prior.orderStatus === "READY_TO_CONFIRM" ||
                prior.orderStatus === "AWAITING_PAYMENT")
            ) {
              await cancelCheckout(priorId);
              review = await createCheckout(checkoutPayload);
            } else {
              throw err;
            }
          } else {
            throw err;
          }
        }
      }

      if (!review.acceptedShops.length) {
        await cancelCheckout(review.checkoutId).catch(() => { });
        setCheckoutError(
          tx(
            "Các sản phẩm trong giỏ hiện đã hết hàng hoặc tạm ngừng bán.",
            "Items in your cart are out of stock or unavailable.",
          ),
        );
        return;
      }

      const acceptedShopIds = new Set(review.acceptedShops.map((s) => s.shopId));
      const shopVoucherSelection = Object.entries(selectedShopCodes)
        .filter(([shopId, code]) => code && acceptedShopIds.has(shopId))
        .map(([shopId, code]) => ({ shopId, code }));

      const applySelectedVouchers = async (target: CheckoutReview) => {
        if (
          !selectedPlatformCode &&
          !selectedPlatformShipCode &&
          !shopVoucherSelection.length
        ) {
          return target;
        }
        return applyCheckoutVouchers(target.checkoutId, {
          expectedReviewVersion: target.reviewVersion,
          ...(selectedPlatformCode ? { platformCode: selectedPlatformCode } : {}),
          ...(selectedPlatformShipCode
            ? { platformShippingCode: selectedPlatformShipCode }
            : {}),
          shopVouchers: shopVoucherSelection,
          shopShippingVouchers: [],
        });
      };

      try {
        review = await applySelectedVouchers(review);
      } catch (err) {
        await cancelCheckout(review.checkoutId).catch(() => { });
        setLiveQuoteReview(null);
        setCheckoutError(
          tx(
            `Không áp dụng được voucher: ${err instanceof Error ? err.message : "vui lòng chọn lại"}`,
            `Could not apply voucher: ${err instanceof Error ? err.message : "please choose another"}`,
          ),
        );
        return;
      }

      if (useLoyaltyPoints && estimatedPointsUsed > 0) {
        try {
          review = await applyCheckoutPoints(
            review.checkoutId,
            review.reviewVersion,
            estimatedPointsUsed,
          );
        } catch (err) {
          await cancelCheckout(review.checkoutId).catch(() => { });
          setLiveQuoteReview(null);
          setCheckoutError(
            tx(
              `Không áp dụng được điểm tích lũy: ${err instanceof Error ? err.message : "vui lòng kiểm tra lại số dư điểm"}`,
              `Could not apply loyalty points: ${err instanceof Error ? err.message : "please check your points balance"}`,
            ),
          );
          return;
        }
      }

      // If user pressed Back / left checkout before final confirmation, cancel the draft instead of confirming silently
      if (!isMountedRef.current) {
        void cancelCheckout(review.checkoutId).catch(() => { });
        return;
      }

      let confirmed: CheckoutReview;
      try {
        confirmed = await confirmCheckout(review.checkoutId, {
          expectedReviewVersion: review.reviewVersion,
          expectedTotalAmountVnd: review.totalAmountVnd,
          expectedAcceptedShopOrderIds: review.acceptedShops.map(
            (s) => s.shopOrderId,
          ),
        });
      } catch (err) {
        if (
          err instanceof GatewayError &&
          err.code === "CHECKOUT_CHANGED" &&
          err.details &&
          typeof err.details === "object" &&
          "checkout" in err.details
        ) {
          const refreshed = (err.details as { checkout: CheckoutReview })
            .checkout;
          if (!refreshed.acceptedShops.length) {
            setCheckoutError(
              tx(
                "Giỏ hàng vừa có thay đổi trạng thái tồn kho.",
                "Item stock in your cart just changed.",
              ),
            );
            return;
          }
          confirmed = await confirmCheckout(refreshed.checkoutId, {
            expectedReviewVersion: refreshed.reviewVersion,
            expectedTotalAmountVnd: refreshed.totalAmountVnd,
            expectedAcceptedShopOrderIds: refreshed.acceptedShops.map(
              (s) => s.shopOrderId,
            ),
          });
        } else if (err instanceof GatewayError && err.status === 409) {
          // Shipping quote expired: refresh quotes atomically and re-apply vouchers
          let refreshedQuotes = await refreshCheckoutShippingQuotes(
            review.checkoutId,
            review.reviewVersion,
          );
          refreshedQuotes = await applySelectedVouchers(refreshedQuotes);
          if (useLoyaltyPoints && estimatedPointsUsed > 0) {
            refreshedQuotes = await applyCheckoutPoints(
              refreshedQuotes.checkoutId,
              refreshedQuotes.reviewVersion,
              estimatedPointsUsed,
            );
          }
          setLiveQuoteReview(refreshedQuotes);
          confirmed = await confirmCheckout(refreshedQuotes.checkoutId, {
            expectedReviewVersion: refreshedQuotes.reviewVersion,
            expectedTotalAmountVnd: refreshedQuotes.totalAmountVnd,
            expectedAcceptedShopOrderIds: refreshedQuotes.acceptedShops.map(
              (s) => s.shopOrderId,
            ),
          });
        } else {
          throw err;
        }
      }
      if (isMountedRef.current) {
        setLiveQuoteReview(null);
      }

      const paymentId = confirmed.paymentId ?? confirmed.payment?.paymentId ?? "";
      const recipientFullAddress = formatFullAddress(selectedAddress);
      const snapshotItems = confirmed.acceptedShops.flatMap((shop) =>
        shop.items.map((item) => ({
          skuId: item.skuId,
          productName: item.productName,
          variantName: item.variantName,
          quantity: item.quantity,
          unitPriceVnd: item.unitPriceVnd,
          imageUrl:
            resolvedItems.find((r) => r.skuId === item.skuId)?.imageUrl ||
            item.imageUrl,
        })),
      );
      const snapshotShipping = confirmed.acceptedShops.reduce(
        (sum, shop) => sum + shop.shippingFeeVnd,
        0,
      );

      savePendingOrderSnapshot({
        orderCode: `#${confirmed.checkoutId.slice(0, 8).toUpperCase()}`,
        paymentId,
        checkoutId: confirmed.checkoutId,
        selectedOptionId: selectedMethodInfo.id,
        methodLabel: selectedMethodInfo.label,
        amountVnd: confirmed.totalAmountVnd,
        shippingFeeVnd: snapshotShipping,
        discountVnd: confirmed.discountAmountVnd ?? 0,
        recipientName: selectedAddress.receiverName,
        recipientPhone: selectedAddress.phone,
        recipientAddress: recipientFullAddress,
        deliveryNote,
        items: snapshotItems,
        createdAt: confirmed.createdAt || new Date().toISOString(),
      });

      if (selectedOptionId === "COD") {
        await clearCart({ localOnly: true });
        if (!isMountedRef.current) return;
        router.replace(
          `/checkout/result?checkoutId=${encodeURIComponent(confirmed.checkoutId)}&paymentId=${encodeURIComponent(paymentId)}&provider=COD&status=COD_PENDING`,
        );
        return;
      }

      if (
        confirmed.totalAmountVnd === 0 ||
        (confirmed.orderStatus === "CONFIRMED" && !confirmed.payment?.action)
      ) {
        await clearCart({ localOnly: true });
        if (!isMountedRef.current) return;
        router.replace(
          `/checkout/result?checkoutId=${encodeURIComponent(confirmed.checkoutId)}&paymentId=${encodeURIComponent(paymentId)}&provider=NO_CHARGE&status=SUCCEEDED`,
        );
        return;
      }

      if (!isMountedRef.current) return;

      if (selectedOptionId === "BANK_TRANSFER") {
        router.push(
          `/checkout/payment/bank-transfer?paymentId=${encodeURIComponent(paymentId)}&checkoutId=${encodeURIComponent(confirmed.checkoutId)}`,
        );
        return;
      }

      if (selectedOptionId === "MOMO") {
        router.push(
          `/checkout/payment/momo?paymentId=${encodeURIComponent(paymentId)}&checkoutId=${encodeURIComponent(confirmed.checkoutId)}`,
        );
        return;
      }

      router.push(
        `/checkout/payment/vnpay?paymentId=${encodeURIComponent(paymentId)}&checkoutId=${encodeURIComponent(confirmed.checkoutId)}`,
      );
    } catch (err) {
      if (isMountedRef.current) {
        setCheckoutError(
          err instanceof Error
            ? err.message
            : tx(
              "Không thể tạo đơn hàng lúc này. Vui lòng thử lại.",
              "Unable to create order right now. Please try again.",
            ),
        );
      }
    } finally {
      if (isMountedRef.current) {
        setIsSubmitting(false);
      }
    }
  };

  const renderPaymentIcon = (id: CheckoutPaymentOptionId) => {
    if (id === "COD") {
      return (
        <svg
          fill="none"
          height="20"
          stroke="#0f766e"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.7"
          viewBox="0 0 24 24"
          width="20"
        >
          <rect height="12" rx="2" width="20" x="2" y="6" />
          <circle cx="12" cy="12" r="2" />
          <path d="M6 12h.01M18 12h.01" />
        </svg>
      );
    }
    if (id === "BANK_TRANSFER") {
      return (
        <svg
          fill="none"
          height="20"
          stroke="#0284c7"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.7"
          viewBox="0 0 24 24"
          width="20"
        >
          <rect height="5" width="5" x="3" y="3" />
          <rect height="5" width="5" x="16" y="3" />
          <rect height="5" width="5" x="3" y="16" />
          <path d="M21 16h-3v5h3v-5zM12 7v3m0 4v3m4-5h3" />
        </svg>
      );
    }
    if (id === "MOMO") {
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            width: 28,
            height: 28,
            borderRadius: 6,
            background: "#a50064",
            color: "#fff",
            fontWeight: 800,
            fontSize: 10,
            letterSpacing: -0.3,
          }}
        >
          MoMo
        </span>
      );
    }
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          padding: "0 8px",
          height: 26,
          borderRadius: 6,
          background: "#005baa",
          color: "#fff",
          fontWeight: 800,
          fontSize: 9.5,
        }}
      >
        VNPAY
      </span>
    );
  };

  return (
    <div className="checkout-page-root">
      {/* 1. Minimal Checkout Header */}
      <header className="checkout-header">
        <div className="checkout-header-inner">
          <Link
            className="checkout-brand-area"
            href="/"
            title={tx("Về trang chủ", "Back to Home")}
          >
            <svg
              fill="none"
              height="20"
              stroke="#0f766e"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2.2"
              viewBox="0 0 24 24"
              width="20"
            >
              <path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
              <polyline points="9 22 9 12 15 12 15 22" />
            </svg>
            <span className="checkout-brand-logo">{tx("Trang chủ", "Home")}</span>
          </Link>

          <nav
            aria-label={tx("Tiến trình thanh toán", "Checkout progress")}
            className="checkout-steps-bar"
          >
            <Link className="checkout-step-item is-done" href="/cart">
              <span className="checkout-step-num">1</span>
              <span>{tx("Giỏ hàng", "Cart")}</span>
            </Link>
            <span className="checkout-step-chevron">›</span>
            <div className="checkout-step-item is-active">
              <span className="checkout-step-num">2</span>
              <span>{tx("Thanh toán", "Checkout")}</span>
            </div>
            <span className="checkout-step-chevron">›</span>
            <div className="checkout-step-item">
              <span className="checkout-step-num">3</span>
              <span>{tx("Hoàn tất", "Done")}</span>
            </div>
          </nav>
        </div>
      </header>

      {/* 2. Login prompt when signed out */}
      {!isLoggedIn && (
        <div className="checkout-banner-container">
          <div className="checkout-guest-banner">
            <div className="checkout-guest-banner-left">
              <span>
                {tx(
                  "Vui lòng đăng nhập để đặt hàng và theo dõi đơn mua.",
                  "Please sign in to place orders and track purchases.",
                )}
              </span>
            </div>
            <Link
              className="checkout-guest-banner-btn"
              href="/login?redirect=/checkout"
            >
              {tx("Đăng nhập", "Sign in")}
            </Link>
          </div>
        </div>
      )}

      {/* 3. Main 2-Column Content Grid */}
      <main className="checkout-main-grid">
        <div className="checkout-col-main">
          {/* Section 1: Delivery Address */}
          <section aria-labelledby="addr-title" className="checkout-card">
            <div className="checkout-card-header">
              <h2 className="checkout-card-title" id="addr-title">
                {tx("Địa chỉ nhận hàng", "Shipping address")}
              </h2>
              <button
                className="checkout-card-action-btn"
                onClick={handleOpenEditAddress}
                type="button"
              >
                <span>
                  {selectedAddress
                    ? tx("Thêm địa chỉ", "Add address")
                    : tx("Thêm địa chỉ", "Add address")}
                </span>
              </button>
            </div>

            {effectiveSavedAddresses.length > 1 && (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 8,
                  marginBottom: 12,
                }}
              >
                {effectiveSavedAddresses.map((addr) => {
                  const active = addr.id === selectedAddress?.id;
                  return (
                    <button
                      key={addr.id}
                      onClick={() => setSelectedAddressId(addr.id)}
                      style={{
                        padding: "6px 10px",
                        borderRadius: 6,
                        border: active
                          ? "1.5px solid #0d6e63"
                          : "1px solid #e2e8f0",
                        background: active ? "#f0fdfa" : "#ffffff",
                        color: "#0f172a",
                        fontSize: 12.5,
                        cursor: "pointer",
                      }}
                      type="button"
                    >
                      <strong>{addr.receiverName}</strong> · {addr.province}
                    </button>
                  );
                })}
              </div>
            )}

            {selectedAddress ? (
              <>
                <div className="checkout-recipient-info">
                  <span className="checkout-recipient-name">
                    {selectedAddress.receiverName}
                  </span>
                  <span className="checkout-recipient-divider">|</span>
                  <span className="checkout-recipient-phone">
                    {selectedAddress.phone}
                  </span>
                </div>
                <div className="checkout-address-line">
                  {formatFullAddress(selectedAddress)}
                </div>
              </>
            ) : (
              <div className="checkout-address-line" style={{ color: "#64748b" }}>
                {tx(
                  'Chưa có địa chỉ nhận hàng. Nhấn "Thêm địa chỉ" để nhập địa chỉ giao hàng.',
                  'No shipping address yet. Click "Add address" to enter a delivery address.',
                )}
              </div>
            )}

            <div className="checkout-delivery-note-box">
              <label className="checkout-note-label" htmlFor="deliveryNote">
                {tx("Ghi chú giao hàng", "Delivery note")}
              </label>
              <div className="checkout-note-input-wrap">
                <input
                  className="checkout-note-input"
                  id="deliveryNote"
                  onChange={(e) => setDeliveryNote(e.target.value)}
                  placeholder={tx(
                    "Ghi chú cho người giao hàng (tùy chọn)",
                    "Note for delivery driver (optional)",
                  )}
                  type="text"
                  value={deliveryNote}
                />
              </div>
            </div>
          </section>

          {/* Section 2: Packages grouped by Shop matching Order Service */}
          <section
            aria-labelledby="packages-title"
            className="checkout-packages-section"
          >
            <div className="checkout-packages-header">
              <h2 className="checkout-card-title" id="packages-title">
                {tx(
                  `Sản phẩm (${shopGroups.length} kiện hàng)`,
                  `Items (${shopGroups.length} parcels)`,
                )}
              </h2>
            </div>

            {isLoadingItems ? (
              <div
                className="checkout-card"
                style={{ color: "#64748b", fontSize: 14 }}
              >
                {tx("Đang tải sản phẩm...", "Loading items...")}
              </div>
            ) : shopGroups.length === 0 ? (
              <div
                className="checkout-card"
                style={{ textAlign: "center", padding: "32px 16px" }}
              >
                <p style={{ margin: "0 0 12px", color: "#64748b", fontSize: 14 }}>
                  {tx(
                    "Chưa có sản phẩm trong giỏ hàng.",
                    "No items in your cart yet.",
                  )}
                </p>
                <Link className="checkout-guest-banner-btn" href="/">
                  {tx("Tiếp tục mua sắm", "Continue shopping")}
                </Link>
              </div>
            ) : (
              shopGroups.map((group, idx) => {
                const groupTotal = group.itemsSum + group.shippingFeeVnd;
                return (
                  <div className="checkout-package-card" key={group.shopId}>
                    <div className="checkout-package-shop-bar">
                      <span className="checkout-shop-title">{group.shopName}</span>
                      <span className="checkout-package-index-badge">
                        {tx(
                          `Kiện ${idx + 1}/${shopGroups.length}`,
                          `Parcel ${idx + 1}/${shopGroups.length}`,
                        )}
                      </span>
                    </div>

                    <div className="checkout-package-items-list">
                      {group.items.map((item) => {
                        const unitPrice = item.unitPriceVnd ?? 0;
                        const lineTotal = unitPrice * item.quantity;
                        return (
                          <div
                            className="checkout-package-item-row"
                            key={item.skuId}
                          >
                            <div className="checkout-item-main-info">
                              {/* eslint-disable-next-line @next/next/no-img-element */}
                              <img
                                alt={item.productName || tx("Sản phẩm", "Product")}
                                className="checkout-item-thumbnail"
                                src={
                                  item.imageUrl ||
                                  "/images/banner-craft-ceramics.jpg"
                                }
                              />
                              <div className="checkout-item-text-group">
                                <span className="checkout-item-name">
                                  {item.productName || item.skuId}
                                </span>
                                {item.variantName && (
                                  <span className="checkout-item-variant">
                                    {tx("Phân loại:", "Variant:")} {item.variantName}
                                  </span>
                                )}
                                <span className="checkout-item-quantity">
                                  {tx("Số lượng:", "Quantity:")} {item.quantity}
                                </span>
                              </div>
                            </div>

                            <div className="checkout-item-price-col">
                              <span className="checkout-item-total-price">
                                {formatVnd(lineTotal)}
                              </span>
                              <span className="checkout-item-unit-calc">
                                {formatVnd(unitPrice)} × {item.quantity}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {(shopVoucherOptions[group.shopId] ?? []).length > 0 && (
                      <div className="checkout-pkg-controls">
                        <div className="checkout-pkg-control-row">
                          {shopDiscountByShop[group.shopId] > 0 && (
                            <span style={{ color: "#e5482d", fontSize: 13, fontWeight: 700 }}>
                              -{formatVnd(shopDiscountByShop[group.shopId] ?? 0)}
                            </span>
                          )}
                        </div>

                        <div className="checkout-voucher-chip-list">
                          {(shopVoucherOptions[group.shopId] ?? []).map((v) => {
                            const isSelected = selectedShopCodes[group.shopId] === v.code;
                            const eligible = group.itemsSum >= v.minSpendVnd;
                            const missingVnd = Math.max(0, v.minSpendVnd - group.itemsSum);
                            const savingVnd = estimateVoucherDiscount(v, group.itemsSum);

                            return (
                              <button
                                className={`checkout-vchip ${isSelected ? "is-selected" : ""} ${!eligible ? "is-disabled" : ""}`}
                                disabled={!eligible && !isSelected}
                                key={v.id}
                                onClick={() => {
                                  setSelectedShopCodes((prev) => ({
                                    ...prev,
                                    [group.shopId]: isSelected ? "" : v.code,
                                  }));
                                }}
                                title={formatVoucherSubtitle(v, locale)}
                                type="button"
                              >
                                <span className="checkout-vchip-tag">
                                  {v.code}
                                </span>
                                <span className="checkout-vchip-main">
                                  <strong>{formatVoucherHeadline(v, locale)}</strong>
                                  <small>
                                    {!eligible
                                      ? tx(`Thêm ${formatVnd(missingVnd)} để sử dụng voucher`, `Add ${formatVnd(missingVnd)} to use this voucher`)
                                      : savingVnd > 0
                                        ? tx(`Giảm ${formatVnd(savingVnd)} tiền hàng`, `Save ${formatVnd(savingVnd)} on items`)
                                        : formatVoucherSubtitle(v, locale)}
                                  </small>
                                </span>
                                {isSelected && <span className="checkout-vchip-check">✓</span>}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="checkout-package-shipping-bar">
                      <span className="checkout-shipping-fee-text">
                        {tx("Tiền hàng:", "Subtotal:")} {formatVnd(group.itemsSum)} ·{" "}
                        {getProviderDisplayName(group.shippingProvider, locale)}:{" "}
                        <strong>{formatVnd(group.shippingFeeVnd)}</strong>
                      </span>
                      <span className="checkout-shipping-package-sum">
                        {tx("Thành tiền:", "Total:")}{" "}
                        <strong>
                          {formatVnd(
                            Math.max(
                              0,
                              groupTotal - (shopDiscountByShop[group.shopId] ?? 0),
                            ),
                          )}
                        </strong>
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </section>

          {/* Section 2.5: Platform Vouchers & Promo Code (Compact trigger + Popup) */}
          <section
            aria-labelledby="voucher-sec-title"
            className="checkout-card"
            id="checkout-vouchers-section"
          >
            <div className="checkout-voucher-trigger-row">
              <div>
                <h2 className="checkout-card-title" id="voucher-sec-title">
                  {tx("Voucher & Mã giảm giá", "Vouchers & Promo Codes")}
                </h2>
                <div className="checkout-voucher-selected-summary" style={{ marginTop: 6 }}>
                  {estimatedPlatformDiscount > 0 || estimatedPlatformShippingDiscount > 0 ? (
                    <>
                      {estimatedPlatformDiscount > 0 && (
                        <span
                          className="checkout-voucher-applied-pill"
                          style={{
                            color: "#e5482d",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {tx("Giảm tiền hàng", "Item discount")}: -{formatVnd(estimatedPlatformDiscount)}
                        </span>
                      )}
                      {estimatedPlatformShippingDiscount > 0 && (
                        <span
                          className="checkout-voucher-applied-pill"
                          style={{
                            color: "#e5482d",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {tx("Giảm phí ship", "Shipping discount")}: -{formatVnd(estimatedPlatformShippingDiscount)}
                        </span>
                      )}
                    </>
                  ) : (
                    <span>
                      {tx(
                        "Chưa chọn mã giảm giá nào",
                        "No voucher selected",
                      )}
                    </span>
                  )}
                </div>
              </div>
              <button
                className="checkout-voucher-open-btn"
                onClick={() => setIsVoucherModalOpen(true)}
                type="button"
              >
                {selectedPlatformCode || selectedPlatformShipCode
                  ? tx("Đổi Voucher", "Change voucher")
                  : tx("Chọn Voucher", "Select voucher")}
              </button>
            </div>
          </section>

          {isVoucherModalOpen && (
            <div
              className="checkout-voucher-modal-backdrop"
              onClick={() => setIsVoucherModalOpen(false)}
              onKeyDown={(e) => {
                if (e.key === "Escape") setIsVoucherModalOpen(false);
              }}
              role="presentation"
            >
              <div
                aria-labelledby="voucher-modal-title"
                aria-modal="true"
                className="checkout-voucher-modal"
                onClick={(e) => e.stopPropagation()}
                role="dialog"
              >
                <div className="checkout-voucher-modal-header">
                  <h2 className="checkout-voucher-modal-title" id="voucher-modal-title">
                    {tx("Chọn Voucher", "Select Voucher")}
                  </h2>
                  <div className="checkout-voucher-modal-actions">
                    <button
                      className="checkout-card-action-btn"
                      onClick={handleAutoBestVouchers}
                      type="button"
                    >
                      {tx("Chọn mã tốt nhất", "Auto-apply best")}
                    </button>
                    <button
                      aria-label={tx("Đóng hộp thoại chọn voucher", "Close voucher dialog")}
                      className="checkout-voucher-modal-close"
                      onClick={() => setIsVoucherModalOpen(false)}
                      type="button"
                    >
                      <svg
                        aria-hidden="true"
                        fill="none"
                        height="18"
                        stroke="currentColor"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.5"
                        viewBox="0 0 24 24"
                        width="18"
                      >
                        <line x1="18" x2="6" y1="6" y2="18" />
                        <line x1="6" x2="18" y1="6" y2="18" />
                      </svg>
                    </button>
                  </div>
                </div>

                <div className="checkout-voucher-modal-body">
                  <div className="checkout-voucher-groups">
                    {platformMerchOptions.length > 0 && (
                      <div>
                        <div className="checkout-vgroup-label">
                          {tx("Mã giảm giá Toàn Sàn", "Platform Discount Vouchers")}
                        </div>
                        <div className="checkout-voucher-chip-list">
                          {platformMerchOptions.map((v) => {
                            const isSelected = selectedPlatformCode === v.code;
                            const eligible = platformSpendAfterShopDiscount >= v.minSpendVnd;
                            const missing = Math.max(0, v.minSpendVnd - platformSpendAfterShopDiscount);
                            const saving = estimateVoucherDiscount(v, platformSpendAfterShopDiscount);
                            return (
                              <button
                                className={`checkout-vchip ${isSelected ? "is-selected" : ""} ${!eligible ? "is-disabled" : ""}`}
                                disabled={!eligible && !isSelected}
                                key={v.id}
                                onClick={() =>
                                  setSelectedPlatformCode(isSelected ? "" : v.code)
                                }
                                title={formatVoucherSubtitle(v, locale)}
                                type="button"
                              >
                                <span className="checkout-vchip-tag">{v.code}</span>
                                <span className="checkout-vchip-main">
                                  <strong>{formatVoucherHeadline(v, locale)}</strong>
                                  <small>
                                    {!eligible
                                      ? tx(`Cần thêm ${formatVnd(missing)}`, `Add ${formatVnd(missing)}`)
                                      : tx(`Giảm ${formatVnd(saving)} · ${formatVoucherSubtitle(v, locale)}`, `Save ${formatVnd(saving)}`)}
                                  </small>
                                </span>
                                {isSelected && <span className="checkout-vchip-check">✓</span>}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {platformShipOptions.length > 0 && (
                      <div>
                        <div className="checkout-vgroup-label">
                          {tx("Mã Miễn / Trợ phí vận chuyển Sàn", "Platform Freeship Vouchers")}
                        </div>
                        <div className="checkout-voucher-chip-list">
                          {platformShipOptions.map((v) => {
                            const isSelected = selectedPlatformShipCode === v.code;
                            const eligible = platformSpendAfterShopDiscount >= v.minSpendVnd;
                            const missing = Math.max(0, v.minSpendVnd - platformSpendAfterShopDiscount);
                            const saving = estimateShippingBenefitDiscount(
                              v,
                              platformResidualShipping,
                              platformSpendAfterShopDiscount,
                            );
                            return (
                              <button
                                className={`checkout-vchip ${isSelected ? "is-selected" : ""} ${!eligible ? "is-disabled" : ""}`}
                                disabled={!eligible && !isSelected}
                                key={v.id}
                                onClick={() =>
                                  setSelectedPlatformShipCode(isSelected ? "" : v.code)
                                }
                                title={formatVoucherSubtitle(v, locale)}
                                type="button"
                              >
                                <span className="checkout-vchip-tag is-ship">{v.code}</span>
                                <span className="checkout-vchip-main">
                                  <strong>{formatVoucherHeadline(v, locale)}</strong>
                                  <small>
                                    {!eligible
                                      ? tx(`Cần thêm ${formatVnd(missing)}`, `Add ${formatVnd(missing)}`)
                                      : saving > 0
                                        ? tx(`Giảm ship ${formatVnd(saving)}`, `Ship -${formatVnd(saving)}`)
                                        : formatVoucherSubtitle(v, locale)}
                                  </small>
                                </span>
                                {isSelected && <span className="checkout-vchip-check">✓</span>}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {platformMerchOptions.length === 0 && platformShipOptions.length === 0 && (
                      <p style={{ margin: 0, fontSize: 13.5, color: "#71717a" }}>
                        {tx(
                          "Hiện chưa có mã giảm giá khả dụng.",
                          "No available vouchers right now.",
                        )}
                      </p>
                    )}
                  </div>
                </div>

                <div className="checkout-voucher-modal-footer">
                  <button
                    className="checkout-voucher-modal-done"
                    onClick={() => setIsVoucherModalOpen(false)}
                    type="button"
                  >
                    {tx("Xong", "Done")}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Section 3: Payment Methods */}
          <section aria-labelledby="pay-title" className="checkout-card">
            <div className="checkout-card-header">
              <h2 className="checkout-card-title" id="pay-title">
                {tx("Phương thức thanh toán", "Payment method")}
              </h2>
            </div>

            <div className="checkout-payment-methods-list">
              {localizedPaymentOptions.map((method) => {
                const isSelected = selectedOptionId === method.id;
                return (
                  <div
                    aria-checked={isSelected}
                    className={`checkout-payment-option ${isSelected ? "is-selected" : ""
                      }`}
                    key={method.id}
                    onClick={() => setSelectedOptionId(method.id)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setSelectedOptionId(method.id);
                      }
                    }}
                    role="radio"
                    tabIndex={0}
                  >
                    <div className="checkout-radio-circle">
                      {isSelected && <div className="checkout-radio-dot" />}
                    </div>
                    <div className="checkout-payment-content">
                      <div className="checkout-payment-title-row">
                        <span className="checkout-payment-name">
                          {method.label}
                        </span>
                      </div>
                      {method.note ? (
                        <div className="checkout-payment-desc">{method.note}</div>
                      ) : null}
                    </div>
                    <div className="checkout-payment-icon">
                      {renderPaymentIcon(method.id)}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT COLUMN: Sticky Order Summary */}
        <div className="checkout-col-sticky">
          <section
            aria-labelledby="summary-title"
            className="checkout-summary-card"
          >
            <h2 className="checkout-summary-title" id="summary-title">
              {tx("Tóm tắt đơn hàng", "Order summary")}
            </h2>

            <div className="checkout-summary-rows">
              <div className="checkout-summary-row is-highlight">
                <span>
                  {tx(
                    `Tiền hàng (${totalItemCount} sản phẩm)`,
                    `Subtotal (${totalItemCount} items)`,
                  )}
                </span>
                <span className="checkout-summary-row-val">
                  {formatVnd(totalItemPrice)}
                </span>
              </div>

              <div className="checkout-summary-row">
                <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  {tx(
                    `Phí vận chuyển (${shopGroups.length} shop)`,
                    `Shipping fee (${shopGroups.length} shops)`,
                  )}

                </span>
                <span className="checkout-summary-row-val">
                  {formatVnd(totalShippingFee)}
                </span>
              </div>

              {shopGroups.length > 1 &&
                shopGroups.map((group) => (
                  <div
                    className="checkout-summary-row"
                    key={group.shopId}
                    style={{ fontSize: 12, color: "#64748b", paddingLeft: 10 }}
                  >
                    <span>{group.shopName}</span>
                    <span>{formatVnd(group.shippingFeeVnd)}</span>
                  </div>
                ))}

              {estimatedShopDiscount > 0 && (
                <div className="checkout-summary-row">
                  <span>{tx("Giảm giá từ Shop", "Shop discount")}</span>
                  <span className="checkout-summary-row-val" style={{ color: "#e5482d" }}>
                    -{formatVnd(estimatedShopDiscount)}
                  </span>
                </div>
              )}
              {estimatedPlatformDiscount > 0 && (
                <div className="checkout-summary-row">
                  <span>{tx("Giảm giá Toàn Sàn", "Platform discount")}</span>
                  <span className="checkout-summary-row-val" style={{ color: "#e5482d" }}>
                    -{formatVnd(estimatedPlatformDiscount)}
                  </span>
                </div>
              )}
              {totalShippingDiscount > 0 && (
                <div className="checkout-summary-row">
                  <span>{tx("Trợ giá vận chuyển", "Shipping subsidy")}</span>
                  <span className="checkout-summary-row-val" style={{ color: "#0f766e", fontWeight: 700 }}>
                    -{formatVnd(totalShippingDiscount)}
                  </span>
                </div>
              )}

              {loyaltyWallet && (
                <div
                  style={{
                    paddingTop: 8,
                    paddingBottom: 6,
                    borderTop: "1px solid #e4e4e7",
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  <div
                    className="checkout-summary-row"
                    style={{ alignItems: "center", margin: 0 }}
                  >
                    <label
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 8,
                        fontSize: 13,
                        color: "#18181b",
                        cursor: canUseLoyalty ? "pointer" : "default",
                      }}
                    >
                      <input
                        checked={useLoyaltyPoints && canUseLoyalty}
                        disabled={!canUseLoyalty}
                        onChange={(e) => {
                          setUseLoyaltyPoints(e.target.checked);
                          if (e.target.checked && customPointsInput === null) {
                            setCustomPointsInput(maxUsablePoints);
                          }
                        }}
                        type="checkbox"
                      />
                      <span>
                        {loyaltyWallet.balancePoints < 0
                          ? tx(
                            `Điểm âm (${loyaltyWallet.balancePoints} điểm)`,
                            `Negative points (${loyaltyWallet.balancePoints})`,
                          )
                          : canUseLoyalty
                            ? tx(
                              `Dùng điểm tích lũy (có ${availableLoyaltyPoints} · tối đa ${maxUsablePoints})`,
                              `Use loyalty points (${availableLoyaltyPoints} available · max ${maxUsablePoints})`,
                            )
                            : tx(
                              `Cần tối thiểu ${minRedeemPoints} điểm (tối đa ${maxRedeemPercent}% đơn)`,
                              `Min ${minRedeemPoints} pts required (up to ${maxRedeemPercent}% of order)`,
                            )}
                      </span>
                    </label>
                    <span
                      className="checkout-summary-row-val"
                      style={{
                        color: estimatedPointsDiscount > 0 ? "#e5482d" : "#71717a",
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {estimatedPointsDiscount > 0
                        ? `-${formatVnd(estimatedPointsDiscount)}`
                        : `0₫`}
                    </span>
                  </div>

                  {useLoyaltyPoints && canUseLoyalty && (
                    <div
                      style={{
                        padding: 10,
                        background: "#f6f6f7",
                        borderRadius: 4,
                        display: "flex",
                        flexDirection: "column",
                        gap: 8,
                      }}
                    >
                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                          flexWrap: "wrap",
                        }}
                      >
                        <label
                          htmlFor="checkout-custom-points-input"
                          style={{ fontSize: 12.5, color: "#71717a" }}
                        >
                          {tx("Số điểm muốn dùng", "Points to use")}
                        </label>
                        <input
                          aria-label={tx("Nhập số điểm muốn dùng", "Enter points to use")}
                          id="checkout-custom-points-input"
                          max={maxUsablePoints}
                          min={minRedeemPoints}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            if (Number.isNaN(val)) return;
                            setCustomPointsInput(val);
                          }}
                          onBlur={() => {
                            setCustomPointsInput(effectiveSelectedPoints);
                          }}
                          style={{
                            width: 88,
                            minHeight: 36,
                            padding: "0 8px",
                            border: "1px solid #e4e4e7",
                            borderRadius: 4,
                            background: "#ffffff",
                            color: "#18181b",
                            fontSize: 13,
                            fontVariantNumeric: "tabular-nums",
                          }}
                          type="number"
                          value={effectiveSelectedPoints}
                        />
                        <button
                          onClick={() => setCustomPointsInput(minRedeemPoints)}
                          style={{
                            minHeight: 32,
                            padding: "0 8px",
                            borderRadius: 4,
                            border: "1px solid #e4e4e7",
                            background: "#ffffff",
                            color: "#18181b",
                            fontSize: 12,
                            cursor: "pointer",
                          }}
                          type="button"
                        >
                          {tx(`Tối thiểu (${minRedeemPoints})`, `Min (${minRedeemPoints})`)}
                        </button>
                        <button
                          onClick={() => setCustomPointsInput(maxUsablePoints)}
                          style={{
                            minHeight: 32,
                            padding: "0 8px",
                            borderRadius: 4,
                            border: "1px solid #18181b",
                            background: "#ffffff",
                            color: "#18181b",
                            fontSize: 12,
                            fontWeight: 600,
                            cursor: "pointer",
                          }}
                          type="button"
                        >
                          {tx(`Tối đa (${maxUsablePoints})`, `Max (${maxUsablePoints})`)}
                        </button>
                      </div>
                      {maxUsablePoints > minRedeemPoints && (
                        <input
                          aria-label={tx("Chọn số điểm bằng thanh trượt", "Select points slider")}
                          max={maxUsablePoints}
                          min={minRedeemPoints}
                          onChange={(e) => setCustomPointsInput(Number(e.target.value))}
                          step={1}
                          style={{ width: "100%", accentColor: "#e5482d" }}
                          type="range"
                          value={effectiveSelectedPoints}
                        />
                      )}
                      <div
                        style={{
                          fontSize: 12,
                          color: "#71717a",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        {tx(
                          `Quy đổi: ${effectiveSelectedPoints} điểm = ${formatVnd(estimatedPointsDiscount)} (tối đa ${maxRedeemPercent}% đơn hàng)`,
                          `Conversion: ${effectiveSelectedPoints} pts = ${formatVnd(estimatedPointsDiscount)} (up to ${maxRedeemPercent}% of order)`,
                        )}
                      </div>
                    </div>
                  )}

                  {estimatedEarnedPoints > 0 && (
                    <div
                      className="checkout-summary-row"
                      style={{ margin: 0, fontSize: 12.5, color: "#71717a" }}
                    >
                      <span>
                        {tx("Dự kiến tích sau khi hoàn tất", "Estimated points earned")}
                        {tierMultiplier > 1 ? ` (×${tierMultiplier})` : ""}
                      </span>
                      <span
                        style={{
                          fontWeight: 600,
                          color: "#18181b",
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        +{estimatedEarnedPoints} {tx("điểm", "pts")}
                      </span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="checkout-summary-divider" />

            <div className="checkout-total-block">
              <div className="checkout-total-left">
                <span className="checkout-total-label">
                  {tx("Tổng thanh toán", "Total payment")}
                </span>
              </div>
              <div className="checkout-total-right">
                <span className="checkout-total-price">
                  {formatVnd(finalTotal)}
                </span>
                {totalSavingsVnd > 0 && (
                  <span style={{ display: "block", fontSize: 12, color: "#0f766e", fontWeight: 600, marginTop: 2 }}>
                    {tx("Tiết kiệm", "Saved")} {formatVnd(totalSavingsVnd)}
                  </span>
                )}
              </div>
            </div>

            {checkoutError && (
              <p
                style={{
                  color: "#e5482d",
                  fontSize: 13,
                  margin: "0 0 12px 0",
                }}
              >
                {checkoutError}
              </p>
            )}

            <button
              className="checkout-order-btn"
              disabled={
                isSubmitting || isLoadingItems || shopGroups.length === 0
              }
              onClick={() => void handlePlaceOrder()}
              type="button"
            >
              <span>
                {isSubmitting
                  ? tx("Đang tạo đơn...", "Creating order...")
                  : tx("Đặt hàng", "Place order")}
              </span>
            </button>
          </section>
        </div>
      </main>

      {/* Address Create Modal */}
      {isEditAddressOpen && (
        <div className="checkout-modal-backdrop" role="dialog">
          <div className="checkout-modal-card">
            <h3 className="checkout-modal-title">
              {tx("Thêm địa chỉ nhận hàng mới", "Add new shipping address")}
            </h3>
            <form
              className="checkout-modal-form"
              noValidate
              onSubmit={(e) => void handleSaveAddress(e)}
            >
              <div className="checkout-form-field">
                <label className="checkout-form-label" htmlFor="f-name">
                  {tx("Họ tên *", "Full name *")}
                </label>
                <input
                  className="checkout-form-input"
                  id="f-name"
                  onChange={(e) => {
                    setTempName(e.target.value);
                    if (addressFormError) setAddressFormError(null);
                  }}
                  placeholder={tx("Nhập họ tên người nhận", "Enter recipient full name")}
                  type="text"
                  value={tempName}
                />
              </div>

              <div className="checkout-form-field">
                <label className="checkout-form-label" htmlFor="f-phone">
                  {tx("Số điện thoại *", "Phone number *")}
                </label>
                <input
                  className="checkout-form-input"
                  id="f-phone"
                  maxLength={14}
                  onChange={(e) => {
                    setTempPhone(e.target.value);
                    if (addressFormError) setAddressFormError(null);
                  }}
                  placeholder={tx(
                    "Nhập 10 số (vd: 0912345678)",
                    "Enter 10 digits (e.g. 0912345678)",
                  )}
                  type="tel"
                  value={tempPhone}
                />
              </div>

              <div className="checkout-form-field">
                <label className="checkout-form-label" htmlFor="f-province">
                  {tx("Tỉnh / Thành phố *", "Province / City *")}
                </label>
                <select
                  className="checkout-form-input"
                  id="f-province"
                  onChange={(e) => {
                    setTempProvince(e.target.value);
                    setTempDistrict("");
                    setTempWard("");
                    if (addressFormError) setAddressFormError(null);
                  }}
                  value={tempProvince}
                >
                  <option value="">
                    {tx("-- Chọn Tỉnh / Thành phố --", "-- Select Province / City --")}
                  </option>
                  {tempProvince && !provinceOptions.includes(tempProvince) && (
                    <option value={tempProvince}>{tempProvince}</option>
                  )}
                  {provinceOptions.map((province) => (
                    <option key={province} value={province}>
                      {province}
                    </option>
                  ))}
                </select>
              </div>

              <div className="checkout-form-field">
                <label className="checkout-form-label" htmlFor="f-district">
                  {tx("Quận / Huyện *", "District *")}
                </label>
                <select
                  className="checkout-form-input"
                  disabled={!tempProvince}
                  id="f-district"
                  onChange={(e) => {
                    setTempDistrict(e.target.value);
                    setTempWard("");
                    if (addressFormError) setAddressFormError(null);
                  }}
                  value={tempDistrict}
                >
                  <option value="">
                    {!tempProvince
                      ? tx(
                        "-- Chọn Tỉnh / Thành phố trước --",
                        "-- Select Province / City first --",
                      )
                      : tx("-- Chọn Quận / Huyện --", "-- Select District --")}
                  </option>
                  {tempDistrict &&
                    !districtOptions.some((d) => d.name === tempDistrict) && (
                      <option value={tempDistrict}>{tempDistrict}</option>
                    )}
                  {districtOptions.map((district) => (
                    <option key={district.name} value={district.name}>
                      {district.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="checkout-form-field">
                <label className="checkout-form-label" htmlFor="f-ward">
                  {tx("Phường / Xã *", "Ward *")}
                </label>
                <select
                  className="checkout-form-input"
                  disabled={!tempDistrict}
                  id="f-ward"
                  onChange={(e) => {
                    setTempWard(e.target.value);
                    if (addressFormError) setAddressFormError(null);
                  }}
                  value={tempWard}
                >
                  <option value="">
                    {!tempDistrict
                      ? tx(
                        "-- Chọn Quận / Huyện trước --",
                        "-- Select District first --",
                      )
                      : tx("-- Chọn Phường / Xã --", "-- Select Ward --")}
                  </option>
                  {tempWard && !wardOptions.includes(tempWard) && (
                    <option value={tempWard}>{tempWard}</option>
                  )}
                  {wardOptions.map((ward) => (
                    <option key={ward} value={ward}>
                      {ward}
                    </option>
                  ))}
                </select>
              </div>

              <div className="checkout-form-field">
                <label className="checkout-form-label" htmlFor="f-addr">
                  {tx("Địa chỉ cụ thể *", "Street address *")}
                </label>
                <input
                  className="checkout-form-input"
                  id="f-addr"
                  onChange={(e) => {
                    setTempStreet(e.target.value);
                    if (addressFormError) setAddressFormError(null);
                  }}
                  placeholder={tx(
                    "Số nhà, tên đường, ngõ ngách",
                    "House number, street name, alley",
                  )}
                  type="text"
                  value={tempStreet}
                />
              </div>

              {addressFormError && (
                <p style={{ color: "#e5482d", fontSize: 13, margin: 0 }}>
                  {addressFormError}
                </p>
              )}

              <div className="checkout-modal-actions">
                <button
                  className="checkout-modal-cancel-btn"
                  disabled={isSavingAddress}
                  onClick={() => setIsEditAddressOpen(false)}
                  type="button"
                >
                  {tx("Hủy", "Cancel")}
                </button>
                <button
                  className="checkout-modal-save-btn"
                  disabled={isSavingAddress}
                  type="submit"
                >
                  {isSavingAddress
                    ? tx("Đang lưu...", "Saving...")
                    : tx("Lưu địa chỉ", "Save address")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
