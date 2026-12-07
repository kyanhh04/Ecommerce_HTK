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

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useI18n } from "@/lib/i18n/client";
import type { AuthSession } from "./auth-client";
import { useIsAdminSession } from "./use-role-policy";

export type AccountTabKey =
  | "profile"
  | "payment-methods"
  | "address"
  | "password"
  | "notifications"
  | "privacy"
  | "orders"
  | "vouchers"
  | "loyalty";

interface AccountSidebarProps {
  activeTab?: AccountTabKey;
}

export function AccountSidebar({ activeTab }: AccountSidebarProps) {
  const { tx } = useI18n();
  const pathname = usePathname();
  const isAdmin = useIsAdminSession();
  const [username, setUsername] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string>("/images/user-avatar.png");
  const [sidebarFallback, setSidebarFallback] = useState(false);
  const displayName = username || tx("Tài khoản", "Account");

  useEffect(() => {
    let mounted = true;
    async function load() {
      await Promise.resolve();
      if (!mounted) return;
      const raw = localStorage.getItem("app_auth_session");
      if (raw) {
        try {
          const session = JSON.parse(raw) as AuthSession;
          if (session.user) {
            if (session.user.email) {
              setUsername(session.user.email.split("@")[0]);
            }
            if (session.user.avatarUrl) {
              setAvatarUrl(session.user.avatarUrl);
            }
          }
        } catch {
          // ignore
        }
      }
    }
    void load();
    return () => {
      mounted = false;
    };
  }, []);

  // Determine current active item if not provided directly
  const isTabActive = (tab: AccountTabKey, path: string) => {
    if (activeTab) return activeTab === tab;
    if (path === "/account" && pathname === "/account") return true;
    if (path !== "/account" && pathname?.startsWith(path)) return true;
    return false;
  };

  return (
    <aside className="account-sidebar">
      {/* User Mini Profile Header */}
      <div className="sidebar-user-header">
        <div className="sidebar-avatar-circle">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            alt={displayName}
            onError={() => setSidebarFallback(true)}
            src={sidebarFallback || !avatarUrl ? "/images/user-avatar.png" : avatarUrl}
          />
        </div>
        <div className="sidebar-user-info">
          <span className="sidebar-username">{displayName}</span>
          <Link className="sidebar-edit-profile-link" href="/account">
            <svg
              fill="none"
              height="12"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="2"
              viewBox="0 0 24 24"
              width="12"
            >
              <path d="M12 20h9" />
              <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
            </svg>
            {tx("Sửa Hồ Sơ", "Edit Profile")}
          </Link>
        </div>
      </div>

      {/* Navigation Menu (Clean monotone SVGs, no colorful emojis) */}
      <nav className="sidebar-nav-menu">

        {/* Group 2: My Account (Active tree) */}
        <div className="sidebar-nav-group">
          <Link className="sidebar-nav-item-root" href="/account">
            <span className="sidebar-nav-icon">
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
            </span>
            <span>{tx("Tài Khoản Của Tôi", "My Account")}</span>
          </Link>

          <ul className="sidebar-sub-menu">
            <li
              className={`sidebar-sub-item ${isTabActive("profile", "/account") && pathname === "/account"
                ? "active"
                : ""
                }`}
            >
              <Link href="/account">{tx("Hồ Sơ", "Profile")}</Link>
            </li>
            {!isAdmin && (
              <li
                className={`sidebar-sub-item ${isTabActive("address", "/account/address") ? "active" : ""
                  }`}
              >
                <Link href="/account/address">
                  {tx("Địa Chỉ Nhận Hàng", "Shipping Addresses")}
                </Link>
              </li>
            )}
            <li
              className={`sidebar-sub-item ${isTabActive("password", "/account/password") ? "active" : ""
                }`}
            >
              <Link href="/account/password">
                {tx("Đổi Mật Khẩu", "Change Password")}
              </Link>
            </li>
            <li
              className={`sidebar-sub-item ${isTabActive("notifications", "/account/notifications")
                ? "active"
                : ""
                }`}
            >
              <Link href="/account/notifications">
                {tx("Cài Đặt Thông Báo", "Notification Settings")}
              </Link>
            </li>
            <li
              className={`sidebar-sub-item ${isTabActive("privacy", "/account/privacy") ? "active" : ""
                }`}
            >
              <Link href="/account/privacy">
                {tx("Những Thiết Lập Riêng Tư", "Privacy Settings")}
              </Link>
            </li>
          </ul>
        </div>

        {isAdmin ? (
          <div className="sidebar-nav-group">
            <Link className="sidebar-nav-item-root" href="/admin">
              <span>{tx("Về trang quản trị", "Admin Portal")}</span>
            </Link>
          </div>
        ) : (
          <>
            {/* Group 3: Orders */}
            <div className="sidebar-nav-group">
              <Link
                className={`sidebar-nav-item-root ${pathname?.startsWith("/account/orders") || pathname?.startsWith("/orders") ? "active-root" : ""
                  }`}
                href="/account/orders"
              >
                <span className="sidebar-nav-icon">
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
                    <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <path d="M16 10a4 4 0 0 1-8 0" />
                  </svg>
                </span>
                <span>{tx("Đơn Mua", "My Orders")}</span>
              </Link>
            </div>

            {/* Group 4: Vouchers */}
            <div className="sidebar-nav-group">
              <Link
                className={`sidebar-nav-item-root ${isTabActive("vouchers", "/account/vouchers") ? "active-root" : ""
                  }`}
                href="/account/vouchers"
              >
                <span className="sidebar-nav-icon">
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
                    <rect height="12" rx="2" width="20" x="2" y="6" />
                    <circle cx="12" cy="12" r="2" />
                    <path d="M6 12h.01M18 12h.01" />
                  </svg>
                </span>
                <span>{tx("Kho Voucher", "Voucher Wallet")}</span>
              </Link>
            </div>

            {/* Group 5: Loyalty Points */}
            <div className="sidebar-nav-group">
              <Link
                className={`sidebar-nav-item-root ${isTabActive("loyalty", "/account/loyalty") ? "active-root" : ""
                  }`}
                href="/account/loyalty"
              >
                <span className="sidebar-nav-icon">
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
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 7v10M9 10h6" />
                  </svg>
                </span>
                <span>{tx("Điểm tích lũy", "Loyalty Points")}</span>
              </Link>
            </div>
          </>
        )}
      </nav>
    </aside>
  );
}
