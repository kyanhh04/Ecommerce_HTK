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
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { expect, it, vi } from "vitest";
import { getOrders } from "@/features/order/data";
import type { ShopOrderSummary } from "@/features/order/types";
import { CarrierSimulatorView } from "@/features/shipping/carrier-simulator-view";
import {
  advanceSimulatorShipment,
  listSimulatorShipments,
  type ShipmentView,
} from "@/features/shipping/shipping-client";

const query = vi.hoisted(() => ({ value: "" }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(query.value),
}));
vi.mock("@/lib/i18n/client", () => {
  const tx = (viText: string) => viText;
  return { useI18n: () => ({ locale: "vi", tx }) };
});
vi.mock("@/features/user/auth-client", () => ({
  getStoredSession: () => ({ user: { role: "BUYER" } }),
  hasAuthSession: () => true,
}));
vi.mock("@/features/order/data", () => ({ getOrders: vi.fn() }));
vi.mock("@/features/shipping/shipping-client", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/features/shipping/shipping-client")
  >()),
  isCarrierSimulatorEnabled: () => true,
  listSimulatorShipments: vi.fn(),
  advanceSimulatorShipment: vi.fn(),
  getBuyerShipmentEvents: async () => ({ items: [] }),
}));
vi.mock("@/features/shipping/tracking-visualizer", () => ({
  getShortStatusLabel: (status: string) => status,
  TrackingVisualizer: () => null,
}));

it("keeps booked and waiting shop orders separate in the same checkout", async () => {
  query.value = "";
  const user = userEvent.setup();
  const booked: ShopOrderSummary = {
    checkoutId: "checkout-shared",
    shopOrderId: "order-a",
    shopId: "shop-a",
    shopName: "Gốm An",
    status: "PACKING",
    paymentMethod: "COD",
    paymentStatus: "COD_PENDING",
    shopTotalVnd: 150_000,
    createdAt: "2026-12-23T10:00:00.000Z",
    shippingProvider: "SIMULATOR",
    shipmentId: "shipment-a",
  };
  const pending: ShopOrderSummary = {
    ...booked,
    shopOrderId: "order-b",
    shopId: "shop-b",
    shopName: "Trà Bình",
    status: "CONFIRMED",
    shipmentId: null,
  };
  const items: ShopOrderSummary[] = [
    booked,
    pending,
    {
      ...pending,
      shopOrderId: "order-c",
      shopId: "shop-c",
      shopName: "Giao thật",
      shippingProvider: "GHN",
    },
    {
      ...pending,
      shopOrderId: "order-d",
      shopId: "shop-d",
      shopName: "Đã hủy",
      status: "CANCELLED",
    },
  ];
  const shipment: ShipmentView = {
    shipmentId: "shipment-a",
    shopOrderId: booked.shopOrderId,
    shopId: booked.shopId,
    checkoutId: booked.checkoutId,
    provider: "SIMULATOR",
    bookingState: "BOOKED",
    status: "READY",
    nextRecommendedStatus: "PICKING",
    trackingCode: "SIM-A",
    quotedFeeVnd: 20_000,
    actualFeeVnd: null,
    codAmountVnd: booked.shopTotalVnd,
  };
  vi.mocked(getOrders).mockResolvedValue({
    items,
    page: 1,
    pageSize: 50,
    total: items.length,
  });
  vi.mocked(listSimulatorShipments).mockResolvedValue({
    items: [shipment],
    page: 1,
    pageSize: 50,
  });

  render(<CarrierSimulatorView />);
  await screen.findByRole("button", { name: /Gốm An/ });
  expect(screen.queryByRole("button", { name: /Giao thật|Đã hủy/ })).toBeNull();
  const search = screen.getByRole("textbox", { name: /Tìm/ });
  await user.type(search, "checkout-other");
  expect(screen.queryByRole("button", { name: /Gốm An|Trà Bình/ })).toBeNull();
  await user.clear(search);
  await user.type(search, booked.checkoutId);
  const first = screen.getByRole("button", { name: /Gốm An/ });
  const second = screen.getByRole("button", { name: /Trà Bình/ });
  expect(within(second).getByText(/Chờ tạo vận đơn/)).toBeInTheDocument();
  await user.click(second);
  expect(screen.queryByRole("button", { name: /PICKING/ })).toBeNull();

  await user.click(first);
  vi.mocked(advanceSimulatorShipment).mockResolvedValue({
    ...shipment,
    status: "PICKING",
    nextRecommendedStatus: "PICKED",
  });
  await user.click(screen.getByRole("button", { name: /PICKING/ }));
  expect(vi.mocked(advanceSimulatorShipment).mock.calls[0]?.[0]).toBe(
    "shipment-a",
  );
  expect(screen.getByRole("button", { name: /Gốm An/ })).toHaveTextContent(
    "PICKING",
  );
  expect(screen.getByRole("button", { name: /Trà Bình/ })).toHaveTextContent(
    "Chờ tạo vận đơn",
  );

  await user.click(second);
  vi.mocked(listSimulatorShipments).mockResolvedValue({
    items: [
      shipment,
      {
        ...shipment,
        shipmentId: "shipment-b",
        shopOrderId: pending.shopOrderId,
        shopId: pending.shopId,
        trackingCode: "SIM-B",
      },
    ],
    page: 1,
    pageSize: 50,
  });
  await user.click(screen.getByRole("button", { name: "Tải lại" }));
  await screen.findByRole("heading", { name: "SIM-B" });
  expect(screen.getAllByRole("button", { name: /Trà Bình/ })).toHaveLength(1);
  expect(screen.queryByText("Chờ tạo vận đơn")).toBeNull();
});

it("opens the requested shop order and keeps the checkout filter on later pages", async () => {
  const user = userEvent.setup();
  query.value = "checkoutId=checkout-shared&shopOrderId=order-b";
  const shipment = (id: string): ShipmentView => ({
    shipmentId: `shipment-${id}`,
    shopOrderId: `order-${id}`,
    shopId: `shop-${id}`,
    checkoutId: "checkout-shared",
    provider: "SIMULATOR",
    bookingState: "BOOKED",
    status: "READY",
    trackingCode: `SIM-${id}`,
    quotedFeeVnd: 20_000,
    actualFeeVnd: null,
    codAmountVnd: 100_000,
  });
  vi.mocked(getOrders).mockResolvedValue({
    items: [],
    page: 1,
    pageSize: 50,
    total: 0,
  });
  vi.mocked(listSimulatorShipments)
    .mockResolvedValueOnce({
      items: [shipment("a")],
      page: 1,
      pageSize: 50,
      hasMore: true,
    })
    .mockResolvedValueOnce({
      items: [shipment("b")],
      page: 2,
      pageSize: 50,
      hasMore: false,
    });
  render(<CarrierSimulatorView />);
  const more = await screen.findByRole("button", { name: "Xem thêm" });
  expect(screen.queryByRole("heading", { name: "SIM-a" })).toBeNull();
  expect(getOrders).toHaveBeenCalledWith(undefined, 1, 50, "checkout-shared");
  await user.click(more);
  await screen.findByRole("heading", { name: "SIM-b" });
  expect(listSimulatorShipments).toHaveBeenLastCalledWith(
    2,
    50,
    undefined,
    "checkout-shared",
  );
  expect(screen.getByRole("button", { name: /SIM-a/ })).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Xem thêm" })).toBeNull();
});
