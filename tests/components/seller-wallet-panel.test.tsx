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
import { SellerWalletPanel } from "@/features/seller/seller-wallet-panel";
import { gatewayRequest } from "@/lib/api/client";

vi.mock("@/lib/api/data-source", () => ({ useMockData: false }));
vi.mock("@/features/user/auth-client", () => ({
  getSessionAccessToken: () => "seller",
}));
vi.mock("@/lib/api/client", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api/client")>()),
  gatewayRequest: vi.fn(),
}));

const api = vi.mocked(gatewayRequest);
const props = {
  shopId: "11111111-1111-4111-8111-111111111111",
  active: true,
  locale: "vi" as const,
  tx: (vi: string) => vi,
};
const root = "/v1/seller/settlements/wallet/" + props.shopId;
const summary = {
  payoutMode: "SIMULATOR",
  maxWithdrawalVnd: 95000,
  availableVnd: 98000,
  pendingVnd: 100000,
  heldVnd: 0,
  withdrawingVnd: 0,
  paidVnd: 0,
  debtVnd: 0,
};
const withdrawal = {
  id: "abcd1234",
  amountVnd: 95000,
  status: "SIMULATED",
  createdAt: "2026-12-24T00:00:00Z",
};

describe("Seller wallet", () => {
  beforeEach(() => {
    api.mockReset();
  });

  it("uses the server limit, retries a lost response with the same key and shows simulated payout", async () => {
    let submitted = 0;
    api.mockImplementation(async (path, options) => {
      if (options?.method === "POST") {
        if (++submitted === 1) throw Error("timeout");
        return withdrawal;
      }
      if (path === root) return summary;
      if (path.startsWith(root + "/history")) return { items: [] };
      return {
        items: submitted === 2 ? [withdrawal] : [],
        total: submitted === 2 ? 1 : 0,
      };
    });
    render(<SellerWalletPanel {...props} />);
    const input = await screen.findByLabelText("Số tiền rút (đồng)");
    const button = screen.getByRole("button", { name: "Rút tiền mô phỏng" });
    fireEvent.change(input, { target: { value: "98000" } });
    fireEvent.click(button);
    expect(screen.getByRole("alert")).toHaveTextContent("Nhập số nguyên");
    expect(submitted).toBe(0);
    fireEvent.click(screen.getByRole("button", { name: "Tối đa" }));
    expect(input).toHaveValue("95000");
    fireEvent.click(button);
    await screen.findByText(/Chưa xác nhận được yêu cầu/);
    fireEvent.click(button);
    await screen.findByText("Đã chi mô phỏng");
    const posts = api.mock.calls.filter(
      ([, options]) => options?.method === "POST",
    );
    expect(posts).toHaveLength(2);
    expect(posts[0][0]).toBe(root + "/withdrawals");
    expect(posts[0][1]).toMatchObject({
      body: '{"amountVnd":95000}',
      accessToken: "seller",
      idempotencyKey: expect.any(String),
    });
    expect(posts[1][1]?.idempotencyKey).toBe(posts[0][1]?.idempotencyKey);
  });

  it("does not offer simulated withdrawals on an inactive shop or derive funds from sales", async () => {
    api.mockImplementation(async (path) =>
      path === root ? summary : { items: [], total: 0 },
    );
    render(<SellerWalletPanel {...props} active={false} />);
    await screen.findByText("Gian hàng hiện chưa thể gửi yêu cầu rút tiền.");
    expect(
      screen.queryByRole("button", { name: "Rút tiền mô phỏng" }),
    ).toBeNull();
    expect(screen.getByText(/98\.000/)).toBeVisible();
  });

  it("lets the seller retry a failed wallet request", async () => {
    api.mockRejectedValueOnce(Error("timeout"));
    api.mockImplementation(async (path) =>
      path === root ? summary : { items: [], total: 0 },
    );
    render(<SellerWalletPanel {...props} />);
    fireEvent.click(await screen.findByRole("button", { name: "Thử lại" }));
    await waitFor(() =>
      expect(
        screen.getByText("Chưa có biến động số dư trên trang này."),
      ).toBeVisible(),
    );
  });
});
