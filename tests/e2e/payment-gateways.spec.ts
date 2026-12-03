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
import { checkLiveStack } from "./helpers/e2e-helpers";

test.describe("Luồng 13: Các màn hình Cổng thanh toán (VietQR / MoMo / VNPAY / Kết quả)", () => {
  for (const route of [
    "/checkout/payment/bank-transfer",
    "/checkout/payment/momo",
    "/checkout/payment/vnpay",
    "/checkout/result",
    "/orders/success",
  ]) {
    test(`màn hình thanh toán ${route} hiển thị sạch và không crash`, async ({
      page,
    }) => {
      const stack = await checkLiveStack();
      test.skip(!stack.frontendUp, "Frontend chưa chạy tại 5173.");

      await page.goto(route);
      await expect(page.locator("body")).toBeVisible();
      await expect(page.locator("text=Application error")).toHaveCount(0);
    });
  }
});

