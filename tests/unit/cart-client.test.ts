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

// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  addToCart,
  CART_STORAGE_KEY,
  clearCart,
  getCheckoutSelectedItems,
  getStoredCart,
  hasActiveCheckoutSelection,
  pickDefaultSku,
  prepareCheckoutSelection,
  removeCartItem,
  restoreDeferredCartItems,
  subscribeToCart,
  updateCartItemQuantity,
} from "../../src/features/order/cart-client";

beforeEach(() => {
  localStorage.clear();
});

describe("cart-client unit logic", () => {
  it("picks the canonical cheapest active SKU first", () => {
    const chosen = pickDefaultSku([
      { skuId: "b", variantName: "Inactive cheap", unitPriceVnd: 10_000, status: "INACTIVE" },
      { skuId: "c", variantName: "Expensive", unitPriceVnd: 90_000, status: "ACTIVE" },
      { skuId: "a", variantName: "Cheapest active", unitPriceVnd: 50_000, status: "ACTIVE" },
    ]);
    expect(chosen?.skuId).toBe("a");
    expect(pickDefaultSku([])).toBeNull();
  });

  it("adds, merges duplicate SKUs, updates quantities, removes items, and emits cart-changed", async () => {
    const sku1 = "11111111-1111-1111-1111-111111111111";
    const sku2 = "22222222-2222-2222-2222-222222222222";
    const onChange = vi.fn();
    const unsub = subscribeToCart(onChange);

    localStorage.setItem(CART_STORAGE_KEY, "[]");
    await addToCart(sku1, 2, { productName: "Trà Ô Long" });
    await addToCart(sku1, 1);
    await addToCart(sku2, 1);

    expect(getStoredCart()).toEqual([
      { skuId: sku1, quantity: 3 },
      { skuId: sku2, quantity: 1 },
    ]);

    await updateCartItemQuantity(sku1, 5);
    expect(getStoredCart().find((i) => i.skuId === sku1)?.quantity).toBe(5);

    await updateCartItemQuantity(sku2, 0);
    expect(getStoredCart()).toEqual([{ skuId: sku1, quantity: 5 }]);

    await removeCartItem(sku1);
    expect(getStoredCart()).toEqual([]);
    expect(onChange).toHaveBeenCalled();

    unsub();
  });

  it("preserves unselected cart items across partial checkout completion and cancellation", async () => {
    const sku1 = "11111111-1111-1111-1111-111111111111";
    const sku2 = "22222222-2222-2222-2222-222222222222";
    const initial = [
      { skuId: sku1, quantity: 2 },
      { skuId: sku2, quantity: 1 },
    ];
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(initial));

    // Partial checkout for sku1 only keeps full cart intact while tracking selection
    await prepareCheckoutSelection([{ skuId: sku1, quantity: 2 }], initial);
    expect(hasActiveCheckoutSelection()).toBe(true);
    expect(getCheckoutSelectedItems()).toEqual([{ skuId: sku1, quantity: 2 }]);
    expect(getStoredCart()).toEqual(initial);

    // Completing checkout removes only selected sku1 and keeps unselected sku2
    await clearCart({ localOnly: true });
    expect(hasActiveCheckoutSelection()).toBe(false);
    expect(getStoredCart()).toEqual([{ skuId: sku2, quantity: 1 }]);

    // Returning to /cart before checkout completion clears active selection cleanly
    localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(initial));
    await prepareCheckoutSelection([{ skuId: sku1, quantity: 2 }], initial);
    await restoreDeferredCartItems();
    expect(hasActiveCheckoutSelection()).toBe(false);
    expect(getStoredCart()).toEqual(initial);
  });
});

