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
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import AdminFinancePage from "@/app/admin/finance/page";
import { parseStatement } from "@/features/admin/finance-api";
import { demoFinance } from "@/features/admin/mock";

const request = vi.hoisted(() => vi.fn());
vi.mock("@/lib/api/data-source", () => ({ useMockData: false }));
vi.mock("@/lib/i18n/client", () => {
  const tx = (vi: string) => vi;
  return { useI18n: () => ({ locale: "vi", tx }) };
});
vi.mock("@/features/admin/admin-api", () => ({
  adminRequest: request,
  adminGetSettlementReceipts: async () => ({ bankAccountKey: "test-bank" }),
}));

describe("Admin wallets", () => {
  beforeEach(() => {
    request.mockReset();
    const { dashboard, withdrawals } = demoFinance(1, "");
    request.mockImplementation(async (path: string) => {
      if (path.endsWith("/dashboard")) return dashboard;
      if (path.includes("/withdrawals?")) return withdrawals;
      if (path.endsWith("/bank-statement"))
        return {
          matchedCount: 0,
          discrepancyCount: 1,
          differenceVnd: 120000,
          truncated: false,
          discrepancies: [
            {
              reference: "FT001",
              reason: "UNRECORDED",
              expected: null,
              actual: { direction: "IN", amountVnd: 120000 },
            },
          ],
        };
      return {};
    });
  });
  it("separates simulated payouts and confirms before making any decision", async () => {
    render(<AdminFinancePage />);
    fireEvent.click(await screen.findByText("Duyệt mô phỏng"));
    expect(request).toHaveBeenCalledTimes(2);
    fireEvent.click(screen.getByText("Xác nhận chi mô phỏng"));
    await screen.findByText("Đã chi mô phỏng. Không chuyển tiền thật.");
    expect(request).toHaveBeenCalledWith(
      "/v1/admin/settlements/withdrawals/demo-001/approve",
      expect.objectContaining({
        method: "POST",
        body: "{}",
        headers: { "Idempotency-Key": expect.any(String) },
      }),
    );
  });
  it("sends a trimmed rejection reason", async () => {
    render(<AdminFinancePage />);
    fireEvent.click(await screen.findByRole("button", { name: "Từ chối" }));
    fireEvent.change(screen.getByLabelText("Lý do từ chối"), {
      target: { value: " Sai thông tin " },
    });
    fireEvent.click(screen.getByText("Xác nhận từ chối"));
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(
        "/v1/admin/settlements/withdrawals/demo-001/reject",
        expect.objectContaining({
          body: JSON.stringify({ reason: "Sai thông tin" }),
        }),
      ),
    );
  });
  it("validates pasted rows and reports unmatched bank transfers", async () => {
    expect(() => parseStatement("A,IN,1\nA,OUT,2")).toThrow(/trùng/);
    expect(() => parseStatement("A,IN,-2")).toThrow(/nguyên dương/);
    render(<AdminFinancePage />);
    fireEvent.click(screen.getByText("Đối chiếu sao kê ngân hàng"));
    fireEvent.change(screen.getByLabelText("Từ lúc"), {
      target: { value: "2026-12-01T00:00" },
    });
    fireEvent.change(screen.getByLabelText("Đến trước"), {
      target: { value: "2026-12-02T00:00" },
    });
    fireEvent.change(screen.getByLabelText("Giao dịch trên sao kê"), {
      target: { value: "FT001\tIN\t120000" },
    });
    fireEvent.click(screen.getByText("Đối chiếu sao kê"));
    await screen.findByText(/FT001 · Chưa ghi sổ/);
    const call = request.mock.calls.find(([path]) =>
      path.endsWith("/bank-statement"),
    );
    expect(JSON.parse(call?.[1].body)).toMatchObject({
      bankAccountKey: "test-bank",
      lines: [{ reference: "FT001", direction: "IN", amountVnd: 120000 }],
    });
  });
  it("retries a failed load", async () => {
    request.mockRejectedValueOnce(new Error("offline"));
    render(<AdminFinancePage />);
    fireEvent.click(await screen.findByRole("button", { name: "Thử lại" }));
    expect(await screen.findByText("Dòng tiền sàn")).toBeVisible();
  });
});
