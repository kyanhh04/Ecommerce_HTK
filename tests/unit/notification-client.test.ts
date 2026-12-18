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

import { describe, expect, it } from "vitest";
import {
  getNotificationMeta,
  type AppNotification,
} from "../../src/features/notification/notification-client";

function makeNotif(messageKey: string, shopOrderId?: string): AppNotification {
  return {
    notificationId: "n-1",
    checkoutId: "chk-1",
    shopOrderId,
    messageKey,
    params: {},
    message: "Test message",
    locale: "vi",
    createdAt: "2026-11-28T00:00:00.000Z",
    readAt: null,
  };
}

describe("getNotificationMeta (order, payment, voucher, loyalty sync)", () => {
  it("uses the internal action and never follows an external campaign URL", () => {
    const item = makeNotif("notifications.campaign");
    item.params = {
      title: "Ưu đãi",
      body: "Nội dung",
      href: "/account/vouchers",
    };
    expect(getNotificationMeta(item, "vi").href).toBe("/account/vouchers");
    item.params.href = "//external.invalid";
    expect(getNotificationMeta(item, "vi").href).toBe("/account/notifications");
  });

  it("maps order and payment notification keys to order detail routes", () => {
    const orderId = "11111111-2222-3333-4444-555555555555";
    expect(
      getNotificationMeta(
        makeNotif("notifications.order.delivered", orderId),
        "vi",
      ),
    ).toMatchObject({
      title: "Giao hàng thành công",
      category: "ORDERS",
      href: `/orders/${orderId}`,
      shortOrderId: "#11111111",
    });

    expect(
      getNotificationMeta(makeNotif("notifications.refunded", orderId), "en"),
    ).toMatchObject({
      title: "Refund processed",
      category: "PAYMENT",
    });
  });

  it("maps all backend loyalty event message keys to /account/loyalty", () => {
    const keys = [
      ["notifications.loyalty.loyalty_expiring", "Điểm tích lũy sắp hết hạn"],
      ["notifications.loyalty.loyalty_unlocked", "Điểm tích lũy đã khả dụng"],
      [
        "notifications.loyalty.loyalty_tier_up",
        "Chúc mừng thăng hạng thành viên",
      ],
      [
        "notifications.loyalty.loyalty_redeemed",
        "Đổi điểm lấy voucher thành công",
      ],
      [
        "notifications.loyalty.loyalty_admin_adjust",
        "Cập nhật số dư điểm tích lũy",
      ],
    ] as const;

    for (const [key, expectedTitle] of keys) {
      const meta = getNotificationMeta(makeNotif(key), "vi");
      expect(meta.title).toBe(expectedTitle);
      expect(meta.href).toBe("/account/loyalty");
    }
  });
});
