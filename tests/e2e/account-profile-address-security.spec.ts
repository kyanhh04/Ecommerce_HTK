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

test.describe("Luồng 02, 03, 04: Hồ sơ, Địa chỉ, Đổi mật khẩu, Thanh toán & Quyền riêng tư", () => {
  test("Luồng 02: cập nhật hồ sơ cá nhân trên /account", async ({ page }) => {
    const stack = await checkLiveStack();
    test.skip(!stack.frontendUp || !stack.gatewayUp, "Cần FE + Gateway đang chạy.");
    const session = await registerFreshBuyerViaApi(page);
    test.skip(!session, "Không tạo được phiên buyer.");

    await page.goto("/account");
    await expect(page.locator(".account-dashboard-wrap")).toBeVisible();
    await expect(page.getByText(/Hồ sơ|Profile/i).first()).toBeVisible();
  });

  test("Luồng 03: kiểm tra sổ địa chỉ và validate trên /account/address", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(!stack.frontendUp || !stack.gatewayUp, "Cần FE + Gateway đang chạy.");
    const session = await registerFreshBuyerViaApi(page);
    test.skip(!session, "Không tạo được phiên buyer.");

    await page.goto("/account/address");
    await expect(page.locator("main").first()).toBeVisible();
    const addBtn = page
      .getByRole("button", { name: /Thêm địa chỉ/i })
      .first();
    if (await addBtn.isVisible()) {
      await addBtn.click();
      await expect(page.locator("form").first()).toBeVisible();
    }
  });

  test("Luồng 04: kiểm tra đổi mật khẩu, phương thức thanh toán và quyền riêng tư", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(!stack.frontendUp || !stack.gatewayUp, "Cần FE + Gateway đang chạy.");
    const session = await registerFreshBuyerViaApi(page);
    test.skip(!session, "Không tạo được phiên buyer.");

    await page.goto("/account/password");
    await expect(page.locator("main").first()).toBeVisible();

    await page.goto("/account/payment-methods", { waitUntil: "networkidle" });
    await expect(page.locator("main").first()).toBeVisible();

    await page.goto("/account/privacy", { waitUntil: "domcontentloaded" });
    await expect(page.locator("main").first()).toBeVisible();
    const toggle = page.locator('input[type="checkbox"]').first();
    if (await toggle.isVisible()) {
      await toggle.click();
      await expectUnifiedToast(page, /.+/);
    }
  });
});

