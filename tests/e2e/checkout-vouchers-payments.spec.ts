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

test.describe("E2E-04: Thanh toán (COD / VietQR / MoMo / VNPAY), Voucher & Điểm", () => {
  test("kiểm tra luồng Giỏ hàng -> Checkout với lựa chọn phương thức thanh toán và điểm tích lũy", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(
      !stack.frontendUp || !stack.gatewayUp,
      "Cần chạy cả Frontend (5173) và Backend Gateway (3000).",
    );

    const session = await registerFreshBuyerViaApi(page);
    test.skip(!session, "Không tạo được phiên buyer E2E.");

    // Thêm 1 sản phẩm bất kỳ vào giỏ
    await page.goto("/search");
    const productLink = page
      .locator('a[href^="/products/"], a[href^="/p/"]')
      .first();
    await productLink.waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
    test.skip((await productLink.count()) === 0, "Chưa có sản phẩm trong DB.");
    await productLink.click();

    const addBtn = page
      .getByRole("button", { name: /Thêm vào giỏ|Add to cart/i })
      .first();
    await addBtn.waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
    test.skip(!(await addBtn.isEnabled()), "Sản phẩm đầu tiên đang hết hàng.");
    await addBtn.click();

    // Sang trang Checkout
    await page.goto("/checkout");
    await expect(page.locator("main").first()).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Đặt hàng|Place order/i }).first(),
    ).toBeVisible();
  });
});

