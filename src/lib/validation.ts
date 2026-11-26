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

const SPECIAL_CHAR_REGEX = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/;
const UPPERCASE_REGEX = /[A-Z]/;

/** Strip whitespace, dots, and hyphens from a phone input string. */
export function normalizePhone(value: string): string {
  return value.trim().replace(/[\s.-]/g, "");
}

/** Validate a 10-digit Vietnamese mobile number. Returns an error string or null. */
export function validatePhone(
  value: string,
  locale: "vi" | "en" = "vi",
): string | null {
  const isEn = locale === "en";
  const cleaned = normalizePhone(value);
  if (!cleaned) {
    return isEn ? "Please enter a phone number." : "Vui lòng nhập số điện thoại.";
  }
  if (!/^[0-9]+$/.test(cleaned)) {
    return isEn
      ? "Phone number must contain digits only."
      : "Số điện thoại chỉ được chứa chữ số.";
  }
  if (!cleaned.startsWith("0")) {
    return isEn
      ? "Phone number must start with 0."
      : "Số điện thoại cần bắt đầu bằng số 0.";
  }
  if (cleaned.length !== 10) {
    return isEn
      ? "Phone number must be 10 digits."
      : "Số điện thoại cần đủ 10 số.";
  }
  if (!/^0[35789][0-9]{8}$/.test(cleaned)) {
    return isEn
      ? "Invalid phone prefix (supports 03, 05, 07, 08, 09)."
      : "Đầu số điện thoại chưa hợp lệ (hỗ trợ đầu số 03, 05, 07, 08, 09).";
  }
  return null;
}

/** Validate new password matching backend ChangePasswordDto rules. */
export function validateNewPassword(
  password: string,
  currentPassword?: string,
  locale: "vi" | "en" = "vi",
): string | null {
  const isEn = locale === "en";
  if (!password) {
    return isEn ? "Please enter a new password." : "Vui lòng nhập mật khẩu mới.";
  }
  if (password.length < 8) {
    return isEn
      ? "New password must be at least 8 characters."
      : "Mật khẩu mới cần tối thiểu 8 ký tự.";
  }
  if (new TextEncoder().encode(password).length > 72) {
    return isEn
      ? "New password must be at most 72 bytes."
      : "Mật khẩu mới tối đa 72 byte.";
  }
  if (!UPPERCASE_REGEX.test(password)) {
    return isEn
      ? "New password must contain at least 1 uppercase letter (A-Z)."
      : "Mật khẩu mới cần ít nhất 1 chữ hoa (A-Z).";
  }
  if (!SPECIAL_CHAR_REGEX.test(password)) {
    return isEn
      ? "New password must contain at least 1 special character."
      : "Mật khẩu mới cần ít nhất 1 ký tự đặc biệt.";
  }
  if (currentPassword && password === currentPassword) {
    return isEn
      ? "New password must be different from the current password."
      : "Mật khẩu mới phải khác mật khẩu hiện tại.";
  }
  return null;
}

