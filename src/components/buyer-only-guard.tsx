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

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { LogoutConfirmModal } from "@/components/logout-confirm-modal";
import { logoutUser } from "@/features/user/auth-client";
import { useAuthSession } from "@/features/user/use-role-policy";
import { isAdminSession } from "@/features/user/role-policy";
import { useI18n } from "@/lib/i18n/client";

export interface BuyerOnlyGuardProps {
  children: React.ReactNode;
  scope?: "shopping" | "seller";
}

export function BuyerOnlyGuard({
  children,
  scope = "shopping",
}: BuyerOnlyGuardProps) {
  const router = useRouter();
  const { tx } = useI18n();
  const session = useAuthSession();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  if (!isAdminSession(session)) {
    return <>{children}</>;
  }

  const title =
    scope === "seller"
      ? tx(
          "Tài khoản quản trị không sử dụng Kênh người bán",
          "Administrator accounts cannot use Seller Center",
        )
      : tx(
          "Tài khoản quản trị không hỗ trợ mua sắm",
          "Administrator accounts cannot use shopping features",
        );

  const description =
    scope === "seller"
      ? tx(
          "Để tách bạch nhiệm vụ vận hành và tránh xung đột lợi ích, tài khoản quản trị không thể mở hoặc quản lý gian hàng cá nhân.",
          "To keep platform governance separate and avoid conflicts of interest, administrator accounts cannot open or operate a personal shop.",
        )
      : tx(
          "Để tách bạch quyền quản trị và hạn chế rủi ro vận hành, tài khoản quản trị không có giỏ hàng, thanh toán hay đơn mua cá nhân. Hãy đăng xuất và dùng tài khoản người mua riêng nếu bạn muốn đặt hàng.",
          "To separate administrative privileges and prevent operational risks, administrator accounts do not have cart, checkout, or personal order capabilities. Sign out and use a separate buyer account to place orders.",
        );

  const confirmLogout = async () => {
    setIsLoggingOut(true);
    try {
      await logoutUser();
    } finally {
      setIsLoggingOut(false);
      setShowLogoutConfirm(false);
      router.push("/login");
      router.refresh();
    }
  };

  return (
    <main
      style={{
        maxWidth: 560,
        margin: "64px auto",
        padding: "32px 24px",
        background: "#ffffff",
        border: "1px solid #e4e4e7",
        borderRadius: 4,
        textAlign: "left",
      }}
    >
      <h1
        style={{
          margin: "0 0 12px",
          fontSize: 22,
          fontWeight: 600,
          lineHeight: 1.35,
          color: "#18181b",
        }}
      >
        {title}
      </h1>
      <p
        style={{
          margin: "0 0 24px",
          fontSize: 14,
          lineHeight: 1.5,
          color: "#71717a",
          maxWidth: "70ch",
        }}
      >
        {description}
      </p>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
        <Link
          href="/admin"
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: 44,
            padding: "0 20px",
            borderRadius: 4,
            background: "var(--brand, #E5482D)",
            color: "#ffffff",
            fontSize: 14,
            fontWeight: 600,
            textDecoration: "none",
          }}
        >
          {tx("Về trang quản trị", "Go to Admin Portal")}
        </Link>
        <button
          onClick={() => setShowLogoutConfirm(true)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: 44,
            padding: "0 20px",
            borderRadius: 4,
            background: "#ffffff",
            border: "1px solid #18181b",
            color: "#18181b",
            fontSize: 14,
            fontWeight: 500,
            cursor: "pointer",
          }}
          type="button"
        >
          {tx("Đăng xuất để đổi tài khoản", "Sign out & switch account")}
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
