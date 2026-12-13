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
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { SellerShippingLabelModal } from "@/features/seller/seller-dashboard-modals";
import type { SellerOrder } from "@/features/seller/seller-api";
import type {
  ShipmentView,
  ShippingLabelResult,
} from "@/features/shipping/shipping-client";

const mockOrder: SellerOrder = {
  shopOrderId: "11111111-1111-4111-8111-111111111111",
  checkoutId: "55555555-5555-4555-8555-555555555555",
  shopId: "22222222-2222-4222-8222-222222222222",
  status: "PACKING",
  paymentMethod: "COD",
  paymentStatus: "PENDING",
  shopTotalVnd: 150000,
  itemTotalVnd: 120000,
  shippingFeeVnd: 30000,
  createdAt: "2026-12-13T10:00:00.000Z",
  address: {
    recipientName: "Nguyễn Văn Mua",
    phone: "0912345678",
    streetAddress: "18 Duy Tân",
    ward: "Dịch Vọng Hậu",
    district: "Cầu Giấy",
    province: "Hà Nội",
  },
  items: [],
};

const mockShipment: ShipmentView = {
  shipmentId: "44444444-4444-4444-8444-444444444444",
  checkoutId: mockOrder.checkoutId,
  shopOrderId: mockOrder.shopOrderId,
  shopId: mockOrder.shopId,
  provider: "SIMULATOR",
  bookingState: "BOOKED",
  status: "READY",
  trackingCode: "SIM-20261213-001",
  quotedFeeVnd: 30000,
  actualFeeVnd: null,
  codAmountVnd: 150000,
};

const mockLabel: ShippingLabelResult = {
  provider: "SIMULATOR",
  trackingCode: "SIM-20261213-001",
  shopOrderId: mockOrder.shopOrderId,
  printUrl: "https://example.com/label",
};

describe("<SellerShippingLabelModal /> QR code rendering", () => {
  it("renders tracking code and generates a QR code image from trackingCode", async () => {
    render(
      <SellerShippingLabelModal
        labelPreview={{
          order: mockOrder,
          shipment: mockShipment,
          label: mockLabel,
        }}
        locale="vi"
        onClose={vi.fn()}
        shopName="HTK Demo Shop"
        shopPhone="0987654321"
        tx={(viText) => viText}
      />,
    );

    expect(screen.getByText("SIM-20261213-001")).toBeInTheDocument();
    const qrImg = await screen.findByAltText("QR SIM-20261213-001");
    expect(qrImg.getAttribute("src")).toMatch(/^data:image\/png;base64,/);
  });
});
