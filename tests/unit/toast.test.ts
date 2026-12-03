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
  showToast,
  subscribeToToasts,
  toast,
  type ToastBusEvent,
} from "../../src/lib/toast";

describe("unified toast bus (src/lib/toast.ts)", () => {
  it("emits ADD events with cleaned message and inferred success/error tone", () => {
    const events: ToastBusEvent[] = [];
    const unsubscribe = subscribeToToasts((e) => events.push(e));

    showToast("✓ Đã thêm vào giỏ");
    showToast("❌ Không thể cập nhật danh sách yêu thích");
    toast.info("Thông tin chung", {
      description: "Chi tiết phụ",
      action: { label: "Xem giỏ hàng", href: "/cart" },
    });
    toast.dismiss();

    unsubscribe();

    expect(events).toHaveLength(4);
    expect(events[0]).toMatchObject({
      type: "ADD",
      item: {
        message: "Đã thêm vào giỏ",
        tone: "success",
        durationMs: 3000,
      },
    });
    expect(events[1]).toMatchObject({
      type: "ADD",
      item: {
        message: "Không thể cập nhật danh sách yêu thích",
        tone: "error",
      },
    });
    expect(events[2]).toMatchObject({
      type: "ADD",
      item: {
        message: "Thông tin chung",
        description: "Chi tiết phụ",
        tone: "default",
        action: { label: "Xem giỏ hàng", href: "/cart" },
      },
    });
    expect(events[3]).toEqual({ type: "DISMISS", id: undefined });
  });

  it("ignores empty or symbol-only messages", () => {
    const events: ToastBusEvent[] = [];
    const unsubscribe = subscribeToToasts((e) => events.push(e));

    expect(showToast("   ")).toBe("");
    expect(showToast("✓ ✅")).toBe("");

    unsubscribe();
    expect(events).toHaveLength(0);
  });
});

