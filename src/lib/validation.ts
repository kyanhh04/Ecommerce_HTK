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

import {
  PHONE_COUNTRIES,
  type PhoneCountryOption,
} from "./phone-countries";

export { PHONE_COUNTRIES, type PhoneCountryOption };

const SPECIAL_CHAR_REGEX = /[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/;
const UPPERCASE_REGEX = /[A-Z]/;

export function getPhoneCountryByCode(code: string): PhoneCountryOption {
  return (
    PHONE_COUNTRIES.find((c) => c.code === code) ?? PHONE_COUNTRIES[0]
  );
}

/**
 * Maximum digits allowed to be typed into the national input box for a country.
 * If the country uses a trunk '0' prefix and the user starts typing with '0'
 * (e.g. VN "0912345678"), allow maxDigits + 1 (10 for VN); otherwise maxDigits (9 for VN).
 */
export function getPhoneInputMaxLength(
  countryCode: string,
  currentDigits: string,
): number {
  const country = getPhoneCountryByCode(countryCode);
  if (country.allowLeadingZero && currentDigits.startsWith("0")) {
    return country.maxDigits + 1;
  }
  return country.maxDigits;
}

/** Parse a stored phone (E.164 or local VN 0xxxxxxxxx) into country code + national digits. */
export function parseInternationalPhone(phone: string): {
  countryCode: string;
  nationalNumber: string;
} {
  const cleaned = normalizePhone(phone);
  if (!cleaned) {
    return { countryCode: "VN", nationalNumber: "" };
  }
  if (cleaned.startsWith("+")) {
    const sortedByDialLength = [...PHONE_COUNTRIES].sort(
      (a, b) => b.dialCode.length - a.dialCode.length,
    );
    for (const country of sortedByDialLength) {
      if (cleaned.startsWith(country.dialCode)) {
        const rest = cleaned.slice(country.dialCode.length).replace(/\D/g, "");
        return { countryCode: country.code, nationalNumber: rest };
      }
    }
    return {
      countryCode: "VN",
      nationalNumber: cleaned.replace(/\D/g, ""),
    };
  }
  const digits = cleaned.replace(/\D/g, "");
  if (digits.startsWith("0") && digits.length === 10) {
    return { countryCode: "VN", nationalNumber: digits.slice(1) };
  }
  return { countryCode: "VN", nationalNumber: digits };
}

/** Normalize national input + country into E.164 format (e.g. "+84912345678"). */
export function normalizeInternationalPhone(
  nationalInput: string,
  countryCode: string,
): string {
  const country = getPhoneCountryByCode(countryCode);
  let digits = nationalInput.replace(/\D/g, "");
  if (country.allowLeadingZero && digits.startsWith("0")) {
    digits = digits.slice(1);
  }
  if (!digits) return "";
  return `${country.dialCode}${digits}`;
}

/** Validate national phone input for the selected country. Returns error message or null. */
export function validateInternationalPhone(
  nationalInput: string,
  countryCode: string,
  locale: "vi" | "en" = "vi",
): string | null {
  const isEn = locale === "en";
  const country = getPhoneCountryByCode(countryCode);
  const rawDigits = nationalInput.trim().replace(/[\s.-]/g, "");
  if (!rawDigits) {
    return isEn ? "Please enter a phone number." : "Vui lòng nhập số điện thoại.";
  }
  if (!/^[0-9]+$/.test(rawDigits)) {
    return isEn
      ? "Phone number must contain digits only."
      : "Số điện thoại chỉ được chứa chữ số.";
  }
  const nationalDigits =
    country.allowLeadingZero && rawDigits.startsWith("0")
      ? rawDigits.slice(1)
      : rawDigits;

  if (
    nationalDigits.length < country.minDigits ||
    nationalDigits.length > country.maxDigits
  ) {
    const countryName = isEn ? country.nameEn : country.nameVi;
    if (country.minDigits === country.maxDigits) {
      return isEn
        ? `${countryName} (${country.dialCode}) requires ${country.maxDigits} digits.`
        : `Số điện thoại ${countryName} (${country.dialCode}) cần đủ ${country.maxDigits} chữ số (hoặc ${country.allowLeadingZero ? country.maxDigits + 1 : country.maxDigits} số nếu có số 0 đầu).`;
    }
    return isEn
      ? `${countryName} (${country.dialCode}) requires ${country.minDigits}–${country.maxDigits} digits.`
      : `Số điện thoại ${countryName} (${country.dialCode}) cần từ ${country.minDigits} đến ${country.maxDigits} chữ số.`;
  }

  if (country.nationalPattern && !country.nationalPattern.test(nationalDigits)) {
    return isEn
      ? "Invalid Vietnam mobile prefix (supports 3, 5, 7, 8, 9)."
      : "Đầu số Việt Nam chưa hợp lệ (hỗ trợ đầu số 03, 05, 07, 08, 09).";
  }

  return null;
}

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

