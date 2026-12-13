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
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SellerVoucherPanel } from "@/features/seller/seller-voucher-panel";

const getSellerVouchersMock = vi.fn();
const searchVoucherRecipientsMock = vi.fn();
const grantSellerVoucherMock = vi.fn();

vi.mock("@/features/seller/seller-voucher-api", () => ({
  getSellerVouchers: (...args: unknown[]) => getSellerVouchersMock(...args),
  createSellerVoucher: vi.fn(),
  updateSellerVoucher: vi.fn(),
  transitionSellerVoucher: vi.fn(),
  searchVoucherRecipients: (...args: unknown[]) =>
    searchVoucherRecipientsMock(...args),
  grantSellerVoucher: (...args: unknown[]) => grantSellerVoucherMock(...args),
}));

const sampleVoucher = {
  id: "11111111-1111-1111-1111-111111111111",
  code: "SSS",
  issuer: "SHOP" as const,
  ownerShopId: "22222222-2222-2222-2222-222222222222",
  title: { vi: "Giảm 20k", en: "20k off" },
  type: "FIXED" as const,
  amountVnd: 20000,
  percentage: null,
  maxDiscountVnd: null,
  minSpendVnd: 100000,
  shopIds: ["22222222-2222-2222-2222-222222222222"],
  distributionScope: "CODE_ONLY" as const,
  status: "ACTIVE" as const,
  adminSuspended: false,
  totalLimit: 50,
  perUserLimit: 1,
  usedTotalCount: 0,
  version: 1,
  startsAt: "2026-01-01T00:00:00.000Z",
  endsAt: "2026-12-31T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

describe("<SellerVoucherPanel /> grant modal & customer search", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getSellerVouchersMock.mockResolvedValue({
      total: 1,
      page: 1,
      pageSize: 50,
      items: [sampleVoucher],
    });
    searchVoucherRecipientsMock.mockResolvedValue({
      items: [
        {
          id: "33333333-3333-3333-3333-333333333333",
          email: "anhkyf3@gmail.com",
          fullName: "Kỳ Anh",
        },
      ],
    });
    grantSellerVoucherMock.mockResolvedValue({
      voucherId: sampleVoucher.id,
      grantedCount: 1,
      skippedCount: 0,
      recipients: [
        {
          id: "33333333-3333-3333-3333-333333333333",
          email: "anhkyf3@gmail.com",
          fullName: "Kỳ Anh",
        },
      ],
      notFoundEmails: [],
    });
  });

  it("opens grant popup modal, searches customer by name/email, and submits with note", async () => {
    const showToast = vi.fn();
    render(<SellerVoucherPanel shopName="HTK Shop" showToast={showToast} />);

    await screen.findByText("SSS");
    fireEvent.click(screen.getByRole("button", { name: "Phát cho khách" }));

    const dialog = await screen.findByRole("dialog", {
      name: 'Phát voucher "SSS" cho khách hàng',
    });
    const searchInput = within(dialog).getByLabelText("Tìm khách hàng *");
    fireEvent.change(searchInput, { target: { value: "anhky" } });

    const candidateBtn = await within(dialog).findByRole("button", {
      name: /Kỳ Anh/,
    });
    fireEvent.click(candidateBtn);

    expect(
      within(dialog).getByText("Kỳ Anh (anhkyf3@gmail.com)"),
    ).toBeInTheDocument();

    fireEvent.change(within(dialog).getByLabelText("Lời nhắn tặng voucher"), {
      target: { value: "Tri ân khách thân thiết" },
    });

    fireEvent.click(
      within(dialog).getByRole("button", {
        name: "Gửi vào Kho Voucher (1)",
      }),
    );

    await waitFor(() => {
      expect(grantSellerVoucherMock).toHaveBeenCalledWith(sampleVoucher.id, {
        userIds: ["33333333-3333-3333-3333-333333333333"],
        note: "Tri ân khách thân thiết",
      });
    });

    await waitFor(() => {
      expect(
        screen.queryByRole("dialog", {
          name: 'Phát voucher "SSS" cho khách hàng',
        }),
      ).not.toBeInTheDocument();
    });
  });
});
