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

test.describe("E2E-05: Vòng đời Đơn hàng, Giả lập vận chuyển & Khiếu nại/Hoàn tiền", () => {
  test("xác minh màn hình Đơn mua, Carrier Simulator và Admin Disputes", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(
      !stack.frontendUp || !stack.gatewayUp,
      "Cần chạy cả Frontend (5173) và Backend Gateway (3000).",
    );

    const buyer = await loginViaApi(page, E2E_ACCOUNTS.buyer);
    if (buyer) {
      await page.goto("/account/orders");
      await expect(page.locator("main").first()).toBeVisible();
    }

    await page.goto("/carrier-simulator");
    await expect(page.locator("main").first()).toBeVisible();

    const admin = await loginViaApi(page, E2E_ACCOUNTS.admin);
    if (admin) {
      await page.goto("/admin/disputes");
      await expect(page.locator("main").first()).toBeVisible();
    }
  });
});

