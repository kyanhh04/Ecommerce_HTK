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
import { describe, expect, it, vi } from "vitest";
import type { ShopDetail } from "@/features/seller/seller-api";
import { SellerFinanceTab } from "@/features/seller/seller-finance-tab";

const mockShop: ShopDetail = {
  id: "22222222-2222-4222-8222-222222222222",
  ownerId: "11111111-1111-4111-8111-111111111111",
  name: "Ky Anh",
  slug: "ky-anh",
  status: "ACTIVE",
  createdAt: "2026-12-01T00:00:00.000Z",
};

const tx = (viText: string) => viText;

describe("SellerFinanceTab loyalty settlement UI", () => {
  it("shows platform 100% badge, muted 0 đ shop share, and empty state when no orders used points", () => {
    render(
      <SellerFinanceTab
        availableWalletBalanceVnd={0}
        deliveredOrdersCount={0}
        financeFilter="ALL"
        financeTransactions={[]}
        onChangeFilter={vi.fn()}
        pendingCodSettlementVnd={0}
        shopLoyalty={{
          shopId: mockShop.id,
          xtraEnabled: false,
          platformSharePct: 100,
          shopSharePct: 0,
          vendorBonusRateBps: 0,
        }}
        shopLoyaltyReport={{
          shopId: mockShop.id,
          totalOrdersWithPoints: 0,
          totalRevenueVnd: 0,
          totalPointsDiscountVnd: 0,
          totalPlatformShareVnd: 0,
          totalShopShareVnd: 0,
          orders: [],
        }}
        shopName="Ky Anh"
        shopRecord={mockShop}
        totalRevenueVnd={0}
        tx={tx}
        validOrdersCount={0}
      />,
    );

    expect(
      screen.getByText("Sàn tài trợ 100% · Shop không mất phí"),
    ).toBeTruthy();
    expect(
      screen.getByText(/Chưa có đơn hàng nào áp dụng điểm tích lũy/i),
    ).toBeTruthy();
    expect(screen.getByText("Đang miễn phí (0%)")).toBeTruthy();

    const shopShareCaption = screen.getByText("Chi phí đồng tài trợ Shop chịu");
    const shopShareStrong = shopShareCaption.parentElement?.querySelector("strong");
    expect(shopShareStrong).toBeTruthy();
    expect(shopShareStrong?.style.color).not.toBe("rgb(229, 72, 45)");
  });

  it("renders 5 KPIs, settlement formula, per-order breakdown row, and triggers LOYALTY filter", () => {
    const onChangeFilter = vi.fn();
    render(
      <SellerFinanceTab
        availableWalletBalanceVnd={76800}
        deliveredOrdersCount={1}
        financeFilter="ALL"
        financeTransactions={[
          {
            id: "#PTS-123456",
            time: "13/12/2026 17:00",
            type: "LOYALTY",
            typeLabel: "Sàn bù điểm tích lũy",
            orderId: "#1234-ABCD",
            source: "Quỹ điểm HTK",
            amount: "+14.000 ₫",
            amountClass: "green",
            statusLabel: "Đã cộng đối soát",
          },
        ]}
        onChangeFilter={onChangeFilter}
        pendingCodSettlementVnd={0}
        shopLoyalty={{
          shopId: mockShop.id,
          xtraEnabled: false,
          platformSharePct: 70,
          shopSharePct: 30,
          vendorBonusRateBps: 0,
        }}
        shopLoyaltyReport={{
          shopId: mockShop.id,
          totalOrdersWithPoints: 1,
          totalRevenueVnd: 100_000,
          totalPointsDiscountVnd: 20_000,
          totalPlatformShareVnd: 14_000,
          totalShopShareVnd: 6_000,
          orders: [
            {
              shopOrderId: "12345678-0000-4000-8000-00000000abcd",
              status: "DELIVERED",
              shopTotalVnd: 80_000,
              pointsDiscountVnd: 20_000,
              pointsPlatformShareVnd: 14_000,
              pointsShopShareVnd: 6_000,
              createdAt: "2026-12-13T10:00:00.000Z",
            },
          ],
        }}
        shopName="Ky Anh"
        shopRecord={mockShop}
        totalRevenueVnd={80_000}
        tx={tx}
        validOrdersCount={1}
      />,
    );

    expect(screen.getByText(/Cơ chế đối soát: Tổng giảm từ điểm/)).toBeTruthy();
    expect(
      screen.getByText("Chi tiết đơn hàng có dùng điểm (1)"),
    ).toBeTruthy();
    expect(screen.getAllByText("#1234-ABCD").length).toBeGreaterThanOrEqual(2);
    expect(screen.getAllByText(/100\.000\s*₫/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/-20\.000\s*₫/)).toBeTruthy();
    expect(screen.getAllByText(/\+14\.000\s*₫/).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/-6\.000\s*₫/)).toBeTruthy();
    expect(screen.getByText("Đã giao")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Bù điểm tích lũy" }));
    expect(onChangeFilter).toHaveBeenCalledWith("LOYALTY");
  });
});
