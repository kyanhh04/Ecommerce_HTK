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

import { describe, expect, it } from "vitest";
import {
  formatVoucherHeadline,
  walletState,
  walletDiscount,
  formatVoucherSubtitle,
  type VoucherRecord,
} from "../../src/features/promotion/voucher-client";

const baseVoucher: VoucherRecord = {
  id: "v-1",
  code: "HTK50K",
  version: 1,
  issuer: "PLATFORM",
  ownerShopId: null,
  adminSuspended: false,
  distributionScope: "PUBLIC",
  status: "ACTIVE",
  title: { vi: "Giảm 50k", en: "50k off" },
  description: { vi: "Áp dụng toàn sàn", en: "Sitewide" },
  type: "FIXED",
  amountVnd: 50_000,
  percentage: null,
  maxDiscountVnd: null,
  shippingBenefit: null,
  minSpendVnd: 200_000,
  shopIds: [],
  totalLimit: 100,
  perUserLimit: 1,
  startsAt: "2026-11-01T00:00:00.000Z",
  endsAt: "2026-12-31T23:59:59.000Z",
  createdAt: "2026-11-01T00:00:00.000Z",
  updatedAt: "2026-11-01T00:00:00.000Z",
};

describe("voucher-client formatting helpers", () => {
  it("formats fixed, percentage, and shipping voucher headlines in VI and EN", () => {
    expect(formatVoucherHeadline(baseVoucher, "vi")).toBe("Giảm 50.000₫");
    expect(formatVoucherHeadline(baseVoucher, "en")).toBe("50.000₫ Off");

    const pctVoucher: VoucherRecord = {
      ...baseVoucher,
      type: "PERCENT",
      amountVnd: null,
      percentage: 15,
      maxDiscountVnd: 100_000,
    };
    expect(formatVoucherHeadline(pctVoucher, "vi")).toBe("Giảm 15%");
    expect(formatVoucherSubtitle(pctVoucher, "vi")).toContain("Tối đa 100.000₫");
    expect(formatVoucherSubtitle(pctVoucher, "vi")).toContain("Đơn tối thiểu 200.000₫");

    const shipVoucher: VoucherRecord = {
      ...baseVoucher,
      type: "SHIPPING",
      amountVnd: null,
      shippingBenefit: {
        type: "FIXED",
        amountVnd: 30_000,
        percentage: null,
        maxDiscountVnd: null,
      },
    };
    expect(formatVoucherHeadline(shipVoucher, "vi")).toBe("Freeship 30.000₫");
  });
});


describe("voucher wallet", () => {
  const now = Date.parse("2026-12-01T00:00:00Z");
  it("distinguishes buyer usage from campaign exhaustion and partial usage", () => {
    expect(walletState({ ...baseVoucher, usedByMeCount: 1 }, now)).toBe("USED");
    expect(walletState({ ...baseVoucher, usedByMeCount: 1, perUserLimit: 2 }, now)).toBe("AVAILABLE");
    expect(walletState({ ...baseVoucher, walletStatus: "USED_UP", remainingTotal: 0 }, now)).toBe("DEPLETED");
  });
  it("checks validity dates and suspension independently of cached availability", () => {
    expect(walletState(baseVoucher, Date.parse(baseVoucher.endsAt))).toBe("EXPIRED");
    expect(walletState(baseVoucher, Date.parse(baseVoucher.startsAt)-1)).toBe("UPCOMING");
    expect(walletState({ ...baseVoucher, adminSuspended: true }, now)).toBe("PAUSED");
    expect(walletState({ ...baseVoucher, walletStatus: "INACTIVE" }, now)).toBe("INACTIVE");
  });
  it("includes combined shipping savings in the maximum value", () => {
    expect(walletDiscount({ ...baseVoucher, shippingBenefit: { type: "PERCENT", amountVnd: null, percentage: 50, maxDiscountVnd: 10000 } })).toBe(60000);
  });
});
