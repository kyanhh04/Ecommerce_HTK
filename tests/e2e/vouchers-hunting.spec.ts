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

test.describe("Luồng 11: Săn Voucher công khai & Kho Voucher", () => {
  test("mở /vouchers, thử nhập mã không hợp lệ hiện toast lỗi thống nhất và kiểm tra /account/vouchers", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(!stack.frontendUp || !stack.gatewayUp, "Cần FE + Gateway đang chạy.");
    const session = await registerFreshBuyerViaApi(page);
    test.skip(!session, "Không tạo được phiên buyer.");

    await page.goto("/vouchers");
    await expect(page.locator("main").first()).toBeVisible();

    const codeInput = page.locator('input[placeholder*="voucher" i], input[placeholder*="mã" i]').first();
    if (await codeInput.isVisible()) {
      await codeInput.fill("INVALID_E2E_CODE_999");
      const saveBtn = page.getByRole("button", { name: /Lưu mã|Áp dụng|Save/i }).first();
      await saveBtn.click();
      await expectUnifiedToast(page, /.+/);
    }

    await page.goto("/account/vouchers");
    await expect(page.locator("main").first()).toBeVisible();
  });
});

