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

import { describe, expect, it, vi } from "vitest";
import { translateVoucherTitle } from "@/features/admin/translate-voucher-title";

const { pipeline, translate } = vi.hoisted(() => ({
  pipeline: vi.fn(),
  translate: vi.fn(),
}));

vi.mock("@huggingface/transformers", () => ({ env: {}, pipeline }));

describe("translateVoucherTitle", () => {
  it("preserves the actual discount and threshold without downloading a model", async () => {
    await expect(translateVoucherTitle("Giảm 100.000đ cho đơn từ 500k")).resolves.toBe(
      "Save 100,000 VND on orders of 500,000 VND or more",
    );
    expect(pipeline).not.toHaveBeenCalled();
  });

  it("can retry a failed model download and translates the actual custom title", async () => {
    const title = "Quà tặng dành cho khách hàng mới";
    pipeline.mockRejectedValueOnce(new Error("offline")).mockResolvedValueOnce(translate);
    translate.mockResolvedValueOnce([{ translation_text: "Gifts for new customers" }]);

    await expect(translateVoucherTitle(title)).rejects.toThrow("offline");
    await expect(translateVoucherTitle(title)).resolves.toBe("Gifts for new customers");
    expect(translate).toHaveBeenCalledWith(title);
  });
});
