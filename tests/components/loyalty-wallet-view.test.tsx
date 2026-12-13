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
import { LoyaltyWalletView } from "@/features/account/loyalty-wallet-view";
import type {
  LoyaltyRewardItem,
  LoyaltyWalletSummary,
} from "@/features/order/types";

const redeemLoyaltyRewardMock = vi.fn();
const getDailyCheckinStatusMock = vi.fn();
const claimDailyCheckinMock = vi.fn();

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

vi.mock("@/lib/i18n/client", () => ({
  useI18n: () => ({
    locale: "vi",
    tx: (viText: string) => viText,
  }),
}));

vi.mock("@/features/order/data", () => ({
  redeemLoyaltyReward: (...args: unknown[]) => redeemLoyaltyRewardMock(...args),
}));

vi.mock("@/features/order/loyalty-extras", () => ({
  CHECKIN_REWARD_SCHEDULE: [100, 100, 200, 200, 300, 300, 500],
  getDailyCheckinStatus: (...args: unknown[]) =>
    getDailyCheckinStatusMock(...args),
  claimDailyCheckin: (...args: unknown[]) => claimDailyCheckinMock(...args),
}));

function makeWallet(ledgerCount = 12): LoyaltyWalletSummary {
  return {
    userId: "u-1",
    balancePoints: 120,
    pendingPoints: 25,
    expiringSoonPoints: 10,
    nextExpiryAt: "2026-12-15T00:00:00.000Z",
    balanceVnd: 120_000,
    pointValueVnd: 1000,
    earnRatePercent: 1,
    limits: {
      minRedeemPoints: 10,
      maxRedeemPercent: 30,
      pendingHoldDays: 7,
      pointExpiryDays: 180,
    },
    tier: {
      code: "SILVER",
      multiplier: 1.1,
      lifetimeSpent12mVnd: 4_000_000,
      currentTier: "SILVER",
      nextTier: "GOLD",
      nextThresholdVnd: 10_000_000,
      remainingVnd: 6_000_000,
      progressPercent: 25,
    },
    pendingLots: [
      {
        id: "lot-1",
        shopOrderId: "11111111-2222-3333-4444-555555555555",
        points: 25,
        unlockAt: "2026-12-05T00:00:00.000Z",
        expiresAt: "2027-06-05T00:00:00.000Z",
      },
    ],
    ledger: Array.from({ length: ledgerCount }, (_, i) => ({
      id: `l-${i}`,
      kind: i % 2 === 0 ? "ORDER_EARN" : "REWARD_REDEEM",
      deltaPoints: i % 2 === 0 ? 15 : -10,
      balanceAfter: 120 - i,
      note: i % 2 === 0 ? `Cộng điểm đơn #${i}` : `Đổi voucher #${i}`,
      createdAt: "2026-11-27T10:00:00.000Z",
    })),
  };
}

const sampleRewards: LoyaltyRewardItem[] = [
  {
    id: "rw-1",
    voucherId: "v-1",
    voucherCode: "GIAM30K",
    title: "Voucher giảm 30.000₫",
    pointsCost: 30,
    issuer: "PLATFORM",
    stock: 20,
    perUserLimit: 3,
    usedByUser: 0,
    redeemable: true,
  },
];

beforeEach(() => {
  vi.clearAllMocks();
  getDailyCheckinStatusMock.mockResolvedValue({
    streakDays: 2,
    lastCheckinDate: "2026-11-27",
    checkedInToday: false,
    todayRewardPoints: 200,
    schedule: [100, 100, 200, 200, 300, 300, 500],
  });
  claimDailyCheckinMock.mockResolvedValue({
    pointsAwarded: 200,
    streakDays: 3,
    state: {
      streakDays: 3,
      lastCheckinDate: "2026-11-28",
      checkedInToday: true,
      todayRewardPoints: 200,
      schedule: [100, 100, 200, 200, 300, 300, 500],
    },
  });
  redeemLoyaltyRewardMock.mockResolvedValue({ balancePoints: 90 });
});

describe("<LoyaltyWalletView /> component flows", () => {
  it("renders error state with Retry button and empty state cleanly", () => {
    const onRefresh = vi.fn(async () => undefined);
    const { rerender } = render(
      <LoyaltyWalletView
        error="Mất kết nối máy chủ"
        loading={false}
        onRefresh={onRefresh}
        rewards={[]}
        showToast={vi.fn()}
        wallet={null}
      />,
    );

    expect(screen.getByText("Mất kết nối máy chủ")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Thử lại" }));
    expect(onRefresh).toHaveBeenCalledTimes(1);

    rerender(
      <LoyaltyWalletView
        error={null}
        loading={false}
        onRefresh={onRefresh}
        rewards={[]}
        showToast={vi.fn()}
        wallet={null}
      />,
    );
    expect(
      screen.getByText(/Chưa có dữ liệu ví điểm tích lũy/),
    ).toBeInTheDocument();
  });

  it("supports daily check-in, redeem confirmation dialog, ledger filters, and load more", async () => {
    const onRefresh = vi.fn(async () => undefined);
    const showToast = vi.fn();

    render(
      <LoyaltyWalletView
        error={null}
        loading={false}
        onRefresh={onRefresh}
        rewards={sampleRewards}
        showToast={showToast}
        wallet={makeWallet(12)}
      />,
    );

    // 1. Daily check-in (loaded from API)
    const checkinBtn = await screen.findByRole("button", {
      name: /Điểm danh nhận \+200 điểm/,
    });
    fireEvent.click(checkinBtn);
    await waitFor(() => {
      expect(claimDailyCheckinMock).toHaveBeenCalledTimes(1);
    });

    // 3. Redeem confirmation dialog
    fireEvent.click(screen.getByRole("button", { name: "Đổi mã" }));
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Xác nhận đổi voucher",
    );
    fireEvent.click(screen.getByRole("button", { name: "Xác nhận đổi" }));
    await waitFor(() => {
      expect(redeemLoyaltyRewardMock).toHaveBeenCalledWith("rw-1");
    });

    // 4. Ledger pagination & filtering
    expect(screen.getByText(/Xem thêm \(2 giao dịch còn lại\)/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Xem thêm/ }));
    expect(screen.queryByText(/Xem thêm/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("tab", { name: "Đã tiêu / Đổi" }));
    expect(screen.getByText("6 giao dịch")).toBeInTheDocument();
  });

  it("resets cycle progress on day 1 after a 7-day check-in streak", async () => {
    getDailyCheckinStatusMock.mockResolvedValueOnce({
      streakDays: 7,
      lastCheckinDate: "2026-11-28",
      checkedInToday: false,
      todayRewardPoints: 100,
      schedule: [100, 100, 200, 200, 300, 300, 500],
    });

    render(
      <LoyaltyWalletView
        error={null}
        loading={false}
        onRefresh={vi.fn(async () => undefined)}
        rewards={sampleRewards}
        showToast={vi.fn()}
        wallet={makeWallet(2)}
      />,
    );

    expect(
      await screen.findByRole("button", { name: /Điểm danh nhận \+100 điểm/ }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Đã nhận")).not.toBeInTheDocument();
    expect(screen.getAllByText("Hôm nay")).toHaveLength(1);
  });
});

