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
  E2E_ACCOUNTS,
  loginViaApi,
  registerFreshBuyerViaApi,
} from "./helpers/e2e-helpers";

test.describe("Luồng 21 & 22: Đăng ký mở Shop & Kênh Người bán (Seller Center)", () => {
  test("Luồng 21: Buyer mở trang đăng ký gian hàng /seller/register", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(!stack.frontendUp || !stack.gatewayUp, "Cần FE + Gateway đang chạy.");
    const session = await registerFreshBuyerViaApi(page);
    test.skip(!session, "Không tạo được phiên buyer.");

    await page.goto("/seller/register");
    await expect(page.locator("form, main").first()).toBeVisible();
  });

  test("Luồng 22: Seller truy cập /seller, /seller/products và /seller/orders", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(!stack.frontendUp || !stack.gatewayUp, "Cần FE + Gateway đang chạy.");
    const seller = await loginViaApi(page, E2E_ACCOUNTS.seller);
    test.skip(!seller, "Chưa có tài khoản seller seed.");

    for (const route of ["/seller", "/seller/products", "/seller/orders"]) {
      await page.goto(route);
      await expect(page.locator(".sc-shell, main").first()).toBeVisible();
    }
  });
});

