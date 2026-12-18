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
import AdminReconciliationPage from "@/app/admin/reconciliation/page";
import type {
  AdminSettlementPosition,
  AdminSettlementReceipt,
} from "@/features/admin/types";

const adminGetSettlementPositionsMock = vi.fn();
const adminGetSettlementReceiptsMock = vi.fn();
const adminGetSettlementShopOrderMock = vi.fn();
const adminCreateSettlementReceiptMock = vi.fn();
const adminAllocateSettlementReceiptMock = vi.fn();
const adminSettlementShopOrderActionMock = vi.fn();

vi.mock("@/lib/i18n/client", () => {
  const tx = (viText: string) => viText;
  return { useI18n: () => ({ locale: "vi", tx }) };
});

vi.mock("@/features/admin/admin-api", () => ({
  adminGetSettlementPositions: (...args: unknown[]) =>
    adminGetSettlementPositionsMock(...args),
  adminGetSettlementReceipts: (...args: unknown[]) =>
    adminGetSettlementReceiptsMock(...args),
  adminGetSettlementShopOrder: (...args: unknown[]) =>
    adminGetSettlementShopOrderMock(...args),
  adminCreateSettlementReceipt: (...args: unknown[]) =>
    adminCreateSettlementReceiptMock(...args),
  adminAllocateSettlementReceipt: (...args: unknown[]) =>
    adminAllocateSettlementReceiptMock(...args),
  adminSettlementShopOrderAction: (...args: unknown[]) =>
    adminSettlementShopOrderActionMock(...args),
}));

const sampleOnlinePosition: AdminSettlementPosition = {
  shopOrderId: "11111111-1111-4111-8111-111111111111",
  checkoutId: "22222222-2222-4222-8222-222222222222",
  shopId: "33333333-3333-4333-8333-333333333333",
  channel: "ONLINE",
  provider: "MOMO",
  sourceAccountKey: "momo-merchant-1",
  carrierProvider: "GHN",
  carrierAccountKey: "ghn-acc-1",
  state: "OPEN",
  manualHold: false,
  version: 1,
  buyerPayableVnd: 200_000,
  platformSubsidyVnd: 20_000,
  carrierFeeVnd: 30_000,
  grossReceivedVnd: 0,
  netReceivedVnd: 0,
  providerFeeVnd: 2_000,
  platformFundedVnd: 0,
  sellerPaidVnd: 0,
  carrierPaidVnd: 0,
};

const sampleProviderReceipt: AdminSettlementReceipt = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  kind: "PROVIDER",
  provider: "MOMO",
  sourceAccountKey: "momo-merchant-1",
  bankAccountKey: "htk-settlement-bank-local",
  reference: "FT261213001",
  amountVnd: 250_000,
  allocatedVnd: 0,
  evidenceRef: "UNC-001",
  receivedAt: "2026-12-13T05:00:00.000Z",
  actorId: "99999999-9999-4999-8999-999999999999",
};

const sampleTreasuryReceipt: AdminSettlementReceipt = {
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  kind: "TREASURY",
  provider: "PLATFORM",
  sourceAccountKey: "platform-treasury",
  bankAccountKey: "htk-settlement-bank-local",
  reference: "TR261213001",
  amountVnd: 50_000,
  allocatedVnd: 0,
  evidenceRef: "TR-001",
  receivedAt: "2026-12-13T06:00:00.000Z",
  actorId: "99999999-9999-4999-8999-999999999999",
};

beforeEach(() => {
  vi.clearAllMocks();
  adminGetSettlementPositionsMock.mockResolvedValue({
    total: 1,
    page: 1,
    pageSize: 30,
    items: [sampleOnlinePosition],
  });
  adminGetSettlementReceiptsMock.mockResolvedValue({
    items: [],
    page: 1,
    pageSize: 30,
  });
  adminCreateSettlementReceiptMock.mockResolvedValue({
    receiptId: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
  });
  adminAllocateSettlementReceiptMock.mockResolvedValue({
    allocationId: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
  });
});

describe("<AdminReconciliationPage /> receipt & allocation flows", () => {
  it("suggests sources from positions when no receipts exist and creates a receipt", async () => {
    render(<AdminReconciliationPage />);

    const receiptsTab = await screen.findByRole("button", {
      name: /Chứng từ tiền về \(0\)/,
    });
    fireEvent.click(receiptsTab);

    const quickSourceSelect = await screen.findByLabelText(
      /Chọn nhanh nguồn tiền/,
    );
    const option = within(quickSourceSelect).getByRole("option", {
      name: /MOMO · momo-merchant-1/,
    }) as HTMLOptionElement;
    fireEvent.change(quickSourceSelect, { target: { value: option.value } });

    expect(screen.getByLabelText("Mã đơn vị chuyển tiền")).toHaveValue("MOMO");
    expect(screen.getByLabelText("Mã tài khoản nguồn")).toHaveValue(
      "momo-merchant-1",
    );
    expect(screen.getByLabelText("Mã tài khoản nhận")).toHaveValue(
      "htk-settlement-bank-local",
    );

    fireEvent.change(screen.getByLabelText("Mã giao dịch ngân hàng"), {
      target: { value: "FT261213999" },
    });
    fireEvent.change(screen.getByLabelText("Số tiền nhận (VNĐ)"), {
      target: { value: "200000" },
    });
    fireEvent.change(screen.getByLabelText(/Ngày giờ nhận \(UTC\+7\)/), {
      target: { value: "2024-12-13T10:00" },
    });
    fireEvent.change(screen.getByLabelText("Mã hoặc link chứng từ"), {
      target: { value: "UNC-999" },
    });

    fireEvent.click(
      screen.getByRole("button", { name: "Lưu chứng từ tiền về" }),
    );

    await waitFor(() => {
      expect(adminCreateSettlementReceiptMock).toHaveBeenCalledWith(
        expect.objectContaining({
          kind: "PROVIDER",
          provider: "MOMO",
          sourceAccountKey: "momo-merchant-1",
          bankAccountKey: "htk-settlement-bank-local",
          reference: "FT261213999",
          amountVnd: 200000,
          evidenceRef: "UNC-999",
        }),
      );
    });
  });

  it("fills a first receipt from configured accounts and a Vietnamese Excel row", async () => {
    adminGetSettlementPositionsMock.mockResolvedValue({ items: [] });
    adminGetSettlementReceiptsMock.mockResolvedValue({
      items: [],
      bankAccountKey: "bank-1",
      providerAccountKey: "merchant-1",
    });
    render(<AdminReconciliationPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Chứng từ tiền về \(0\)/ }));
    const quick = screen.getByLabelText("Chọn nhanh nguồn tiền");
    const option = within(quick).getByRole("option", { name: /MOMO · merchant-1/ });
    fireEvent.change(quick, { target: { value: option.getAttribute("value") } });
    expect(screen.getByLabelText("Mã tài khoản nhận")).toHaveAttribute("readonly");
    const ref = screen.getByLabelText("Mã giao dịch ngân hàng");
    fireEvent.paste(ref, {
      clipboardData: { getData: () => "FT123\t1.250.000 ₫\t13/12/2024 10:05\r\n" },
    });
    expect(ref).toHaveValue("FT123");
    expect(screen.getByLabelText("Số tiền nhận (VNĐ)")).toHaveValue("1.250.000");
    fireEvent.change(screen.getByLabelText("Mã hoặc link chứng từ"), {
      target: { value: "UNC-1" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Lưu chứng từ tiền về" }));
    await waitFor(() => expect(adminCreateSettlementReceiptMock).toHaveBeenCalledWith({
      kind: "PROVIDER",
      provider: "MOMO",
      sourceAccountKey: "merchant-1",
      bankAccountKey: "bank-1",
      reference: "FT123",
      amountVnd: 1250000,
      receivedAt: "2024-12-13T03:05:00.000Z",
      evidenceRef: "UNC-1",
    }));
  });

  it("preserves existing values on invalid paste and flags duplicate references and decimals", async () => {
    adminGetSettlementReceiptsMock.mockResolvedValue({ items: [sampleProviderReceipt] });
    render(<AdminReconciliationPage />);
    fireEvent.click(await screen.findByRole("button", { name: /Chứng từ tiền về \(1\)/ }));
    const ref = screen.getByLabelText("Mã giao dịch ngân hàng");
    fireEvent.change(ref, { target: { value: "FT1" } });
    fireEvent.paste(ref, {
      clipboardData: { getData: () => "FT2\t100000\t31/02/2024 10:05" },
    });
    expect(ref).toHaveValue("FT1");
    expect(screen.getByText(/Dán 3 ô trên cùng một dòng/)).toBeVisible();
    fireEvent.change(ref, { target: { value: sampleProviderReceipt.reference } });
    expect(screen.getByText(/Mã này đã được ghi nhận/)).toBeVisible();
    fireEvent.change(ref, { target: { value: "FT3" } });
    fireEvent.change(screen.getByLabelText("Số tiền nhận (VNĐ)"), { target: { value: "12,50" } });
    expect(screen.getByText(/Nhập số tiền nguyên lớn hơn 0/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Lưu chứng từ tiền về" })).toBeDisabled();
  });

  it("opens allocation modal, computes grossVnd = netVnd + feeWithheldVnd, and submits allocation", async () => {
    adminGetSettlementReceiptsMock.mockResolvedValue({
      items: [sampleProviderReceipt],
      page: 1,
      pageSize: 30,
    });

    render(<AdminReconciliationPage />);

    const receiptsTab = await screen.findByRole("button", {
      name: /Chứng từ tiền về \(1\)/,
    });
    fireEvent.click(receiptsTab);

    fireEvent.click(screen.getByRole("button", { name: "Phân bổ" }));

    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByLabelText("Shop Order UUID")).toHaveValue(
      sampleOnlinePosition.shopOrderId,
    );

    fireEvent.change(
      within(dialog).getByLabelText("Số tiền thực nhận (netVnd)"),
      { target: { value: "198000" } },
    );
    fireEvent.change(
      within(dialog).getByLabelText("Phí khấu trừ (feeWithheldVnd)"),
      { target: { value: "2000" } },
    );

    expect(
      within(dialog).getByLabelText("Tổng ghi có vào đơn (grossVnd)"),
    ).toHaveValue("200.000\u00a0₫");

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Xác nhận phân bổ" }),
    );

    await waitFor(() => {
      expect(adminAllocateSettlementReceiptMock).toHaveBeenCalledWith(
        sampleProviderReceipt.id,
        {
          shopOrderId: sampleOnlinePosition.shopOrderId,
          kind: "RECEIVABLE",
          netVnd: 198000,
          feeWithheldVnd: 2000,
          grossVnd: 200000,
        },
      );
    });
  });

  it("auto-fills PLATFORM for TREASURY and locks feeWithheldVnd to 0 when allocating FUNDING", async () => {
    adminGetSettlementReceiptsMock.mockResolvedValue({
      items: [sampleTreasuryReceipt],
      page: 1,
      pageSize: 30,
    });

    render(<AdminReconciliationPage />);

    const receiptsTab = await screen.findByRole("button", {
      name: /Chứng từ tiền về \(1\)/,
    });
    fireEvent.click(receiptsTab);

    fireEvent.change(screen.getByLabelText("Loại nguồn"), {
      target: { value: "TREASURY" },
    });
    expect(screen.getByLabelText("Mã đơn vị chuyển tiền")).toHaveValue(
      "PLATFORM",
    );
    expect(screen.getByLabelText("Mã tài khoản nguồn")).toHaveValue(
      "platform-treasury",
    );

    fireEvent.click(screen.getByRole("button", { name: "Phân bổ" }));

    const dialog = await screen.findByRole("dialog");
    const feeInput = within(dialog).getByLabelText(
      "Phí khấu trừ (feeWithheldVnd)",
    );
    expect(feeInput).toBeDisabled();
    expect(feeInput).toHaveValue(0);

    fireEvent.click(
      within(dialog).getByRole("button", { name: "Xác nhận phân bổ" }),
    );

    await waitFor(() => {
      expect(adminAllocateSettlementReceiptMock).toHaveBeenCalledWith(
        sampleTreasuryReceipt.id,
        {
          shopOrderId: sampleOnlinePosition.shopOrderId,
          kind: "FUNDING",
          netVnd: 22000,
          feeWithheldVnd: 0,
          grossVnd: 22000,
        },
      );
    });
  });
});
