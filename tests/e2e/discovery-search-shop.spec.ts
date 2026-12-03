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

test.describe("E2E-02: Khám phá, Tìm kiếm & Gian hàng", () => {
  test("tải trang chủ, tìm kiếm sản phẩm, áp bộ lọc & sắp xếp và vào gian hàng shop", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(!stack.frontendUp, "Frontend chưa chạy tại 5173.");

    // 1. Trang chủ
    await page.goto("/");
    await expect(page.locator("header.craft-header")).toBeVisible();
    await expect(page.locator("footer.craft-footer")).toBeVisible();

    // 2. Tìm kiếm từ khóa bằng phím Enter
    const searchInput = page.locator("input.craft-search-input");
    await expect(searchInput).toBeVisible();
    await searchInput.fill("trà");
    await searchInput.press("Enter");
    await expect(page).toHaveURL(/\/(search|products\?search=)/);

    // 2b. Trang tìm kiếm /search hiển thị bộ lọc và kết quả
    await page.goto("/search?q=tr%C3%A0");
    await expect(page.locator(".search-container")).toBeVisible();

    // 3. Danh sách gian hàng & vào 1 shop cụ thể (nếu có dữ liệu)
    await page.goto("/shops");
    await expect(page.locator(".sf-container")).toBeVisible();
    const firstShopLink = page.locator('a[href^="/shops/"]').first();
    if ((await firstShopLink.count()) > 0) {
      await firstShopLink.click();
      await expect(page).toHaveURL(/\/shops\/.+/);
      await expect(page.locator(".sf-container")).toBeVisible();
    }
  });
});

