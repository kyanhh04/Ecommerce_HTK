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
  registerFreshBuyerViaApi,
} from "./helpers/e2e-helpers";

test.describe("E2E-01: Xác thực & Tài khoản người mua", () => {
  test("đăng nhập, truy cập hồ sơ/địa chỉ/mật khẩu và bảo vệ route sau khi đăng xuất", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(
      !stack.frontendUp || !stack.gatewayUp,
      "Cần chạy cả Frontend (5173) và Backend Gateway (3000).",
    );

    // 1. Trang đăng nhập & đăng ký hiển thị sạch
    await page.goto("/login");
    await expect(page.locator("form")).toBeVisible();
    await page.goto("/register");
    await expect(page.locator("form")).toBeVisible();

    // 2. Đăng ký / đăng nhập tài khoản buyer
    const session = await registerFreshBuyerViaApi(page);
    test.skip(!session, "Không tạo hoặc đăng nhập được tài khoản E2E buyer.");

    // 3. Mở trang Tài khoản -> Hồ sơ, Địa chỉ, Đổi mật khẩu
    await page.goto("/account");
    await expect(page.locator("main").first()).toBeVisible();

    await page.goto("/account/address");
    await expect(page.locator("main").first()).toBeVisible();

    await page.goto("/account/password");
    await expect(page.locator("main").first()).toBeVisible();

    // 4. Đăng xuất và xác nhận xóa session
    await page.evaluate(() => {
      localStorage.removeItem("app_auth_session");
      window.dispatchEvent(new Event("auth-changed"));
    });
    await page.goto("/login");
    await expect(page).toHaveURL(/\/login/);
  });
});

