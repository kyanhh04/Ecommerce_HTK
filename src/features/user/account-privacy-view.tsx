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

import React, { useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useI18n } from "@/lib/i18n/client";
import {
  getPersonalizationServerSnapshot,
  getPersonalizationSnapshot,
  setPersonalizationEnabled,
  subscribePersonalizationPreference,
} from "@/features/catalog/recommendation-client";
import { AccountSidebar } from "./account-sidebar";

export function AccountPrivacyView() {
  const { tx } = useI18n();
  const [hideNameOnReview, setHideNameOnReview] = useState(true);
  const personalizedAds = useSyncExternalStore(
    subscribePersonalizationPreference,
    getPersonalizationSnapshot,
    getPersonalizationServerSnapshot,
  );
  const [showOnlineStatus, setShowOnlineStatus] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2500);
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
            {tx("Những Thiết Lập Riêng Tư", "Privacy Settings")}
          </span>
        </nav>

        <div className="profile-main-layout">
          <AccountSidebar activeTab="privacy" />

          <main className="profile-card">
            <div className="profile-card-header">
              <h1 className="profile-main-title">
                {tx("Những Thiết Lập Riêng Tư", "Privacy Settings")}
              </h1>
              <p className="profile-sub-desc">
                {tx(
                  "Kiểm soát quyền riêng tư và dữ liệu cá nhân của bạn trên sàn thương mại",
                  "Control your privacy preferences and personal data across the marketplace",
                )}
              </p>
            </div>

            <div style={{ padding: "24px", display: "flex", flexDirection: "column", gap: 28 }}>
              {/* Privacy options */}
              <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "#1e293b" }}>
                      {tx(
                        "Ẩn tên người dùng khi đánh giá sản phẩm",
                        "Hide username on product reviews",
                      )}
                    </div>
                    <div style={{ fontSize: 12.5, color: "#64748b" }}>
                      {tx(
                        "Tên của bạn sẽ hiển thị dạng viết tắt (ví dụ: t***m) trên trang sản phẩm công khai",
                        "Your name will appear masked (e.g. t***m) on public product pages",
                      )}
                    </div>
                  </div>
                  <input
                    checked={hideNameOnReview}
                    onChange={(e) => {
                      setHideNameOnReview(e.target.checked);
                      showToast(
                        e.target.checked
                          ? tx("Đã bật ẩn danh đánh giá", "Anonymous reviews enabled")
                          : tx("Đã tắt ẩn danh", "Anonymous reviews disabled"),
                      );
                    }}
                    style={{ width: 18, height: 18, accentColor: "#0f746c", cursor: "pointer" }}
                    type="checkbox"
                  />
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "#1e293b" }}>
                      {tx(
                        "Cá nhân hóa gợi ý sản phẩm",
                        "Personalized product recommendations",
                      )}
                    </div>
                    <div style={{ fontSize: 12.5, color: "#64748b" }}>
                      {tx(
                        "Cho phép hệ thống gợi ý các xưởng thủ công và nhà vườn nông sản dựa trên lịch sử xem",
                        "Allow tailored workshop & farm product suggestions based on browsing history",
                      )}
                    </div>
                  </div>
                  <input
                    checked={personalizedAds}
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
                              "Đã tắt gợi ý",
                              "Personalized recommendations disabled",
                            ),
                      );
                    }}
                    style={{ width: 18, height: 18, accentColor: "#0f746c", cursor: "pointer" }}
                    type="checkbox"
                  />
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: "#1e293b" }}>
                      {tx(
                        "Hiển thị trạng thái hoạt động",
                        "Show online activity status",
                      )}
                    </div>
                    <div style={{ fontSize: 12.5, color: "#64748b" }}>
                      {tx(
                        "Cho phép nhà bán hàng biết khi bạn đang trực tuyến trong khung chat",
                        "Let sellers see when you are active in chat",
                      )}
                    </div>
                  </div>
                  <input
                    checked={showOnlineStatus}
                    onChange={(e) => {
                      setShowOnlineStatus(e.target.checked);
                      showToast(
                        e.target.checked
                          ? tx("Đã hiện trạng thái trực tuyến", "Online status shown")
                          : tx("Đã ẩn trạng thái", "Online status hidden"),
                      );
                    }}
                    style={{ width: 18, height: 18, accentColor: "#0f746c", cursor: "pointer" }}
                    type="checkbox"
                  />
                </div>
              </div>

              {/* Danger Zone: Account Deletion */}
              <div
                style={{
                  marginTop: 16,
                  padding: 20,
                  border: "1px solid #fee2e2",
                  borderRadius: 8,
                  background: "#fff5f5",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 16,
                }}
              >
                <div>
                  <div style={{ fontSize: 14.5, fontWeight: 700, color: "#991b1b" }}>
                    {tx("Yêu Cầu Xóa Tài Khoản", "Request Account Deletion")}
                  </div>
                  <div style={{ fontSize: 12.5, color: "#b91c1c", marginTop: 2 }}>
                    {tx(
                      "Sau khi tài khoản bị xóa, toàn bộ lịch sử đơn hàng, điểm thưởng và voucher sẽ bị hủy vĩnh viễn",
                      "Once deleted, all order history, reward points, and vouchers will be permanently lost",
                    )}
                  </div>
                </div>

                <button
                  onClick={() => setIsDeleteModalOpen(true)}
                  style={{
                    background: "#ffffff",
                    border: "1px solid #dc2626",
                    color: "#dc2626",
                    padding: "8px 16px",
                    borderRadius: 4,
                    fontSize: 13,
                    fontWeight: 600,
                    cursor: "pointer",
                    whiteSpace: "nowrap",
                  }}
                  type="button"
                >
                  {tx("Yêu Cầu Xóa", "Request Deletion")}
                </button>
              </div>
            </div>
          </main>
        </div>

        {/* Modal Xóa tài khoản */}
        {isDeleteModalOpen && (
          <div className="account-modal-backdrop">
            <div className="account-modal-card" style={{ maxWidth: 460 }}>
              <div className="modal-header">
                <h3 className="modal-title" style={{ color: "#dc2626" }}>
                  {tx(
                    "Xác Nhận Yêu Cầu Xóa Tài Khoản",
                    "Confirm Account Deletion Request",
                  )}
                </h3>
                <button
                  aria-label={tx("Đóng", "Close")}
                  className="modal-close-btn"
                  onClick={() => setIsDeleteModalOpen(false)}
                  type="button"
                >
                  ✕
                </button>
              </div>

              <div className="modal-body">
                <p style={{ fontSize: 13.5, color: "#475569", lineHeight: 1.5, margin: 0 }}>
                  {tx(
                    "Bạn có chắc chắn muốn xóa tài khoản này không? Tất cả dữ liệu gồm các đơn hàng COD đang xử lý và lịch sử giao dịch sẽ không thể khôi phục.",
                    "Are you sure you want to delete this account? All data including pending COD orders and transaction history cannot be recovered.",
                  )}
                </p>
              </div>

              <div className="modal-footer">
                <button
                  className="btn-modal-cancel"
                  onClick={() => setIsDeleteModalOpen(false)}
                  type="button"
                >
                  {tx("Hủy bỏ", "Cancel")}
                </button>
                <button
                  className="btn-modal-submit"
                  onClick={() => {
                    setIsDeleteModalOpen(false);
                    showToast(
                      tx(
                        "Đã ghi nhận yêu cầu xóa tài khoản. Hệ thống sẽ xử lý trong 7 ngày làm việc.",
                        "Account deletion request recorded. It will be processed within 7 business days.",
                      ),
                    );
                  }}
                  style={{ background: "#dc2626" }}
                  type="button"
                >
                  {tx("Đồng ý xóa", "Confirm delete")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

