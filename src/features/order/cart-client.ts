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
import {
  getSessionAccessToken,
  getStoredSession,
  hasAuthSession,
} from "@/features/user/auth-client";
import {
  getAdminShoppingBlockedMessage,
  isAdminSession,
} from "@/features/user/role-policy";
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
export const CART_CHECKOUT_SELECTED_KEY = "app_cart_checkout_selected";
export const CART_DEFERRED_ITEMS_KEY = "app_cart_deferred_items";
const CART_GUEST_PENDING_KEY = "app_cart_guest_pending";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function readCartListFromKey(storageKey: string): CartItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CartItem[];
    return sanitizeCartItems(Array.isArray(parsed) ? parsed : []);
  } catch {
    return [];
  }
}

export function hasActiveCheckoutSelection(): boolean {
  if (typeof window === "undefined") return false;
  return localStorage.getItem(CART_CHECKOUT_SELECTED_KEY) !== null;
}

export function getCheckoutSelectedItems(): CartItem[] {
  if (typeof window === "undefined") return [];
  if (hasActiveCheckoutSelection()) {
    return readCartListFromKey(CART_CHECKOUT_SELECTED_KEY);
  }
  return getStoredCart();
}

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

function isCurrentSessionAdmin(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem("app_auth_session");
    if (!raw) return false;
    return isAdminSession(JSON.parse(raw));
  } catch {
    return false;
  }
}

function assertNotAdminForShopping(): void {
  if (isCurrentSessionAdmin()) {
    const locale = getStoredLocale() === "en" ? "en" : "vi";
    throw new Error(getAdminShoppingBlockedMessage(locale));
  }
}

export function getCartCountSnapshot(): string {
  if (typeof window === "undefined") return "0";
  if (isCurrentSessionAdmin()) return "0";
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

export function hasCartAuthSession(): boolean {
  return hasAuthSession(getStoredSession());
}

// Legacy helper kept for backward compatibility (returns real bearer token if present)
export function getAuthToken(): string | null {
  return getSessionAccessToken() ?? null;
}

interface CartSyncResult {
  ok: boolean;
  status: number;
  message?: string;
}

// Sync with backend API if user is authenticated
async function syncWithBackend(
  skuId: string,
  quantity: number,
): Promise<CartSyncResult> {
  if (useMockData || !UUID_REGEX.test(skuId)) {
    return { ok: true, status: 200 };
  }
  if (!hasCartAuthSession()) return { ok: true, status: 200 };

  try {
    const res = await authFetch(`/v1/cart/items/${encodeURIComponent(skuId)}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ quantity }),
    });
    if (res.ok) return { ok: true, status: res.status };
    let message: string | undefined;
    try {
      const body = (await res.json()) as { message?: string; code?: string };
      message = body?.message || body?.code;
    } catch {
      // ignore non-json error body
    }
    return { ok: false, status: res.status, message };
  } catch {
    return { ok: false, status: 0 };
  }
}

export async function syncCartFromBackend(): Promise<CartItem[]> {
  if (typeof window === "undefined") return [];
  if (isCurrentSessionAdmin()) return [];
  if (useMockData) return getStoredCart();
  if (!hasCartAuthSession()) return getStoredCart();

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

/**
 * Syncs only the selected checkout items' quantities to backend without removing
 * unselected items from the server cart (backend handles `selectedSkuIds`).
 */
export async function syncSelectedCartToBackend(
  selectedItems: CartItem[],
): Promise<void> {
  assertNotAdminForShopping();
  if (useMockData || !hasCartAuthSession()) return;
  const normalized = sanitizeCartItems(selectedItems);
  for (const item of normalized) {
    await syncWithBackend(item.skuId, item.quantity);
  }
}

/**
 * Records the subset of cart items chosen for checkout without removing
 * unselected items from local storage or the backend cart.
 */
export async function prepareCheckoutSelection(
  selectedItems: CartItem[],
  _allItems?: CartItem[],
): Promise<void> {
  void _allItems;
  if (typeof window === "undefined") return;
  assertNotAdminForShopping();

  const normalizedSelected = sanitizeCartItems(selectedItems);
  localStorage.setItem(
    CART_CHECKOUT_SELECTED_KEY,
    JSON.stringify(normalizedSelected),
  );
  localStorage.removeItem(CART_DEFERRED_ITEMS_KEY);

  await syncSelectedCartToBackend(normalizedSelected);
}

/**
 * Clears the pending checkout selection (and merges any legacy deferred items
 * saved before `selectedSkuIds` support) without touching the backend cart.
 */
export async function restoreDeferredCartItems(): Promise<void> {
  if (typeof window === "undefined") return;
  const deferred = readCartListFromKey(CART_DEFERRED_ITEMS_KEY);
  localStorage.removeItem(CART_DEFERRED_ITEMS_KEY);
  localStorage.removeItem(CART_CHECKOUT_SELECTED_KEY);
  if (deferred.length === 0) return;

  const merged = new Map<string, CartItem>();
  for (const item of getStoredCart()) {
    merged.set(item.skuId.toLowerCase(), { ...item });
  }
  for (const item of deferred) {
    const key = item.skuId.toLowerCase();
    if (!merged.has(key)) {
      merged.set(key, { ...item });
    }
  }
  const nextCart = Array.from(merged.values());
  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(nextCart));
  dispatchCartChange();

  if (!useMockData && hasCartAuthSession()) {
    for (const item of deferred) {
      const target = merged.get(item.skuId.toLowerCase());
      if (target) {
        await syncWithBackend(target.skuId, target.quantity);
      }
    }
  }
}

export async function addToCart(
  skuId: string,
  quantity = 1,
  meta?: Partial<RichCartItem>,
): Promise<void> {
  if (typeof window === "undefined") return;
  assertNotAdminForShopping();
  if (
    localStorage.getItem(CART_DEFERRED_ITEMS_KEY) !== null ||
    localStorage.getItem(CART_CHECKOUT_SELECTED_KEY) !== null
  ) {
    await restoreDeferredCartItems();
  }

  const cart = getStoredCart();
  const existingIndex = cart.findIndex((item) => item.skuId === skuId);

  let newQuantity = quantity;
  if (existingIndex > -1) {
    newQuantity = cart[existingIndex].quantity + quantity;
  }

  const isEn = getStoredLocale() === "en";
  const unavailableShopMessage = isEn
    ? "This shop is not approved or cannot accept orders right now."
    : "Gian hàng hiện chưa được duyệt hoặc không thể nhận đơn.";

  if (!useMockData && UUID_REGEX.test(skuId)) {
    if (hasCartAuthSession()) {
      const syncResult = await syncWithBackend(skuId, newQuantity);
      if (!syncResult.ok && syncResult.status >= 400 && syncResult.status < 500) {
        throw new Error(syncResult.message || unavailableShopMessage);
      }
    } else {
      try {
        const skuRes = await fetch(`/v1/skus/${encodeURIComponent(skuId)}`, {
          cache: "no-store",
        });
        if (skuRes.status === 404 || skuRes.status === 403 || skuRes.status === 409) {
          throw new Error(unavailableShopMessage);
        }
      } catch (err) {
        if (err instanceof Error && err.message === unavailableShopMessage) {
          throw err;
        }
      }
    }
  }

  if (existingIndex > -1) {
    cart[existingIndex].quantity = newQuantity;
  } else {
    cart.push({ skuId, quantity });
  }

  localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
  if (!hasCartAuthSession()) {
    localStorage.setItem(CART_GUEST_PENDING_KEY, "1");
  }

  if (meta) {
    const storedMeta = getStoredMeta();
    storedMeta[skuId] = { ...storedMeta[skuId], ...meta };
    saveStoredMeta(storedMeta);
  }

  dispatchCartChange();
}

export async function updateCartItemQuantity(
  skuId: string,
  quantity: number,
): Promise<void> {
  if (typeof window === "undefined") return;
  assertNotAdminForShopping();
  if (
    localStorage.getItem(CART_DEFERRED_ITEMS_KEY) !== null ||
    localStorage.getItem(CART_CHECKOUT_SELECTED_KEY) !== null
  ) {
    await restoreDeferredCartItems();
  }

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
  if (!hasCartAuthSession()) {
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
  const selected = readCartListFromKey(CART_CHECKOUT_SELECTED_KEY);
  const deferred = readCartListFromKey(CART_DEFERRED_ITEMS_KEY);
  localStorage.removeItem(CART_CHECKOUT_SELECTED_KEY);
  localStorage.removeItem(CART_DEFERRED_ITEMS_KEY);

  if (options?.localOnly && deferred.length > 0) {
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(deferred));
    localStorage.removeItem(CART_GUEST_PENDING_KEY);
    dispatchCartChange();
    if (!useMockData && hasCartAuthSession()) {
      for (const item of deferred) {
        await syncWithBackend(item.skuId, item.quantity);
      }
    }
    return;
  }

  if (options?.localOnly && selected.length > 0) {
    const selectedQtyBySku = new Map<string, number>();
    for (const item of selected) {
      const key = item.skuId.toLowerCase();
      selectedQtyBySku.set(key, (selectedQtyBySku.get(key) ?? 0) + item.quantity);
    }
    const remaining: CartItem[] = [];
    for (const item of cart) {
      const key = item.skuId.toLowerCase();
      const deduct = selectedQtyBySku.get(key) ?? 0;
      const nextQty = item.quantity - deduct;
      if (nextQty > 0) {
        remaining.push({ skuId: item.skuId, quantity: nextQty });
      }
    }
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(remaining));
    if (remaining.length === 0) {
      localStorage.removeItem(CART_GUEST_PENDING_KEY);
    }
    dispatchCartChange();
    return;
  }

  localStorage.setItem(CART_STORAGE_KEY, "[]");
  localStorage.removeItem(CART_GUEST_PENDING_KEY);
  dispatchCartChange();

  if (options?.localOnly) return;
  if (hasCartAuthSession()) {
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
  assertNotAdminForShopping();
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

    let isSkuUnavailable = false;
    // 1. Fetch real SKU details (and heal legacy productId-keyed items)
    if (needsSkuFetch) {
      try {
        const res = await fetch(`/v1/skus/${encodeURIComponent(item.skuId)}`, {
          cache: "no-store",
        });
        if (res.ok) {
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
          } else if (res.status === 404 && prodRes.status === 404) {
            isSkuUnavailable = true;
          }
        }
      } catch {
        // Ignore network errors
      }
    }

    // Drop items belonging to unapproved/suspended/deleted shops (not in /v1/shops/public)
    if (
      !useMockData &&
      (isSkuUnavailable ||
        (shopMap.size > 0 &&
          resolved?.shopId &&
          UUID_REGEX.test(resolved.shopId) &&
          !shopMap.has(resolved.shopId)))
    ) {
      healedCart = true;
      metaUpdated = true;
      legacyRemovedIds.add(item.skuId);
      legacyRemovedIds.add(effectiveSkuId);
      delete storedMeta[item.skuId];
      delete storedMeta[effectiveSkuId];
      continue;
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
    if (hasCartAuthSession()) {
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

