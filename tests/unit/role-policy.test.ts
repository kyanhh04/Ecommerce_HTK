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
  canUseShoppingFeatures,
  getPostLoginRedirect,
  isAdminRole,
  isAdminSession,
} from "../../src/features/user/role-policy";
import {
  addToCart,
  CART_STORAGE_KEY,
  getCartCountSnapshot,
  syncCartFromBackend,
  updateCartItemQuantity,
} from "../../src/features/order/cart-client";

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe("role-policy", () => {
  it("detects ADMIN role and disables shopping capabilities", () => {
    expect(isAdminRole("ADMIN")).toBe(true);
    expect(isAdminRole("admin")).toBe(true);
    expect(isAdminRole("BUYER")).toBe(false);
    expect(isAdminRole("SELLER")).toBe(false);
    expect(isAdminRole(undefined)).toBe(false);

    expect(isAdminSession({ user: { role: "ADMIN" } })).toBe(true);
    expect(canUseShoppingFeatures({ user: { role: "ADMIN" } })).toBe(false);
    expect(canUseShoppingFeatures({ user: { role: "BUYER" } })).toBe(true);
    expect(canUseShoppingFeatures({ user: { role: "SELLER" } })).toBe(true);
    expect(canUseShoppingFeatures(null)).toBe(true);
  });

  it("computes safe post-login redirects for ADMIN vs BUYER/SELLER", () => {
    expect(getPostLoginRedirect("ADMIN", null)).toBe("/admin");
    expect(getPostLoginRedirect("ADMIN", "/checkout")).toBe("/admin");
    expect(getPostLoginRedirect("ADMIN", "/cart")).toBe("/admin");
    expect(getPostLoginRedirect("ADMIN", "/admin/disputes")).toBe(
      "/admin/disputes",
    );
    expect(getPostLoginRedirect("ADMIN", "//evil.example")).toBe("/admin");

    expect(getPostLoginRedirect("BUYER", null)).toBe("/");
    expect(getPostLoginRedirect("BUYER", "/checkout")).toBe("/checkout");
    expect(getPostLoginRedirect("BUYER", "/admin/users")).toBe("/");
    expect(getPostLoginRedirect("SELLER", "/seller/orders")).toBe(
      "/seller/orders",
    );
  });
});

describe("cart-client ADMIN blocks", () => {
  it("prevents ADMIN sessions from mutating or syncing cart", async () => {
    localStorage.setItem(
      "app_auth_session",
      JSON.stringify({
        user: { userId: "admin-1", email: "admin@example.test", role: "ADMIN" },
        tokens: { accessToken: "tok", refreshToken: "ref" },
      }),
    );
    localStorage.setItem(CART_STORAGE_KEY, "[]");
    const fetchSpy = vi.spyOn(globalThis, "fetch");

    expect(getCartCountSnapshot()).toBe("0");
    await expect(
      addToCart("11111111-1111-1111-1111-111111111111", 1),
    ).rejects.toThrow(/quản trị|Administrator/i);
    await expect(
      updateCartItemQuantity("11111111-1111-1111-1111-111111111111", 2),
    ).rejects.toThrow(/quản trị|Administrator/i);

    const synced = await syncCartFromBackend();
    expect(synced).toEqual([]);
    expect(localStorage.getItem(CART_STORAGE_KEY)).toBe("[]");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
