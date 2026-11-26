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
import { useI18n } from "@/lib/i18n/client";
import { AccountSidebar } from "./account-sidebar";

export function AccountNotificationsView() {
  const { tx } = useI18n();
  const [emailOrders, setEmailOrders] = useState(true);
  const [emailPromos, setEmailPromos] = useState(false);
  const [emailSurveys, setEmailSurveys] = useState(false);

  const [smsShipping, setSmsShipping] = useState(true);

  const [pushOrders, setPushOrders] = useState(true);
  const [pushChat, setPushChat] = useState(true);

  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
  };

  const handleToggle = (
    setter: React.Dispatch<React.SetStateAction<boolean>>,
    label: string,
  ) => {
    setter((prev) => {
      const next = !prev;
      showToast(
        `${next ? tx("Đã bật", "Enabled") : tx("Đã tắt", "Disabled")} ${label}`,
      );
      return next;
    });
  };

  return (
    <div className="account-profile-page-wrapper">
      <div className="account-profile-container">
        {toastMessage && (
          <div className="profile-toast">
            <span>✓</span>
            <span>{toastMessage}</span>
          </div>
        )}

        <nav aria-label="Breadcrumb" className="profile-breadcrumb">
          <Link href="/">{tx("Trang chủ", "Home")}</Link>
          <span className="crumb-sep">/</span>
          <Link href="/account">{tx("Tài Khoản Của Tôi", "My Account")}</Link>
          <span className="crumb-sep">/</span>
          <span className="crumb-current">
            {tx("Cài Đặt Thông Báo", "Notification Settings")}
          </span>
        </nav>

        <div className="profile-main-layout">
          <AccountSidebar activeTab="notifications" />

          <main className="profile-card">
            <div className="profile-card-header">
              <h1 className="profile-main-title">
                {tx("Cài Đặt Thông Báo", "Notification Settings")}
              </h1>
              <p className="profile-sub-desc">
                {tx(
                  "Quản lý cách chúng tôi liên hệ và cập nhật thông tin đơn hàng tới bạn",
                  "Manage how we contact you and send order status updates",
                )}
              </p>
            </div>

            <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: 32 }}>
              {/* Email Notifications */}
              <section>
                <h3
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    color: "#0f172a",
                    borderBottom: "1px solid #f1f5f9",
                    paddingBottom: 8,
                    marginBottom: 16,
                  }}
                >
                  {tx("✉️ Thông Báo Qua Email", "✉️ Email Notifications")}
                </h3>

                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: "#1e293b" }}>
                        {tx("Cập nhật tiến độ đơn hàng", "Order status updates")}
                      </div>
                      <div style={{ fontSize: 12.5, color: "#64748b" }}>
                        {tx(
                          "Nhận email thông báo khi đơn hàng được xác nhận, đóng gói và giao thành công",
                          "Receive email alerts when orders are confirmed, packed, and delivered",
                        )}
                      </div>
                    </div>
                    <input
                      checked={emailOrders}
                      onChange={() =>
                        handleToggle(
                          setEmailOrders,
                          tx("thông báo đơn hàng qua Email", "Email order alerts"),
                        )
                      }
                      style={{ width: 18, height: 18, accentColor: "#0f746c", cursor: "pointer" }}
                      type="checkbox"
                    />
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: "#1e293b" }}>
                        {tx("Khuyến mãi & Voucher độc quyền", "Promotions & Exclusive Vouchers")}
                      </div>
                      <div style={{ fontSize: 12.5, color: "#64748b" }}>
                        {tx(
                          "Nhận mã giảm giá và thông tin các sự kiện ưu đãi hàng tháng",
                          "Receive discount codes and monthly promotional event news",
                        )}
                      </div>
                    </div>
                    <input
                      checked={emailPromos}
                      onChange={() =>
                        handleToggle(
                          setEmailPromos,
                          tx("email khuyến mãi", "promotional emails"),
                        )
                      }
                      style={{ width: 18, height: 18, accentColor: "#0f746c", cursor: "pointer" }}
                      type="checkbox"
                    />
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: "#1e293b" }}>
                        {tx("Khảo sát & Đóng góp ý kiến", "Surveys & Feedback")}
                      </div>
                      <div style={{ fontSize: 12.5, color: "#64748b" }}>
                        {tx(
                          "Chia sẻ trải nghiệm mua sắm để giúp cộng đồng người mua chọn sản phẩm tốt hơn",
                          "Share your shopping experience to help other buyers choose better products",
                        )}
                      </div>
                    </div>
                    <input
                      checked={emailSurveys}
                      onChange={() =>
                        handleToggle(
                          setEmailSurveys,
                          tx("email khảo sát", "survey emails"),
                        )
                      }
                      style={{ width: 18, height: 18, accentColor: "#0f746c", cursor: "pointer" }}
                      type="checkbox"
                    />
                  </div>
                </div>
              </section>

              {/* SMS Notifications */}
              <section>
                <h3
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    color: "#0f172a",
                    borderBottom: "1px solid #f1f5f9",
                    paddingBottom: 8,
                    marginBottom: 16,
                  }}
                >
                  {tx("📱 Thông Báo Qua SMS / Tin Nhắn", "📱 SMS Notifications")}
                </h3>

                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: "#1e293b" }}>
                        {tx("Tin nhắn bưu tá giao kiện hàng COD", "COD delivery SMS alerts")}
                      </div>
                      <div style={{ fontSize: 12.5, color: "#64748b" }}>
                        {tx(
                          "Bưu tá VNPost / Viettel Post gửi SMS trước khi phát hàng để hẹn giờ đồng kiểm",
                          "Carrier sends an SMS prior to delivery to schedule open-box COD inspection",
                        )}
                      </div>
                    </div>
                    <input
                      checked={smsShipping}
                      onChange={() =>
                        handleToggle(
                          setSmsShipping,
                          tx("SMS bưu tá giao hàng", "courier delivery SMS"),
                        )
                      }
                      style={{ width: 18, height: 18, accentColor: "#0f746c", cursor: "pointer" }}
                      type="checkbox"
                    />
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: "#1e293b" }}>
                        {tx(
                          "Mã OTP xác thực & Bảo mật ngân hàng",
                          "OTP Verification & Banking Security",
                        )}
                      </div>
                      <div style={{ fontSize: 12.5, color: "#64748b" }}>
                        {tx(
                          "Bắt buộc bật nhằm bảo vệ tài khoản khi đăng nhập và liên kết thẻ",
                          "Always enabled to protect your account during sign-in and card linking",
                        )}
                      </div>
                    </div>
                    <span style={{ fontSize: 12, color: "#0f746c", fontWeight: 700 }}>
                      {tx("✓ Luôn kích hoạt", "✓ Always active")}
                    </span>
                  </div>
                </div>
              </section>

              {/* Push Notifications */}
              <section>
                <h3
                  style={{
                    fontSize: 15,
                    fontWeight: 700,
                    color: "#0f172a",
                    borderBottom: "1px solid #f1f5f9",
                    paddingBottom: 8,
                    marginBottom: 16,
                  }}
                >
                  {tx(
                    "🔔 Thông Báo Trực Tiếp (Push Notifications)",
                    "🔔 Push Notifications",
                  )}
                </h3>

                <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: "#1e293b" }}>
                        {tx(
                          "Tin nhắn trò chuyện từ Xưởng & Shop",
                          "Chat messages from Workshops & Shops",
                        )}
                      </div>
                      <div style={{ fontSize: 12.5, color: "#64748b" }}>
                        {tx(
                          "Nhận chuông thông báo khi nhà bán hàng phản hồi yêu cầu tư vấn sản phẩm",
                          "Get sound alerts when sellers reply to your product inquiries",
                        )}
                      </div>
                    </div>
                    <input
                      checked={pushChat}
                      onChange={() =>
                        handleToggle(
                          setPushChat,
                          tx("thông báo tin nhắn chat", "chat notifications"),
                        )
                      }
                      style={{ width: 18, height: 18, accentColor: "#0f746c", cursor: "pointer" }}
                      type="checkbox"
                    />
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <div>
                      <div style={{ fontSize: 14, fontWeight: 600, color: "#1e293b" }}>
                        {tx("Cập nhật trạng thái đơn mua trên sàn", "Order updates on web")}
                      </div>
                      <div style={{ fontSize: 12.5, color: "#64748b" }}>
                        {tx(
                          "Thông báo nổi trên góc trình duyệt khi trạng thái kiện hàng thay đổi",
                          "Browser toast alerts when parcel delivery status changes",
                        )}
                      </div>
                    </div>
                    <input
                      checked={pushOrders}
                      onChange={() =>
                        handleToggle(
                          setPushOrders,
                          tx("thông báo nổi đơn hàng", "order push alerts"),
                        )
                      }
                      style={{ width: 18, height: 18, accentColor: "#0f746c", cursor: "pointer" }}
                      type="checkbox"
                    />
                  </div>
                </div>
              </section>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
