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
import React from "react";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BuyerOnlyGuard } from "../../src/components/buyer-only-guard";
import { SiteHeader } from "../../src/components/site-header";
import { ProductAddToCart } from "../../src/features/order/product-add-to-cart-button";

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: vi.fn(),
    replace: vi.fn(),
    refresh: vi.fn(),
  }),
  usePathname: () => "/cart",
}));

beforeEach(() => {
  localStorage.clear();
});

describe("BuyerOnlyGuard", () => {
  it("renders children for guests and BUYER sessions", () => {
    const { rerender } = render(
      <BuyerOnlyGuard>
        <div>Nội dung giỏ hàng</div>
      </BuyerOnlyGuard>,
    );
    expect(screen.getByText("Nội dung giỏ hàng")).toBeInTheDocument();

    localStorage.setItem(
      "app_auth_session",
      JSON.stringify({
        user: { userId: "buyer-1", email: "buyer@example.test", role: "BUYER" },
        tokens: { accessToken: "tok", refreshToken: "ref" },
      }),
    );
    window.dispatchEvent(new Event("auth-changed"));
    rerender(
      <BuyerOnlyGuard>
        <div>Nội dung giỏ hàng</div>
      </BuyerOnlyGuard>,
    );
    expect(screen.getByText("Nội dung giỏ hàng")).toBeInTheDocument();
  });

  it("blocks shopping views for ADMIN sessions and links back to Admin Portal", () => {
    localStorage.setItem(
      "app_auth_session",
      JSON.stringify({
        user: { userId: "admin-1", email: "admin@example.test", role: "ADMIN" },
        tokens: { accessToken: "tok", refreshToken: "ref" },
      }),
    );
    render(
      <BuyerOnlyGuard>
        <div>Nội dung giỏ hàng</div>
      </BuyerOnlyGuard>,
    );

    expect(screen.queryByText("Nội dung giỏ hàng")).not.toBeInTheDocument();
    expect(
      screen.getByText(/Tài khoản quản trị không hỗ trợ mua sắm/i),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /Về trang quản trị/i }),
    ).toHaveAttribute("href", "/admin");
  });

  it("blocks seller views for ADMIN sessions with seller scope copy", () => {
    localStorage.setItem(
      "app_auth_session",
      JSON.stringify({
        user: { userId: "admin-1", email: "admin@example.test", role: "ADMIN" },
        tokens: { accessToken: "tok", refreshToken: "ref" },
      }),
    );
    render(
      <BuyerOnlyGuard scope="seller">
        <div>Kênh người bán</div>
      </BuyerOnlyGuard>,
    );

    expect(screen.queryByText("Kênh người bán")).not.toBeInTheDocument();
    expect(
      screen.getByText(/Tài khoản quản trị không sử dụng Kênh người bán/i),
    ).toBeInTheDocument();
  });
});

describe("ProductAddToCart read-only mode for ADMIN", () => {
  it("hides Add to Cart / Buy Now buttons for ADMIN and shows read-only notice", () => {
    localStorage.setItem(
      "app_auth_session",
      JSON.stringify({
        user: { userId: "admin-1", email: "admin@example.test", role: "ADMIN" },
        tokens: { accessToken: "tok", refreshToken: "ref" },
      }),
    );

    render(
      <ProductAddToCart
        productId="prod-1"
        productName="Gốm Bát Tràng"
        shopId="shop-1"
        shopName="Xưởng Gốm"
        skus={[
          { skuId: "sku-1", variantName: "Trắng", unitPriceVnd: 150000 },
        ]}
      />,
    );

    expect(
      screen.queryByRole("button", { name: /Thêm Vào Giỏ Hàng/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: /Mua Ngay/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Tài khoản quản trị chỉ xem sản phẩm/i),
    ).toBeInTheDocument();
  });
});

describe("SiteHeader for ADMIN", () => {
  it("hides outside Admin badge, cart, and buyer menu items, keeping only Account, Admin Portal, and Logout", () => {
    localStorage.setItem(
      "app_auth_session",
      JSON.stringify({
        user: {
          userId: "admin-1",
          email: "admin@example.test",
          fullName: "Quản trị viên",
          role: "ADMIN",
        },
        tokens: { accessToken: "tok", refreshToken: "ref" },
      }),
    );

    render(<SiteHeader />);

    expect(screen.queryByRole("link", { name: /^Admin$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Giỏ hàng|Xem giỏ hàng/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /Quản trị viên/i }));

    expect(screen.getByRole("menuitem", { name: /Tài khoản của tôi/i })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: /Trang quản trị/i })).toHaveAttribute("href", "/admin");
    expect(screen.getByRole("menuitem", { name: /Đăng xuất/i })).toBeInTheDocument();

    expect(screen.queryByRole("menuitem", { name: /Đơn mua/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Điểm tích lũy/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Tin nhắn/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: /Kênh Người Bán|Đăng ký/i })).not.toBeInTheDocument();
  });
});
