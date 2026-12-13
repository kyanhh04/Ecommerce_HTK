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
import AdminLoyaltyPage from "@/app/admin/loyalty/page";

const getAdminLoyaltyConfigMock = vi.fn();
const updateAdminLoyaltyConfigMock = vi.fn();
const getAdminLoyaltyReportMock = vi.fn();
const listAdminLoyaltyVouchersMock = vi.fn();
const adjustAdminUserPointsMock = vi.fn();
const upsertAdminLoyaltyRewardMock = vi.fn();
const adminGetUsersMock = vi.fn();

vi.mock("@/features/order/data", () => ({
  getAdminLoyaltyConfig: (...args: unknown[]) =>
    getAdminLoyaltyConfigMock(...args),
  updateAdminLoyaltyConfig: (...args: unknown[]) =>
    updateAdminLoyaltyConfigMock(...args),
  getAdminLoyaltyReport: (...args: unknown[]) =>
    getAdminLoyaltyReportMock(...args),
  listAdminLoyaltyVouchers: (...args: unknown[]) =>
    listAdminLoyaltyVouchersMock(...args),
  adjustAdminUserPoints: (...args: unknown[]) =>
    adjustAdminUserPointsMock(...args),
  upsertAdminLoyaltyReward: (...args: unknown[]) =>
    upsertAdminLoyaltyRewardMock(...args),
}));

vi.mock("@/features/admin/admin-api", () => ({
  adminGetPlatformVouchers: vi.fn(async () => ({ items: [] })),
  adminGetUsers: (...args: unknown[]) => adminGetUsersMock(...args),
}));

beforeEach(() => {
  vi.clearAllMocks();
  const baseConfig = {
    pointValueVnd: 1000,
    earnRateBps: 100,
    pendingHoldDays: 7,
    pointExpiryDays: 180,
    minRedeemPoints: 10,
    maxRedeemPercent: 30,
    defaultPlatformSharePct: 100,
    defaultShopSharePct: 0,
    tierThresholdsJson: {
      NEW: 0,
      SILVER: 2_000_000,
      GOLD: 10_000_000,
      DIAMOND: 30_000_000,
    },
    tierMultipliersJson: { NEW: 1, SILVER: 1.1, GOLD: 1.2, DIAMOND: 1.5 },
    tierMonthlyVoucherId: null,
  };
  getAdminLoyaltyConfigMock.mockResolvedValue(baseConfig);
  updateAdminLoyaltyConfigMock.mockResolvedValue(baseConfig);
  listAdminLoyaltyVouchersMock.mockResolvedValue({
    items: [
      {
        id: "11111111-1111-1111-1111-111111111111",
        code: "HTK20K",
        title: { vi: "Giảm 20k" },
        status: "ACTIVE",
        adminSuspended: false,
      },
      {
        id: "22222222-2222-2222-2222-222222222222",
        code: "PAUSED50K",
        title: { vi: "Mã đang tạm dừng" },
        status: "PAUSED",
        adminSuspended: false,
      },
    ],
  });
  getAdminLoyaltyReportMock.mockResolvedValue({
    walletsCount: 12,
    totalAvailablePoints: 450,
    totalPendingPoints: 60,
    totalSpentPoints: 100,
    totalExpiredPoints: 10,
    expiringSoon30dPoints: 25,
    totalNegativeDebtPoints: 0,
    negativeWalletsCount: 0,
    recentAdjustments: [
      {
        id: "adj-1",
        kind: "ADMIN_ADJUST",
        deltaPoints: 50,
        balanceAfter: 150,
        note: "Bồi thường giao chậm",
        createdAt: "2026-11-27T08:00:00.000Z",
      },
      {
        id: "adj-2",
        kind: "ADMIN_ADJUST",
        deltaPoints: -20,
        balanceAfter: 130,
        note: "Thu hồi điểm lỗi",
        createdAt: "2026-11-27T09:00:00.000Z",
      },
    ],
    rewards: [
      {
        id: "rw-1",
        voucherId: "11111111-1111-1111-1111-111111111111",
        voucherCode: "HTK20K",
        title: "Giảm 20k toàn sàn",
        pointsCost: 20,
        stock: 100,
        perUserLimit: 3,
        active: true,
      },
    ],
  });
  adminGetUsersMock.mockResolvedValue({
    items: [
      {
        id: "99999999-9999-9999-9999-999999999999",
        email: "buyer@htk.local",
        fullName: "Nguyễn Văn Mua",
        phoneNumber: "0987654321",
        role: "BUYER",
        status: "ACTIVE",
      },
    ],
  });
  adjustAdminUserPointsMock.mockResolvedValue({
    userId: "99999999-9999-9999-9999-999999999999",
    balancePoints: 200,
  });
  upsertAdminLoyaltyRewardMock.mockResolvedValue({ ok: true });
});

describe("<AdminLoyaltyPage /> management flows", () => {
  it("supports user autocomplete adjustment, reward edit/toggle, and adjustment history filters", async () => {
    render(<AdminLoyaltyPage />);

    expect(
      await screen.findByText("Quản lý điểm tích lũy và hạng thành viên"),
    ).toBeInTheDocument();
    expect(screen.queryByText(/PAUSED50K/)).not.toBeInTheDocument();
    expect(screen.getByRole("option", { name: /HTK20K/ })).toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Tỷ lệ tích cơ bản/),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByLabelText(/Hệ số nhân điểm/),
    ).not.toBeInTheDocument();

    // 0. Save policy config without order-earn rate or tier multipliers
    fireEvent.click(
      screen.getByRole("button", { name: "Lưu cấu hình điểm" }),
    );
    await waitFor(() => {
      expect(updateAdminLoyaltyConfigMock).toHaveBeenCalledWith({
        pointValueVnd: 1000,
        minRedeemPoints: 10,
        maxRedeemPercent: 30,
        defaultPlatformSharePct: 100,
        defaultShopSharePct: 0,
        tierThresholdsJson: {
          NEW: 0,
          SILVER: 2_000_000,
          GOLD: 10_000_000,
          DIAMOND: 30_000_000,
        },
      });
    });

    // 1. User autocomplete search & manual adjustment
    const searchInput = screen.getByLabelText(
      /Tìm người dùng \(email, SĐT hoặc tên\)/,
    );
    fireEvent.change(searchInput, { target: { value: "buyer@htk" } });

    const optionBtn = await screen.findByRole("button", {
      name: /Nguyễn Văn Mua/,
    });
    fireEvent.click(optionBtn);

    fireEvent.change(
      screen.getByPlaceholderText(/Bồi thường sự cố giao hàng/),
      { target: { value: "Thưởng sự kiện" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Thực hiện điều chỉnh" }),
    );
    await waitFor(() => {
      expect(adjustAdminUserPointsMock).toHaveBeenCalledWith({
        userId: "99999999-9999-9999-9999-999999999999",
        deltaPoints: 10,
        reason: "Thưởng sự kiện",
      });
    });

    // 2. Toggle reward active status directly from table
    const reportLoads = getAdminLoyaltyReportMock.mock.calls.length;
    fireEvent.click(screen.getByRole("button", { name: "Tạm dừng" }));
    await waitFor(() => {
      expect(upsertAdminLoyaltyRewardMock).toHaveBeenCalledWith(
        expect.objectContaining({
          voucherCode: "HTK20K",
          active: false,
        }),
      );
    });
    expect(
      await screen.findByRole("button", { name: "Kích hoạt" }),
    ).toBeEnabled();

    fireEvent.click(screen.getByRole("button", { name: "Sửa" }));
    const editDialog = await screen.findByRole("dialog", {
      name: "Chỉnh sửa ưu đãi đổi điểm",
    });
    const titleInput = within(editDialog).getByLabelText(
      "Tên ưu đãi hiển thị cho khách",
    );
    expect(titleInput).toHaveFocus();
    expect(titleInput).toHaveValue("Giảm 20k toàn sàn");
    fireEvent.change(titleInput, { target: { value: "Ưu đãi mới" } });
    fireEvent.click(
      within(editDialog).getByRole("button", { name: "Cập nhật ưu đãi" }),
    );
    expect(
      await screen.findByRole("cell", { name: "Ưu đãi mới" }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("dialog", { name: "Chỉnh sửa ưu đãi đổi điểm" }),
    ).not.toBeInTheDocument();
    expect(getAdminLoyaltyReportMock).toHaveBeenCalledTimes(reportLoads);

    // 3. Filter adjustment log by direction
    fireEvent.change(screen.getByLabelText("Lọc loại biến động"), {
      target: { value: "MINUS" },
    });
    expect(screen.getByText("Thu hồi điểm lỗi")).toBeInTheDocument();
    expect(screen.queryByText("Bồi thường giao chậm")).not.toBeInTheDocument();
  });

  it("blocks submission when user text is not a UUID or selected option, and surfaces search errors", async () => {
    adminGetUsersMock.mockRejectedValueOnce(new Error("Search service down"));
    render(<AdminLoyaltyPage />);

    const searchInput = await screen.findByLabelText(
      /Tìm người dùng \(email, SĐT hoặc tên\)/,
    );
    fireEvent.change(searchInput, { target: { value: "not-a-uuid" } });

    expect(await screen.findByText("Search service down")).toBeInTheDocument();

    fireEvent.change(
      screen.getByPlaceholderText(/Bồi thường sự cố giao hàng/),
      { target: { value: "Test" } },
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Thực hiện điều chỉnh" }),
    );

    expect(adjustAdminUserPointsMock).not.toHaveBeenCalled();
  });
});

