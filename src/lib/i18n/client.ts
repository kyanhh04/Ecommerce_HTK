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

"use client";

import { useCallback, useSyncExternalStore } from "react";

export type SupportedLocale = "vi" | "en";

export interface LocaleOption {
  code: SupportedLocale;
  label: string;
  flag: string;
}

export const SUPPORTED_LOCALES: LocaleOption[] = [
  { code: "vi", label: "Tiếng Việt", flag: "VI" },
  { code: "en", label: "English", flag: "EN" },
];

export const LOCALE_STORAGE_KEY = "app_locale";
export const LOCALE_COOKIE_NAME = "locale";

const CATEGORY_EN_MAP: Record<string, string> = {
  "Gốm sứ & Thủ công": "Ceramics & Crafts",
  "Nông sản & Đặc sản": "Produce & Specialties",
  "Nhà cửa & Đời sống": "Home & Living",
  "Giày dép & Sneaker": "Footwear & Sneakers",
  "Mỹ phẩm tự nhiên": "Natural Cosmetics",
  "Sách & Văn phòng phẩm": "Books & Stationery",
  "Thiết bị gia dụng": "Home Appliances",
  "Thể thao & Du lịch": "Sports & Travel",
  "Thời trang nam": "Men's Fashion",
  "Thời trang nữ": "Women's Fashion",
  "Điện thoại & Phụ kiện": "Phones & Accessories",
  "Thời trang": "Fashion",
  "Phụ kiện": "Accessories",
  "Điện tử": "Electronics",
  "Nhà cửa": "Home",
  "Giày dép": "Footwear",
  "Sách": "Books",
};

const runtimeBundles: Partial<Record<SupportedLocale, Record<string, string>>> = {};
const fetchingBundles: Partial<Record<SupportedLocale, boolean>> = {};

/**
 * Common UI dictionary for instant client rendering
 */
export const UI_DICTIONARY: Record<SupportedLocale, Record<string, string>> = {
  vi: {
    "header.seller_channel": "Kênh Người Bán",
    "header.pending_shop": "Gian hàng chờ duyệt",
    "header.register_shop": "Đăng ký mở gian hàng",
    "header.connect": "Kết nối",
    "header.hotline": "Hotline hỗ trợ: 1900 6868",
    "header.notifications": "Thông báo",
    "header.help": "Trợ giúp",
    "header.login_register": "Đăng nhập / Đăng ký",
    "header.my_account": "Tài khoản của tôi",
    "header.my_orders": "Đơn mua",
    "header.logout": "Đăng xuất",
    "header.admin_portal": "Trang quản trị",
    "header.search_placeholder": "Tìm sản phẩm, thương hiệu hoặc gian hàng uy tín...",
    "header.search_btn": "Tìm kiếm",
    "header.cart": "Giỏ hàng",
    "header.language": "Tiếng Việt",
    "header.select_language": "Chọn ngôn ngữ",
    "header.recent_searches": "Tìm kiếm gần đây",
    "header.clear_all": "Xóa tất cả",
    "header.keyword_suggestions": "Gợi ý từ khóa phù hợp",
    "header.trending_searches": "Xu hướng tìm kiếm",
    "header.suggested_shops": "Gian hàng gợi ý",
    "header.suggested_products": "Sản phẩm đề xuất",
    "header.featured_suggestions": "Gợi ý nổi bật cho bạn",
    "header.loading": "Đang tải...",
    "header.no_results": "Không tìm thấy sản phẩm phù hợp với \"{query}\".",
    "header.search_hint": "Nhập tên sản phẩm hoặc danh mục để xem gợi ý.",
    "header.view_all_results": "Xem tất cả kết quả cho \"{query}\" →",
    "header.view_cart": "Xem giỏ hàng",
    "header.open_admin": "Truy cập Trang Quản Trị",
    "footer.aria": "Chân trang",
    "footer.brand_desc":
      "Nền tảng thương mại điện tử đa người bán uy tín tại Việt Nam. Kết nối trực tiếp xưởng sản xuất và người tiêu dùng với cơ chế bảo vệ tối đa.",
    "footer.carrier_label": "Đối tác chuyển phát:",
    "footer.useful_links": "Liên kết hữu ích",
    "footer.about_us": "Về chúng tôi",
    "footer.review_policy": "Chính sách kiểm duyệt",
    "footer.operating_rules": "Quy chế hoạt động",
    "footer.customers_partners": "Khách hàng & Đối tác",
    "footer.cod_support": "Hỗ trợ COD",
    "footer.for_sellers": "Dành cho người bán",
    "footer.contact_support": "Liên hệ trợ giúp",
    "footer.inspection_title": "Cam kết đồng kiểm",
    "footer.inspection_desc":
      "Người mua có quyền kiểm tra ngoại quan và bật nguồn thử sản phẩm trước khi thanh toán tiền mặt cho shipper.",
    "footer.buyer_protection_badge": "BẢO VỆ NGƯỜI MUA 100%",
    "footer.copyright": "© 2026 HTK SHOP Marketplace. All rights reserved.",
    "footer.privacy_policy": "Chính sách bảo mật",
    "footer.terms": "Điều khoản sử dụng",
    "common.loading": "Đang tải...",
    "common.back_home": "Quay lại trang chủ",
    "common.save": "Lưu",
    "common.cancel": "Hủy",
    "common.confirm": "Xác nhận",
    "common.close": "Đóng",
    "common.search": "Tìm kiếm",
    "common.all": "Tất cả",
    "common.retry": "Thử lại",
  },
  en: {
    "header.seller_channel": "Seller Center",
    "header.pending_shop": "Shop Pending Review",
    "header.register_shop": "Open a Shop",
    "header.connect": "Connect",
    "header.hotline": "Support Hotline: 1900 6868",
    "header.notifications": "Notifications",
    "header.help": "Help",
    "header.login_register": "Sign in / Register",
    "header.my_account": "My Account",
    "header.my_orders": "My Orders",
    "header.logout": "Log out",
    "header.admin_portal": "Admin Portal",
    "header.search_placeholder": "Search products, brands or reputable shops...",
    "header.search_btn": "Search",
    "header.cart": "Cart",
    "header.language": "English",
    "header.select_language": "Select language",
    "header.recent_searches": "Recent searches",
    "header.clear_all": "Clear all",
    "header.keyword_suggestions": "Matching keyword suggestions",
    "header.trending_searches": "Trending searches",
    "header.suggested_shops": "Suggested shops",
    "header.suggested_products": "Recommended products",
    "header.featured_suggestions": "Featured picks for you",
    "header.loading": "Loading...",
    "header.no_results": "No products found matching \"{query}\".",
    "header.search_hint": "Enter a product name or category to see suggestions.",
    "header.view_all_results": "View all results for \"{query}\" →",
    "header.view_cart": "View cart",
    "header.open_admin": "Open Admin Portal",
    "footer.aria": "Footer",
    "footer.brand_desc":
      "A trusted multi-seller e-commerce marketplace in Vietnam. Connecting producers directly with consumers with full buyer protection.",
    "footer.carrier_label": "Shipping partners:",
    "footer.useful_links": "Useful Links",
    "footer.about_us": "About Us",
    "footer.review_policy": "Moderation Policy",
    "footer.operating_rules": "Operating Terms",
    "footer.customers_partners": "Customers & Partners",
    "footer.cod_support": "COD Support",
    "footer.for_sellers": "For Sellers",
    "footer.contact_support": "Contact Support",
    "footer.inspection_title": "Package Inspection Guarantee",
    "footer.inspection_desc":
      "Buyers can inspect the package appearance and test the product before paying cash to the courier.",
    "footer.buyer_protection_badge": "100% BUYER PROTECTION",
    "footer.copyright": "© 2026 HTK SHOP Marketplace. All rights reserved.",
    "footer.privacy_policy": "Privacy Policy",
    "footer.terms": "Terms of Use",
    "common.loading": "Loading...",
    "common.back_home": "Back to home",
    "common.save": "Save",
    "common.cancel": "Cancel",
    "common.confirm": "Confirm",
    "common.close": "Close",
    "common.search": "Search",
    "common.all": "All",
    "common.retry": "Retry",
  },
};

function interpolate(
  template: string,
  params?: Record<string, string | number>,
): string {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (_, name: string) =>
    params[name] !== undefined ? String(params[name]) : `{${name}}`,
  );
}

export async function loadRuntimeI18nBundle(
  locale: SupportedLocale,
): Promise<void> {
  if (
    typeof window === "undefined" ||
    runtimeBundles[locale] ||
    fetchingBundles[locale]
  ) {
    return;
  }
  fetchingBundles[locale] = true;
  try {
    const res = await fetch(`/v1/i18n/bundles/${locale}`, {
      cache: "no-store",
    });
    if (!res.ok) return;
    const data = (await res.json()) as { messages?: Record<string, string> };
    if (data?.messages && typeof data.messages === "object") {
      runtimeBundles[locale] = data.messages;
      window.dispatchEvent(new Event("locale-changed"));
    }
  } catch {
    // Keep bundled dictionary fallback
  } finally {
    fetchingBundles[locale] = false;
  }
}

/**
 * Returns the currently active locale from localStorage or default 'vi'
 */
export function getStoredLocale(): SupportedLocale {
  if (typeof window === "undefined") return "vi";
  try {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored === "vi" || stored === "en") return stored;

    // Fallback: check cookie
    const match = document.cookie.match(new RegExp(`(^|;\\s*)${LOCALE_COOKIE_NAME}=([^;]*)`));
    if (match && (match[2] === "vi" || match[2] === "en")) {
      return match[2] as SupportedLocale;
    }
  } catch {
    // ignore
  }
  return "vi";
}

/**
 * Saves and sets the active locale, notifying all components & backend requests
 */
export function setStoredLocale(locale: SupportedLocale): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
    document.cookie = `${LOCALE_COOKIE_NAME}=${locale}; path=/; max-age=31536000; SameSite=Lax`;
    document.documentElement.lang = locale;
    window.dispatchEvent(new Event("locale-changed"));
    void loadRuntimeI18nBundle(locale);
  } catch {
    // ignore
  }
}

/**
 * Subscribes to locale changes across components
 */
export function subscribeToLocale(callback: () => void): () => void {
  if (typeof window === "undefined") return () => { };
  window.addEventListener("locale-changed", callback);
  window.addEventListener("storage", callback);
  return () => {
    window.removeEventListener("locale-changed", callback);
    window.removeEventListener("storage", callback);
  };
}

export function getLocaleSnapshot(): string {
  return getStoredLocale();
}

export function getLocaleServerSnapshot(): string {
  return "vi";
}

/**
 * Translates a key for the given or current locale
 */
export function translate(
  key: string,
  locale?: SupportedLocale,
  paramsOrFallback?: Record<string, string | number> | string,
): string {
  const current = locale || getStoredLocale();
  const params =
    typeof paramsOrFallback === "object" && paramsOrFallback !== null
      ? paramsOrFallback
      : undefined;
  const fallback =
    typeof paramsOrFallback === "string" ? paramsOrFallback : undefined;

  const runtime = runtimeBundles[current];
  if (runtime && runtime[key]) {
    return interpolate(runtime[key], params);
  }
  const dict = UI_DICTIONARY[current];
  if (dict && dict[key]) {
    return interpolate(dict[key], params);
  }
  return fallback || key;
}

/**
 * Translates well-known database category names into English when locale === "en".
 */
export function translateCategoryName(
  name: string,
  locale: SupportedLocale,
): string {
  if (locale !== "en") return name;
  return CATEGORY_EN_MAP[name] ?? name;
}

/**
 * Hydration-safe React hook returning active locale, setter, dictionary `t`, and bilingual `tx`.
 */
export function useI18n() {
  const rawLocale = useSyncExternalStore(
    subscribeToLocale,
    getLocaleSnapshot,
    getLocaleServerSnapshot,
  );
  const locale: SupportedLocale = rawLocale === "en" ? "en" : "vi";

  const setLocale = useCallback((next: SupportedLocale) => {
    setStoredLocale(next);
  }, []);

  const t = useCallback(
    (key: string, paramsOrFallback?: Record<string, string | number> | string) =>
      translate(key, locale, paramsOrFallback),
    [locale],
  );

  const tx = useCallback(
    (viText: string, enText: string) => (locale === "en" ? enText : viText),
    [locale],
  );

  return { locale, setLocale, t, tx };
}

