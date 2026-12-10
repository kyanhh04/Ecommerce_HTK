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

import React, { useState, useMemo, useEffect, useRef, useCallback, useSyncExternalStore } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogoutConfirmModal } from "@/components/logout-confirm-modal";
import { getStoredSession, logoutUser } from "@/features/user/auth-client";
import { isAdminSession } from "@/features/user/role-policy";
import { useIsAdminSession } from "@/features/user/use-role-policy";
import {
  fetchFavorites as fetchFavoritesApi,
  removeFavorite as removeFavoriteApi,
  type FavoriteProductItem,
} from "@/features/user/favorites-client";
import {
  getPersonalizationServerSnapshot,
  getPersonalizationSnapshot,
  setPersonalizationEnabled,
  subscribePersonalizationPreference,
} from "@/features/catalog/recommendation-client";
import { authFetch } from "@/lib/api/client";
import { uploadMedia } from "@/lib/api/media";
import { formatVnd } from "@/lib/format";
import { toast as globalToast } from "@/lib/toast";
import { useI18n, type SupportedLocale } from "@/lib/i18n/client";
import {
  PHONE_COUNTRIES,
  getPhoneCountryByCode,
  getPhoneInputMaxLength,
  normalizeInternationalPhone,
  normalizePhone,
  parseInternationalPhone,
  validateInternationalPhone,
  validateNewPassword,
  validatePhone,
} from "@/lib/validation";
import type { User } from "@/features/user/types";
import {
  cancelOrder,
  getCheckout,
  getMyLoyaltyWallet,
  listLoyaltyRewards,
} from "@/features/order/data";
import {
  claimReviewBonusPoints,
  dismissExpiryNotification,
  getExpiryNotificationStatus,
  markExpiryNotificationRead,
} from "@/features/order/loyalty-extras";
import { LoyaltyWalletView } from "./loyalty-wallet-view";
import {
  getProviderDisplayName,
  getShipmentStatusLabel,
  listBuyerShipments,
  loadVietnamLocations,
  VIETNAM_PROVINCES,
  type ShipmentView,
  type VietnamProvinceNode,
} from "@/features/shipping/shipping-client";
import type {
  LoyaltyRewardItem,
  LoyaltyWalletSummary,
  ShopOrderSummary,
} from "@/features/order/types";
import {
  formatVoucherExpiry,
  formatVoucherHeadline,
  formatVoucherSubtitle,
  getMyVoucherWallet,
  isFreeshipVoucher,
  saveVoucherByCode,
} from "@/features/promotion/voucher-client";
import {
  deleteNotification as deleteNotificationApi,
  fetchNotifications as fetchNotificationsApi,
  fetchUnreadNotificationCount,
  formatNotificationMessage,
  getNotificationMeta,
  markAllNotificationsAsRead,
  markNotificationAsRead,
  NOTIFICATIONS_CHANGED_EVENT,
} from "@/features/notification/notification-client";
import "@/styles/account-dashboard.css";

export interface RealAddressItem {
  id: string;
  receiverName: string;
  phone: string;
  province: string;
  district: string;
  ward: string;
  streetAddress: string;
  isDefault: boolean;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: "ORDERS" | "PROMO" | "SYSTEM";
  createdAt: string;
  isRead: boolean;
  href?: string;
}

export interface VoucherItem {
  code: string;
  title: string;
  category: "FREESHIP" | "DISCOUNT" | "EXPIRED";
  expiresAt?: string;
}

function parseGender(gender?: string | null): "Nam" | "Nữ" | "Khác" {
  if (gender === "FEMALE" || (gender as string) === "Nữ") return "Nữ";
  if (gender === "OTHER" || (gender as string) === "Khác") return "Khác";
  return "Nam";
}

function toApiGender(gender: "Nam" | "Nữ" | "Khác"): "MALE" | "FEMALE" | "OTHER" {
  if (gender === "Nữ") return "FEMALE";
  if (gender === "Khác") return "OTHER";
  return "MALE";
}

function parseDob(dob?: string | null): { day: string; month: string; year: string } {
  if (dob) {
    const parts = dob.split("T")[0].split("-");
    if (parts.length === 3 && parts[0] && parts[1] && parts[2]) {
      return {
        year: parts[0],
        month: parts[1].padStart(2, "0"),
        day: parts[2].padStart(2, "0"),
      };
    }
    const d = new Date(dob);
    if (!isNaN(d.getTime())) {
      return {
        day: String(d.getDate()).padStart(2, "0"),
        month: String(d.getMonth() + 1).padStart(2, "0"),
        year: String(d.getFullYear()),
      };
    }
  }
  return { day: "", month: "", year: "" };
}

export type AccountSidebarTab =
  | "profile"
  | "address"
  | "password"
  | "privacy"
  | "orders"
  | "notifications"
  | "vouchers"
  | "loyalty"
  | "favorites";

export type OrderFilterTab =
  | "ALL"
  | "WAITING_PAYMENT"
  | "WAITING_CONFIRM"
  | "SHIPPING"
  | "COMPLETED"
  | "RATING"
  | "CANCELLED";

export interface OrderReviewItem {
  rating: number;
  comment: string;
  tags: string[];
  createdAt: string;
}

const STORAGE_KEY_ORDER_REVIEWS = "app_order_reviews";

function getReviewQuickTags(locale: SupportedLocale): string[] {
  if (locale === "en") {
    return [
      "Excellent product quality",
      "Carefully packaged",
      "Fast delivery",
      "Matches description",
      "Great shop service",
    ];
  }
  return [
    "Chất lượng sản phẩm tuyệt vời",
    "Đóng gói cẩn thận",
    "Giao hàng nhanh",
    "Đúng mô tả",
    "Shop phục vụ tốt",
  ];
}

function getRatingLabel(rating: number, locale: SupportedLocale): string {
  const isEn = locale === "en";
  switch (rating) {
    case 1:
      return isEn ? "Terrible" : "Rất tệ";
    case 2:
      return isEn ? "Unsatisfied" : "Không hài lòng";
    case 3:
      return isEn ? "Average" : "Bình thường";
    case 4:
      return isEn ? "Satisfied" : "Hài lòng";
    case 5:
      return isEn ? "Excellent" : "Tuyệt vời";
    default:
      return `${rating}/5`;
  }
}

function mapOrderStatusCategory(status: string, paymentStatus: string): OrderFilterTab {
  const s = status.toUpperCase();
  const p = paymentStatus.toUpperCase();
  if (s.includes("CANCEL")) return "CANCELLED";
  if (s.includes("COMPLETE") || s.includes("DELIVER")) return "COMPLETED";
  if (s.includes("SHIP")) return "SHIPPING";
  if (
    s === "PENDING" &&
    (p === "PENDING" ||
      p === "NOT_STARTED" ||
      p.includes("WAIT") ||
      p.includes("UNPAID") ||
      p === "FAILED")
  ) {
    return "WAITING_PAYMENT";
  }
  return "WAITING_CONFIRM";
}

function formatOrderStatusLabel(status: string, locale: SupportedLocale): string {
  const isEn = locale === "en";
  const s = status.toUpperCase();
  if (s === "CANCELLATION_PENDING") {
    return isEn ? "Cancellation pending" : "Đang xử lý hủy";
  }
  if (s.includes("CANCEL")) return isEn ? "Cancelled" : "Đã hủy";
  if (s.includes("COMPLETE") || s.includes("DELIVER")) {
    return isEn ? "Delivered" : "Đã giao";
  }
  if (s.includes("SHIP")) return isEn ? "Shipping" : "Đang giao";
  if (s === "PACKING") return isEn ? "Packing" : "Đang đóng gói";
  if (s.includes("CONFIRM") || s.includes("PROCESS")) {
    return isEn ? "Confirmed" : "Đã xác nhận";
  }
  if (s.includes("PENDING")) return isEn ? "Pending" : "Chờ xác nhận";
  return status;
}

function formatPaymentStatusLabel(
  paymentStatus: string,
  locale: SupportedLocale,
): string {
  const isEn = locale === "en";
  const p = paymentStatus.toUpperCase();
  if (p === "SUCCEEDED" || p === "COD_COLLECTED" || (p.includes("PAID") && !p.includes("UNPAID"))) {
    return isEn ? "Paid" : "Đã thanh toán";
  }
  if (p === "COD_PENDING" || p === "COD_PARTIALLY_COLLECTED") {
    return isEn ? "Cash on Delivery (COD)" : "Thu hộ khi nhận (COD)";
  }
  if (p === "PENDING") return isEn ? "Awaiting payment" : "Chờ thanh toán";
  if (p.includes("FAIL") || p === "EXPIRED") {
    return isEn ? "Payment failed" : "Thanh toán thất bại";
  }
  if (p.includes("REFUND")) return isEn ? "Refunded" : "Đã hoàn tiền";
  return isEn ? "Unpaid" : "Chưa thanh toán";
}

function formatDateTime(iso: string, locale: SupportedLocale = "vi"): string {
  const d = new Date(iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleDateString(locale === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

interface AccountDashboardViewProps {
  initialSidebarTab?: AccountSidebarTab;
}

const VALID_TABS: AccountSidebarTab[] = [
  "profile",
  "address",
  "password",
  "privacy",
  "orders",
  "notifications",
  "vouchers",
  "loyalty",
  "favorites",
];

const TAB_ROUTE_MAP: Record<AccountSidebarTab, string> = {
  profile: "/account",
  address: "/account/address",
  password: "/account/password",
  privacy: "/account/privacy",
  orders: "/account/orders",
  notifications: "/account/notifications",
  vouchers: "/account/vouchers",
  loyalty: "/account/loyalty",
  favorites: "/account?tab=favorites",
};

function resolveTabFromLocation(
  pathname: string,
  search: string,
  fallback: AccountSidebarTab,
): AccountSidebarTab {
  const tabParam = new URLSearchParams(search).get("tab");
  if (tabParam && VALID_TABS.includes(tabParam as AccountSidebarTab)) {
    return tabParam as AccountSidebarTab;
  }
  const normalized = pathname.replace(/\/+$/, "");
  switch (normalized) {
    case "/account":
      return "profile";
    case "/account/address":
      return "address";
    case "/account/password":
      return "password";
    case "/account/privacy":
      return "privacy";
    case "/account/orders":
      return "orders";
    case "/account/notifications":
      return "notifications";
    case "/account/vouchers":
      return "vouchers";
    case "/account/loyalty":
      return "loyalty";
    default:
      return fallback;
  }
}

function getSidebarLabel(
  tab: AccountSidebarTab,
  locale: SupportedLocale,
): string {
  const isEn = locale === "en";
  switch (tab) {
    case "profile":
      return isEn ? "Profile" : "Hồ sơ";
    case "address":
      return isEn ? "Addresses" : "Địa chỉ";
    case "password":
      return isEn ? "Change Password" : "Đổi mật khẩu";
    case "privacy":
      return isEn ? "Privacy" : "Quyền riêng tư";
    case "orders":
      return isEn ? "My Orders" : "Đơn mua";
    case "notifications":
      return isEn ? "Notifications" : "Thông báo";
    case "vouchers":
      return isEn ? "Voucher Wallet" : "Kho Voucher";
    case "loyalty":
      return isEn ? "Loyalty Points" : "Điểm tích lũy";
    case "favorites":
      return isEn ? "Favorites" : "Yêu thích";
  }
}

const HIDE_REVIEW_NAME_STORAGE_KEY = "app_hide_review_name";
const HIDE_REVIEW_NAME_EVENT = "app:hide-review-name-change";

function getHideReviewNameSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(HIDE_REVIEW_NAME_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

function getHideReviewNameServerSnapshot(): boolean {
  return false;
}

function setHideReviewNamePreference(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      HIDE_REVIEW_NAME_STORAGE_KEY,
      enabled ? "true" : "false",
    );
    window.dispatchEvent(new Event(HIDE_REVIEW_NAME_EVENT));
  } catch {
    // ignore storage errors
  }
}

function subscribeHideReviewName(onStoreChange: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === HIDE_REVIEW_NAME_STORAGE_KEY) {
      onStoreChange();
    }
  };
  window.addEventListener("storage", onStorage);
  window.addEventListener(HIDE_REVIEW_NAME_EVENT, onStoreChange);
  return () => {
    window.removeEventListener("storage", onStorage);
    window.removeEventListener(HIDE_REVIEW_NAME_EVENT, onStoreChange);
  };
}

function maskReviewerName(rawName: string): string {
  const trimmed = rawName.trim();
  if (!trimmed) return "N***g";
  const chars = Array.from(trimmed);
  if (chars.length <= 2) return `${chars[0]}***`;
  return `${chars[0]}***${chars[chars.length - 1]}`;
}

function OtpSixInput({
  value,
  onChange,
  onComplete,
  disabled = false,
  ariaLabelPrefix,
}: {
  value: string;
  onChange: (next: string) => void;
  onComplete: (code: string) => void;
  disabled?: boolean;
  ariaLabelPrefix: string;
}) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");

  const applyDigits = (nextDigits: string[], focusIndex?: number) => {
    const nextValue = nextDigits.join("").slice(0, 6);
    onChange(nextValue);
    if (typeof focusIndex === "number" && focusIndex >= 0 && focusIndex < 6) {
      inputsRef.current[focusIndex]?.focus();
    }
    if (nextValue.length === 6 && !disabled) {
      onComplete(nextValue);
    }
  };

  return (
    <div className="otp-six-group">
      {digits.map((digit, index) => (
        <input
          aria-label={`${ariaLabelPrefix} ${index + 1}`}
          autoComplete={index === 0 ? "one-time-code" : "off"}
          autoFocus={index === 0}
          className="otp-six-input"
          disabled={disabled}
          inputMode="numeric"
          key={index}
          maxLength={6}
          onChange={(e) => {
            const cleaned = e.target.value.replace(/\D/g, "");
            if (!cleaned) {
              const next = [...digits];
              next[index] = "";
              applyDigits(next);
              return;
            }
            const next = [...digits];
            if (cleaned.length > 1) {
              for (let offset = 0; offset < cleaned.length && index + offset < 6; offset += 1) {
                next[index + offset] = cleaned[offset];
              }
              const nextFocus = Math.min(index + cleaned.length, 5);
              applyDigits(next, nextFocus);
            } else {
              next[index] = cleaned;
              applyDigits(next, index < 5 ? index + 1 : index);
            }
          }}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => {
            if (e.key === "Backspace") {
              e.preventDefault();
              const next = [...digits];
              if (next[index]) {
                next[index] = "";
                applyDigits(next, index);
              } else if (index > 0) {
                next[index - 1] = "";
                applyDigits(next, index - 1);
              }
            } else if (e.key === "ArrowLeft" && index > 0) {
              e.preventDefault();
              inputsRef.current[index - 1]?.focus();
            } else if (e.key === "ArrowRight" && index < 5) {
              e.preventDefault();
              inputsRef.current[index + 1]?.focus();
            }
          }}
          onPaste={(e) => {
            e.preventDefault();
            const pasted = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
            if (!pasted) return;
            const next = Array.from({ length: 6 }, (_, i) => pasted[i] ?? "");
            applyDigits(next, Math.min(pasted.length, 5));
          }}
          ref={(el) => {
            inputsRef.current[index] = el;
          }}
          type="text"
          value={digit}
        />
      ))}
    </div>
  );
}

export function AccountDashboardView({
  initialSidebarTab = "profile",
}: AccountDashboardViewProps) {
  const { locale, tx } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const isAdmin = useIsAdminSession();
  const personalizedRecs = useSyncExternalStore(
    subscribePersonalizationPreference,
    getPersonalizationSnapshot,
    getPersonalizationServerSnapshot,
  );
  const hideNameOnReview = useSyncExternalStore(
    subscribeHideReviewName,
    getHideReviewNameSnapshot,
    getHideReviewNameServerSnapshot,
  );
  const [showDeleteAccountModal, setShowDeleteAccountModal] = useState(false);
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);

  const [activeSidebarTab, setActiveSidebarTab] =
    useState<AccountSidebarTab>(initialSidebarTab);

  const [prevInitialTab, setPrevInitialTab] = useState(initialSidebarTab);
  if (prevInitialTab !== initialSidebarTab) {
    setPrevInitialTab(initialSidebarTab);
    setActiveSidebarTab(initialSidebarTab);
  }

  const [prevPathname, setPrevPathname] = useState(pathname);
  if (prevPathname !== pathname) {
    setPrevPathname(pathname);
    if (pathname) {
      setActiveSidebarTab(
        resolveTabFromLocation(
          pathname,
          typeof window !== "undefined" ? window.location.search : "",
          initialSidebarTab,
        ),
      );
    }
  }

  const handleSelectSidebarTab = useCallback((tab: AccountSidebarTab) => {
    if (
      isAdmin &&
      (tab === "address" ||
        tab === "orders" ||
        tab === "vouchers" ||
        tab === "loyalty" ||
        tab === "favorites")
    ) {
      return;
    }
    setActiveSidebarTab(tab);
    if (typeof window !== "undefined") {
      const targetUrl = TAB_ROUTE_MAP[tab];
      const currentUrl = window.location.pathname + window.location.search;
      if (targetUrl && currentUrl !== targetUrl) {
        window.history.pushState(null, "", targetUrl);
      }
    }
  }, [isAdmin]);

  useEffect(() => {
    const handlePopState = () => {
      setActiveSidebarTab(
        resolveTabFromLocation(
          window.location.pathname,
          window.location.search,
          initialSidebarTab,
        ),
      );
    };
    window.addEventListener("popstate", handlePopState);
    return () => {
      window.removeEventListener("popstate", handlePopState);
    };
  }, [initialSidebarTab]);

  // Unified global toast helper
  const showToast = useCallback((msg: string) => {
    globalToast.show(msg);
  }, []);

  // Phone change modal state
  const [showPhoneModal, setShowPhoneModal] = useState(false);
  const [phoneCountryCode, setPhoneCountryCode] = useState<string>("VN");
  const [tempPhone, setTempPhone] = useState<string>("");
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [isSubmittingPhone, setIsSubmittingPhone] = useState(false);

  // Email change modal state (3 steps: 1 = OTP old email, 2 = enter new email, 3 = OTP new email)
  const [showEmailModal, setShowEmailModal] = useState(false);
  const [emailStep, setEmailStep] = useState<1 | 2 | 3>(1);
  const [emailOtp, setEmailOtp] = useState("");
  const [newEmailOtp, setNewEmailOtp] = useState("");
  const [emailOtpCountdown, setEmailOtpCountdown] = useState(0);
  const [isSendingEmailOtp, setIsSendingEmailOtp] = useState(false);
  const [isVerifyingEmailOtp, setIsVerifyingEmailOtp] = useState(false);
  const [newEmailInput, setNewEmailInput] = useState("");
  const [isSubmittingNewEmail, setIsSubmittingNewEmail] = useState(false);

  useEffect(() => {
    if (emailOtpCountdown <= 0) return;
    const timer = setInterval(() => {
      setEmailOtpCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [emailOtpCountdown]);

  // User session info (hydrated in useEffect to avoid SSR/client mismatch)
  const [sessionUser, setSessionUser] = useState<User | null>(null);
  const [loyaltyWallet, setLoyaltyWallet] =
    useState<LoyaltyWalletSummary | null>(null);
  const [loyaltyRewards, setLoyaltyRewards] = useState<LoyaltyRewardItem[]>([]);
  const [loyaltyLoading, setLoyaltyLoading] = useState(false);
  const [loyaltyError, setLoyaltyError] = useState<string | null>(null);
  const [expiryNotifRev, setExpiryNotifRev] = useState(0);

  const fetchLoyaltyData = useCallback(async () => {
    const stored = getStoredSession();
    const token = stored?.tokens?.accessToken;
    if (!token || isAdminSession(stored)) return;
    setLoyaltyLoading(true);
    setLoyaltyError(null);
    try {
      const [wallet, rewards] = await Promise.all([
        getMyLoyaltyWallet(token),
        listLoyaltyRewards(token).catch(() => null),
      ]);
      if (wallet) {
        setLoyaltyWallet(wallet);
      }
      if (rewards?.items) setLoyaltyRewards(rewards.items);
    } catch (err) {
      setLoyaltyError(
        err instanceof Error
          ? err.message
          : tx(
            "Không thể tải dữ liệu điểm tích lũy.",
            "Could not load loyalty points data.",
          ),
      );
    } finally {
      setLoyaltyLoading(false);
    }
  }, [tx]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchLoyaltyData();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchLoyaltyData]);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const avatarFileInputRef = useRef<HTMLInputElement>(null);
  const [isUploadingAvatar, setIsUploadingAvatar] = useState(false);

  const handleFileSelected = async (file: File) => {
    if (!file) return;

    const MAX_SIZE = 2 * 1024 * 1024;
    if (file.size > MAX_SIZE) {
      showToast(tx("Ảnh tối đa 2 MB.", "Max image size is 2 MB."));
      return;
    }

    const validTypes = ["image/jpeg", "image/png", "image/webp", "image/jpg"];
    if (!validTypes.includes(file.type.toLowerCase())) {
      showToast(
        tx(
          "Chỉ hỗ trợ JPG, PNG hoặc WEBP.",
          "Only JPG, PNG, or WEBP files are supported.",
        ),
      );
      return;
    }

    setIsUploadingAvatar(true);

    try {
      const uploadRes = await uploadMedia(file, "avatars");
      const realUploadedUrl = uploadRes.url;

      const currentSession = getStoredSession();
      if (currentSession?.tokens?.accessToken) {
        const saveRes = await authFetch("/v1/users/me/avatar", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${currentSession.tokens.accessToken}`,
          },
          body: JSON.stringify({ avatarUrl: realUploadedUrl }),
        });
        if (!saveRes.ok) {
          const errData = (await saveRes.json().catch(() => ({}))) as {
            message?: string;
          };
          throw new Error(
            errData.message ||
            tx("Không thể lưu ảnh đại diện.", "Could not save avatar."),
          );
        }
      }

      const raw = localStorage.getItem("app_auth_session");
      if (raw) {
        try {
          const session = JSON.parse(raw);
          session.user.avatarUrl = realUploadedUrl;
          localStorage.setItem("app_auth_session", JSON.stringify(session));
        } catch {
          // ignore
        }
      }

      setSessionUser((prev) => (prev ? { ...prev, avatarUrl: realUploadedUrl } : prev));
      setFailedAvatarUrl(null);

      window.dispatchEvent(new Event("auth-changed"));
      showToast(tx("Đã cập nhật ảnh đại diện", "Avatar updated"));
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : tx("Tải ảnh lên thất bại", "Image upload failed");
      showToast(message);
    } finally {
      setIsUploadingAvatar(false);
      if (avatarFileInputRef.current) {
        avatarFileInputRef.current.value = "";
      }
    }
  };

  // Profile Form States
  const [formFullName, setFormFullName] = useState<string>(
    () => sessionUser?.fullName || ""
  );
  const [formGender, setFormGender] = useState<"Nam" | "Nữ" | "Khác">(() =>
    parseGender(sessionUser?.gender)
  );
  const [formDay, setFormDay] = useState(() => parseDob(sessionUser?.dateOfBirth).day);
  const [formMonth, setFormMonth] = useState(() => parseDob(sessionUser?.dateOfBirth).month);
  const [formYear, setFormYear] = useState(() => parseDob(sessionUser?.dateOfBirth).year);
  const [dobError, setDobError] = useState<string | null>(null);
  const [isSavingProfile, setIsSavingProfile] = useState(false);

  // Address state
  const [addresses, setAddresses] = useState<RealAddressItem[]>([]);
  const [isLoadingAddresses, setIsLoadingAddresses] = useState(false);
  const [showAddressModal, setShowAddressModal] = useState(false);
  const [editingAddress, setEditingAddress] = useState<RealAddressItem | null>(null);
  const [addrName, setAddrName] = useState("");
  const [addrPhone, setAddrPhone] = useState("");
  const [addrProvince, setAddrProvince] = useState("");
  const [addrDistrict, setAddrDistrict] = useState("");
  const [addrWard, setAddrWard] = useState("");
  const [addrStreet, setAddrStreet] = useState("");
  const [addrIsDefault, setAddrIsDefault] = useState(false);
  const [addrPhoneError, setAddrPhoneError] = useState<string | null>(null);
  const [vnLocations, setVnLocations] = useState<VietnamProvinceNode[]>([]);

  useEffect(() => {
    if (!showAddressModal || vnLocations.length > 0) return;
    let active = true;
    void loadVietnamLocations().then((data) => {
      if (active && data.length > 0) setVnLocations(data);
    });
    return () => {
      active = false;
    };
  }, [showAddressModal, vnLocations.length]);

  const addrProvinceOptions = useMemo(
    () =>
      vnLocations.length > 0
        ? vnLocations.map((p) => p.name)
        : [...VIETNAM_PROVINCES],
    [vnLocations],
  );

  const addrDistrictOptions = useMemo(() => {
    if (!addrProvince) return [];
    return vnLocations.find((p) => p.name === addrProvince)?.districts ?? [];
  }, [vnLocations, addrProvince]);

  const addrWardOptions = useMemo(() => {
    if (!addrDistrict) return [];
    return (
      addrDistrictOptions.find((d) => d.name === addrDistrict)?.wards ?? []
    );
  }, [addrDistrictOptions, addrDistrict]);

  // Orders state (real API)
  const [orders, setOrders] = useState<ShopOrderSummary[]>([]);
  const [shipmentsByOrder, setShipmentsByOrder] = useState<
    Record<string, ShipmentView>
  >({});
  const [isLoadingOrders, setIsLoadingOrders] = useState(false);
  const [ordersError, setOrdersError] = useState<string | null>(null);
  const [activeOrderTab, setActiveOrderTab] = useState<OrderFilterTab>("ALL");
  const [realOrdersCount, setRealOrdersCount] = useState<number>(0);
  const [busyOrderId, setBusyOrderId] = useState<string | null>(null);

  // Order review state (persisted per shopOrderId)
  const [orderReviews, setOrderReviews] = useState<Record<string, OrderReviewItem>>({});
  const [reviewOrderTarget, setReviewOrderTarget] = useState<ShopOrderSummary | null>(null);
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>("");
  const [reviewTags, setReviewTags] = useState<string[]>([]);

  // Notifications state
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(false);
  const [realUnreadNotifs, setRealUnreadNotifs] = useState<number>(0);
  const [notifListTab, setNotifListTab] = useState<"ALL" | "ORDERS" | "PROMO" | "SYSTEM">("ALL");

  // Vouchers state
  const [vouchers, setVouchers] = useState<VoucherItem[]>([]);
  const [inputVoucherCode, setInputVoucherCode] = useState("");
  const [activeVoucherTab, setActiveVoucherTab] = useState<
    "ALL" | "FREESHIP" | "DISCOUNT" | "EXPIRED"
  >("ALL");

  // Favorites state
  const [favorites, setFavorites] = useState<FavoriteProductItem[]>([]);
  const [isLoadingFavorites, setIsLoadingFavorites] = useState(false);
  const [favoritesError, setFavoritesError] = useState<string | null>(null);

  // Password state
  const [pwCurrent, setPwCurrent] = useState("");
  const [pwNew, setPwNew] = useState("");
  const [pwConfirm, setPwConfirm] = useState("");
  const [pwErrors, setPwErrors] = useState<{
    current?: string;
    new?: string;
    confirm?: string;
  }>({});
  const [showPwCurrent, setShowPwCurrent] = useState(false);
  const [showPwNew, setShowPwNew] = useState(false);
  const [showPwConfirm, setShowPwConfirm] = useState(false);
  const [isSubmittingPassword, setIsSubmittingPassword] = useState(false);

  const userName =
    formFullName ||
    sessionUser?.fullName ||
    sessionUser?.email?.split("@")[0] ||
    tx("Tài khoản", "Account");
  const userPhone = sessionUser?.phone || "";
  const userEmail = sessionUser?.email || "";
  const rawSidebarAvatar = sessionUser?.avatarUrl;
  const avatarSrc =
    rawSidebarAvatar && rawSidebarAvatar !== failedAvatarUrl
      ? rawSidebarAvatar
      : "/images/user-avatar.png";

  const loadProfileFromApi = useCallback(async () => {
    const session = getStoredSession();
    const token = session?.tokens?.accessToken;
    if (!token) return;
    try {
      const res = await authFetch("/v1/users/me", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const updated: User = {
          ...session.user,
          userId: data.id || data.userId || session.user.userId,
          email: data.email || session.user.email,
          fullName: data.fullName ?? session.user.fullName,
          phone: data.phone ?? session.user.phone,
          avatarUrl: data.avatarUrl ?? session.user.avatarUrl,
          gender: data.gender ?? session.user.gender,
          dateOfBirth: data.dateOfBirth ?? session.user.dateOfBirth,
          isEmailVerified: data.isEmailVerified ?? session.user.isEmailVerified,
          hasPassword:
            typeof data.hasPassword === "boolean"
              ? data.hasPassword
              : session.user.hasPassword,
        };
        setSessionUser(updated);
        if (updated.fullName) setFormFullName(updated.fullName);
        if (updated.gender) {
          setFormGender(parseGender(updated.gender));
        }
        if (updated.dateOfBirth) {
          const { day, month, year } = parseDob(updated.dateOfBirth);
          setFormDay(day);
          setFormMonth(month);
          setFormYear(year);
        }
        const raw = localStorage.getItem("app_auth_session");
        if (raw) {
          try {
            const p = JSON.parse(raw);
            p.user = updated;
            localStorage.setItem("app_auth_session", JSON.stringify(p));
          } catch {
            // ignore
          }
        }
      }
    } catch {
      // ignore network error on background sync
    }
  }, []);

  const handleSaveProfile = async () => {
    const session = getStoredSession();
    const token = session?.tokens?.accessToken;
    if (!token) {
      showToast(tx("Vui lòng đăng nhập lại", "Please sign in again"));
      return;
    }
    const hasAnyDob = Boolean(formYear || formMonth || formDay);
    const hasFullDob = Boolean(formYear && formMonth && formDay);
    if (hasAnyDob && !hasFullDob) {
      setDobError(
        tx(
          "Vui lòng chọn đầy đủ ngày, tháng và năm sinh.",
          "Please select day, month, and year of birth.",
        ),
      );
      return;
    }
    if (hasFullDob) {
      const y = Number(formYear);
      const m = Number(formMonth);
      const d = Number(formDay);
      const checkDate = new Date(y, m - 1, d);
      if (
        checkDate.getFullYear() !== y ||
        checkDate.getMonth() !== m - 1 ||
        checkDate.getDate() !== d
      ) {
        setDobError(
          tx(
            "Ngày sinh không hợp lệ, vui lòng kiểm tra lại.",
            "Invalid date of birth, please check again.",
          ),
        );
        return;
      }
    }
    setDobError(null);

    try {
      setIsSavingProfile(true);
      const dob = hasFullDob ? `${formYear}-${formMonth}-${formDay}` : undefined;
      const payload: { fullName: string; gender: string; dateOfBirth?: string } = {
        fullName: formFullName.trim(),
        gender: toApiGender(formGender),
        ...(dob ? { dateOfBirth: dob } : {}),
      };

      const res = await authFetch("/v1/users/me", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = await res.json();
        setSessionUser((prev) =>
          prev
            ? {
              ...prev,
              fullName: data.fullName || formFullName.trim(),
              gender: data.gender || payload.gender,
              dateOfBirth: data.dateOfBirth || dob || prev.dateOfBirth,
            }
            : prev
        );
        const raw = localStorage.getItem("app_auth_session");
        if (raw) {
          try {
            const p = JSON.parse(raw);
            p.user.fullName = data.fullName || formFullName.trim();
            p.user.gender = data.gender || payload.gender;
            if (data.dateOfBirth || dob) {
              p.user.dateOfBirth = data.dateOfBirth || dob;
            }
            localStorage.setItem("app_auth_session", JSON.stringify(p));
          } catch {
            // ignore
          }
        }
        window.dispatchEvent(new Event("auth-changed"));
        showToast(tx("Đã lưu hồ sơ", "Profile saved"));
      } else {
        showToast(tx("Cập nhật hồ sơ thất bại", "Profile update failed"));
      }
    } catch {
      showToast(tx("Lỗi kết nối máy chủ", "Server connection error"));
    } finally {
      setIsSavingProfile(false);
    }
  };

  const handleSavePhone = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const err = validateInternationalPhone(tempPhone, phoneCountryCode, locale);
    if (err) {
      setPhoneError(err);
      return;
    }
    setPhoneError(null);
    const cleanedPhone = normalizeInternationalPhone(tempPhone, phoneCountryCode);

    const session = getStoredSession();
    const token = session?.tokens?.accessToken;
    if (!token) {
      showToast(tx("Vui lòng đăng nhập lại", "Please sign in again"));
      return;
    }
    try {
      setIsSubmittingPhone(true);
      const res = await authFetch("/v1/users/me", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ phone: cleanedPhone }),
      });
      if (res.ok) {
        setSessionUser((prev) => (prev ? { ...prev, phone: cleanedPhone } : prev));
        const raw = localStorage.getItem("app_auth_session");
        if (raw) {
          try {
            const p = JSON.parse(raw);
            p.user.phone = cleanedPhone;
            localStorage.setItem("app_auth_session", JSON.stringify(p));
          } catch {
            // ignore
          }
        }
        window.dispatchEvent(new Event("auth-changed"));
        showToast(tx("Đã cập nhật số điện thoại", "Phone number updated"));
        setShowPhoneModal(false);
      } else {
        const errData = (await res.json().catch(() => ({}))) as { message?: string };
        setPhoneError(
          errData.message ||
          tx(
            "Cập nhật số điện thoại thất bại.",
            "Failed to update phone number.",
          ),
        );
      }
    } catch {
      setPhoneError(tx("Lỗi kết nối máy chủ.", "Server connection error."));
    } finally {
      setIsSubmittingPhone(false);
    }
  };

  const sendEmailOtp = async (targetEmail: string): Promise<boolean> => {
    setEmailOtpCountdown(60);
    setIsSendingEmailOtp(true);
    try {
      const res = await fetch("/api/auth/send-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setEmailOtpCountdown(0);
        showToast(
          data.error || tx("Không thể gửi mã OTP", "Could not send OTP code"),
        );
        return false;
      }
      showToast(
        tx(`Đã gửi mã OTP tới ${targetEmail}`, `OTP code sent to ${targetEmail}`),
      );
      return true;
    } catch {
      setEmailOtpCountdown(0);
      showToast(tx("Lỗi kết nối máy chủ", "Server connection error"));
      return false;
    } finally {
      setIsSendingEmailOtp(false);
    }
  };

  const handleOpenEmailModal = () => {
    if (emailStep === 2 || emailStep === 3) {
      setShowEmailModal(true);
      return;
    }
    setEmailOtp("");
    setNewEmailOtp("");
    setNewEmailInput("");
    if (!userEmail || !userEmail.includes("@")) {
      setEmailStep(2);
      setShowEmailModal(true);
      return;
    }
    setEmailStep(1);
    setShowEmailModal(true);
    void sendEmailOtp(userEmail);
  };

  const handleCancelEmailModal = () => {
    setShowEmailModal(false);
    setEmailStep(1);
    setEmailOtp("");
    setNewEmailOtp("");
    setNewEmailInput("");
  };

  const handleResendEmailOtp = () => {
    if (emailOtpCountdown > 0 || isSendingEmailOtp) return;
    if (emailStep === 1) {
      if (!userEmail || !userEmail.includes("@")) return;
      void sendEmailOtp(userEmail);
    } else if (emailStep === 3) {
      const cleanNew = newEmailInput.trim().toLowerCase();
      if (!cleanNew) return;
      void sendEmailOtp(cleanNew);
    }
  };

  const verifyEmailOtpCode = async (codeOverride?: string) => {
    if (isVerifyingEmailOtp) return;
    const cleanOtp = (codeOverride ?? emailOtp).trim();
    if (cleanOtp.length < 6) {
      showToast(tx("Nhập đủ 6 số OTP", "Enter all 6 OTP digits"));
      return;
    }
    try {
      setIsVerifyingEmailOtp(true);
      const res = await fetch("/api/auth/verify-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: userEmail, otp: cleanOtp }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        showToast(data.error || tx("Mã OTP không hợp lệ", "Invalid OTP code"));
        return;
      }
      setEmailOtpCountdown(0);
      setEmailStep(2);
    } catch {
      showToast(tx("Lỗi kết nối máy chủ", "Server connection error"));
    } finally {
      setIsVerifyingEmailOtp(false);
    }
  };

  const handleVerifyEmailOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyEmailOtpCode();
  };

  const handleSendOtpToNewEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = newEmailInput.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes("@") || !cleanEmail.includes(".")) {
      showToast(tx("Email mới không hợp lệ", "Invalid new email address"));
      return;
    }
    if (cleanEmail === userEmail.toLowerCase()) {
      showToast(
        tx(
          "Email mới phải khác email hiện tại",
          "New email must differ from current email",
        ),
      );
      return;
    }
    setNewEmailOtp("");
    const sent = await sendEmailOtp(cleanEmail);
    if (sent) {
      setEmailStep(3);
    }
  };

  const verifyNewEmailAndSaveCode = async (codeOverride?: string) => {
    if (isSubmittingNewEmail) return;
    const cleanEmail = newEmailInput.trim().toLowerCase();
    const cleanOtp = (codeOverride ?? newEmailOtp).trim();
    if (cleanOtp.length < 6) {
      showToast(tx("Nhập đủ 6 số OTP", "Enter all 6 OTP digits"));
      return;
    }
    const session = getStoredSession();
    const token = session?.tokens?.accessToken;
    if (!token) {
      showToast(tx("Vui lòng đăng nhập lại", "Please sign in again"));
      return;
    }
    try {
      setIsSubmittingNewEmail(true);
      const verifyRes = await fetch("/api/auth/verify-email-otp", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: cleanEmail, otp: cleanOtp }),
      });
      const verifyData = (await verifyRes.json().catch(() => ({}))) as {
        error?: string;
      };
      if (!verifyRes.ok) {
        showToast(
          verifyData.error || tx("Mã OTP không hợp lệ", "Invalid OTP code"),
        );
        return;
      }

      const res = await authFetch("/v1/users/me", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ email: cleanEmail }),
      });
      if (res.ok) {
        setSessionUser((prev) =>
          prev ? { ...prev, email: cleanEmail, isEmailVerified: true } : prev
        );
        const raw = localStorage.getItem("app_auth_session");
        if (raw) {
          try {
            const p = JSON.parse(raw);
            p.user.email = cleanEmail;
            p.user.isEmailVerified = true;
            localStorage.setItem("app_auth_session", JSON.stringify(p));
          } catch {
            // ignore
          }
        }
        window.dispatchEvent(new Event("auth-changed"));
        showToast(tx("Đã cập nhật email", "Email updated"));
        handleCancelEmailModal();
      } else {
        const errData = (await res.json().catch(() => ({}))) as { message?: string };
        showToast(
          errData.message || tx("Cập nhật email thất bại", "Email update failed"),
        );
      }
    } catch {
      showToast(tx("Lỗi kết nối máy chủ", "Server connection error"));
    } finally {
      setIsSubmittingNewEmail(false);
    }
  };

  const handleVerifyNewEmailAndSave = async (e: React.FormEvent) => {
    e.preventDefault();
    await verifyNewEmailAndSaveCode();
  };

  const fetchAddresses = useCallback(async () => {
    const session = getStoredSession();
    const token = session?.tokens?.accessToken;
    if (!token) return;
    try {
      setIsLoadingAddresses(true);
      const res = await authFetch("/v1/users/me/addresses", {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const list = Array.isArray(data) ? data : data.items || [];
        const mapped: RealAddressItem[] = list.map((item: Record<string, unknown>) => ({
          id: String(item.id || item.addressId),
          receiverName: String(item.receiverName || item.recipientName || ""),
          phone: String(item.phone || ""),
          province: String(item.province || ""),
          district: String(item.district || ""),
          ward: String(item.ward || ""),
          streetAddress: String(item.streetAddress || item.addressLine || ""),
          isDefault: Boolean(item.isDefault),
        }));
        setAddresses(mapped);
      }
    } catch {
      // ignore
    } finally {
      setIsLoadingAddresses(false);
    }
  }, []);

  const openAddAddressModal = () => {
    setEditingAddress(null);
    setAddrName(sessionUser?.fullName || "");
    setAddrPhone(userPhone);
    setAddrProvince("");
    setAddrDistrict("");
    setAddrWard("");
    setAddrStreet("");
    setAddrIsDefault(addresses.length === 0);
    setAddrPhoneError(null);
    setShowAddressModal(true);
  };

  const openEditAddressModal = (addr: RealAddressItem) => {
    setEditingAddress(addr);
    setAddrName(addr.receiverName);
    setAddrPhone(addr.phone);
    setAddrProvince(addr.province);
    setAddrDistrict(addr.district);
    setAddrWard(addr.ward);
    setAddrStreet(addr.streetAddress);
    setAddrIsDefault(addr.isDefault);
    setAddrPhoneError(null);
    setShowAddressModal(true);
  };

  const handleSaveAddress = async (e: React.FormEvent) => {
    e.preventDefault();
    const phoneErr = validatePhone(addrPhone, locale);
    if (phoneErr) {
      setAddrPhoneError(phoneErr);
      return;
    }
    setAddrPhoneError(null);

    if (
      !addrName.trim() ||
      !addrProvince.trim() ||
      !addrDistrict.trim() ||
      !addrWard.trim() ||
      !addrStreet.trim()
    ) {
      showToast(
        tx(
          "Vui lòng chọn đầy đủ Tỉnh/Thành, Quận/Huyện, Phường/Xã và nhập địa chỉ cụ thể",
          "Please select Province/City, District, Ward and enter street address",
        ),
      );
      return;
    }
    const session = getStoredSession();
    const token = session?.tokens?.accessToken;
    if (!token) {
      showToast(tx("Vui lòng đăng nhập lại", "Please sign in again"));
      return;
    }
    try {
      const payload = {
        receiverName: addrName.trim(),
        phone: normalizePhone(addrPhone),
        province: addrProvince.trim(),
        district: addrDistrict.trim(),
        ward: addrWard.trim(),
        streetAddress: addrStreet.trim(),
        isDefault: addrIsDefault,
      };

      const url = editingAddress
        ? `/v1/users/me/addresses/${editingAddress.id}`
        : "/v1/users/me/addresses";
      const method = editingAddress ? "PUT" : "POST";

      const res = await authFetch(url, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        showToast(
          editingAddress
            ? tx("Đã cập nhật địa chỉ", "Address updated")
            : tx("Đã thêm địa chỉ", "Address added"),
        );
        await fetchAddresses();
        setShowAddressModal(false);
      } else {
        showToast(tx("Không thể lưu địa chỉ", "Could not save address"));
      }
    } catch {
      showToast(tx("Lỗi kết nối máy chủ", "Server connection error"));
    }
  };

  const handleDeleteAddress = async (id: string) => {
    const session = getStoredSession();
    const token = session?.tokens?.accessToken;
    if (!token) return;
    try {
      const res = await authFetch(`/v1/users/me/addresses/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        showToast(tx("Đã xóa địa chỉ", "Address deleted"));
        setAddresses((prev) => prev.filter((a) => a.id !== id));
      } else {
        showToast(tx("Không thể xóa địa chỉ", "Could not delete address"));
      }
    } catch {
      showToast(tx("Lỗi kết nối máy chủ", "Server connection error"));
    }
  };

  const handleSetDefaultAddress = async (id: string) => {
    const session = getStoredSession();
    const token = session?.tokens?.accessToken;
    if (!token) return;
    try {
      const res = await authFetch(`/v1/users/me/addresses/${id}/default`, {
        method: "PATCH",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        showToast(
          tx("Đã đặt làm địa chỉ mặc định", "Set as default address"),
        );
        setAddresses((prev) => prev.map((a) => ({ ...a, isDefault: a.id === id })));
      } else {
        showToast(
          tx(
            "Không thể cập nhật địa chỉ mặc định",
            "Could not update default address",
          ),
        );
      }
    } catch {
      showToast(tx("Lỗi kết nối máy chủ", "Server connection error"));
    }
  };

  const fetchOrders = useCallback(async () => {
    const session = getStoredSession();
    const token = session?.tokens?.accessToken;
    if (!token || isAdminSession(session)) return;
    try {
      setIsLoadingOrders(true);
      setOrdersError(null);
      const [res, shipRes] = await Promise.all([
        authFetch("/v1/orders?page=1&pageSize=20", {
          headers: { Authorization: `Bearer ${token}` },
        }),
        listBuyerShipments(1, 50, token).catch(() => ({
          items: [] as ShipmentView[],
        })),
      ]);
      const shipMap: Record<string, ShipmentView> = {};
      for (const s of shipRes.items ?? []) {
        shipMap[s.shopOrderId] = s;
      }
      setShipmentsByOrder(shipMap);
      if (res.ok) {
        const data = await res.json();
        const items: ShopOrderSummary[] = Array.isArray(data.items) ? data.items : [];
        setOrders(items);
        setRealOrdersCount(data.total ?? items.length);
      } else {
        setOrders([]);
      }
    } catch {
      setOrdersError(
        tx(
          "Không thể tải danh sách đơn hàng.",
          "Could not load orders list.",
        ),
      );
    } finally {
      setIsLoadingOrders(false);
    }
  }, [tx]);

  const handleCancelOrder = async (shopOrderId: string) => {
    if (busyOrderId) return;
    setBusyOrderId(shopOrderId);
    try {
      await cancelOrder(
        shopOrderId,
        tx("Người mua yêu cầu hủy đơn", "Buyer requested cancellation"),
      );
      showToast(
        tx(
          "Đã gửi yêu cầu hủy đơn hàng.",
          "Order cancellation request sent.",
        ),
      );
      await fetchOrders();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Không thể hủy đơn hàng này.", "Cannot cancel this order."),
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const handleContinuePayment = async (order: ShopOrderSummary) => {
    if (busyOrderId) return;
    setBusyOrderId(order.shopOrderId);
    try {
      const review = await getCheckout(order.checkoutId);
      const paymentId = review?.paymentId || review?.payment?.paymentId;
      if (!review || !paymentId) {
        showToast(
          tx(
            "Phiên thanh toán của đơn hàng không còn hiệu lực.",
            "The payment session for this order is no longer valid.",
          ),
        );
        return;
      }
      if (review.paymentMethod === "BANK_TRANSFER") {
        router.push(
          `/checkout/payment/bank-transfer?paymentId=${encodeURIComponent(paymentId)}&checkoutId=${encodeURIComponent(order.checkoutId)}`,
        );
        return;
      }
      if (review.paymentProvider === "VNPAY") {
        router.push(
          `/checkout/payment/vnpay?paymentId=${encodeURIComponent(paymentId)}&checkoutId=${encodeURIComponent(order.checkoutId)}`,
        );
        return;
      }
      router.push(
        `/checkout/payment/momo?paymentId=${encodeURIComponent(paymentId)}&checkoutId=${encodeURIComponent(order.checkoutId)}`,
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx(
            "Không thể mở lại phiên thanh toán.",
            "Could not reopen payment session.",
          ),
      );
    } finally {
      setBusyOrderId(null);
    }
  };

  const fetchNotifications = useCallback(async (silent = false) => {
    const session = getStoredSession();
    const token = session?.tokens?.accessToken;
    if (!token) return;
    try {
      if (!silent) setIsLoadingNotifications(true);
      const [unreadCount, page] = await Promise.all([
        fetchUnreadNotificationCount(),
        fetchNotificationsApi({ limit: 50 }),
      ]);
      setRealUnreadNotifs(unreadCount);
      setNotifications(
        page.items.map((item) => {
          const meta = getNotificationMeta(item, locale);
          return {
            id: item.notificationId,
            title: meta.shortOrderId
              ? `${meta.title} · ${meta.shortOrderId}`
              : meta.title,
            message: formatNotificationMessage(item, locale),
            category:
              meta.category === "ORDERS"
                ? "ORDERS"
                : meta.category === "PROMOTION"
                  ? "PROMO"
                  : "SYSTEM",
            createdAt: item.createdAt,
            isRead: Boolean(item.readAt),
            href: meta.href,
          };
        }),
      );
    } catch {
      // ignore
    } finally {
      if (!silent) setIsLoadingNotifications(false);
    }
  }, [locale]);

  const fetchFavorites = useCallback(async () => {
    const session = getStoredSession();
    if (!session?.tokens?.accessToken) return;
    try {
      setIsLoadingFavorites(true);
      setFavoritesError(null);
      const items = await fetchFavoritesApi();
      setFavorites(items);
    } catch {
      setFavoritesError(
        tx(
          "Không thể tải danh sách yêu thích.",
          "Could not load favorites list.",
        ),
      );
    } finally {
      setIsLoadingFavorites(false);
    }
  }, [tx]);

  const fetchVouchers = useCallback(async () => {
    const session = getStoredSession();
    const token = session?.tokens?.accessToken;
    if (!token || isAdminSession(session)) return;
    try {
      const [page, wallet] = await Promise.all([
        getMyVoucherWallet({ page: 1, pageSize: 100 }, token),
        getMyLoyaltyWallet(token).catch(() => null),
      ]);
      if (wallet) {
        setLoyaltyWallet(wallet);
      }
      setVouchers(
        (page.items ?? []).map((v) => ({
          code: v.code,
          title: `${locale === "en"
            ? v.title?.en || v.title?.vi || v.code
            : v.title?.vi || v.title?.en || v.code
            } · ${formatVoucherHeadline(v, locale)} (${formatVoucherSubtitle(v, locale)})`,
          category:
            v.walletStatus && v.walletStatus !== "AVAILABLE"
              ? "EXPIRED"
              : isFreeshipVoucher(v)
                ? "FREESHIP"
                : "DISCOUNT",
          expiresAt: formatVoucherExpiry(v.endsAt, locale),
        })),
      );
    } catch {
      // ignore
    }
  }, [locale]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (activeSidebarTab === "vouchers") void fetchVouchers();
  }, [activeSidebarTab, fetchVouchers]);

  const handleRemoveFavorite = async (productId: string) => {
    try {
      await removeFavoriteApi(productId);
      setFavorites((prev) => prev.filter((item) => item.productId !== productId));
      showToast(tx("Đã bỏ thích sản phẩm", "Removed from favorites"));
    } catch {
      showToast(
        tx("Không thể bỏ thích sản phẩm", "Could not remove from favorites"),
      );
    }
  };

  useEffect(() => {
    const tabParam = new URLSearchParams(window.location.search).get("tab");
    if (tabParam && VALID_TABS.includes(tabParam as AccountSidebarTab)) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setActiveSidebarTab(tabParam as AccountSidebarTab);
    }
    const storedUser = getStoredSession()?.user;
    if (storedUser) {
      setSessionUser(storedUser);
      if (storedUser.fullName) setFormFullName(storedUser.fullName);
      if (storedUser.gender) setFormGender(parseGender(storedUser.gender));
      if (storedUser.dateOfBirth) {
        const dob = parseDob(storedUser.dateOfBirth);
        setFormDay(dob.day);
        setFormMonth(dob.month);
        setFormYear(dob.year);
      }
    }
    try {
      const rawReviews = localStorage.getItem(STORAGE_KEY_ORDER_REVIEWS);
      if (rawReviews) {
        setOrderReviews(JSON.parse(rawReviews) as Record<string, OrderReviewItem>);
      }
    } catch {
      // ignore
    }
    void loadProfileFromApi();
    void fetchAddresses();
    void fetchOrders();
    void fetchNotifications();
    void fetchFavorites();
    void fetchVouchers();
  }, [loadProfileFromApi, fetchAddresses, fetchOrders, fetchNotifications, fetchFavorites, fetchVouchers]);

  useEffect(() => {
    const handleAuthChange = () => {
      const session = getStoredSession();
      if (session?.user) {
        setSessionUser(session.user);
        if (session.user.fullName) {
          setFormFullName(session.user.fullName);
        }
      }
      void loadProfileFromApi();
      void fetchAddresses();
      void fetchOrders();
      void fetchNotifications();
      void fetchFavorites();
      void fetchVouchers();
    };
    const handleNotifChange = () => {
      void fetchNotifications(true);
    };
    window.addEventListener("auth-changed", handleAuthChange);
    window.addEventListener(NOTIFICATIONS_CHANGED_EVENT, handleNotifChange);
    return () => {
      window.removeEventListener("auth-changed", handleAuthChange);
      window.removeEventListener(NOTIFICATIONS_CHANGED_EVENT, handleNotifChange);
    };
  }, [loadProfileFromApi, fetchAddresses, fetchOrders, fetchNotifications, fetchFavorites, fetchVouchers]);

  const hasPassword = sessionUser?.hasPassword !== false;

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: { current?: string; new?: string; confirm?: string } = {};
    if (hasPassword && !pwCurrent) {
      nextErrors.current = tx(
        "Vui lòng nhập mật khẩu hiện tại.",
        "Please enter your current password.",
      );
    }
    const newPwErr = validateNewPassword(
      pwNew,
      hasPassword && pwCurrent ? pwCurrent : undefined,
      locale,
    );
    if (newPwErr) {
      nextErrors.new = newPwErr;
    }
    if (!pwConfirm) {
      nextErrors.confirm = tx(
        "Vui lòng nhập lại mật khẩu mới.",
        "Please re-enter your new password.",
      );
    } else if (pwNew !== pwConfirm) {
      nextErrors.confirm = tx(
        "Mật khẩu xác nhận chưa khớp.",
        "Passwords do not match.",
      );
    }

    if (nextErrors.current || nextErrors.new || nextErrors.confirm) {
      setPwErrors(nextErrors);
      return;
    }
    setPwErrors({});

    const session = getStoredSession();
    const token = session?.tokens?.accessToken;
    const refreshToken = session?.tokens?.refreshToken;
    if (!token) {
      showToast(tx("Vui lòng đăng nhập lại", "Please sign in again"));
      return;
    }
    try {
      setIsSubmittingPassword(true);
      const res = await authFetch("/v1/auth/change-password", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          ...(refreshToken ? { "x-refresh-token": refreshToken } : {}),
        },
        body: JSON.stringify({
          ...(hasPassword ? { currentPassword: pwCurrent } : {}),
          newPassword: pwNew,
          confirmNewPassword: pwConfirm,
        }),
      });
      if (res.ok) {
        showToast(
          hasPassword
            ? tx("Đã đổi mật khẩu", "Password changed")
            : tx("Đã tạo mật khẩu", "Password created"),
        );
        setPwCurrent("");
        setPwNew("");
        setPwConfirm("");
        setPwErrors({});
        if (!hasPassword) {
          setSessionUser((prev) => (prev ? { ...prev, hasPassword: true } : prev));
          const raw = localStorage.getItem("app_auth_session");
          if (raw) {
            try {
              const p = JSON.parse(raw);
              p.user.hasPassword = true;
              localStorage.setItem("app_auth_session", JSON.stringify(p));
            } catch {
              // ignore
            }
          }
        }
      } else {
        const err = (await res.json().catch(() => null)) as {
          message?: string | string[];
        } | null;
        const msg = Array.isArray(err?.message)
          ? err.message[0]
          : err?.message ||
          tx("Mật khẩu hiện tại không đúng.", "Current password is incorrect.");
        setPwErrors(hasPassword ? { current: msg } : { new: msg });
      }
    } catch {
      showToast(tx("Lỗi kết nối máy chủ", "Server connection error"));
    } finally {
      setIsSubmittingPassword(false);
    }
  };

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  const handleLogout = () => {
    setShowLogoutConfirm(true);
  };

  const handleDeleteAccount = async () => {
    if (isDeletingAccount) return;
    setIsDeletingAccount(true);
    try {
      const res = await authFetch("/v1/users/me", { method: "DELETE" });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as {
          message?: string;
        };
        showToast(
          body.message ||
            tx(
              "Không thể xóa tài khoản lúc này. Vui lòng thử lại.",
              "Unable to delete account right now. Please try again.",
            ),
        );
        return;
      }
      setShowDeleteAccountModal(false);
      showToast(
        tx(
          "Đã gửi yêu cầu xóa tài khoản. Tài khoản vẫn hoạt động cho đến khi quản trị viên duyệt.",
          "Account deletion request submitted. Your account remains active until approved by an admin.",
        ),
      );
    } catch {
      showToast(
        tx(
          "Không thể kết nối máy chủ để xóa tài khoản.",
          "Could not connect to server to delete account.",
        ),
      );
    } finally {
      setIsDeletingAccount(false);
    }
  };

  const confirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logoutUser();
    } finally {
      setIsLoggingOut(false);
      setShowLogoutConfirm(false);
      router.push("/login");
    }
  };

  const openReviewModal = (order: ShopOrderSummary) => {
    const existing = orderReviews[order.shopOrderId];
    setReviewOrderTarget(order);
    setReviewRating(existing?.rating ?? 5);
    setReviewComment(existing?.comment ?? "");
    setReviewTags(existing?.tags ?? []);
  };

  const handleToggleReviewTag = (tag: string) => {
    setReviewTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewOrderTarget) return;
    const combinedComment = [
      reviewTags.length > 0 ? reviewTags.join(", ") : "",
      reviewComment.trim(),
    ]
      .filter(Boolean)
      .join(" — ") || getRatingLabel(reviewRating, locale);

    const token = getStoredSession()?.tokens?.accessToken;
    const orderItems = reviewOrderTarget.items ?? [];
    let syncedCount = 0;
    if (token && orderItems.length > 0) {
      await Promise.all(
        orderItems.map(async (item) => {
          try {
            const res = await authFetch(
              `/v1/products/${encodeURIComponent(item.productId)}/reviews`,
              {
                method: "POST",
                headers: {
                  "Content-Type": "application/json",
                  Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                  rating: reviewRating,
                  comment: combinedComment,
                  variantName: item.variantName || "Tiêu chuẩn",
                  reviewerName: hideNameOnReview
                    ? maskReviewerName(userName)
                    : userName,
                }),
              },
            );
            if (res.ok) syncedCount += 1;
          } catch {
            // keep local state if upstream rejects duplicate/ineligible
          }
        }),
      );
    }

    const nextReview: OrderReviewItem = {
      rating: reviewRating,
      comment: reviewComment.trim(),
      tags: reviewTags,
      createdAt: new Date().toISOString(),
    };
    const nextMap = {
      ...orderReviews,
      [reviewOrderTarget.shopOrderId]: nextReview,
    };
    setOrderReviews(nextMap);
    try {
      localStorage.setItem(STORAGE_KEY_ORDER_REVIEWS, JSON.stringify(nextMap));
    } catch {
      // ignore
    }
    setReviewOrderTarget(null);
    const reviewBonus = await claimReviewBonusPoints({
      targetKey: `order:${reviewOrderTarget.shopOrderId}`,
    });
    if (reviewBonus && reviewBonus.pointsAwarded > 0) {
      void fetchLoyaltyData();
    }
    showToast(
      reviewBonus && reviewBonus.pointsAwarded > 0
        ? tx(
          `Đã gửi đánh giá và nhận thưởng +${reviewBonus.pointsAwarded} điểm tích lũy!`,
          `Review submitted! Earned +${reviewBonus.pointsAwarded} loyalty points!`,
        )
        : syncedCount > 0
          ? tx("Đã gửi đánh giá sản phẩm lên hệ thống!", "Product review submitted!")
          : tx("Cảm ơn bạn đã đánh giá đơn hàng!", "Thank you for reviewing your order!"),
    );
  };

  const orderTabCounts = useMemo(() => {
    const counts: Record<OrderFilterTab, number> = {
      ALL: orders.length,
      WAITING_PAYMENT: 0,
      WAITING_CONFIRM: 0,
      SHIPPING: 0,
      COMPLETED: 0,
      RATING: 0,
      CANCELLED: 0,
    };
    for (const o of orders) {
      const cat = mapOrderStatusCategory(o.status, o.paymentStatus);
      counts[cat] += 1;
      if (cat === "COMPLETED") {
        counts.RATING += 1;
      }
    }
    return counts;
  }, [orders]);

  const filteredOrders = useMemo(() => {
    if (activeOrderTab === "ALL") return orders;
    if (activeOrderTab === "RATING") {
      return orders.filter(
        (o) => mapOrderStatusCategory(o.status, o.paymentStatus) === "COMPLETED"
      );
    }
    return orders.filter(
      (o) => mapOrderStatusCategory(o.status, o.paymentStatus) === activeOrderTab
    );
  }, [orders, activeOrderTab]);

  const expiryNotificationItem = useMemo(() => {
    void expiryNotifRev;
    if (!loyaltyWallet || !loyaltyWallet.expiringSoonPoints || loyaltyWallet.expiringSoonPoints <= 0) {
      return null;
    }
    const status = getExpiryNotificationStatus(loyaltyWallet, loyaltyWallet.userId);
    if (!status || status.isDismissed) return null;
    const expiryDateText = loyaltyWallet.nextExpiryAt
      ? formatDateTime(loyaltyWallet.nextExpiryAt, locale)
      : tx("trong 30 ngày tới", "within 30 days");
    return {
      id: `loyalty-expiry:${status.key}`,
      title: tx("Nhắc nhở: Điểm tích lũy sắp hết hạn", "Reminder: Loyalty points expiring soon"),
      message: tx(
        `Bạn có ${loyaltyWallet.expiringSoonPoints} điểm sắp hết hạn vào ${expiryDateText}. Dùng điểm khi thanh toán hoặc đổi voucher ngay.`,
        `You have ${loyaltyWallet.expiringSoonPoints} points expiring on ${expiryDateText}. Use them at checkout or redeem a voucher.`,
      ),
      category: "PROMO" as const,
      createdAt: loyaltyWallet.nextExpiryAt ?? new Date().toISOString(),
      isRead: status.isRead,
      href: "/account/loyalty",
    };
  }, [loyaltyWallet, locale, tx, expiryNotifRev]);

  const combinedNotifications = useMemo(() => {
    if (!expiryNotificationItem) return notifications;
    return [expiryNotificationItem, ...notifications];
  }, [expiryNotificationItem, notifications]);

  const effectiveUnreadNotifs =
    realUnreadNotifs + (expiryNotificationItem && !expiryNotificationItem.isRead ? 1 : 0);

  const filteredNotifications = useMemo(() => {
    if (notifListTab === "ALL") return combinedNotifications;
    return combinedNotifications.filter((n) => n.category === notifListTab);
  }, [combinedNotifications, notifListTab]);

  const filteredVouchers = useMemo(() => {
    if (activeVoucherTab === "ALL") return vouchers;
    return vouchers.filter((v) => v.category === activeVoucherTab);
  }, [vouchers, activeVoucherTab]);

  return (
    <div className="account-dashboard-wrap">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="account-breadcrumb">
        <Link href="/">{tx("Trang chủ", "Home")}</Link>
        <span className="crumb-sep">/</span>
        <span className="crumb-mid">{tx("Tài khoản", "Account")}</span>
        <span className="crumb-sep">/</span>
        <span className="crumb-current">{getSidebarLabel(activeSidebarTab, locale)}</span>
      </nav>

      {/* Two-column layout */}
      <div className="account-dashboard-layout">
        {/* Left Sidebar */}
        <aside className="account-sidebar-col">
          <div className="account-user-card-compact">
            <div className="user-avatar-wrap">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                alt={userName}
                className="user-avatar-img"
                onError={() => {
                  if (rawSidebarAvatar) {
                    setFailedAvatarUrl(rawSidebarAvatar);
                  }
                }}
                src={avatarSrc}
              />
            </div>
            <div className="user-meta">
              <h2 className="user-name">{userName}</h2>
              {(userPhone || userEmail) && (
                <span
                  className="user-email-text"
                  style={{ fontSize: 13, color: "#71717a", marginTop: 2, display: "block" }}
                >
                  {userPhone || userEmail}
                </span>
              )}
            </div>
          </div>

          <nav className="account-menu-card">
            <button
              className={`account-menu-item ${activeSidebarTab === "profile" ? "is-active" : ""}`}
              onClick={() => handleSelectSidebarTab("profile")}
              type="button"
            >
              <div className="account-menu-left">
                <svg fill="none" height="16" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" width="16">
                  <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                  <circle cx="12" cy="7" r="4" />
                </svg>
                <span>{tx("Hồ sơ", "Profile")}</span>
              </div>
            </button>

            {!isAdmin && (
              <button
                className={`account-menu-item ${activeSidebarTab === "address" ? "is-active" : ""}`}
                onClick={() => handleSelectSidebarTab("address")}
                type="button"
              >
                <div className="account-menu-left">
                  <svg fill="none" height="16" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" width="16">
                    <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                  <span>{tx("Địa chỉ", "Addresses")}</span>
                </div>
              </button>
            )}

            <button
              className={`account-menu-item ${activeSidebarTab === "password" ? "is-active" : ""}`}
              onClick={() => handleSelectSidebarTab("password")}
              type="button"
            >
              <div className="account-menu-left">
                <svg fill="none" height="16" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" width="16">
                  <rect height="11" rx="2" ry="2" width="18" x="3" y="11" />
                  <path d="M7 11V7a5 5 0 0 1 10 0v4" />
                </svg>
                <span>{tx("Đổi mật khẩu", "Change password")}</span>
              </div>
            </button>

            {!isAdmin && (
              <button
                className={`account-menu-item ${activeSidebarTab === "privacy" ? "is-active" : ""}`}
                onClick={() => handleSelectSidebarTab("privacy")}
                type="button"
              >
                <div className="account-menu-left">
                  <svg fill="none" height="16" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" width="16">
                    <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  </svg>
                  <span>{tx("Quyền riêng tư", "Privacy")}</span>
                </div>
              </button>
            )}

            <div className="account-menu-divider" />

            {!isAdmin && (
              <button
                className={`account-menu-item ${activeSidebarTab === "orders" ? "is-active" : ""}`}
                onClick={() => handleSelectSidebarTab("orders")}
                type="button"
              >
                <div className="account-menu-left">
                  <svg fill="none" height="16" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" width="16">
                    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                    <polyline points="14 2 14 8 20 8" />
                    <line x1="16" x2="8" y1="13" y2="13" />
                    <line x1="16" x2="8" y1="17" y2="17" />
                  </svg>
                  <span>{tx("Đơn mua", "My orders")}</span>
                </div>
                {realOrdersCount > 0 && (
                  <span className="account-menu-badge-count">{realOrdersCount}</span>
                )}
              </button>
            )}

            <button
              className={`account-menu-item ${activeSidebarTab === "notifications" ? "is-active" : ""}`}
              onClick={() => handleSelectSidebarTab("notifications")}
              type="button"
            >
              <div className="account-menu-left">
                <svg fill="none" height="16" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" width="16">
                  <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                </svg>
                <span>{tx("Thông báo", "Notifications")}</span>
              </div>
              {effectiveUnreadNotifs > 0 && <span className="account-menu-dot-red" />}
            </button>

            {!isAdmin && (
              <>
                <button
                  className={`account-menu-item ${activeSidebarTab === "vouchers" ? "is-active" : ""}`}
                  onClick={() => handleSelectSidebarTab("vouchers")}
                  type="button"
                >
                  <div className="account-menu-left">
                    <svg fill="none" height="16" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" width="16">
                      <path d="M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z" />
                      <line strokeDasharray="2" x1="13" x2="13" y1="5" y2="19" />
                    </svg>
                    <span>{tx("Kho Voucher", "Voucher wallet")}</span>
                  </div>
                </button>

                <button
                  className={`account-menu-item ${activeSidebarTab === "loyalty" ? "is-active" : ""}`}
                  onClick={() => handleSelectSidebarTab("loyalty")}
                  type="button"
                >
                  <div className="account-menu-left">
                    <svg
                      fill="none"
                      height="16"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.75"
                      viewBox="0 0 24 24"
                      width="16"
                    >
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 7v10M9 10h6" />
                    </svg>
                    <span>{tx("Điểm tích lũy", "Loyalty points")}</span>
                  </div>
                  {loyaltyWallet && (
                    <span
                      className="account-menu-badge-count"
                      style={{ fontVariantNumeric: "tabular-nums" }}
                    >
                      {loyaltyWallet.balancePoints}
                    </span>
                  )}
                </button>

                <button
                  className={`account-menu-item ${activeSidebarTab === "favorites" ? "is-active" : ""}`}
                  onClick={() => handleSelectSidebarTab("favorites")}
                  type="button"
                >
                  <div className="account-menu-left">
                    <svg fill="none" height="16" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" width="16">
                      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
                    </svg>
                    <span>{tx("Yêu thích", "Favorites")}</span>
                  </div>
                </button>
              </>
            )}

            <div className="account-menu-divider" />

            <button
              className="account-menu-item is-logout"
              onClick={handleLogout}
              type="button"
            >
              <div className="account-menu-left">
                <svg fill="none" height="16" stroke="currentColor" strokeWidth="1.75" viewBox="0 0 24 24" width="16">
                  <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                  <polyline points="16 17 21 12 16 7" />
                  <line x1="21" x2="9" y1="12" y2="12" />
                </svg>
                <span>{tx("Đăng xuất", "Sign out")}</span>
              </div>
            </button>
          </nav>
        </aside>

        {/* Right Column (Main Content) */}
        <main className="account-main-col">
          {activeSidebarTab === "orders" ? (
            <>
              <div className="account-page-header-bar">
                <h1 className="account-main-title">{tx("Đơn mua", "My Orders")}</h1>
              </div>

              <div className="account-filter-tabs">
                {(
                  [
                    { key: "ALL", label: tx("Tất cả", "All") },
                    { key: "WAITING_PAYMENT", label: tx("Chờ thanh toán", "Awaiting payment") },
                    { key: "WAITING_CONFIRM", label: tx("Chờ xác nhận", "Pending") },
                    { key: "SHIPPING", label: tx("Đang giao", "Shipping") },
                    { key: "COMPLETED", label: tx("Đã giao", "Delivered") },
                    { key: "RATING", label: tx("Đánh giá", "To review") },
                    { key: "CANCELLED", label: tx("Đã hủy", "Cancelled") },
                  ] as const
                ).map((tab) => (
                  <button
                    className={`account-tab-pill ${activeOrderTab === tab.key ? "is-active" : ""}`}
                    key={tab.key}
                    onClick={() => setActiveOrderTab(tab.key)}
                    type="button"
                  >
                    <span>{tab.label}</span>
                    {orderTabCounts[tab.key] > 0 && (
                      <span className="tab-count-badge">{orderTabCounts[tab.key]}</span>
                    )}
                  </button>
                ))}
              </div>

              <div className="account-orders-list">
                {isLoadingOrders ? (
                  <div className="account-empty-box">
                    {tx("Đang tải đơn hàng...", "Loading orders...")}
                  </div>
                ) : ordersError ? (
                  <div className="account-empty-box">
                    <p style={{ margin: "0 0 12px" }}>{ordersError}</p>
                    <button
                      className="order-btn-outline"
                      onClick={() => void fetchOrders()}
                      type="button"
                    >
                      {tx("Thử lại", "Retry")}
                    </button>
                  </div>
                ) : filteredOrders.length === 0 ? (
                  <div className="account-empty-box">
                    <p style={{ margin: "0 0 12px" }}>
                      {tx("Chưa có đơn hàng.", "No orders yet.")}
                    </p>
                    <Link className="order-btn-outline" href="/">
                      {tx("Xem sản phẩm mới", "Browse products")}
                    </Link>
                  </div>
                ) : (
                  filteredOrders.map((order) => {
                    const category = mapOrderStatusCategory(
                      order.status,
                      order.paymentStatus,
                    );
                    const isCompleted = category === "COMPLETED";
                    const canPayNow = category === "WAITING_PAYMENT";
                    const canCancel = ["PENDING", "CONFIRMED", "PACKING"].includes(
                      order.status.toUpperCase(),
                    );
                    const isBusy = busyOrderId === order.shopOrderId;
                    const existingReview = orderReviews[order.shopOrderId];
                    const orderItems = order.items ?? [];
                    return (
                      <article className="account-order-card" key={order.shopOrderId}>
                        <div className="order-card-header">
                          <div className="order-header-main-row">
                            <div className="order-header-meta-left">
                              {order.shopName && (
                                <>
                                  <strong style={{ color: "#0f172a" }}>
                                    {order.shopName}
                                  </strong>
                                  <span>·</span>
                                </>
                              )}
                              <span className="order-id-label">
                                #{order.shopOrderId.slice(0, 8).toUpperCase()}
                              </span>
                              <span>·</span>
                              <span>{formatDateTime(order.createdAt, locale)}</span>
                              {order.paymentMethod && (
                                <>
                                  <span>·</span>
                                  <span>{order.paymentMethod}</span>
                                </>
                              )}
                            </div>
                            <div className="order-header-tags-right">
                              {shipmentsByOrder[order.shopOrderId] && (
                                <span
                                  style={{
                                    padding: "3px 8px",
                                    borderRadius: 999,
                                    background: "#f0fdfa",
                                    border: "1px solid #99f6e4",
                                    color: "#0f766e",
                                    fontSize: 11.5,
                                    fontWeight: 700,
                                  }}
                                >
                                  {getProviderDisplayName(
                                    shipmentsByOrder[order.shopOrderId].provider,
                                    locale,
                                  )}
                                  {shipmentsByOrder[order.shopOrderId].trackingCode
                                    ? ` · ${shipmentsByOrder[order.shopOrderId].trackingCode}`
                                    : ` · ${getShipmentStatusLabel(shipmentsByOrder[order.shopOrderId].status, locale)}`}
                                </span>
                              )}
                              <span className="order-pill-blue">
                                {formatOrderStatusLabel(order.status, locale)}
                              </span>
                              <span className="order-pill-amber">
                                {formatPaymentStatusLabel(order.paymentStatus, locale)}
                              </span>
                            </div>
                          </div>
                        </div>

                        {orderItems.length > 0 && (
                          <div
                            style={{
                              padding: "12px 18px",
                              borderTop: "1px solid #f1f5f9",
                              display: "flex",
                              flexDirection: "column",
                              gap: 10,
                            }}
                          >
                            {orderItems.map((item) => (
                              <div
                                key={`${order.shopOrderId}-${item.skuId}`}
                                style={{
                                  display: "flex",
                                  justifyContent: "space-between",
                                  alignItems: "center",
                                  gap: 12,
                                  fontSize: 13.5,
                                }}
                              >
                                <div style={{ minWidth: 0 }}>
                                  <Link
                                    href={`/products/${encodeURIComponent(item.productId)}`}
                                    style={{
                                      fontWeight: 600,
                                      color: "#0f172a",
                                      textDecoration: "none",
                                      display: "block",
                                    }}
                                  >
                                    {item.productName}
                                  </Link>
                                  <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 2 }}>
                                    {tx("Phân loại:", "Variant:")} {item.variantName} ·{" "}
                                    {tx("Số lượng:", "Qty:")} ×{item.quantity}
                                  </div>
                                </div>
                                <strong style={{ color: "#334155", whiteSpace: "nowrap" }}>
                                  {formatVnd(item.lineTotalVnd)}
                                </strong>
                              </div>
                            ))}
                          </div>
                        )}

                        {existingReview && (
                          <div
                            style={{
                              padding: "12px 18px",
                              background: "#f8fafc",
                              borderTop: "1px solid #f1f5f9",
                              fontSize: 13,
                              color: "#334155",
                              display: "flex",
                              flexDirection: "column",
                              gap: 6,
                            }}
                          >
                            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                              <span style={{ color: "#f59e0b", fontWeight: 700, letterSpacing: 1 }}>
                                {"★".repeat(existingReview.rating)}
                                {"☆".repeat(5 - existingReview.rating)}
                              </span>
                              <span style={{ fontWeight: 600, color: "#0f172a" }}>
                                {getRatingLabel(existingReview.rating, locale)}
                              </span>
                              <span style={{ color: "#94a3b8", fontSize: 12 }}>
                                · {tx("Đã đánh giá", "Reviewed")}{" "}
                                {formatDateTime(existingReview.createdAt, locale)}
                              </span>
                            </div>
                            {existingReview.tags.length > 0 && (
                              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                                {existingReview.tags.map((tag) => (
                                  <span
                                    key={tag}
                                    style={{
                                      fontSize: 11,
                                      padding: "2px 8px",
                                      borderRadius: 999,
                                      background: "#ecfdf5",
                                      color: "#047857",
                                      border: "1px solid #a7f3d0",
                                    }}
                                  >
                                    {tag}
                                  </span>
                                ))}
                              </div>
                            )}
                            {existingReview.comment && (
                              <p style={{ margin: 0, color: "#475569", lineHeight: 1.45 }}>
                                {existingReview.comment}
                              </p>
                            )}
                          </div>
                        )}

                        <div className="order-card-footer">
                          <div className="order-footer-total">
                            <span>{tx("Tổng tiền:", "Total:")}</span>
                            <span
                              className="order-total-highlight"
                              style={{ fontVariantNumeric: "tabular-nums" }}
                            >
                              {formatVnd(order.shopTotalVnd)}
                            </span>
                          </div>
                          <div className="order-footer-actions">
                            {canPayNow && (
                              <button
                                className="profile-btn-save"
                                disabled={isBusy}
                                onClick={() => void handleContinuePayment(order)}
                                style={{ padding: "7px 14px", fontSize: 13, height: "auto" }}
                                type="button"
                              >
                                {isBusy
                                  ? tx("Đang mở...", "Opening...")
                                  : tx("Thanh toán ngay", "Pay now")}
                              </button>
                            )}
                            {canCancel && (
                              <button
                                className="order-btn-outline"
                                disabled={isBusy}
                                onClick={() => void handleCancelOrder(order.shopOrderId)}
                                style={{ color: "#b91c1c", borderColor: "#fecaca" }}
                                type="button"
                              >
                                {isBusy
                                  ? tx("Đang hủy...", "Cancelling...")
                                  : tx("Hủy đơn", "Cancel")}
                              </button>
                            )}
                            {isCompleted && (
                              <button
                                className={existingReview ? "order-btn-outline" : "profile-btn-save"}
                                onClick={() => openReviewModal(order)}
                                style={
                                  existingReview
                                    ? undefined
                                    : { padding: "7px 14px", fontSize: 13, height: "auto" }
                                }
                                type="button"
                              >
                                {existingReview
                                  ? tx("Sửa đánh giá", "Edit review")
                                  : tx("★ Đánh giá", "★ Review")}
                              </button>
                            )}
                            <Link
                              className="order-btn-outline"
                              href={`/orders/${encodeURIComponent(order.shopOrderId)}`}
                            >
                              {tx("Chi tiết", "Details")}
                            </Link>
                          </div>
                        </div>
                      </article>
                    );
                  })
                )}
              </div>
            </>
          ) : activeSidebarTab === "profile" ? (
            <div className="profile-view-wrap">
              <section className="profile-main-card">
                <div className="profile-card-header">
                  <h1 className="profile-card-title">{tx("Hồ sơ", "Profile")}</h1>
                </div>

                <div className="profile-body-grid">
                  <div className="profile-form-column">
                    {/* Họ và tên */}
                    <div className="profile-form-row">
                      <div className="profile-field-label">
                        {tx("Họ tên", "Full name")}
                        <span style={{ color: "#e5482d" }}> *</span>
                      </div>
                      <div className="profile-field-content">
                        <input
                          className="profile-text-input"
                          onChange={(e) => setFormFullName(e.target.value)}
                          placeholder={tx("Nhập họ tên", "Enter full name")}
                          type="text"
                          value={formFullName}
                        />
                      </div>
                    </div>

                    {/* Email */}
                    <div className="profile-form-row">
                      <div className="profile-field-label">Email</div>
                      <div className="profile-field-content">
                        <div className="profile-display-box">
                          <span className="profile-display-text">
                            {userEmail || tx("Chưa thiết lập", "Not set")}
                          </span>
                        </div>
                        <div className="profile-field-aux">
                          {userEmail && sessionUser?.isEmailVerified && (
                            <span className="profile-verified-badge">
                              {tx("Đã xác thực", "Verified")}
                            </span>
                          )}
                          <button
                            className="profile-link-btn"
                            onClick={handleOpenEmailModal}
                            type="button"
                          >
                            <span>
                              {userEmail
                                ? tx("Thay đổi", "Change")
                                : tx("Thiết lập", "Set up")}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Số điện thoại */}
                    <div className="profile-form-row">
                      <div className="profile-field-label">
                        {tx("Số điện thoại", "Phone number")}
                      </div>
                      <div className="profile-field-content">
                        <div className="profile-display-box">
                          <span className="profile-display-text">
                            {userPhone || tx("Chưa thiết lập", "Not set")}
                          </span>
                        </div>
                        <div className="profile-field-aux">
                          <button
                            className="profile-link-btn"
                            onClick={() => {
                              const parsed = parseInternationalPhone(userPhone);
                              setPhoneCountryCode(parsed.countryCode);
                              setTempPhone(parsed.nationalNumber);
                              setPhoneError(null);
                              setShowPhoneModal(true);
                            }}
                            type="button"
                          >
                            <span>
                              {userPhone
                                ? tx("Thay đổi", "Change")
                                : tx("Thiết lập", "Set up")}
                            </span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* Giới tính */}
                    <div className="profile-form-row">
                      <div className="profile-field-label">
                        {tx("Giới tính", "Gender")}
                      </div>
                      <div className="profile-field-content">
                        <div className="profile-radio-group">
                          {(["Nam", "Nữ", "Khác"] as const).map((g) => (
                            <label
                              className={`profile-radio-label ${formGender === g ? "is-checked" : ""}`}
                              key={g}
                              onClick={() => setFormGender(g)}
                            >
                              <span className="profile-radio-custom">
                                {formGender === g && <span className="profile-radio-custom-dot" />}
                              </span>
                              <span>
                                {g === "Nam"
                                  ? tx("Nam", "Male")
                                  : g === "Nữ"
                                    ? tx("Nữ", "Female")
                                    : tx("Khác", "Other")}
                              </span>
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>

                    {/* Ngày sinh */}
                    <div className="profile-form-row">
                      <div className="profile-field-label">
                        {tx("Ngày sinh", "Date of birth")}
                      </div>
                      <div className="profile-field-content">
                        <div className="profile-dob-group">
                          <select
                            aria-label={tx("Ngày sinh", "Birth day")}
                            className="profile-select"
                            onChange={(e) => {
                              setFormDay(e.target.value);
                              if (dobError) setDobError(null);
                            }}
                            style={
                              dobError && (!formDay || Boolean(formDay && formMonth && formYear))
                                ? { borderColor: "#e5482d" }
                                : undefined
                            }
                            value={formDay}
                          >
                            <option value="">{tx("Ngày", "Day")}</option>
                            {Array.from({ length: 31 }, (_, i) => i + 1).map((d) => {
                              const val = String(d).padStart(2, "0");
                              return (
                                <option key={d} value={val}>
                                  {val}
                                </option>
                              );
                            })}
                          </select>

                          <select
                            aria-label={tx("Tháng sinh", "Birth month")}
                            className="profile-select"
                            onChange={(e) => {
                              setFormMonth(e.target.value);
                              if (dobError) setDobError(null);
                            }}
                            style={
                              dobError && (!formMonth || Boolean(formDay && formMonth && formYear))
                                ? { borderColor: "#e5482d" }
                                : undefined
                            }
                            value={formMonth}
                          >
                            <option value="">{tx("Tháng", "Month")}</option>
                            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => {
                              const val = String(m).padStart(2, "0");
                              return (
                                <option key={m} value={val}>
                                  {tx(`Tháng ${m}`, `Month ${m}`)}
                                </option>
                              );
                            })}
                          </select>

                          <select
                            aria-label={tx("Năm sinh", "Birth year")}
                            className="profile-select"
                            onChange={(e) => {
                              setFormYear(e.target.value);
                              if (dobError) setDobError(null);
                            }}
                            style={
                              dobError && (!formYear || Boolean(formDay && formMonth && formYear))
                                ? { borderColor: "#e5482d" }
                                : undefined
                            }
                            value={formYear}
                          >
                            <option value="">{tx("Năm", "Year")}</option>
                            {Array.from({ length: 70 }, (_, i) => 2024 - i).map((y) => (
                              <option key={y} value={String(y)}>
                                {y}
                              </option>
                            ))}
                          </select>
                        </div>
                        {dobError && (
                          <span style={{ fontSize: 12, color: "#e5482d" }}>
                            {dobError}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Lưu */}
                    <div className="profile-form-actions">
                      <button
                        className="profile-btn-save"
                        disabled={isSavingProfile}
                        onClick={handleSaveProfile}
                        type="button"
                      >
                        {isSavingProfile
                          ? tx("Đang lưu...", "Saving...")
                          : tx("Lưu thay đổi", "Save changes")}
                      </button>
                    </div>
                  </div>

                  {/* Avatar Column */}
                  <div className="profile-avatar-column">
                    <div className="profile-avatar-big-wrap">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        alt={userName}
                        className="profile-avatar-big-img"
                        onError={() => {
                          if (rawSidebarAvatar) {
                            setFailedAvatarUrl(rawSidebarAvatar);
                          }
                        }}
                        src={avatarSrc}
                      />
                    </div>

                    <input
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleFileSelected(file);
                      }}
                      ref={avatarFileInputRef}
                      style={{ display: "none" }}
                      type="file"
                    />

                    <button
                      className="order-btn-outline"
                      disabled={isUploadingAvatar}
                      onClick={() => avatarFileInputRef.current?.click()}
                      type="button"
                    >
                      {isUploadingAvatar
                        ? tx("Đang tải...", "Uploading...")
                        : tx("Chọn ảnh", "Choose image")}
                    </button>

                    <p className="profile-avatar-hint">
                      {tx(
                        "Tối đa 2 MB · JPG, PNG, WEBP",
                        "Max 2 MB · JPG, PNG, WEBP",
                      )}
                    </p>
                  </div>
                </div>
              </section>
            </div>
          ) : activeSidebarTab === "address" ? (
            <div className="address-view-wrap">
              <div className="address-header-row">
                <div className="address-title-line">
                  <h1 className="address-main-title">
                    {tx("Địa chỉ", "Addresses")}
                  </h1>
                  {addresses.length > 0 && (
                    <span className="address-count-badge">{addresses.length}</span>
                  )}
                </div>
                <button
                  className="address-btn-add"
                  onClick={openAddAddressModal}
                  type="button"
                >
                  {tx("Thêm địa chỉ", "Add address")}
                </button>
              </div>

              <div className="address-cards-list">
                {isLoadingAddresses ? (
                  <div className="account-empty-box">
                    {tx("Đang tải địa chỉ...", "Loading addresses...")}
                  </div>
                ) : addresses.length === 0 ? (
                  <div className="account-empty-box">
                    <p style={{ margin: "0 0 12px" }}>
                      {tx("Chưa có địa chỉ nhận hàng.", "No shipping address yet.")}
                    </p>
                    <button
                      className="address-btn-add"
                      onClick={openAddAddressModal}
                      style={{ margin: "0 auto" }}
                      type="button"
                    >
                      {tx("Thêm địa chỉ", "Add address")}
                    </button>
                  </div>
                ) : (
                  addresses.map((addr) => {
                    const fullAddress = [
                      addr.streetAddress,
                      addr.ward,
                      addr.district,
                      addr.province,
                    ]
                      .filter(Boolean)
                      .join(", ");
                    return (
                      <div
                        className={`address-card-item ${addr.isDefault ? "is-default" : ""}`}
                        key={addr.id}
                      >
                        <div className="address-card-top">
                          <div className="address-card-user-info">
                            <span className="address-user-name">{addr.receiverName}</span>
                            <span className="address-user-phone">{addr.phone}</span>
                            {addr.isDefault && (
                              <span className="address-tag-badge is-default">
                                {tx("Mặc định", "Default")}
                              </span>
                            )}
                          </div>
                          <div className="address-card-actions">
                            <button
                              className="address-action-btn"
                              onClick={() => openEditAddressModal(addr)}
                              type="button"
                            >
                              {tx("Sửa", "Edit")}
                            </button>
                            {!addr.isDefault && (
                              <>
                                <button
                                  className="address-action-btn is-delete"
                                  onClick={() => handleDeleteAddress(addr.id)}
                                  type="button"
                                >
                                  {tx("Xóa", "Delete")}
                                </button>
                                <button
                                  className="address-btn-set-default"
                                  onClick={() => handleSetDefaultAddress(addr.id)}
                                  type="button"
                                >
                                  {tx("Đặt mặc định", "Set default")}
                                </button>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="address-card-address-line">
                          <span>{fullAddress}</span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          ) : activeSidebarTab === "password" ? (
            <div className="password-view-wrap">
              <div className="password-form-card">
                <div className="password-form-header">
                  <h1 className="password-form-title">
                    {hasPassword
                      ? tx("Đổi mật khẩu", "Change password")
                      : tx("Tạo mật khẩu", "Create password")}
                  </h1>
                </div>

                {!hasPassword && (
                  <p style={{ fontSize: 13, color: "#71717a", margin: "0 0 16px" }}>
                    {tx(
                      "Tài khoản Google chưa có mật khẩu. Tạo mật khẩu để đăng nhập bằng email.",
                      "Google accounts do not have a password yet. Create one to sign in with email.",
                    )}
                  </p>
                )}

                <form className="password-form-body" noValidate onSubmit={handlePasswordSubmit}>
                  {hasPassword && (
                    <div className="password-input-group">
                      <label className="password-input-label" htmlFor="pw-current">
                        {tx("Mật khẩu hiện tại *", "Current password *")}
                      </label>
                      <div className="password-field-wrap">
                        <input
                          className="password-input-control"
                          id="pw-current"
                          onChange={(e) => {
                            setPwCurrent(e.target.value);
                            if (pwErrors.current) {
                              setPwErrors((prev) => ({ ...prev, current: undefined }));
                            }
                          }}
                          placeholder={tx(
                            "Nhập mật khẩu hiện tại",
                            "Enter current password",
                          )}
                          style={pwErrors.current ? { borderColor: "#e5482d" } : undefined}
                          type={showPwCurrent ? "text" : "password"}
                          value={pwCurrent}
                        />
                        <button
                          aria-label={tx("Hiện mật khẩu", "Show password")}
                          className="password-eye-btn"
                          onClick={() => setShowPwCurrent(!showPwCurrent)}
                          type="button"
                        >
                          {showPwCurrent ? tx("Ẩn", "Hide") : tx("Hiện", "Show")}
                        </button>
                      </div>
                      {pwErrors.current && (
                        <span style={{ fontSize: 12, color: "#e5482d" }}>
                          {pwErrors.current}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="password-input-group">
                    <label className="password-input-label" htmlFor="pw-new">
                      {tx("Mật khẩu mới *", "New password *")}
                    </label>
                    <div className="password-field-wrap">
                      <input
                        className="password-input-control"
                        id="pw-new"
                        onChange={(e) => {
                          const val = e.target.value;
                          setPwNew(val);
                          if (pwErrors.new) {
                            setPwErrors((prev) => ({
                              ...prev,
                              new:
                                validateNewPassword(
                                  val,
                                  pwCurrent || undefined,
                                  locale,
                                ) ?? undefined,
                            }));
                          }
                          if (pwErrors.confirm && pwConfirm) {
                            setPwErrors((prev) => ({
                              ...prev,
                              confirm:
                                val !== pwConfirm
                                  ? tx(
                                    "Mật khẩu xác nhận chưa khớp.",
                                    "Passwords do not match.",
                                  )
                                  : undefined,
                            }));
                          }
                        }}
                        placeholder={tx("Tối thiểu 8 ký tự", "Min. 8 characters")}
                        style={pwErrors.new ? { borderColor: "#e5482d" } : undefined}
                        type={showPwNew ? "text" : "password"}
                        value={pwNew}
                      />
                      <button
                        aria-label={tx("Hiện mật khẩu", "Show password")}
                        className="password-eye-btn"
                        onClick={() => setShowPwNew(!showPwNew)}
                        type="button"
                      >
                        {showPwNew ? tx("Ẩn", "Hide") : tx("Hiện", "Show")}
                      </button>
                    </div>
                    {pwErrors.new ? (
                      <span style={{ fontSize: 12, color: "#e5482d" }}>
                        {pwErrors.new}
                      </span>
                    ) : (
                      <span style={{ fontSize: 12, color: "#71717a" }}>
                        {tx(
                          "Tối thiểu 8 ký tự, gồm ít nhất 1 chữ hoa và 1 ký tự đặc biệt.",
                          "At least 8 chars, including 1 uppercase letter and 1 special character.",
                        )}
                      </span>
                    )}
                  </div>

                  <div className="password-input-group">
                    <label className="password-input-label" htmlFor="pw-confirm">
                      {tx("Xác nhận mật khẩu mới *", "Confirm new password *")}
                    </label>
                    <div className="password-field-wrap">
                      <input
                        className="password-input-control"
                        id="pw-confirm"
                        onChange={(e) => {
                          const val = e.target.value;
                          setPwConfirm(val);
                          if (pwErrors.confirm) {
                            setPwErrors((prev) => ({
                              ...prev,
                              confirm:
                                val !== pwNew
                                  ? tx(
                                    "Mật khẩu xác nhận chưa khớp.",
                                    "Passwords do not match.",
                                  )
                                  : undefined,
                            }));
                          }
                        }}
                        placeholder={tx(
                          "Nhập lại mật khẩu mới",
                          "Re-enter new password",
                        )}
                        style={pwErrors.confirm ? { borderColor: "#e5482d" } : undefined}
                        type={showPwConfirm ? "text" : "password"}
                        value={pwConfirm}
                      />
                      <button
                        aria-label={tx("Hiện mật khẩu", "Show password")}
                        className="password-eye-btn"
                        onClick={() => setShowPwConfirm(!showPwConfirm)}
                        type="button"
                      >
                        {showPwConfirm ? tx("Ẩn", "Hide") : tx("Hiện", "Show")}
                      </button>
                    </div>
                    {(pwErrors.confirm || (pwConfirm && pwNew !== pwConfirm)) && (
                      <span style={{ fontSize: 12, color: "#e5482d" }}>
                        {pwErrors.confirm ||
                          tx(
                            "Mật khẩu xác nhận chưa khớp.",
                            "Passwords do not match.",
                          )}
                      </span>
                    )}
                  </div>

                  <div className="password-form-footer-actions">
                    <button
                      className="password-btn-save"
                      disabled={isSubmittingPassword}
                      type="submit"
                    >
                      {isSubmittingPassword
                        ? tx("Đang lưu...", "Saving...")
                        : hasPassword
                          ? tx("Đổi mật khẩu", "Change password")
                          : tx("Tạo mật khẩu", "Create password")}
                    </button>
                    <button
                      className="password-btn-cancel"
                      onClick={() => {
                        setPwCurrent("");
                        setPwNew("");
                        setPwConfirm("");
                        setPwErrors({});
                      }}
                      type="button"
                    >
                      {tx("Hủy", "Cancel")}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          ) : activeSidebarTab === "privacy" ? (
            <div className="profile-view-wrap">
              <div className="profile-section-card">
                <div className="profile-card-header">
                  <h1 className="profile-card-title">
                    {tx("Quyền riêng tư & Cá nhân hóa", "Privacy & Personalization")}
                  </h1>
                  <p className="profile-card-subtitle">
                    {tx(
                      "Kiểm soát quyền riêng tư và dữ liệu cá nhân của bạn trên sàn thương mại.",
                      "Control your privacy preferences and personal data across the marketplace.",
                    )}
                  </p>
                </div>

                <div style={{ display: "flex", flexDirection: "column" }}>
                  {/* 1. Ẩn tên khi đánh giá */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 16,
                      padding: "16px 0",
                      borderBottom: "1px solid #e4e4e7",
                    }}
                  >
                    <div style={{ maxWidth: 560 }}>
                      <div style={{ fontSize: 15, fontWeight: 600, color: "#18181b" }}>
                        {tx(
                          "Ẩn tên người dùng khi đánh giá sản phẩm",
                          "Hide username on product reviews",
                        )}
                      </div>
                      <p style={{ margin: "6px 0 0", fontSize: 13.5, lineHeight: 1.5, color: "#71717a" }}>
                        {tx(
                          "Tên của bạn sẽ hiển thị dạng viết tắt (ví dụ: t***m) trên trang sản phẩm công khai.",
                          "Your name will appear masked (e.g. t***m) on public product pages.",
                        )}
                      </p>
                    </div>
                    <label className="switch-toggle-wrap" style={{ flexShrink: 0 }}>
                      <input
                        aria-label={tx(
                          "Ẩn tên người dùng khi đánh giá sản phẩm",
                          "Hide username on product reviews",
                        )}
                        checked={hideNameOnReview}
                        onChange={(e) => {
                          setHideReviewNamePreference(e.target.checked);
                          showToast(
                            e.target.checked
                              ? tx("Đã bật ẩn danh đánh giá", "Anonymous reviews enabled")
                              : tx("Đã tắt ẩn danh đánh giá", "Anonymous reviews disabled"),
                          );
                        }}
                        type="checkbox"
                      />
                      <span className="switch-toggle-slider" />
                    </label>
                  </div>

                  {/* 2. Cá nhân hóa gợi ý sản phẩm */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 16,
                      padding: "16px 0",
                      borderBottom: "1px solid #e4e4e7",
                    }}
                  >
                    <div style={{ maxWidth: 560 }}>
                      <div style={{ fontSize: 15, fontWeight: 600, color: "#18181b" }}>
                        {tx(
                          "Cá nhân hóa gợi ý sản phẩm",
                          "Personalized product recommendations",
                        )}
                      </div>
                      <p style={{ margin: "6px 0 0", fontSize: 13.5, lineHeight: 1.5, color: "#71717a" }}>
                        {personalizedRecs
                          ? tx(
                              "Đang bật: Trang chủ ưu tiên gợi ý sản phẩm phù hợp với lịch sử xem, click và thêm vào giỏ của bạn.",
                              "Enabled: The homepage prioritizes products tailored to your viewed, clicked, and cart items.",
                            )
                          : tx(
                              "Đang tắt: Trang chủ chỉ hiển thị gợi ý phổ biến chung của toàn sàn, không dùng lịch sử hành vi cá nhân.",
                              "Disabled: The homepage only shows general popular recommendations without using personal browsing history.",
                            )}
                      </p>
                    </div>
                    <label className="switch-toggle-wrap" style={{ flexShrink: 0 }}>
                      <input
                        aria-label={tx(
                          "Cá nhân hóa gợi ý sản phẩm",
                          "Personalized product recommendations",
                        )}
                        checked={personalizedRecs}
                        onChange={(e) => {
                          const next = e.target.checked;
                          setPersonalizationEnabled(next);
                          showToast(
                            next
                              ? tx(
                                  "Đã bật gợi ý cá nhân hóa",
                                  "Personalized recommendations enabled",
                                )
                              : tx(
                                  "Đã tắt gợi ý cá nhân hóa",
                                  "Personalized recommendations disabled",
                                ),
                          );
                        }}
                        type="checkbox"
                      />
                      <span className="switch-toggle-slider" />
                    </label>
                  </div>

                  {/* 3. Yêu cầu xóa tài khoản */}
                  <div
                    style={{
                      marginTop: 20,
                      padding: 20,
                      border: "1px solid #fecaca",
                      borderRadius: 4,
                      background: "#fff5f5",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: 16,
                      flexWrap: "wrap",
                    }}
                  >
                    <div style={{ maxWidth: 520 }}>
                      <div style={{ fontSize: 15, fontWeight: 600, color: "#991b1b" }}>
                        {tx("Yêu cầu xóa tài khoản", "Request account deletion")}
                      </div>
                      <p style={{ margin: "6px 0 0", fontSize: 13, lineHeight: 1.5, color: "#b91c1c" }}>
                        {tx(
                          "Sau khi tài khoản bị xóa, toàn bộ lịch sử đơn hàng, điểm thưởng và voucher sẽ bị hủy vĩnh viễn.",
                          "Once deleted, all order history, reward points, and vouchers will be permanently lost.",
                        )}
                      </p>
                    </div>
                    <button
                      onClick={() => setShowDeleteAccountModal(true)}
                      style={{
                        background: "#ffffff",
                        border: "1px solid #e5482d",
                        color: "#e5482d",
                        minHeight: 44,
                        padding: "0 16px",
                        borderRadius: 4,
                        fontSize: 13.5,
                        fontWeight: 600,
                        cursor: "pointer",
                        whiteSpace: "nowrap",
                      }}
                      type="button"
                    >
                      {tx("Yêu cầu xóa", "Request deletion")}
                    </button>
                  </div>
                </div>
              </div>

              {showDeleteAccountModal && (
                <div
                  className="account-modal-backdrop"
                  onClick={() => setShowDeleteAccountModal(false)}
                >
                  <div
                    className="account-modal-box"
                    onClick={(e) => e.stopPropagation()}
                    style={{ maxWidth: 460 }}
                  >
                    <div className="account-modal-header">
                      <h3 className="account-modal-title" style={{ color: "#e5482d" }}>
                        {tx(
                          "Xác nhận yêu cầu xóa tài khoản",
                          "Confirm account deletion request",
                        )}
                      </h3>
                      <button
                        aria-label={tx("Đóng", "Close")}
                        className="account-modal-close-btn"
                        onClick={() => setShowDeleteAccountModal(false)}
                        type="button"
                      >
                        ✕
                      </button>
                    </div>
                    <div className="account-modal-body">
                      <p style={{ fontSize: 14, color: "#52525b", lineHeight: 1.5, margin: 0 }}>
                        {tx(
                          "Bạn có chắc chắn muốn xóa tài khoản này không? Tất cả dữ liệu gồm các đơn hàng COD đang xử lý và lịch sử giao dịch sẽ không thể khôi phục.",
                          "Are you sure you want to delete this account? All data including pending COD orders and transaction history cannot be recovered.",
                        )}
                      </p>
                    </div>
                    <div className="account-modal-footer">
                      <button
                        className="address-action-btn"
                        disabled={isDeletingAccount}
                        onClick={() => setShowDeleteAccountModal(false)}
                        type="button"
                      >
                        {tx("Hủy bỏ", "Cancel")}
                      </button>
                      <button
                        className="profile-btn-save"
                        disabled={isDeletingAccount}
                        onClick={() => void handleDeleteAccount()}
                        style={{ background: "#e5482d" }}
                        type="button"
                      >
                        {isDeletingAccount
                          ? tx("Đang xóa...", "Deleting...")
                          : tx("Đồng ý xóa", "Confirm delete")}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : activeSidebarTab === "favorites" ? (
            <div className="favorites-view-wrap">
              <div className="account-page-header-bar">
                <h1 className="account-main-title">
                  {tx("Yêu thích", "Favorites")}
                </h1>
              </div>

              {isLoadingFavorites ? (
                <div className="account-empty-box">
                  {tx(
                    "Đang tải sản phẩm yêu thích...",
                    "Loading favorite products...",
                  )}
                </div>
              ) : favoritesError ? (
                <div className="account-empty-box">
                  <p style={{ margin: "0 0 12px" }}>{favoritesError}</p>
                  <button
                    className="order-btn-outline"
                    onClick={() => void fetchFavorites()}
                    type="button"
                  >
                    {tx("Thử lại", "Retry")}
                  </button>
                </div>
              ) : favorites.length === 0 ? (
                <div className="account-empty-box">
                  <p style={{ margin: "0 0 12px" }}>
                    {tx("Chưa có sản phẩm yêu thích.", "No favorite products yet.")}
                  </p>
                  <Link className="order-btn-outline" href="/">
                    {tx("Khám phá sản phẩm", "Explore products")}
                  </Link>
                </div>
              ) : (
                <div className="favorites-grid">
                  {favorites.map((item) => (
                    <div className="favorite-card" key={item.id}>
                      <div className="favorite-img-wrap">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          alt={item.productName}
                          className="favorite-img"
                          src={item.imageUrl || "/images/cart-coffee-arabica.jpg"}
                        />
                      </div>
                      <div className="favorite-card-body">
                        <h3 className="favorite-prod-name">{item.productName}</h3>
                        <div className="favorite-price-line">
                          <span className="favorite-price-current">
                            {formatVnd(item.priceVnd)}
                          </span>
                          {item.originalPriceVnd != null &&
                            item.originalPriceVnd > item.priceVnd && (
                              <span className="favorite-price-original">
                                {formatVnd(item.originalPriceVnd)}
                              </span>
                            )}
                        </div>
                        <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                          <Link
                            className="favorite-btn-add"
                            href={`/p/${encodeURIComponent(item.slug || item.productId)}`}
                            style={{ flex: 1, textAlign: "center", textDecoration: "none" }}
                          >
                            {tx("Xem", "View")}
                          </Link>
                          <button
                            className="order-btn-outline"
                            onClick={() => void handleRemoveFavorite(item.productId)}
                            type="button"
                          >
                            {tx("Bỏ thích", "Remove")}
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : activeSidebarTab === "vouchers" ? (
            <div className="vouchers-view-wrap">
              <div className="account-page-header-bar">
                <h1 className="account-main-title">
                  {tx("Kho Voucher", "Voucher Wallet")}
                </h1>
              </div>

              <div className="vouchers-code-card">
                <div className="vouchers-code-left">
                  <input
                    aria-label={tx("Mã voucher", "Voucher code")}
                    className="vouchers-code-input"
                    onChange={(e) => setInputVoucherCode(e.target.value)}
                    placeholder={tx("Nhập mã voucher", "Enter voucher code")}
                    type="text"
                    value={inputVoucherCode}
                  />
                  <button
                    className="vouchers-apply-btn"
                    onClick={() => {
                      const code = inputVoucherCode.trim().toUpperCase();
                      if (!code) {
                        showToast(
                          tx("Vui lòng nhập mã voucher", "Please enter a voucher code"),
                        );
                        return;
                      }
                      void saveVoucherByCode(code)
                        .then(() => {
                          showToast(tx(`Đã lưu mã ${code}`, `Saved code ${code}`));
                          setInputVoucherCode("");
                          return fetchVouchers();
                        })
                        .catch((err: unknown) =>
                          showToast(
                            err instanceof Error
                              ? err.message
                              : tx(
                                "Mã không hợp lệ hoặc đã hết hạn",
                                "Invalid or expired voucher code",
                              ),
                          ),
                        );
                    }}
                    type="button"
                  >
                    {tx("Lưu mã", "Save code")}
                  </button>
                </div>
              </div>

              <div className="vouchers-tabs-bar">
                {(
                  [
                    { key: "ALL", label: tx("Tất cả", "All") },
                    { key: "FREESHIP", label: tx("Vận chuyển", "Shipping") },
                    { key: "DISCOUNT", label: tx("Giảm giá", "Discount") },
                    { key: "EXPIRED", label: tx("Hết hạn", "Expired") },
                  ] as const
                ).map((tab) => (
                  <button
                    className={`vouchers-tab-btn ${activeVoucherTab === tab.key ? "is-active" : ""}`}
                    key={tab.key}
                    onClick={() => setActiveVoucherTab(tab.key)}
                    type="button"
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {filteredVouchers.length === 0 ? (
                <div className="account-empty-box">
                  {tx("Chưa có voucher nào.", "No vouchers yet.")}
                </div>
              ) : (
                <div className="voucher-rich-grid">
                  {filteredVouchers.map((v) => (
                    <div className="voucher-ticket-box" key={v.code}>
                      <div className="voucher-col-content">
                        <div className="voucher-content-top">
                          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                            <span
                              style={{
                                display: "inline-block",
                                padding: "2px 8px",
                                borderRadius: 4,
                                background: "#f0fdfa",
                                border: "1px solid #99f6e4",
                                color: "#0f766e",
                                fontSize: 11.5,
                                fontWeight: 700,
                                letterSpacing: 0.4,
                              }}
                            >
                              {v.code}
                            </span>
                            {v.expiresAt && (
                              <span className="voucher-expiry-label">
                                {tx("HSD:", "Exp:")} {v.expiresAt}
                              </span>
                            )}
                          </div>
                          <h4 className="voucher-rich-title">{v.title}</h4>
                        </div>
                        <div className="voucher-content-bottom">
                          <Link className="voucher-btn-claim" href="/checkout">
                            {tx("Dùng ngay", "Use now")}
                          </Link>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {loyaltyWallet && (
                <div
                  style={{
                    marginTop: 20,
                    padding: "14px 16px",
                    border: "1px solid #e4e4e7",
                    borderRadius: 4,
                    background: "#f6f6f7",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    flexWrap: "wrap",
                    gap: 12,
                  }}
                >
                  <div style={{ fontSize: 13.5, color: "#18181b" }}>
                    {tx("Bạn đang có", "You currently have")}{" "}
                    <strong style={{ fontVariantNumeric: "tabular-nums" }}>
                      {loyaltyWallet.balancePoints} {tx("điểm tích lũy", "loyalty points")}
                    </strong>{" "}
                    ({formatVnd(loyaltyWallet.balanceVnd)}) ·{" "}
                    {tx("Đổi điểm lấy voucher hoặc điểm danh nhận thêm điểm.", "Redeem for vouchers or check in daily.")}
                  </div>
                  <button
                    onClick={() => handleSelectSidebarTab("loyalty")}
                    style={{
                      minHeight: 40,
                      padding: "0 14px",
                      borderRadius: 4,
                      border: "none",
                      background: "#e5482d",
                      color: "#ffffff",
                      fontSize: 13,
                      fontWeight: 600,
                      cursor: "pointer",
                    }}
                    type="button"
                  >
                    {tx("Mở ví điểm", "Open loyalty wallet")}
                  </button>
                </div>
              )}
            </div>
          ) : activeSidebarTab === "loyalty" ? (
            <LoyaltyWalletView
              error={loyaltyError}
              loading={loyaltyLoading}
              onNavigateTab={(tab) => handleSelectSidebarTab(tab)}
              onRefresh={async () => {
                await Promise.all([fetchLoyaltyData(), fetchVouchers()]);
              }}
              rewards={loyaltyRewards}
              showToast={showToast}
              wallet={loyaltyWallet}
            />
          ) : (
            <div className="notif-list-view-wrap">
              <div className="address-header-row">
                <h1 className="address-main-title">
                  {tx("Thông báo", "Notifications")}
                </h1>
                {combinedNotifications.some((n) => !n.isRead) && (
                  <button
                    className="order-btn-outline"
                    onClick={() => {
                      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
                      setRealUnreadNotifs(0);
                      if (expiryNotificationItem) {
                        const key = expiryNotificationItem.id.replace("loyalty-expiry:", "");
                        markExpiryNotificationRead(key, loyaltyWallet?.userId);
                        setExpiryNotifRev((r) => r + 1);
                      }
                      void markAllNotificationsAsRead();
                      showToast(
                        tx("Đã đánh dấu tất cả đã đọc", "Marked all as read"),
                      );
                    }}
                    type="button"
                  >
                    {tx("Đánh dấu đã đọc", "Mark all read")}
                  </button>
                )}
              </div>

              <div className="notif-tabs-bar">
                {(
                  [
                    { key: "ALL", label: tx("Tất cả", "All") },
                    { key: "ORDERS", label: tx("Đơn hàng", "Orders") },
                    { key: "PROMO", label: tx("Khuyến mãi", "Promotions") },
                    { key: "SYSTEM", label: tx("Hệ thống", "System") },
                  ] as const
                ).map((tab) => (
                  <button
                    className={`notif-tab-btn ${notifListTab === tab.key ? "is-active" : ""}`}
                    key={tab.key}
                    onClick={() => setNotifListTab(tab.key)}
                    type="button"
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {isLoadingNotifications ? (
                <div className="account-empty-box">
                  {tx("Đang tải thông báo...", "Loading notifications...")}
                </div>
              ) : filteredNotifications.length === 0 ? (
                <div className="account-empty-box">
                  {tx("Chưa có thông báo nào.", "No notifications yet.")}
                </div>
              ) : (
                <div className="notif-cards-stack">
                  {filteredNotifications.map((item) => (
                    <div
                      className={`notif-card-row ${item.isRead ? "" : "is-unread"}`}
                      key={item.id}
                      onClick={() => {
                        if (item.id.startsWith("loyalty-expiry:")) {
                          const key = item.id.replace("loyalty-expiry:", "");
                          markExpiryNotificationRead(key, loyaltyWallet?.userId);
                          setExpiryNotifRev((r) => r + 1);
                          handleSelectSidebarTab("loyalty");
                          return;
                        }
                        if (!item.isRead) {
                          setNotifications((prev) =>
                            prev.map((n) =>
                              n.id === item.id ? { ...n, isRead: true } : n,
                            ),
                          );
                          setRealUnreadNotifs((c) => Math.max(0, c - 1));
                          void markNotificationAsRead(item.id);
                        }
                        if (item.href) router.push(item.href);
                      }}
                      style={{ cursor: item.href ? "pointer" : "default" }}
                    >
                      {!item.isRead && <div className="notif-dot-unread" />}
                      <div className="notif-card-content">
                        <div className="notif-card-top">
                          <h3 className="notif-card-title">{item.title}</h3>
                          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                            <span className="notif-time-label">
                              {formatDateTime(item.createdAt, locale)}
                            </span>
                            <button
                              aria-label={tx("Xóa thông báo", "Delete notification")}
                              className="address-action-btn is-delete"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (item.id.startsWith("loyalty-expiry:")) {
                                  const key = item.id.replace("loyalty-expiry:", "");
                                  dismissExpiryNotification(key, loyaltyWallet?.userId);
                                  setExpiryNotifRev((r) => r + 1);
                                  return;
                                }
                                setNotifications((prev) =>
                                  prev.filter((n) => n.id !== item.id),
                                );
                                if (!item.isRead) {
                                  setRealUnreadNotifs((c) => Math.max(0, c - 1));
                                }
                                void deleteNotificationApi(item.id);
                              }}
                              style={{ fontSize: 12, padding: "2px 6px" }}
                              type="button"
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                        <p className="notif-card-text">{item.message}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </main>
      </div>

      {/* Modal: Thêm / Cập nhật địa chỉ */}
      {showAddressModal && (
        <div className="account-modal-backdrop" onClick={() => setShowAddressModal(false)}>
          <div
            className="account-modal-box"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 500 }}
          >
            <div className="account-modal-header">
              <h3 className="account-modal-title">
                {editingAddress
                  ? tx("Cập nhật địa chỉ", "Update address")
                  : tx("Thêm địa chỉ", "Add address")}
              </h3>
              <button
                aria-label={tx("Đóng", "Close")}
                className="account-modal-close-btn"
                onClick={() => setShowAddressModal(false)}
                type="button"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSaveAddress}>
              <div className="account-modal-body" style={{ gap: 12 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 4 }}>
                      {tx("Họ tên *", "Full name *")}
                    </label>
                    <input
                      className="profile-text-input"
                      onChange={(e) => setAddrName(e.target.value)}
                      placeholder={tx("Họ và tên", "Full name")}
                      required
                      style={{ maxWidth: "100%" }}
                      type="text"
                      value={addrName}
                    />
                  </div>
                  <div>
                    <label style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 4 }}>
                      {tx("Số điện thoại *", "Phone number *")}
                    </label>
                    <input
                      className="profile-text-input"
                      maxLength={14}
                      onChange={(e) => {
                        const val = e.target.value;
                        setAddrPhone(val);
                        if (addrPhoneError) {
                          setAddrPhoneError(validatePhone(val, locale));
                        }
                      }}
                      placeholder="0912345678"
                      required
                      style={{
                        maxWidth: "100%",
                        ...(addrPhoneError ? { borderColor: "#e5482d" } : {}),
                      }}
                      type="tel"
                      value={addrPhone}
                    />
                    {addrPhoneError && (
                      <span style={{ display: "block", fontSize: 12, color: "#e5482d", marginTop: 4 }}>
                        {addrPhoneError}
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                  <div>
                    <label
                      htmlFor="account-addr-province"
                      style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 4 }}
                    >
                      {tx("Tỉnh / Thành phố *", "Province / City *")}
                    </label>
                    <select
                      className="profile-text-input"
                      id="account-addr-province"
                      onChange={(e) => {
                        setAddrProvince(e.target.value);
                        setAddrDistrict("");
                        setAddrWard("");
                      }}
                      required
                      style={{ maxWidth: "100%", minHeight: 44 }}
                      value={addrProvince}
                    >
                      <option value="">
                        {tx("-- Chọn Tỉnh / Thành phố --", "-- Select Province / City --")}
                      </option>
                      {addrProvince && !addrProvinceOptions.includes(addrProvince) && (
                        <option value={addrProvince}>{addrProvince}</option>
                      )}
                      {addrProvinceOptions.map((province) => (
                        <option key={province} value={province}>
                          {province}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="account-addr-district"
                      style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 4 }}
                    >
                      {tx("Quận / Huyện *", "District *")}
                    </label>
                    <select
                      className="profile-text-input"
                      disabled={!addrProvince}
                      id="account-addr-district"
                      onChange={(e) => {
                        setAddrDistrict(e.target.value);
                        setAddrWard("");
                      }}
                      required
                      style={{ maxWidth: "100%", minHeight: 44 }}
                      value={addrDistrict}
                    >
                      <option value="">
                        {!addrProvince
                          ? tx(
                            "-- Chọn Tỉnh / Thành phố trước --",
                            "-- Select Province / City first --",
                          )
                          : tx("-- Chọn Quận / Huyện --", "-- Select District --")}
                      </option>
                      {addrDistrict &&
                        !addrDistrictOptions.some((d) => d.name === addrDistrict) && (
                          <option value={addrDistrict}>{addrDistrict}</option>
                        )}
                      {addrDistrictOptions.map((district) => (
                        <option key={district.name} value={district.name}>
                          {district.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="account-addr-ward"
                    style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 4 }}
                  >
                    {tx("Phường / Xã *", "Ward *")}
                  </label>
                  <select
                    className="profile-text-input"
                    disabled={!addrDistrict}
                    id="account-addr-ward"
                    onChange={(e) => setAddrWard(e.target.value)}
                    required
                    style={{ maxWidth: "100%", minHeight: 44 }}
                    value={addrWard}
                  >
                    <option value="">
                      {!addrDistrict
                        ? tx(
                          "-- Chọn Quận / Huyện trước --",
                          "-- Select District first --",
                        )
                        : tx("-- Chọn Phường / Xã --", "-- Select Ward --")}
                    </option>
                    {addrWard && !addrWardOptions.includes(addrWard) && (
                      <option value={addrWard}>{addrWard}</option>
                    )}
                    {addrWardOptions.map((ward) => (
                      <option key={ward} value={ward}>
                        {ward}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 500, marginBottom: 4 }}>
                    {tx("Địa chỉ cụ thể *", "Street address *")}
                  </label>
                  <input
                    className="profile-text-input"
                    onChange={(e) => setAddrStreet(e.target.value)}
                    placeholder={tx("Số nhà, tên đường", "House no., street name")}
                    required
                    style={{ maxWidth: "100%" }}
                    type="text"
                    value={addrStreet}
                  />
                </div>

                <label style={{ display: "inline-flex", alignItems: "center", gap: 8, cursor: "pointer" }}>
                  <input
                    checked={addrIsDefault}
                    onChange={(e) => setAddrIsDefault(e.target.checked)}
                    style={{ accentColor: "#005b52", width: 16, height: 16 }}
                    type="checkbox"
                  />
                  <span style={{ fontSize: 13 }}>
                    {tx("Đặt làm mặc định", "Set as default")}
                  </span>
                </label>
              </div>

              <div className="account-modal-footer">
                <button
                  className="address-action-btn"
                  onClick={() => setShowAddressModal(false)}
                  type="button"
                >
                  {tx("Hủy", "Cancel")}
                </button>
                <button className="profile-btn-save" type="submit">
                  {editingAddress
                    ? tx("Cập nhật", "Update")
                    : tx("Lưu địa chỉ", "Save address")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal: Cập nhật số điện thoại */}
      {showPhoneModal && (() => {
        const selectedCountry = getPhoneCountryByCode(phoneCountryCode);
        const inputMaxLen = getPhoneInputMaxLength(phoneCountryCode, tempPhone);
        const digitRangeText =
          selectedCountry.minDigits === selectedCountry.maxDigits
            ? `${selectedCountry.maxDigits}`
            : `${selectedCountry.minDigits}–${selectedCountry.maxDigits}`;
        return (
          <div className="account-modal-backdrop" onClick={() => setShowPhoneModal(false)}>
            <div
              className="account-modal-box"
              onClick={(e) => e.stopPropagation()}
              style={{ maxWidth: 490 }}
            >
              <div className="account-modal-header">
                <h3 className="account-modal-title">
                  {userPhone
                    ? tx("Đổi số điện thoại", "Change phone number")
                    : tx("Thêm số điện thoại", "Add phone number")}
                </h3>
                <button
                  aria-label={tx("Đóng", "Close")}
                  className="account-modal-close-btn"
                  onClick={() => setShowPhoneModal(false)}
                  type="button"
                >
                  ✕
                </button>
              </div>
              <form noValidate onSubmit={handleSavePhone}>
                <div className="account-modal-body" style={{ gap: 8 }}>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 500 }}>
                    {tx("Số điện thoại *", "Phone number *")}
                  </label>
                  <div style={{ display: "flex", gap: 8, alignItems: "stretch" }}>
                    <select
                      aria-label={tx("Mã quốc gia", "Country code")}
                      className="profile-text-input"
                      onChange={(e) => {
                        const nextCountry = e.target.value;
                        setPhoneCountryCode(nextCountry);
                        const nextMax = getPhoneInputMaxLength(nextCountry, tempPhone);
                        const clamped = tempPhone.slice(0, nextMax);
                        setTempPhone(clamped);
                        if (phoneError) {
                          setPhoneError(
                            validateInternationalPhone(clamped, nextCountry, locale),
                          );
                        }
                      }}
                      style={{
                        width: 190,
                        flexShrink: 0,
                        paddingLeft: 8,
                        paddingRight: 8,
                      }}
                      value={phoneCountryCode}
                    >
                      {PHONE_COUNTRIES.map((c) => (
                        <option key={c.code} value={c.code}>
                          {locale === "en" ? c.nameEn : c.nameVi} ({c.dialCode})
                        </option>
                      ))}
                    </select>
                    <input
                      autoFocus
                      className="profile-text-input"
                      inputMode="numeric"
                      maxLength={inputMaxLen}
                      onChange={(e) => {
                        const digitsOnly = e.target.value.replace(/\D/g, "");
                        const maxLen = getPhoneInputMaxLength(
                          phoneCountryCode,
                          digitsOnly,
                        );
                        const clamped = digitsOnly.slice(0, maxLen);
                        setTempPhone(clamped);
                        if (phoneError) {
                          setPhoneError(
                            validateInternationalPhone(
                              clamped,
                              phoneCountryCode,
                              locale,
                            ),
                          );
                        }
                      }}
                      placeholder={tx(
                        `Nhập ${digitRangeText} số (vd: ${selectedCountry.example})`,
                        `Enter ${digitRangeText} digits (e.g. ${selectedCountry.example})`,
                      )}
                      style={{
                        flex: 1,
                        minWidth: 0,
                        maxWidth: "100%",
                        ...(phoneError ? { borderColor: "#e5482d" } : {}),
                      }}
                      type="tel"
                      value={tempPhone}
                    />
                  </div>
                  <span style={{ fontSize: 12, color: "#64748b" }}>
                    {tx(
                      `${selectedCountry.nameVi} (${selectedCountry.dialCode}): nhập ${digitRangeText} chữ số${selectedCountry.code === "VN" ? " (hoặc 10 số nếu có số 0 đầu)" : ""} · ${tempPhone.length}/${inputMaxLen}`,
                      `${selectedCountry.nameEn} (${selectedCountry.dialCode}): enter ${digitRangeText} digits${selectedCountry.code === "VN" ? " (or 10 digits with leading 0)" : ""} · ${tempPhone.length}/${inputMaxLen}`,
                    )}
                  </span>
                  {phoneError && (
                    <span style={{ fontSize: 12, color: "#e5482d" }}>{phoneError}</span>
                  )}
                </div>
                <div className="account-modal-footer">
                  <button
                    className="address-action-btn"
                    onClick={() => setShowPhoneModal(false)}
                    type="button"
                  >
                    {tx("Hủy", "Cancel")}
                  </button>
                  <button
                    className="profile-btn-save"
                    disabled={isSubmittingPhone}
                    type="submit"
                  >
                    {isSubmittingPhone ? tx("Đang lưu...", "Saving...") : tx("Lưu", "Save")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}

      {/* Modal: Thay đổi Email */}
      {showEmailModal && (
        <div className="account-modal-backdrop">
          <div
            className="account-modal-box"
            style={{ maxWidth: 420 }}
          >
            <div className="account-modal-header">
              <h3 className="account-modal-title">
                {emailStep === 1
                  ? tx("Bước 1/3: Xác thực Email cũ", "Step 1/3: Verify old email")
                  : emailStep === 2
                    ? tx("Bước 2/3: Nhập Email mới", "Step 2/3: Enter new email")
                    : tx("Bước 3/3: Xác thực Email mới", "Step 3/3: Verify new email")}
              </h3>
              <button
                aria-label={tx("Đóng", "Close")}
                className="account-modal-close-btn"
                onClick={() => setShowEmailModal(false)}
                type="button"
              >
                ✕
              </button>
            </div>

            {emailStep === 1 ? (
              <form onSubmit={handleVerifyEmailOtp}>
                <div className="account-modal-body" style={{ gap: 10 }}>
                  <p style={{ fontSize: 13, color: "#52525b", margin: 0 }}>
                    {tx(
                      "Nhập mã OTP 6 số gửi tới email hiện tại",
                      "Enter the 6-digit OTP sent to current email",
                    )}{" "}
                    <strong>{userEmail}</strong>
                  </p>
                  <OtpSixInput
                    ariaLabelPrefix={tx("Số OTP thứ", "OTP digit")}
                    disabled={isVerifyingEmailOtp}
                    key="otp-step-1"
                    onChange={setEmailOtp}
                    onComplete={(code) => void verifyEmailOtpCode(code)}
                    value={emailOtp}
                  />
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 12, color: "#71717a" }}>
                      {isSendingEmailOtp
                        ? tx("Đang gửi...", "Sending...")
                        : tx("Chưa nhận được mã?", "Didn't receive code?")}
                    </span>
                    <button
                      className="profile-link-btn"
                      disabled={emailOtpCountdown > 0 || isSendingEmailOtp}
                      onClick={handleResendEmailOtp}
                      type="button"
                    >
                      {emailOtpCountdown > 0
                        ? tx(`Gửi lại (${emailOtpCountdown}s)`, `Resend (${emailOtpCountdown}s)`)
                        : tx("Gửi lại", "Resend")}
                    </button>
                  </div>
                </div>
                <div className="account-modal-footer">
                  <button
                    className="address-action-btn"
                    onClick={handleCancelEmailModal}
                    type="button"
                  >
                    {tx("Hủy", "Cancel")}
                  </button>
                  <button
                    className="profile-btn-save"
                    disabled={isVerifyingEmailOtp || emailOtp.trim().length < 6}
                    type="submit"
                  >
                    {isVerifyingEmailOtp
                      ? tx("Đang xác thực...", "Verifying...")
                      : tx("Tiếp tục", "Continue")}
                  </button>
                </div>
              </form>
            ) : emailStep === 2 ? (
              <form onSubmit={handleSendOtpToNewEmail}>
                <div className="account-modal-body" style={{ gap: 8 }}>
                  <label style={{ display: "block", fontSize: 13, fontWeight: 500 }}>
                    {tx("Email mới *", "New email *")}
                  </label>
                  <input
                    autoFocus
                    className="profile-text-input"
                    onChange={(e) => setNewEmailInput(e.target.value)}
                    placeholder={tx("Nhập email mới", "Enter new email")}
                    required
                    style={{ maxWidth: "100%" }}
                    type="email"
                    value={newEmailInput}
                  />
                  <p style={{ fontSize: 12, color: "#71717a", margin: 0 }}>
                    {tx(
                      "Hệ thống sẽ gửi mã OTP xác nhận tới địa chỉ email mới này.",
                      "We will send a verification OTP to this new email address.",
                    )}
                  </p>
                </div>
                <div className="account-modal-footer">
                  <button
                    className="address-action-btn"
                    onClick={handleCancelEmailModal}
                    type="button"
                  >
                    {tx("Hủy", "Cancel")}
                  </button>
                  <button
                    className="profile-btn-save"
                    disabled={isSendingEmailOtp}
                    type="submit"
                  >
                    {isSendingEmailOtp
                      ? tx("Đang gửi OTP...", "Sending OTP...")
                      : tx("Gửi mã OTP", "Send OTP")}
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleVerifyNewEmailAndSave}>
                <div className="account-modal-body" style={{ gap: 10 }}>
                  <p style={{ fontSize: 13, color: "#52525b", margin: 0 }}>
                    {tx(
                      "Nhập mã OTP 6 số gửi tới email mới",
                      "Enter the 6-digit OTP sent to",
                    )}{" "}
                    <strong>{newEmailInput.trim().toLowerCase()}</strong>
                  </p>
                  <OtpSixInput
                    ariaLabelPrefix={tx("Số OTP thứ", "OTP digit")}
                    disabled={isSubmittingNewEmail}
                    key="otp-step-3"
                    onChange={setNewEmailOtp}
                    onComplete={(code) => void verifyNewEmailAndSaveCode(code)}
                    value={newEmailOtp}
                  />
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span style={{ fontSize: 12, color: "#71717a" }}>
                      {isSendingEmailOtp
                        ? tx("Đang gửi...", "Sending...")
                        : tx("Chưa nhận được mã?", "Didn't receive code?")}
                    </span>
                    <button
                      className="profile-link-btn"
                      disabled={emailOtpCountdown > 0 || isSendingEmailOtp}
                      onClick={handleResendEmailOtp}
                      type="button"
                    >
                      {emailOtpCountdown > 0
                        ? tx(`Gửi lại (${emailOtpCountdown}s)`, `Resend (${emailOtpCountdown}s)`)
                        : tx("Gửi lại", "Resend")}
                    </button>
                  </div>
                </div>
                <div className="account-modal-footer">
                  <button
                    className="address-action-btn"
                    onClick={() => {
                      setEmailOtpCountdown(0);
                      setEmailStep(2);
                    }}
                    type="button"
                  >
                    {tx("Quay lại", "Back")}
                  </button>
                  <button
                    className="profile-btn-save"
                    disabled={isSubmittingNewEmail || newEmailOtp.trim().length < 6}
                    type="submit"
                  >
                    {isSubmittingNewEmail
                      ? tx("Đang lưu...", "Saving...")
                      : tx("Xác nhận & Lưu", "Verify & Save")}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}

      {/* Modal: Đánh giá đơn hàng */}
      {reviewOrderTarget && (
        <div className="account-modal-backdrop" onClick={() => setReviewOrderTarget(null)}>
          <div
            className="account-modal-box"
            onClick={(e) => e.stopPropagation()}
            style={{ maxWidth: 480 }}
          >
            <div className="account-modal-header">
              <h3 className="account-modal-title">
                {tx("Đánh giá đơn hàng #", "Review order #")}
                {reviewOrderTarget.shopOrderId}
              </h3>
              <button
                aria-label={tx("Đóng", "Close")}
                className="account-modal-close-btn"
                onClick={() => setReviewOrderTarget(null)}
                type="button"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmitReview}>
              <div className="account-modal-body" style={{ gap: 14 }}>
                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#18181b" }}>
                    {tx("Chất lượng đơn hàng", "Order quality")}
                  </span>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {[1, 2, 3, 4, 5].map((star) => (
                      <button
                        aria-label={tx(`Chọn ${star} sao`, `Select ${star} stars`)}
                        key={star}
                        onClick={() => setReviewRating(star)}
                        style={{
                          background: "transparent",
                          border: "none",
                          cursor: "pointer",
                          fontSize: 28,
                          lineHeight: 1,
                          padding: "2px 4px",
                          color: star <= reviewRating ? "#f59e0b" : "#d4d4d8",
                          transition: "transform 0.12s ease",
                        }}
                        type="button"
                      >
                        ★
                      </button>
                    ))}
                    <span style={{ fontSize: 13, fontWeight: 600, color: "#b45309", marginLeft: 4 }}>
                      {getRatingLabel(reviewRating, locale)}
                    </span>
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#18181b" }}>
                    {tx("Điểm nổi bật", "Highlights")}
                  </span>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                    {getReviewQuickTags(locale).map((tag) => {
                      const active = reviewTags.includes(tag);
                      return (
                        <button
                          key={tag}
                          onClick={() => handleToggleReviewTag(tag)}
                          style={{
                            padding: "5px 10px",
                            borderRadius: 999,
                            fontSize: 12,
                            cursor: "pointer",
                            border: active ? "1px solid #005b52" : "1px solid #d4d4d8",
                            background: active ? "#ecfdf5" : "#ffffff",
                            color: active ? "#005b52" : "#52525b",
                            fontWeight: active ? 600 : 400,
                          }}
                          type="button"
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                  <label
                    htmlFor="order-review-comment"
                    style={{ fontSize: 13, fontWeight: 600, color: "#18181b" }}
                  >
                    {tx("Nhận xét của bạn", "Your review")}
                  </label>
                  <textarea
                    id="order-review-comment"
                    onChange={(e) => setReviewComment(e.target.value)}
                    placeholder={tx(
                      "Chia sẻ trải nghiệm của bạn về sản phẩm, đóng gói và giao hàng...",
                      "Share your experience about the product, packaging, and delivery...",
                    )}
                    rows={3}
                    style={{
                      width: "100%",
                      padding: "10px 12px",
                      border: "1px solid #d4d4d8",
                      borderRadius: 6,
                      fontSize: 13.5,
                      resize: "vertical",
                      boxSizing: "border-box",
                      outline: "none",
                      fontFamily: "inherit",
                    }}
                    value={reviewComment}
                  />
                </div>
              </div>

              <div className="account-modal-footer">
                <button
                  className="address-action-btn"
                  onClick={() => setReviewOrderTarget(null)}
                  type="button"
                >
                  {tx("Hủy", "Cancel")}
                </button>
                <button className="profile-btn-save" type="submit">
                  {tx("Gửi đánh giá", "Submit review")}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      <LogoutConfirmModal
        loading={isLoggingOut}
        onCancel={() => setShowLogoutConfirm(false)}
        onConfirm={() => void confirmLogout()}
        open={showLogoutConfirm}
      />
    </div>
  );
}
