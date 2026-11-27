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
  logoutUser,
  type AuthSession,
} from "@/features/user/auth-client";
import "@/styles/admin.css";

const adminNavList = [
  {
    href: "/admin",
    label: "Tổng quan",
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
    label: "Người dùng & Shop",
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
    label: "Danh mục",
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
    label: "Giao dịch & COD",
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
    href: "/admin/reconciliation",
    label: "Đối soát tài chính",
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
    label: "Khiếu nại 3 bên",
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
    label: "Điểm tích lũy",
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
    href: "/admin/vouchers",
    label: "Voucher & Khuyến mãi",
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
    href: "/admin/shops",
    label: "Quản lý gian hàng",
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
        <path d="M3 9h18l-1.5-6h-15z" />
        <path d="M5 9v12h14V9M9 21v-7h6v7" />
      </svg>
    ),
  },
  {
    href: "/admin/theme",
    label: "Cấu hình sàn",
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
    label: "Banner",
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
  {
    href: "/admin/i18n",
    label: "Thông điệp",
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
        <path d="M3 18v-6a9 9 0 0 1 18 0v6" />
        <path d="M21 19a2 2 0 0 1-2 2h-1a2 2 0 0 1-2-2v-3a2 2 0 0 1 2-2h3zM3 19a2 2 0 0 0 2 2h1a2 2 0 0 0 2-2v-3a2 2 0 0 0-2-2H3z" />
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
  const [session, setSession] = useState<AuthSession | null>(null);
  const [authChecked, setAuthChecked] = useState(false);

  useEffect(() => {
    const syncSession = () => {
      const stored = getStoredSession();
      setSession(stored);
      setAuthChecked(true);
      if (!stored?.tokens?.accessToken) {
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

  if (!authChecked || !session?.tokens?.accessToken) {
    return (
      <main style={{ maxWidth: 480, margin: "80px auto", padding: 24, textAlign: "center" }}>
        <p style={{ fontSize: 15, color: "#475569" }}>
          Đang kiểm tra phiên đăng nhập quản trị...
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
          Không có quyền truy cập trang Quản trị
        </h1>
        <p style={{ fontSize: 14, color: "#64748b", marginBottom: 18 }}>
          Tài khoản hiện tại ({session.user?.email ?? "Chưa xác định"}) có vai trò{" "}
          <strong>{session.user?.role ?? "USER"}</strong>, cần tài khoản{" "}
          <strong>ADMIN</strong>.
        </p>
        <div style={{ display: "flex", gap: 10, justifyContent: "center" }}>
          <Link className="admin-btn admin-btn-secondary" href="/">
            Về trang chủ
          </Link>
          <button
            className="admin-btn admin-btn-primary"
            onClick={handleLogout}
            type="button"
          >
            Đăng xuất &amp; đổi tài khoản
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
    session.user?.fullName?.trim() || session.user?.email || "Quản trị viên";

  return (
    <div
      className={`admin-layout-root ${
        pathname.startsWith("/admin/users/") ? "admin-layout-user-detail" : ""
      }`}
    >
      {/* --------------------------------------------------------------------
          1. Sidebar Navigation
          -------------------------------------------------------------------- */}
      <aside aria-label="Menu Quản trị" className="admin-sidebar-v2">
        {/* Section Heading */}
        <div className="admin-sidebar-section-title">QUẢN TRỊ</div>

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
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Sidebar Footer */}
        <div className="admin-sidebar-footer-v2">
          <div className="admin-footer-links-group">
            <Link className="admin-footer-action-btn" href="/admin/theme">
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
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z" />
              </svg>
              <span>Cài đặt hệ thống</span>
            </Link>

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
              <span>Đăng xuất</span>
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
            <Link href="/" style={{ textDecoration: "none" }}>
              <span className="admin-brand-title-v2">Quản trị</span>
            </Link>
          </div>

          <div className="admin-top-header-right">
            <div className="admin-user-profile-pill">
              <div className="admin-user-avatar-circle">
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
