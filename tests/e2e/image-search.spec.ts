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

test.describe("Luồng 07: Tìm kiếm bằng hình ảnh (Image Search)", () => {
  test("mở chế độ tìm kiếm hình ảnh tại /search?mode=image và kiểm tra panel tải ảnh", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(!stack.frontendUp, "Frontend chưa chạy tại 5173.");

    await page.goto("/search?mode=image");
    await expect(page.locator(".search-container")).toBeVisible();
    const fileInput = page.locator('input[type="file"]').first();
    await expect(fileInput).toBeAttached();
  });
});

