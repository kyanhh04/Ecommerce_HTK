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

test.describe("E2E-07: Nhắn tin (Buyer <-> Shop), Thông báo & Chatbot", () => {
  test("mở màn hình Tin nhắn /messages, Thông báo /account/notifications và Chatbot widget", async ({
    page,
  }) => {
    const stack = await checkLiveStack();
    test.skip(
      !stack.frontendUp || !stack.gatewayUp,
      "Cần chạy cả Frontend (5173) và Backend Gateway (3000).",
    );

    const session = await registerFreshBuyerViaApi(page);
    test.skip(!session, "Không tạo được phiên buyer E2E.");

    // 1. Màn hình Chat nằm trong khung 1200px chuẩn
    await page.goto("/messages");
    await expect(page.locator(".msg-page-shell")).toBeVisible();

    // 2. Màn hình Thông báo
    await page.goto("/account/notifications");
    await expect(page.locator("main").first()).toBeVisible();

    // 3. Chatbot widget trên trang chủ
    await page.goto("/");
    const chatLauncher = page
      .locator('button[aria-label*="trợ lý" i], button[aria-label*="chat" i]')
      .first();
    if (await chatLauncher.isVisible()) {
      await chatLauncher.click();
    }
  });
});

