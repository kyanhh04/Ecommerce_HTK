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
import { mockCart, mockCheckout, mockRichCartItems } from "./mock";
import { mockProducts } from "@/features/catalog/mock";
import {
  getShopInfo,
  type Product,
  type ProductSummary,
  type PublicShopInfo,
} from "@/features/catalog/types";
import type { CartItem, RichCartItem } from "./types";

export interface AddToCartFeedback {
  skuId: string;
  productName: string;
  variantName: string;
  quantity: number;
  unitPriceVnd: number;
}

interface CatalogSkuLike {
  skuId: string;
  variantName: string;
  unitPriceVnd: number;
  status?: "ACTIVE" | "INACTIVE";
}

/**
 * Picks the canonical default SKU matching backend listing order
 * (active SKUs first, lowest unitPriceVnd asc, then skuId asc).
 */
export function pickDefaultSku<T extends CatalogSkuLike>(skus: T[]): T | null {
  if (!skus || skus.length === 0) return null;
  const active = skus.filter((s) => s.status !== "INACTIVE");
  const pool = active.length > 0 ? active : skus;
  return (
    [...pool].sort(
      (a, b) => a.unitPriceVnd - b.unitPriceVnd || a.skuId.localeCompare(b.skuId),
    )[0] ?? null
  );
}

async function fetchPublicShopMap(): Promise<Map<string, PublicShopInfo>> {
  const map = new Map<string, PublicShopInfo>();
  try {
    const res = await fetch("/v1/shops/public");
    if (res.ok) {
      const list = (await res.json()) as PublicShopInfo[];
      if (Array.isArray(list)) {
        for (const shop of list) {
          if (shop?.id) map.set(shop.id, shop);
        }
      }
    }
  } catch {
    // Fallback to SHOP_DIRECTORY
  }
  return map;
}

function resolveShopMetadata(
  shopId: string | undefined,
  shopMap: Map<string, PublicShopInfo>,
  existing?: Partial<RichCartItem> | null,
) {
  const effectiveShopId = shopId || existing?.shopId || "shop-caudat-farm";
  const liveShop = shopMap.get(effectiveShopId);
  const dirShop = getShopInfo(effectiveShopId);
  return {
    shopId: effectiveShopId,
    shopName: liveShop?.name || existing?.shopName || dirShop.name,
    shopSlug:
      liveShop?.slug || existing?.shopSlug || dirShop.slug || effectiveShopId,
    shopLogoUrl:
      liveShop?.logoUrl !== undefined
        ? liveShop.logoUrl
        : existing?.shopLogoUrl !== undefined
          ? existing.shopLogoUrl
          : (dirShop.logoUrl ?? null),
    shopBadge: existing?.shopBadge || dirShop.tag,
    shopLocation: existing?.shopLocation || dirShop.location,
  };
}

export const CART_STORAGE_KEY = "app_cart_items";
export const CART_META_STORAGE_KEY = "app_cart_meta";
const CART_GUEST_PENDING_KEY = "app_cart_guest_pending";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function sanitizeCartItems(items: CartItem[]): CartItem[] {
  if (useMockData) return items;
  return items.filter(
    (item) =>
      typeof item?.skuId === "string" &&
      UUID_REGEX.test(item.skuId) &&
      typeof item.quantity === "number" &&
      item.quantity > 0,
  );
}

// Notify all tabs and components
export function dispatchCartChange() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event("cart-changed"));
}

export function subscribeToCart(callback: () => void) {
  if (typeof window === "undefined") return () => { };
  window.addEventListener("cart-changed", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("cart-changed", callback);
    window.removeEventListener("storage", callback);
  };
}

export function getCartSnapshot(): string {
  if (typeof window === "undefined") return "[]";
  const stored = localStorage.getItem(CART_STORAGE_KEY);
  if (!stored) {
    if (useMockData) {
      const initial = JSON.stringify(mockCart);
      localStorage.setItem(CART_STORAGE_KEY, initial);
      return initial;
    }
    return "[]";
  }
  if (!useMockData) {
    try {
      const parsed = JSON.parse(stored) as CartItem[];
      const sanitized = sanitizeCartItems(Array.isArray(parsed) ? parsed : []);
      if (sanitized.length !== (Array.isArray(parsed) ? parsed.length : 0)) {
        const nextRaw = JSON.stringify(sanitized);
        localStorage.setItem(CART_STORAGE_KEY, nextRaw);
        return nextRaw;
      }
    } catch {
      localStorage.setItem(CART_STORAGE_KEY, "[]");
      return "[]";
    }
  }
  return stored;
}

export function getCartServerSnapshot(): string {
  return "[]";
}

export function getCartCountSnapshot(): string {
  if (typeof window === "undefined") return "0";
  try {
    const items = JSON.parse(getCartSnapshot()) as CartItem[];
    const totalCount = items.reduce((sum, item) => sum + (item.quantity || 0), 0);
    return String(totalCount);
  } catch {
    return "0";
  }
}

export function getStoredCart(): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    return sanitizeCartItems(JSON.parse(getCartSnapshot()) as CartItem[]);
  } catch {
    return [];
  }
}

function getStoredMeta(): Record<string, Partial<RichCartItem>> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(CART_META_STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveStoredMeta(meta: Record<string, Partial<RichCartItem>>) {
  if (typeof window === "undefined") return;
  localStorage.setItem(CART_META_STORAGE_KEY, JSON.stringify(meta));
}

// Get user auth token if logged in
export function getAuthToken(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem("app_auth_session");
    if (!raw) return null;
    const session = JSON.parse(raw) as {
      tokens?: { accessToken?: string };
      accessToken?: string;
    };
    return session?.tokens?.accessToken || session?.accessToken || null;
  } catch {
    return null;
  }
}

// Sync with backend API if user is authenticated
async function syncWithBackend(skuId: string, quantity: number): Promise<boolean> {
  if (useMockData || !UUID_REGEX.test(skuId)) return false;
  const token = getAuthToken();
  if (!token) return false;

  try {
    const res = await authFetch(`/v1/cart/items/${encodeURIComponent(skuId)}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ quantity }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function syncCartFromBackend(): Promise<CartItem[]> {
  if (typeof window === "undefined") return [];
  if (useMockData) return getStoredCart();
  const token = getAuthToken();
  if (!token) return getStoredCart();

  try {
    const hasGuestPending =
      localStorage.getItem(CART_GUEST_PENDING_KEY) === "1";
    const localItems = getStoredCart();

    if (hasGuestPending && localItems.length > 0) {
      for (const item of localItems) {
        await syncWithBackend(item.skuId, item.quantity);
      }
      localStorage.removeItem(CART_GUEST_PENDING_KEY);
    }

    const res = await authFetch("/v1/cart", { cache: "no-store" });
    if (!res.ok) return getStoredCart();
    const data = (await res.json()) as { items?: CartItem[] };
    const serverItems = sanitizeCartItems(
      Array.isArray(data.items) ? data.items : [],
    );
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(serverItems));
    dispatchCartChange();
    return serverItems;
  } catch {
    return getStoredCart();
  }
}

export async function syncSelectedCartToBackend(
  selectedItems: CartItem[],
): Promise<void> {
  if (useMockData || !getAuthToken()) return;
  const normalized = sanitizeCartItems(selectedItems);
  const selectedIds = new Set(normalized.map((i) => i.skuId.toLowerCase()));
  const serverRes = await authFetch("/v1/cart", { cache: "no-store" });
  if (serverRes.ok) {
    const data = (await serverRes.json()) as { items?: CartItem[] };
    for (const existing of data.items ?? []) {
      if (!selectedIds.has(existing.skuId.toLowerCase())) {
        await syncWithBackend(existing.skuId, 0);
      }
    }
  }
  for (const item of normalized) {
    await syncWithBackend(item.skuId, item.quantity);
  }
}

export async function addToCart(
  skuId: string,
  quantity = 1,
  meta?: Partial<RichCartItem>,
): Promise<void> {
  if (typeof window === "undefined") return;

  const cart = getStoredCart();
  const existingIndex = cart.findIndex((item) => item.skuId === skuId);

  let newQuantity = quantity;
  if (existingIndex > -1) {
    cart[existingIndex].quantity += quantity;
    newQuantity = cart[existingIndex].quantity;
  } else {
    cart.push({ skuId, quantity });
  }

  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  if (!getAuthToken()) {
    localStorage.setItem(CART_GUEST_PENDING_KEY, "1");
  }

  if (meta) {
    const storedMeta = getStoredMeta();
    storedMeta[skuId] = { ...storedMeta[skuId], ...meta };
    saveStoredMeta(storedMeta);
  }

  dispatchCartChange();
  await syncWithBackend(skuId, newQuantity);
}

export async function updateCartItemQuantity(
  skuId: string,
  quantity: number,
): Promise<void> {
  if (typeof window === "undefined") return;

  let cart = getStoredCart();
  if (quantity <= 0) {
    cart = cart.filter((item) => item.skuId !== skuId);
  } else {
    const item = cart.find((i) => i.skuId === skuId);
    if (item) {
      item.quantity = quantity;
    } else {
      cart.push({ skuId, quantity });
    }
  }

  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  if (!getAuthToken()) {
    if (cart.length > 0) localStorage.setItem(CART_GUEST_PENDING_KEY, "1");
    else localStorage.removeItem(CART_GUEST_PENDING_KEY);
  }
  dispatchCartChange();
  await syncWithBackend(skuId, Math.max(0, quantity));
}

export async function removeCartItem(skuId: string): Promise<void> {
  await updateCartItemQuantity(skuId, 0);
}

export async function clearCart(options?: {
  localOnly?: boolean;
}): Promise<void> {
  if (typeof window === "undefined") return;
  const cart = getStoredCart();
  localStorage.setItem(CART_STORAGE_KEY, "[]");
  localStorage.removeItem(CART_GUEST_PENDING_KEY);
  dispatchCartChange();

  if (options?.localOnly) return;
  const token = getAuthToken();
  if (token) {
    for (const item of cart) {
      await syncWithBackend(item.skuId, 0);
    }
  }
}

export async function addProductSummaryToCart(
  product: ProductSummary,
  options?: {
    quantity?: number;
    shop?: Partial<PublicShopInfo> & { tag?: string };
  },
): Promise<AddToCartFeedback> {
  const quantity = Math.max(1, options?.quantity ?? 1);
  let skuId = product.defaultSkuId;
  let variantName = product.defaultVariantName;
  let unitPriceVnd = product.minPriceVnd;

  if (!skuId || !variantName) {
    const matched = mockProducts.find(
      (p) => p.productId === product.productId || p.name === product.name,
    );
    const mockSku = matched ? pickDefaultSku(matched.skus) : null;
    if (mockSku) {
      skuId = skuId || mockSku.skuId;
      variantName = variantName || mockSku.variantName;
      unitPriceVnd = mockSku.unitPriceVnd || unitPriceVnd;
    }
  }

  if (!useMockData && (!skuId || !variantName)) {
    try {
      const res = await fetch(
        `/v1/products/${encodeURIComponent(product.productId)}`,
        { cache: "no-store" },
      );
      if (res.ok) {
        const fullProduct = (await res.json()) as Product;
        const defaultSku = pickDefaultSku(fullProduct.skus ?? []);
        if (defaultSku) {
          skuId = defaultSku.skuId;
          variantName = defaultSku.variantName;
          unitPriceVnd = Number(defaultSku.unitPriceVnd) || unitPriceVnd;
        }
      }
    } catch {
      // Fallback below
    }
  }

  const finalSkuId = skuId || product.productId;
  const finalVariantName =
    variantName || (getStoredLocale() === "en" ? "Standard" : "Tiêu chuẩn");
  const dirShop = getShopInfo(product.shopId);

  const meta: Partial<RichCartItem> = {
    productId: product.productId,
    productName: product.name,
    variantName: finalVariantName,
    unitPriceVnd,
    imageUrl: product.imageUrls?.[0] || "/images/banner-craft-ceramics.jpg",
    shopId: options?.shop?.id || product.shopId,
    shopName: options?.shop?.name || dirShop.name,
    shopSlug: options?.shop?.slug || dirShop.slug || product.shopId,
    shopLogoUrl:
      options?.shop?.logoUrl !== undefined
        ? options.shop.logoUrl
        : (dirShop.logoUrl ?? null),
    shopBadge: options?.shop?.tag || product.originBadge || dirShop.tag,
    shopLocation: product.shippingFrom || dirShop.location,
  };

  await addToCart(finalSkuId, quantity, meta);

  return {
    skuId: finalSkuId,
    productName: product.name,
    variantName: finalVariantName,
    quantity,
    unitPriceVnd,
  };
}

// Resolves SKU details into rich cart items
export async function resolveCartDetails(cartItems: CartItem[]): Promise<RichCartItem[]> {
  const storedMeta = getStoredMeta();
  const shopMap = useMockData
    ? new Map<string, PublicShopInfo>()
    : await fetchPublicShopMap();
  const mergedMap = new Map<string, RichCartItem>();
  const legacyRemovedIds = new Set<string>();
  let healedCart = false;
  let metaUpdated = false;

  for (const item of cartItems) {
    if (useMockData) {
      const mockMatch = mockRichCartItems.find((m) => m.skuId === item.skuId);
      if (mockMatch) {
        const shopFields = resolveShopMetadata(mockMatch.shopId, shopMap, mockMatch);
        const existing = mergedMap.get(mockMatch.skuId);
        if (existing) {
          existing.quantity += item.quantity;
          healedCart = true;
        } else {
          mergedMap.set(mockMatch.skuId, {
            ...mockMatch,
            ...shopFields,
            quantity: item.quantity,
            selected: true,
          });
        }
        continue;
      }
    }

    let effectiveSkuId = item.skuId;
    let resolved: Partial<RichCartItem> | null = storedMeta[item.skuId]
      ? { ...storedMeta[item.skuId] }
      : null;

    const isLegacyProductKey = resolved?.productId === item.skuId;
    const hasInvalidShopId =
      !useMockData && (!resolved?.shopId || !UUID_REGEX.test(resolved.shopId));
    const needsSkuFetch =
      !resolved?.productName ||
      !resolved?.shopName ||
      resolved.shopName === "HTK Official Store" ||
      !resolved.shopSlug ||
      resolved.shopLogoUrl === undefined ||
      hasInvalidShopId ||
      isLegacyProductKey;

    // 1. Fetch real SKU details (and heal legacy productId-keyed items)
    if (needsSkuFetch) {
      try {
        let fetchedSku = false;
        const res = await fetch(`/v1/skus/${encodeURIComponent(item.skuId)}`, {
          cache: "no-store",
        });
        if (res.ok) {
          fetchedSku = true;
          const data = (await res.json()) as {
            productId: string;
            productName: string;
            variantName: string;
            unitPriceVnd: number | string;
            imageUrl?: string;
            shopId: string;
          };
          resolved = {
            ...resolved,
            productId: data.productId,
            productName: data.productName,
            variantName: data.variantName,
            unitPriceVnd: Number(data.unitPriceVnd),
            imageUrl: data.imageUrl,
            shopId: data.shopId,
          };
        } else if (!useMockData) {
          // If old Homepage button saved productId instead of skuId, migrate to canonical SKU
          const prodRes = await fetch(
            `/v1/products/${encodeURIComponent(item.skuId)}`,
            { cache: "no-store" },
          );
          if (prodRes.ok) {
            const prod = (await prodRes.json()) as Product;
            const realSku = pickDefaultSku(prod.skus ?? []);
            if (realSku?.skuId) {
              fetchedSku = true;
              effectiveSkuId = realSku.skuId;
              healedCart = true;
              metaUpdated = true;
              legacyRemovedIds.add(item.skuId);
              delete storedMeta[item.skuId];
              resolved = {
                ...storedMeta[effectiveSkuId],
                productId: prod.productId,
                productName: prod.name,
                variantName: realSku.variantName,
                unitPriceVnd: Number(realSku.unitPriceVnd),
                imageUrl: prod.imageUrls?.[0],
                shopId: prod.shopId,
              };
            }
          }
        }

        if (fetchedSku && resolved?.shopId && !shopMap.has(resolved.shopId) && UUID_REGEX.test(resolved.shopId)) {
          try {
            const shopRes = await fetch(
              `/v1/shops/${encodeURIComponent(resolved.shopId)}`,
              { cache: "no-store" },
            );
            if (shopRes.ok) {
              const shopData = (await shopRes.json()) as PublicShopInfo;
              if (shopData?.id) shopMap.set(shopData.id, shopData);
            }
          } catch {
            // ignore
          }
        }
      } catch {
        // Ignore network errors
      }
    }

    if (useMockData && !resolved?.productName) {
      for (const prod of mockProducts) {
        const sku = prod.skus.find((s) => s.skuId === item.skuId) ??
          (prod.productId === item.skuId ? pickDefaultSku(prod.skus) : null);
        if (sku) {
          if (sku.skuId !== item.skuId) {
            effectiveSkuId = sku.skuId;
            healedCart = true;
          }
          resolved = {
            productId: prod.productId,
            productName: prod.name,
            variantName: sku.variantName,
            unitPriceVnd: sku.unitPriceVnd,
            imageUrl: prod.imageUrls[0],
            shopId: prod.shopId,
            shopName: getShopInfo(prod.shopId).name,
          };
          break;
        }
      }
      if (!resolved?.productName) {
        for (const s of mockCheckout.acceptedShops) {
          const ci = s.items.find((i) => i.skuId === item.skuId);
          if (ci) {
            resolved = {
              productId: ci.productId,
              productName: ci.productName,
              variantName: ci.variantName,
              unitPriceVnd: ci.unitPriceVnd,
              imageUrl: "/images/hero-collection.jpg",
              shopId: s.shopId,
              shopName: getShopInfo(s.shopId).name,
            };
            break;
          }
        }
      }
    }

    const shopFields = resolveShopMetadata(resolved?.shopId, shopMap, resolved);
    if (resolved) {
      const nextMeta: Partial<RichCartItem> = {
        ...resolved,
        ...shopFields,
      };
      if (
        storedMeta[effectiveSkuId]?.shopSlug !== nextMeta.shopSlug ||
        storedMeta[effectiveSkuId]?.shopLogoUrl !== nextMeta.shopLogoUrl ||
        storedMeta[effectiveSkuId]?.variantName !== nextMeta.variantName ||
        storedMeta[effectiveSkuId]?.shopName !== nextMeta.shopName ||
        !storedMeta[effectiveSkuId]
      ) {
        storedMeta[effectiveSkuId] = nextMeta;
        metaUpdated = true;
      }
      resolved = nextMeta;
    }

    const isEn = getStoredLocale() === "en";
    const richItem: RichCartItem = {
      skuId: effectiveSkuId,
      quantity: item.quantity,
      productId: resolved?.productId || effectiveSkuId,
      productName:
        resolved?.productName ||
        (isEn
          ? `Product (${effectiveSkuId.slice(0, 8)})`
          : `Sản phẩm (${effectiveSkuId.slice(0, 8)})`),
      variantName: resolved?.variantName || (isEn ? "Standard" : "Tiêu chuẩn"),
      unitPriceVnd: resolved?.unitPriceVnd ?? 0,
      imageUrl: resolved?.imageUrl || "/images/banner-craft-ceramics.jpg",
      ...shopFields,
      selected: true,
    };

    const existing = mergedMap.get(effectiveSkuId);
    if (existing) {
      existing.quantity += richItem.quantity;
      healedCart = true;
    } else {
      mergedMap.set(effectiveSkuId, richItem);
    }
  }

  if (metaUpdated) {
    saveStoredMeta(storedMeta);
  }

  const results = Array.from(mergedMap.values());

  if (healedCart && typeof window !== "undefined") {
    const normalizedCart: CartItem[] = results.map((r) => ({
      skuId: r.skuId,
      quantity: r.quantity,
    }));
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(normalizedCart));
    dispatchCartChange();
    if (getAuthToken()) {
      for (const oldId of legacyRemovedIds) {
        void syncWithBackend(oldId, 0);
      }
      for (const item of normalizedCart) {
        void syncWithBackend(item.skuId, item.quantity);
      }
    }
  }

  return results;
}

