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

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LogoutConfirmModal } from "@/components/logout-confirm-modal";
import {
  getStoredSession,
  hasAuthSession,
  logoutUser,
  syncSessionUserProfile,
  type AuthSession,
} from "@/features/user/auth-client";
import { useI18n } from "@/lib/i18n/client";
import "@/styles/admin.css";

const adminNavList = [
  {
    href: "/admin",
    labelVi: "Tổng quan",
    labelEn: "Overview",
    exact: true,
    icon: (
      <svg
        fill="none"
        height="17"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="17"
      >
        <rect height="7" width="7" x="3" y="3" />
        <rect height="7" width="7" x="14" y="3" />
        <rect height="7" width="7" x="14" y="14" />
        <rect height="7" width="7" x="3" y="14" />
      </svg>
    ),
  },
  {
    href: "/admin/users",
    labelVi: "Người dùng & Shop",
    labelEn: "Users & Shops",
    icon: (
      <svg
        fill="none"
        height="17"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="17"
      >
        <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
        <circle cx="9" cy="7" r="4" />
        <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
        <path d="M16 3.13a4 4 0 0 1 0 7.75" />
      </svg>
    ),
  },
  {
    href: "/admin/categories",
    labelVi: "Danh mục",
    labelEn: "Categories",
    icon: (
      <svg
        fill="none"
        height="17"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="17"
      >
        <path d="M22 19a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5l2 3h9a2 2 0 0 1 2 2z" />
      </svg>
    ),
  },
  {
    href: "/admin/transactions",
    labelVi: "Giao dịch",
    labelEn: "Transactions",
    icon: (
      <svg
        fill="none"
        height="17"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="17"
      >
        <rect height="16" rx="2" width="22" x="1" y="4" />
        <line x1="1" x2="23" y1="10" y2="10" />
      </svg>
    ),
  },
  {
    href: "/admin/finance",
    labelVi: "Ví và rút tiền",
    labelEn: "Wallets & withdrawals",
    icon: null,
  },
  {
    href: "/admin/reconciliation",
    labelVi: "Đối soát tài chính",
    labelEn: "Reconciliation",
    icon: (
      <svg
        fill="none"
        height="17"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="17"
      >
        <rect height="17" rx="2" width="20" x="2" y="3" />
        <path d="M7 8h12M7 12h5M7 16h10" />
      </svg>
    ),
  },
  {
    href: "/admin/disputes",
    labelVi: "Khiếu nại 3 bên",
    labelEn: "Disputes",
    icon: (
      <svg
        fill="none"
        height="17"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="17"
      >
        <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
      </svg>
    ),
  },
  {
    href: "/admin/loyalty",
    labelVi: "Điểm tích lũy",
    labelEn: "Loyalty Points",
    icon: (
      <svg
        fill="none"
        height="17"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="17"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v10M9 10h6" />
      </svg>
    ),
  },
  {
    href: "/admin/notifications",
    labelVi: "Thông báo",
    labelEn: "Notifications",
    icon: null,
  },
  {
    href: "/admin/vouchers",
    labelVi: "Voucher & Khuyến mãi",
    labelEn: "Vouchers & Promos",
    icon: (
      <svg
        fill="none"
        height="17"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="17"
      >
        <path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z" />
        <line x1="7" x2="7.01" y1="7" y2="7" />
      </svg>
    ),
  },
  {
    href: "/admin/theme",
    labelVi: "Cấu hình sàn",
    labelEn: "Theme Settings",
    icon: (
      <svg
        fill="none"
        height="17"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="17"
      >
        <line x1="4" x2="4" y1="21" y2="14" />
        <line x1="4" x2="4" y1="10" y2="3" />
        <line x1="12" x2="12" y1="21" y2="12" />
        <line x1="12" x2="12" y1="8" y2="3" />
        <line x1="20" x2="20" y1="21" y2="16" />
        <line x1="20" x2="20" y1="12" y2="3" />
        <line x1="1" x2="7" y1="14" y2="14" />
        <line x1="9" x2="15" y1="8" y2="8" />
        <line x1="17" x2="23" y1="16" y2="16" />
      </svg>
    ),
  },
  {
    href: "/admin/banners",
    labelVi: "Banner",
    labelEn: "Banners",
    icon: (
      <svg
        fill="none"
        height="17"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2"
        viewBox="0 0 24 24"
        width="17"
      >
        <line x1="18" x2="18" y1="20" y2="10" />
        <line x1="12" x2="12" y1="20" y2="4" />
        <line x1="6" x2="6" y1="20" y2="14" />
      </svg>
    ),
  },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { locale, setLocale, tx } = useI18n();
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    const syncSession = () => {
      const stored = getStoredSession();
      setSession(stored);
      setAuthChecked(true);
      if (!hasAuthSession(stored)) {
        const target = pathname || "/admin";
        router.replace(`/login?redirect=${encodeURIComponent(target)}`);
      }
    };
    syncSession();
    window.addEventListener("auth-changed", syncSession);
    window.addEventListener("storage", syncSession);
    return () => {
      window.removeEventListener("auth-changed", syncSession);
      window.removeEventListener("storage", syncSession);
    };
  }, [pathname, router]);

  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);
  const [failedAvatarUrl, setFailedAvatarUrl] = useState<string | null>(null);
  const [defaultAvatarFailed, setDefaultAvatarFailed] = useState(false);

  const isAdminAuthenticated = hasAuthSession(session);
  const sessionUserId = session?.user?.userId ?? "";

  useEffect(() => {
    if (!isAdminAuthenticated) return;
    void syncSessionUserProfile();
  }, [isAdminAuthenticated, sessionUserId]);

  const handleLogout = () => {
    setShowLogoutConfirm(true);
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

  if (!authChecked || !session || !isAdminAuthenticated) {
    return (
      <main style={{ maxWidth: 480, margin: "80px auto", padding: 24, textAlign: "center" }}>
        <p style={{ fontSize: 15, color: "#475569" }}>
          {tx(
            "Đang kiểm tra phiên đăng nhập quản trị...",
            "Checking admin session...",
          )}
        </p>
      </main>
    );
  }

  if (session.user?.role !== "ADMIN") {
    return (
      <main
        style={{
          maxWidth: 520,
          margin: "80px auto",
          padding: 24,
          background: "#ffffff",
          border: "1px solid #e2e8f0",
          borderRadius: 10,
          textAlign: "center",
        }}
      >
        <h1 style={{ fontSize: 20, marginBottom: 8, color: "#0f172a" }}>
          {tx(
            "Không có quyền truy cập trang Quản trị",
            "Admin Access Denied",
          )}
        </h1>
        <p style={{ fontSize: 14, color: "#64748b", marginBottom: 18 }}>
          {tx("Tài khoản hiện tại", "Current account")} (
          {session.user?.email ?? tx("Chưa xác định", "Unknown")}){" "}
          {tx("có vai trò", "has role")}{" "}
          <strong>{session.user?.role ?? "USER"}</strong>,{" "}
          {tx("cần tài khoản", "requires an")} <strong>ADMIN</strong>
          {locale === "en" ? " account." : "."}
        </p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
          <Link className="admin-btn admin-btn-secondary" href="/">
            {tx("Về trang chủ", "Back to Home")}
          </Link>
          <button
            className="admin-btn admin-btn-primary"
            onClick={handleLogout}
            type="button"
          >
            {tx("Đăng xuất & đổi tài khoản", "Sign out & switch account")}
          </button>
        </div>
        <LogoutConfirmModal
          loading={isLoggingOut}
          onCancel={() => setShowLogoutConfirm(false)}
          onConfirm={() => void confirmLogout()}
          open={showLogoutConfirm}
        />
      </main>
    );
  }

  const adminDisplayName =
    session.user?.fullName?.trim() ||
    session.user?.email ||
    tx("Quản trị viên", "Administrator");
  const rawAdminAvatar = session.user?.avatarUrl?.trim() || "";
  const adminAvatarSrc =
    rawAdminAvatar && rawAdminAvatar !== failedAvatarUrl
      ? rawAdminAvatar
      : !defaultAvatarFailed
        ? "/images/user-avatar.png"
        : null;

  return (
    <div
      className={`admin-layout-root ${pathname.startsWith("/admin/users/") ? "admin-layout-user-detail" : ""
        }`}
    >
      {/* --------------------------------------------------------------------
          1. Sidebar Navigation
          -------------------------------------------------------------------- */}
      <aside aria-label={tx("Menu Quản trị", "Admin Menu")} className="admin-sidebar-v2">
        {/* Section Heading */}
        <div className="admin-sidebar-section-title">
          {tx("QUẢN TRỊ", "ADMIN")}
        </div>

        {/* Navigation Items */}
        <nav className="admin-nav-v2">
          {adminNavList.map((item) => {
            const isActive = item.exact
              ? pathname === item.href
              : pathname === item.href || pathname.startsWith(`${item.href}/`);

            return (
              <Link
                className={`admin-nav-link-v2 ${isActive ? "active" : ""}`}
                href={item.href}
                key={item.href}
              >
                <span className="admin-nav-icon-v2">{item.icon}</span>
                <span>{tx(item.labelVi, item.labelEn)}</span>
              </Link>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="admin-sidebar-footer-v2">
          <div className="admin-footer-links-group">
            <button
              className="admin-footer-action-btn"
              onClick={handleLogout}
              type="button"
            >
              <svg
                fill="none"
                height="16"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="2"
                viewBox="0 0 24 24"
                width="16"
              >
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <polyline points="16 17 21 12 16 7" />
                <line x1="21" x2="9" y1="12" y2="12" />
              </svg>
              <span>{tx("Đăng xuất", "Sign Out")}</span>
            </button>
          </div>

        </div>
      </aside>

      {/* --------------------------------------------------------------------
          2. Main Layout Area (Top Header + Content + Footer)
          -------------------------------------------------------------------- */}
      <div className="admin-main-wrapper">
        {/* Top Header Bar */}
        <header className="admin-top-header">
          <div className="admin-top-brand">
            <Link
              aria-label={tx("Trang chủ", "Home")}
              href="/"
              style={{
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#0f766e",
                textDecoration: "none",
                width: 34,
                height: 34,
                borderRadius: 6,
              }}
              title={tx("Trang chủ", "Home")}
            >
              <svg
                aria-hidden="true"
                fill="none"
                height="20"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
                viewBox="0 0 24 24"
                width="20"
              >
                <path d="M3 10.5 12 3l9 7.5" />
                <path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5" />
              </svg>
            </Link>
          </div>

          <div className="admin-top-header-right">
            <div
              aria-label={tx("Chọn ngôn ngữ", "Select language")}
              className="admin-locale-switch"
              role="group"
            >
              <button
                aria-pressed={locale === "vi"}
                className={`admin-locale-btn ${locale === "vi" ? "active" : ""}`}
                onClick={() => setLocale("vi")}
                type="button"
              >
                VI
              </button>
              <button
                aria-pressed={locale === "en"}
                className={`admin-locale-btn ${locale === "en" ? "active" : ""}`}
                onClick={() => setLocale("en")}
                type="button"
              >
                EN
              </button>
            </div>
            <Link
              aria-label={tx("Thông báo", "Notifications")}
              className="admin-header-bell-btn"
              href="/account/notifications"
              title={tx("Thông báo", "Notifications")}
            >
              <svg
                aria-hidden="true"
                fill="none"
                height="18"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.8"
                viewBox="0 0 24 24"
                width="18"
              >
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </Link>
            <div className="admin-user-profile-pill">
              <div className="admin-user-avatar-circle">
                {adminAvatarSrc ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    alt={adminDisplayName}
                    className="admin-user-avatar-img"
                    onError={() => {
                      if (rawAdminAvatar && adminAvatarSrc === rawAdminAvatar) {
                        setFailedAvatarUrl(rawAdminAvatar);
                      } else {
                        setDefaultAvatarFailed(true);
                      }
                    }}
                    src={adminAvatarSrc}
                  />
                ) : (
                  <svg
                    fill="none"
                    height="16"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2"
                    viewBox="0 0 24 24"
                    width="16"
                  >
                    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                    <circle cx="12" cy="7" r="4" />
                  </svg>
                )}
              </div>
              <div className="admin-user-details">
                <span className="admin-user-name">{adminDisplayName}</span>
              </div>
            </div>
          </div>
        </header>

        {/* Content Body */}
        <main className="admin-content-body">{children}</main>

      </div>
      <LogoutConfirmModal
        loading={isLoggingOut}
        onCancel={() => setShowLogoutConfirm(false)}
        onConfirm={() => void confirmLogout()}
        open={showLogoutConfirm}
      />
    </div>
  );
}
