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
import { fireEvent, render, screen, within } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import { VoucherWallet } from "@/features/account/voucher-wallet";
import { gatewayRequest } from "@/lib/api/client";

vi.mock("@/lib/api/client", () => ({ gatewayRequest: vi.fn() }));
vi.mock("@/features/user/auth-client", () => ({
  getStoredSession: () => ({ user: {}, sessionMode: "cookie" }),
}));
vi.mock("@/features/catalog/data", () => ({
  getPublicShops: async () => [{ id: "s", name: "Cửa hàng Mây" }],
}));
vi.mock("@/lib/i18n/client", () => ({
  useI18n: () => ({ locale: "vi", tx: (vi: string) => vi }),
}));

it("includes later API pages, filters by issuer and benefit, and hides checkout for paused codes", async () => {
  const now = Date.now();
  const records = Array.from({ length: 101 }, (_, i) => ({
    id: String(i),
    code: "CODE" + i,
    title: { vi: "Ưu đãi" },
    description: { vi: "Điều kiện riêng" },
    status: i === 0 ? "PAUSED" : "ACTIVE",
    issuer: i === 100 ? "SHOP" : "PLATFORM",
    ownerShopId: i === 100 ? "s" : null,
    shopIds: [],
    type: i === 100 ? "SHIPPING" : "FIXED",
    shippingBenefit: i === 100 ? { type: "FIXED", amountVnd: 20000 } : null,
    amountVnd: 10000,
    startsAt: new Date(now - 1000).toISOString(),
    endsAt: new Date(now + (i === 100 ? 2 : 120) * 3600000).toISOString(),
    perUserLimit: 1,
    minSpendVnd: 50000,
  }));
  vi.mocked(gatewayRequest)
    .mockResolvedValueOnce({
      total: 101,
      pageSize: 100,
      items: records.slice(0, 100),
    })
    .mockResolvedValueOnce({
      total: 101,
      pageSize: 100,
      items: records.slice(100),
    });
  HTMLDialogElement.prototype.close = vi.fn();
  const { unmount } = render(<VoucherWallet />);
  await screen.findByText("Khả dụng (100)");
  expect(screen.getAllByRole("article")).toHaveLength(12);
  fireEvent.click(screen.getByText("Sau"));
  expect(screen.getByText("2 / 9")).toBeTruthy();
  fireEvent.change(screen.getByLabelText("Nguồn voucher"), {
    target: { value: "SHOP" },
  });
  fireEvent.change(screen.getByLabelText("Loại voucher"), {
    target: { value: "shipping" },
  });
  fireEvent.change(screen.getByLabelText("Tìm voucher"), {
    target: { value: "cua hang may" },
  });
  fireEvent.click(screen.getByText("Sắp hết hạn (1)"));
  expect(screen.getByText("CODE100")).toBeTruthy();
  expect(screen.getByText("Dùng ngay")).toBeTruthy();
  const dialog = document.querySelector("dialog")!;
  dialog.showModal = () => dialog.setAttribute("open", "");
  fireEvent.click(screen.getByText("Điều kiện"));
  expect(
    within(screen.getByRole("dialog")).getByText("Điều kiện riêng"),
  ).toBeTruthy();
  dialog.removeAttribute("open");
  fireEvent(dialog, new Event("close"));
  fireEvent.click(screen.getByText("Hết hiệu lực (0)"));
  fireEvent.click(screen.getByText("Xóa bộ lọc"));
  expect(screen.getByText("Tạm ngưng")).toBeTruthy();
  expect(screen.queryByText("Dùng ngay")).toBeNull();
  unmount();
});
