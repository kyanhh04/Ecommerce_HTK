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
import AdminVouchersPage from "@/app/admin/vouchers/page";
import { toast } from "@/lib/toast";

const adminGetPlatformVouchersMock = vi.fn();
const adminGetShopVouchersMock = vi.fn();
const adminSuspendShopVoucherMock = vi.fn();
const adminDeleteVoucherMock = vi.fn();
const adminDeleteShopVoucherMock = vi.fn();

vi.mock("@/features/admin/admin-api", () => ({
  adminCreateVoucher: vi.fn(),
  adminGrantVoucher: vi.fn(),
  adminGetPlatformVouchers: (...args: unknown[]) =>
    adminGetPlatformVouchersMock(...args),
  adminGetShopVouchers: (...args: unknown[]) =>
    adminGetShopVouchersMock(...args),
  adminGetShopVoucherModeration: vi.fn(async () => ({ moderationHistory: [] })),
  adminSuspendShopVoucher: (...args: unknown[]) =>
    adminSuspendShopVoucherMock(...args),
  adminTransitionVoucher: vi.fn(),
  adminDeleteVoucher: (...args: unknown[]) => adminDeleteVoucherMock(...args),
  adminDeleteShopVoucher: (...args: unknown[]) =>
    adminDeleteShopVoucherMock(...args),
}));

vi.mock("@/lib/toast", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

const platformVoucher = {
  id: "11111111-1111-1111-1111-111111111111",
  code: "PLAT50K",
  issuer: "PLATFORM" as const,
  title: { vi: "Giảm 50k toàn sàn", en: "50k off platform" },
  type: "FIXED" as const,
  amountVnd: 50000,
  percentage: null,
  maxDiscountVnd: null,
  minSpendVnd: 200000,
  shopIds: [],
  distributionScope: "PUBLIC" as const,
  status: "ACTIVE" as const,
  totalLimit: 100,
  perUserLimit: 1,
  usedTotalCount: 2,
  version: 2,
  startsAt: "2026-01-01T00:00:00.000Z",
  endsAt: "2026-12-31T00:00:00.000Z",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
};

const shopVoucher = {
  id: "22222222-2222-2222-2222-222222222222",
  code: "SHOP20K",
  issuer: "SHOP" as const,
  ownerShopId: "33333333-3333-3333-3333-333333333333",
  title: { vi: "Giảm 20k gian hàng", en: "20k off shop" },
  type: "FIXED" as const,
  amountVnd: 20000,
  percentage: null,
  maxDiscountVnd: null,
  minSpendVnd: 100000,
  shopIds: ["33333333-3333-3333-3333-333333333333"],
  distributionScope: "PUBLIC" as const,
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

beforeEach(() => {
  vi.clearAllMocks();
  adminGetPlatformVouchersMock.mockResolvedValue({
    total: 1,
    page: 1,
    pageSize: 50,
    items: [platformVoucher],
  });
  adminGetShopVouchersMock.mockResolvedValue({
    total: 1,
    page: 1,
    pageSize: 50,
    items: [shopVoucher],
  });
  adminDeleteVoucherMock.mockResolvedValue({
    ...platformVoucher,
    status: "ARCHIVED",
    version: 3,
  });
  adminDeleteShopVoucherMock.mockResolvedValue({
    ...shopVoucher,
    status: "ARCHIVED",
    version: 2,
  });
});

describe("AdminVouchersPage", () => {
  it("deletes a platform voucher after confirmation", async () => {
    render(<AdminVouchersPage />);

    await screen.findByText("PLAT50K");
    fireEvent.click(screen.getByRole("button", { name: "Xóa" }));

    expect(
      screen.getByRole("dialog", { name: "Xóa voucher sàn" }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Xác nhận xóa" }));

    await waitFor(() => {
      expect(adminDeleteVoucherMock).toHaveBeenCalledWith(platformVoucher.id);
    });
  });

  it("deletes a shop voucher after confirmation", async () => {
    render(<AdminVouchersPage />);

    await screen.findByText("PLAT50K");
    fireEvent.click(screen.getByRole("button", { name: /Voucher Gian Hàng/i }));
    await screen.findByText("SHOP20K");

    fireEvent.click(screen.getByRole("button", { name: "Xóa" }));

    expect(
      screen.getByRole("dialog", { name: "Xóa voucher gian hàng" }),
    ).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Xác nhận xóa" }));

    await waitFor(() => {
      expect(adminDeleteShopVoucherMock).toHaveBeenCalledWith(shopVoucher.id);
    });
  });

  it("hides ARCHIVED vouchers from both tabs even if returned by API", async () => {
    adminGetPlatformVouchersMock.mockResolvedValue({
      total: 2,
      page: 1,
      pageSize: 50,
      items: [
        platformVoucher,
        {
          ...platformVoucher,
          id: "44444444-4444-4444-4444-444444444444",
          code: "OLDPLAT",
          status: "ARCHIVED",
        },
      ],
    });
    adminGetShopVouchersMock.mockResolvedValue({
      total: 2,
      page: 1,
      pageSize: 50,
      items: [
        shopVoucher,
        {
          ...shopVoucher,
          id: "55555555-5555-5555-5555-555555555555",
          code: "OLDSHOP",
          status: "ARCHIVED",
        },
      ],
    });

    render(<AdminVouchersPage />);

    await screen.findByText("PLAT50K");
    expect(screen.queryByText("OLDPLAT")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: /Voucher Gian Hàng/i }));
    await screen.findByText("SHOP20K");
    expect(screen.queryByText("OLDSHOP")).toBeNull();
  });

  it("filters the current tab and opens history without showing a lock form", async () => {
    render(<AdminVouchersPage />);
    await screen.findByText("PLAT50K");
    const search = screen.getByRole("searchbox");
    fireEvent.change(search, { target: { value: "plat50" } });
    expect(screen.getByText("PLAT50K")).toBeTruthy();
    fireEvent.change(search, { target: { value: "missing" } });
    expect(screen.queryByText("PLAT50K")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /Voucher gian hàng/i }));
    expect(screen.getByText("SHOP20K")).toBeTruthy();
    expect(screen.queryByRole("textbox")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Lịch sử" }));
    expect(
      await screen.findByText("Chưa có lần khóa hoặc mở khóa nào."),
    ).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("sends the trimmed reason only after confirmation", async () => {
    adminSuspendShopVoucherMock.mockResolvedValue({
      ...shopVoucher,
      adminSuspended: true,
    });
    render(<AdminVouchersPage />);
    await screen.findByText("PLAT50K");
    fireEvent.click(screen.getByRole("button", { name: /Voucher gian hàng/i }));
    fireEvent.click(screen.getByRole("button", { name: "Khóa" }));
    fireEvent.change(screen.getByLabelText("Lý do khóa"), {
      target: { value: "  Sai ưu đãi  " },
    });
    expect(adminSuspendShopVoucherMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận khóa" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(adminSuspendShopVoucherMock).toHaveBeenCalledWith(
      shopVoucher.id,
      shopVoucher.version,
      true,
      "Sai ưu đãi",
    );
  });

  it("shows validation message when locking or unlocking without a reason", async () => {
    adminGetShopVouchersMock.mockResolvedValue({
      total: 2,
      page: 1,
      pageSize: 50,
      items: [
        shopVoucher,
        {
          ...shopVoucher,
          id: "66666666-6666-6666-6666-666666666666",
          code: "LOCKEDSHOP",
          adminSuspended: true,
        },
      ],
    });

    render(<AdminVouchersPage />);

    await screen.findByText("PLAT50K");
    fireEvent.click(screen.getByRole("button", { name: /Voucher Gian Hàng/i }));
    await screen.findByText("SHOP20K");

    fireEvent.click(screen.getByRole("button", { name: "Khóa" }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận khóa" }));
    expect(
      await screen.findByText("Vui lòng nhập lý do trước khi khóa voucher."),
    ).toBeTruthy();
    expect(toast.error).toHaveBeenCalledWith(
      "Vui lòng nhập lý do trước khi khóa voucher.",
    );

    fireEvent.click(screen.getByRole("button", { name: "Hủy" }));
    fireEvent.click(screen.getByRole("button", { name: "Mở khóa" }));
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận mở khóa" }));
    expect(
      await screen.findByText("Vui lòng nhập lý do trước khi mở khóa voucher."),
    ).toBeTruthy();
    expect(toast.error).toHaveBeenCalledWith(
      "Vui lòng nhập lý do trước khi mở khóa voucher.",
    );
    expect(adminSuspendShopVoucherMock).not.toHaveBeenCalled();
  });
});
