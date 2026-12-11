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
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { CheckoutClientView } from "@/features/order/checkout-client-view";

const createCheckoutMock = vi.fn();
const applyCheckoutPointsMock = vi.fn();
const cancelCheckoutMock = vi.fn();
const confirmCheckoutMock = vi.fn();
const getMyLoyaltyWalletMock = vi.fn();

const SKU_ID = "11111111-1111-1111-1111-111111111111";
const SHOP_ID = "22222222-2222-2222-2222-222222222222";
const CHECKOUT_ID = "33333333-3333-3333-3333-333333333333";

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
}));

vi.mock("@/lib/i18n/client", () => ({
  useI18n: () => ({
    locale: "vi",
    tx: (viText: string) => viText,
  }),
}));

vi.mock("@/features/order/cart-client", () => ({
  subscribeToCart: () => () => undefined,
  getCartSnapshot: () => JSON.stringify([{ skuId: SKU_ID, quantity: 1 }]),
  getCartServerSnapshot: () => "[]",
  hasActiveCheckoutSelection: () => false,
  getCheckoutSelectedItems: () => [{ skuId: SKU_ID, quantity: 1 }],
  syncCartFromBackend: vi.fn(async () => []),
  syncSelectedCartToBackend: vi.fn(async () => undefined),
  clearCart: vi.fn(),
  resolveCartDetails: vi.fn(async () => [
    {
      skuId: SKU_ID,
      quantity: 1,
      productId: "44444444-4444-4444-4444-444444444444",
      productName: "Trà Ô Long Cầu Đất",
      variantName: "Hộp 500g",
      unitPriceVnd: 500_000,
      shopId: SHOP_ID,
      shopName: "Cầu Đất Farm",
      shippingFeeVnd: 30_000,
    },
  ]),
}));

vi.mock("@/features/order/data", () => ({
  createCheckout: (...args: unknown[]) => createCheckoutMock(...args),
  applyCheckoutVouchers: vi.fn(async () => ({})),
  applyCheckoutPoints: (...args: unknown[]) => applyCheckoutPointsMock(...args),
  cancelCheckout: (...args: unknown[]) => cancelCheckoutMock(...args),
  confirmCheckout: (...args: unknown[]) => confirmCheckoutMock(...args),
  getCheckout: vi.fn(async () => null),
  getMyLoyaltyWallet: (...args: unknown[]) => getMyLoyaltyWalletMock(...args),
  refreshCheckoutShippingQuotes: vi.fn(),
}));

vi.mock("@/features/promotion/voucher-client", () => ({
  formatVoucherHeadline: () => "",
  formatVoucherSubtitle: () => "",
  getMyVoucherWallet: vi.fn(async () => ({ items: [] })),
  isFreeshipVoucher: () => false,
  listPublicPlatformVouchers: vi.fn(async () => ({ items: [] })),
  listShopPublicVouchers: vi.fn(async () => ({ items: [] })),
  saveVoucherByCode: vi.fn(),
}));

vi.mock("@/lib/api/client", () => ({
  authFetch: vi.fn(async () =>
    new Response(
      JSON.stringify([
        {
          id: "addr-1",
          recipientName: "Nguyễn Văn Mua",
          phone: "0987654321",
          streetAddress: "123 Nguyễn Huệ",
          ward: "Phường Bến Nghé",
          district: "Quận 1",
          province: "TP. Hồ Chí Minh",
          isDefault: true,
        },
      ]),
      { status: 200 },
    ),
  ),
  GatewayError: class GatewayError extends Error {
    status = 409;
    code = "CONFLICT";
    details?: unknown;
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  localStorage.setItem(
    "app_auth_session",
    JSON.stringify({
      user: {
        userId: "55555555-5555-5555-5555-555555555555",
        email: "buyer@htk.local",
        role: "BUYER",
        fullName: "Nguyễn Văn Mua",
      },
      tokens: { accessToken: "buyer-token" },
    }),
  );
  getMyLoyaltyWalletMock.mockResolvedValue({
    userId: "55555555-5555-5555-5555-555555555555",
    balancePoints: 200,
    balanceVnd: 200_000,
    pointValueVnd: 1000,
    earnRatePercent: 1,
    limits: {
      minRedeemPoints: 10,
      maxRedeemPercent: 30,
      pendingHoldDays: 7,
      pointExpiryDays: 180,
    },
    tier: {
      code: "GOLD",
      multiplier: 1.2,
      lifetimeSpent12mVnd: 12_000_000,
      currentTier: "GOLD",
      nextTier: "DIAMOND",
      nextThresholdVnd: 30_000_000,
      remainingVnd: 18_000_000,
      progressPercent: 10,
    },
    ledger: [],
  });
  createCheckoutMock.mockResolvedValue({
    checkoutId: CHECKOUT_ID,
    reviewVersion: 1,
    totalAmountVnd: 530_000,
    acceptedShops: [{ shopOrderId: "so-1", shopId: SHOP_ID, items: [], shippingFeeVnd: 30_000 }],
    excludedShops: [],
  });
  cancelCheckoutMock.mockResolvedValue(undefined);
});

describe("<CheckoutClientView /> custom points selection and points error handling", () => {
  it("allows custom points input, hides post-delivery point earn estimate, and reports points-specific errors", async () => {
    applyCheckoutPointsMock.mockRejectedValueOnce(
      new Error("Số dư điểm vừa thay đổi"),
    );

    render(<CheckoutClientView />);

    const checkbox = await screen.findByLabelText(/Dùng điểm tích lũy/);
    expect(
      screen.queryByText(/Dự kiến tích sau khi hoàn tất/),
    ).not.toBeInTheDocument();

    fireEvent.click(checkbox);

    const pointsInput = screen.getByLabelText("Nhập số điểm muốn dùng");
    fireEvent.change(pointsInput, { target: { value: "50" } });
    fireEvent.blur(pointsInput);
    expect(pointsInput).toHaveValue(50);

    // Click Place Order -> should call applyCheckoutPoints with 50 and show points-specific error
    const placeOrderBtn = screen.getByRole("button", { name: "Đặt hàng" });
    fireEvent.click(placeOrderBtn);

    await waitFor(() => {
      expect(createCheckoutMock).toHaveBeenCalledWith(
        expect.objectContaining({
          selectedSkuIds: [SKU_ID],
        }),
      );
      expect(applyCheckoutPointsMock).toHaveBeenCalledWith(CHECKOUT_ID, 1, 50);
    });
    expect(
      await screen.findByText(/Không áp dụng được điểm tích lũy: Số dư điểm vừa thay đổi/),
    ).toBeInTheDocument();
  });
});

