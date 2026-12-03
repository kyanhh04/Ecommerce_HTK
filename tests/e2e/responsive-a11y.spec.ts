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

const CORE_ROUTES = [
  "/",
  "/search",
  "/shops",
  "/vouchers",
  "/cart",
  "/checkout",
  "/messages",
  "/login",
  "/register",
  "/account",
  "/account/loyalty",
  "/account/orders",
];

test.describe("Luồng 25: Responsive (360px / 1280px), Mobile Filter Drawer & A11y", () => {
  for (const route of CORE_ROUTES) {
    test(`không tràn ngang trên viewport hiện tại ở trang ${route}`, async ({
      page,
    }) => {
      const stack = await checkLiveStack();
      test.skip(!stack.frontendUp, "Frontend chưa chạy tại 5173.");

      await page.goto(route);
      await page.waitForLoadState("domcontentloaded");

      const overflowPx = await page.evaluate(() => {
        return (
          document.documentElement.scrollWidth -
          document.documentElement.clientWidth
        );
      });
      expect(overflowPx).toBeLessThanOrEqual(2);
    });
  }

  test("mở/đóng Mobile Filter Drawer trên /search khi màn hình <= 820px bằng nút & phím Esc", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(!stack.frontendUp, "Frontend chưa chạy tại 5173.");

    const vp = page.viewportSize();
    test.skip(!vp || vp.width > 820, "Chỉ áp dụng trên viewport mobile <= 820px.");

    await page.goto("/search");
    const filterBtn = page.locator("button.search-mobile-filter-btn");
    await expect(filterBtn).toBeVisible();

    await filterBtn.click();
    const sidebar = page.locator("aside.search-filter-sidebar");
    await expect(sidebar).toHaveClass(/is-mobile-open/);

    await page.keyboard.press("Escape");
    await expect(sidebar).not.toHaveClass(/is-mobile-open/);
  });

  test("điều hướng tìm kiếm bằng bàn phím (Enter) và icon-only buttons có aria-label", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(!stack.frontendUp, "Frontend chưa chạy tại 5173.");

    await page.goto("/");
    const cartLink = page.locator("a.craft-cart-btn");
    await expect(cartLink).toHaveAttribute("aria-label", /.+/);

    const searchInput = page.locator("input.craft-search-input");
    await searchInput.focus();
    await page.keyboard.type("gốm");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/(search|products\?search=)/);
  });
});
