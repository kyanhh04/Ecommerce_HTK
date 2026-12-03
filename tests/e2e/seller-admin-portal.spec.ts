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
} from "./helpers/e2e-helpers";

test.describe("Luồng 23, 24, 25: Toàn bộ Cổng Quản trị Admin (12 phân hệ)", () => {
  test("truy cập đầy đủ 12 phân hệ Admin bao gồm Giao dịch, Đối soát, Theme, i18n và Loyalty", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(
      !stack.frontendUp || !stack.gatewayUp,
      "Cần chạy cả Frontend (5173) và Backend Gateway (3000).",
    );

    const admin = await loginViaApi(page, E2E_ACCOUNTS.admin);
    test.skip(!admin, "Chưa có tài khoản admin seed để test Admin portal.");

    for (const route of [
      "/admin",
      "/admin/users",
      "/admin/shops",
      "/admin/categories",
      "/admin/banners",
      "/admin/vouchers",
      "/admin/loyalty",
      "/admin/disputes",
      "/admin/transactions",
      "/admin/reconciliation",
      "/admin/theme",
      "/admin/i18n",
    ]) {
      await page.goto(route);
      await expect(page.locator("main").first()).toBeVisible();
    }

    // Xác minh riêng /admin/loyalty có autocomplete user & ngưỡng hạng
    await page.goto("/admin/loyalty");
    await expect(
      page.getByText(/Quản lý điểm tích lũy và hạng thành viên/i),
    ).toBeVisible();
    await expect(
      page.getByLabel(/Tìm người dùng \(email, SĐT hoặc tên\)/i),
    ).toBeVisible();
  });
});
