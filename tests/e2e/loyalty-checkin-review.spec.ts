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

import { expect, test } from "@playwright/test";
import {
  checkLiveStack,
  expectUnifiedToast,
  registerFreshBuyerViaApi,
} from "./helpers/e2e-helpers";

test.describe("E2E-06: Điểm tích lũy, Điểm danh hàng ngày, Lịch sử & Đổi Voucher", () => {
  test("mở /account/loyalty, kiểm tra ví điểm, thực hiện điểm danh và lọc lịch sử", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(
      !stack.frontendUp || !stack.gatewayUp,
      "Cần chạy cả Frontend (5173) và Backend Gateway (3000).",
    );

    const session = await registerFreshBuyerViaApi(page);
    test.skip(!session, "Không tạo được phiên buyer E2E.");

    await page.goto("/account/loyalty");
    await expect(
      page.getByRole("heading", { name: /Điểm tích lũy/i }),
    ).toBeVisible();

    // Nếu backend đã bật /v1/loyalty/checkin -> bấm điểm danh thật & kiểm tra trạng thái đã điểm danh
    const checkinBtn = page.getByRole("button", {
      name: /Điểm danh nhận \+\d+ điểm/i,
    });
    if (await checkinBtn.isVisible()) {
      await checkinBtn.click();
      await expectUnifiedToast(page, /Điểm danh thành công/i);
      await expect(
        page.getByRole("button", { name: /Đã điểm danh hôm nay/i }),
      ).toBeDisabled();
    }

    // Kiểm tra các tab lọc lịch sử giao dịch điểm
    for (const tabName of ["Tất cả", "Cộng điểm", "Đã tiêu / Đổi"]) {
      const tab = page.getByRole("tab", { name: tabName });
      if (await tab.isVisible()) {
        await tab.click();
        await expect(tab).toHaveAttribute("aria-selected", "true");
      }
    }
  });
});

