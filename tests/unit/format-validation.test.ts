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
import { formatDateLocale, formatVnd, slugify } from "../../src/lib/format";
import {
  normalizePhone,
  validateNewPassword,
  validatePhone,
} from "../../src/lib/validation";

describe("format & validation helpers", () => {
  it("formats VND currency, dates, and Vietnamese slugs accurately", () => {
    expect(formatVnd(1_250_000).replace(/\s/g, "")).toBe("1.250.000₫");
    expect(formatDateLocale("2026-11-28T00:00:00.000Z", "vi")).toMatch(
      /28\/11\/2026/,
    );
    expect(slugify("Áo Khoác Gió Đen - Mẫu Mới 2026!")).toBe(
      "ao-khoac-gio-den-mau-moi-2026",
    );
  });

  it("normalizes and validates Vietnamese mobile phone numbers", () => {
    expect(normalizePhone(" 0987.654-321 ")).toBe("0987654321");
    expect(validatePhone("0987654321")).toBeNull();
    expect(validatePhone("0351 234 567")).toBeNull();
    expect(validatePhone("")).toContain("Vui lòng nhập số điện thoại");
    expect(validatePhone("09876")).toContain("đủ 10 số");
    expect(validatePhone("0123456789")).toContain("Đầu số điện thoại chưa hợp lệ");
    expect(validatePhone("1234567890")).toContain("bắt đầu bằng số 0");
    expect(validatePhone("09876abcde")).toContain("chỉ được chứa chữ số");
  });

  it("validates password policy matching backend rules", () => {
    expect(validateNewPassword("StrongPass@1")).toBeNull();
    expect(validateNewPassword("short@A")).toContain("tối thiểu 8 ký tự");
    expect(validateNewPassword("lowercase@123")).toContain("chữ hoa");
    expect(validateNewPassword("NoSpecialChar123")).toContain("ký tự đặc biệt");
    expect(validateNewPassword("SamePass@1", "SamePass@1")).toContain(
      "phải khác mật khẩu hiện tại",
    );
  });
});

