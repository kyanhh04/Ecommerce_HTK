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
import { describe, expect, it, vi } from "vitest";
import { BankTransferPaymentView } from "@/features/payment/bank-transfer-payment-view";
import {
  fetchPaymentStatus,
  simulateConfirmPayment,
} from "@/features/payment/payment-client";

const router = vi.hoisted(() => ({ replace: vi.fn() }));
const translate = vi.hoisted(() => ({ tx: (vi: string) => vi }));
vi.mock("next/navigation", () => ({
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams("paymentId=demo"),
}));
vi.mock("@/lib/i18n/client", () => ({ useI18n: () => translate }));
vi.mock("@/features/order/cart-client", () => ({ clearCart: vi.fn() }));
vi.mock("@/features/order/data", () => ({
  getCheckout: vi.fn().mockResolvedValue(null),
}));
vi.mock("@/features/payment/payment-client", () => ({
  fetchPaymentStatus: vi.fn(),
  simulateConfirmPayment: vi.fn(),
  getPendingOrderSnapshot: () => null,
}));

const session = {
  paymentId: "demo",
  checkoutId: "checkout",
  provider: "BANK_VIETQR",
  status: "PENDING",
  method: "BANK_TRANSFER",
  amountVnd: 300000,
  action: {
    kind: "BANK_TRANSFER",
    accountNumber: "0012345678",
    accountHolder: "HTK",
    bankName: "Demo",
    transferContent: "HTK123",
    amountVnd: 300000,
    expiresAt: "2099-01-01T00:00:00.000Z",
    qrImageUrl: "https://img.vietqr.io/image/test.png",
  },
} as const;
describe("Bank transfer demo", () => {
  it("shows one marketplace QR and a clearly labelled simulation separate from the bank", async () => {
    vi.mocked(fetchPaymentStatus).mockResolvedValue(session);
    vi.mocked(simulateConfirmPayment).mockResolvedValue({
      ...session,
      status: "SUCCEEDED",
    });
    render(<BankTransferPaymentView />);
    expect(await screen.findByRole("img")).toHaveAttribute(
      "src",
      session.action.qrImageUrl,
    );
    expect(screen.getByRole("note")).toHaveTextContent("tiền thật");
    fireEvent.click(
      screen.getByRole("button", { name: "Mô phỏng thanh toán" }),
    );
    await waitFor(() =>
      expect(simulateConfirmPayment).toHaveBeenCalledWith("demo"),
    );
    await waitFor(() =>
      expect(router.replace).toHaveBeenCalledWith(
        expect.stringContaining("status=SUCCEEDED"),
      ),
    );
  });

  it("does not invent a QR or offer payment after expiry", async () => {
    vi.mocked(fetchPaymentStatus).mockResolvedValue({
      ...session,
      status: "EXPIRED",
    });
    render(<BankTransferPaymentView />);
    await screen.findByRole("alert");
    expect(screen.queryByRole("img")).toBeNull();
    expect(
      screen.queryByRole("button", { name: "Mô phỏng thanh toán" }),
    ).toBeNull();
  });
});
