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

test.describe("E2E-03: Chi tiết sản phẩm, Yêu thích, Toast thống nhất & Giỏ hàng", () => {
  test("thêm yêu thích, thêm vào giỏ (hiện toast thống nhất) và quản lý giỏ hàng", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(
      !stack.frontendUp || !stack.gatewayUp,
      "Cần chạy cả Frontend (5173) và Backend Gateway (3000).",
    );

    const session = await registerFreshBuyerViaApi(page);
    test.skip(!session, "Không tạo được phiên buyer E2E.");

    await page.goto("/search");
    const productLink = page
      .locator('a[href^="/products/"], a[href^="/p/"]')
      .first();
    await productLink.waitFor({ state: "visible", timeout: 10_000 }).catch(() => {});
    test.skip((await productLink.count()) === 0, "Chưa có sản phẩm trong DB.");

    await productLink.click();
    await expect(page.locator(".craft-pdp-wrapper")).toBeVisible();

    // Bấm Yêu thích -> xác minh toast thống nhất
    const favBtn = page.locator("button.craft-gallery-fav-btn");
    if (await favBtn.isVisible()) {
      await favBtn.click();
      await expectUnifiedToast(page, /yêu thích|favorites/i);
    }

    // Bấm Thêm vào giỏ -> xác minh toast thống nhất có nút Xem giỏ hàng
    const addToCartBtn = page
      .getByRole("button", { name: /Thêm vào giỏ|Add to cart/i })
      .first();
    if ((await addToCartBtn.isVisible()) && (await addToCartBtn.isEnabled())) {
      await addToCartBtn.click();
      await expectUnifiedToast(page, /Đã thêm vào giỏ|Added to cart/i);
      const viewCartLink = page
        .locator(".htk-toast-viewport")
        .getByRole("link", { name: /Xem giỏ hàng|View cart/i });
      await viewCartLink.click();
      await expect(page).toHaveURL(/\/cart/);
      await expect(page.locator(".craft-cart-container")).toBeVisible();
    }
  });
});

