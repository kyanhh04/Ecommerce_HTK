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

import React, { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AccountSidebar } from "./account-sidebar";
import { getStoredSession } from "@/features/user/auth-client";
import { useI18n, type SupportedLocale } from "@/lib/i18n/client";
import {
  claimVoucher,
  formatVoucherExpiry,
  formatVoucherHeadline,
  formatVoucherSubtitle,
  getMyVoucherWallet,
  isFreeshipVoucher,
  listPublicPlatformVouchers,
  saveVoucherByCode,
  type VoucherRecord,
} from "@/features/promotion/voucher-client";

type VoucherFilterTab = "ALL" | "PLATFORM" | "SHOP" | "SHIPPING" | "UNAVAILABLE";

function getBadgeLabel(v: VoucherRecord, locale: SupportedLocale): string {
  const isEn = locale === "en";
  if (v.claimSource === "ADMIN_GRANT") {
    return isEn ? "Gift from Platform" : "Quà tặng từ Sàn";
  }
  if (v.claimSource === "SHOP_GRANT") {
    return isEn ? "Gift from Shop" : "Quà tặng từ Shop";
  }
  if (v.issuer === "SHOP") return isEn ? "Shop Voucher" : "Voucher Gian Hàng";
  if (isFreeshipVoucher(v)) return isEn ? "Shipping Offer" : "Ưu Đãi Vận Chuyển";
  return isEn ? "Platform Voucher" : "Voucher Toàn Sàn";
}

export function AccountVouchersView() {
  const { locale, tx } = useI18n();
  const router = useRouter();
  const [activeCategory, setActiveCategory] = useState<VoucherFilterTab>("ALL");
  const [inputCode, setInputCode] = useState("");
  const [walletVouchers, setWalletVouchers] = useState<VoucherRecord[]>([]);
  const [publicPlatformVouchers, setPublicPlatformVouchers] = useState<VoucherRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [savingCode, setSavingCode] = useState(false);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2600);
  }, []);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    const token = getStoredSession()?.tokens?.accessToken;
    setIsLoggedIn(Boolean(token));
    try {
      const [pubPage, walletPage] = await Promise.all([
        listPublicPlatformVouchers(1, 50, token).catch(() => ({
          items: [],
          total: 0,
          page: 1,
          pageSize: 50,
        })),
        token
          ? getMyVoucherWallet({ page: 1, pageSize: 100 }, token).catch(() => ({
            items: [],
            total: 0,
            page: 1,
            pageSize: 100,
          }))
          : Promise.resolve({ items: [], total: 0, page: 1, pageSize: 100 }),
      ]);
      setPublicPlatformVouchers(pubPage.items ?? []);
      setWalletVouchers(walletPage.items ?? []);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData();
    const onAuthChanged = () => void loadData();
    window.addEventListener("auth-changed", onAuthChanged);
    return () => window.removeEventListener("auth-changed", onAuthChanged);
  }, [loadData]);

  const handleApplyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = inputCode.trim().toUpperCase();
    if (!trimmed) {
      showToast(tx("Vui lòng nhập mã voucher.", "Please enter a voucher code."));
      return;
    }
    const token = getStoredSession()?.tokens?.accessToken;
    if (!token) {
      showToast(
        tx(
          "Vui lòng đăng nhập để lưu mã voucher.",
          "Please sign in to save voucher codes.",
        ),
      );
      router.push("/login?redirect=/vouchers");
      return;
    }

    setSavingCode(true);
    try {
      const saved = await saveVoucherByCode(trimmed, token);
      setInputCode("");
      showToast(
        tx(
          `Đã lưu mã "${saved.code}" vào Kho Voucher!`,
          `Saved "${saved.code}" to your Voucher Wallet!`,
        ),
      );
      await loadData();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx(
              "Mã voucher không tồn tại, đã hết hạn hoặc không khả dụng.",
              "Voucher code does not exist, has expired, or is unavailable.",
            ),
      );
    } finally {
      setSavingCode(false);
    }
  };

  const handleClaim = async (voucher: VoucherRecord) => {
    const token = getStoredSession()?.tokens?.accessToken;
    if (!token) {
      showToast(
        tx("Vui lòng đăng nhập để nhận voucher.", "Please sign in to claim vouchers."),
      );
      router.push("/login?redirect=/vouchers");
      return;
    }
    if (voucher.claimedByMe) {
      navigator.clipboard?.writeText(voucher.code).catch(() => { });
      showToast(
        tx(`Đã sao chép mã ${voucher.code}`, `Copied code ${voucher.code}`),
      );
      return;
    }
    setClaimingId(voucher.id);
    try {
      await claimVoucher(voucher.id, token);
      showToast(
        tx(
          `Đã lưu voucher ${voucher.code} vào ví!`,
          `Saved voucher ${voucher.code} to wallet!`,
        ),
      );
      await loadData();
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx(
              "Không thể lưu voucher lúc này.",
              "Could not save voucher right now.",
            ),
      );
    } finally {
      setClaimingId(null);
    }
  };

  const filteredWallet = useMemo(() => {
    return walletVouchers.filter((v) => {
      const unavailable =
        v.walletStatus && v.walletStatus !== "AVAILABLE";
      if (activeCategory === "UNAVAILABLE") return Boolean(unavailable);
      if (unavailable) return false;
      if (activeCategory === "PLATFORM") return v.issuer === "PLATFORM";
      if (activeCategory === "SHOP") return v.issuer === "SHOP";
      if (activeCategory === "SHIPPING") return isFreeshipVoucher(v);
      return true;
    });
  }, [walletVouchers, activeCategory]);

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
          <span className="crumb-current">{tx("Kho Voucher", "Voucher Wallet")}</span>
        </nav>

        <div className="profile-main-layout">
          <AccountSidebar activeTab="vouchers" />

          <main className="profile-card">
            <div
              className="profile-card-header"
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 16,
              }}
            >
              <div>
                <h1 className="profile-main-title">
                  {tx(
                    "Săn Voucher & Kho Của Tôi",
                    "Claim Vouchers & My Wallet",
                  )}
                </h1>
                <p className="profile-sub-desc">
                  {tx(
                    "Lưu ưu đãi Toàn Sàn, voucher được Shop tặng và sử dụng trực tiếp khi thanh toán",
                    "Save Platform deals and Shop gift vouchers to apply directly at checkout",
                  )}
                </p>
              </div>

              <form onSubmit={(e) => void handleApplyCode(e)} style={{ display: "flex", gap: 8 }}>
                <input
                  aria-label={tx("Nhập mã voucher", "Enter voucher code")}
                  onChange={(e) => setInputCode(e.target.value)}
                  placeholder={tx("Nhập mã voucher", "Enter voucher code")}
                  style={{
                    height: 38,
                    padding: "0 12px",
                    border: "1px solid #cbd5e1",
                    borderRadius: 4,
                    fontSize: 13.5,
                    outline: "none",
                    width: 185,
                    textTransform: "uppercase",
                  }}
                  type="text"
                  value={inputCode}
                />
                <button
                  className="btn-profile-save"
                  disabled={savingCode}
                  style={{ padding: "0 18px", height: 38, fontSize: 13.5 }}
                  type="submit"
                >
                  {savingCode
                    ? tx("Đang lưu...", "Saving...")
                    : tx("Lưu mã", "Save code")}
                </button>
              </form>
            </div>

            {/* Săn Voucher Toàn Sàn */}
            <div style={{ padding: "20px 24px 10px", borderBottom: "1px solid #f1f5f9" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 12,
                }}
              >
                <h2 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: "#0f172a" }}>
                  {tx(
                    `Voucher Toàn Sàn Đang Mở Phát (${publicPlatformVouchers.length})`,
                    `Available Platform Vouchers (${publicPlatformVouchers.length})`,
                  )}
                </h2>
                {!isLoggedIn && (
                  <Link
                    href="/login?redirect=/vouchers"
                    style={{ fontSize: 12.5, color: "#0f746c", fontWeight: 600 }}
                  >
                    {tx(
                      "Đăng nhập để lưu vào ví →",
                      "Sign in to save to wallet →",
                    )}
                  </Link>
                )}
              </div>

              {publicPlatformVouchers.length === 0 ? (
                <p style={{ fontSize: 13, color: "#64748b", margin: "4px 0 12px" }}>
                  {isLoading
                    ? tx(
                        "Đang tải danh sách voucher toàn sàn...",
                        "Loading platform vouchers...",
                      )
                    : tx(
                        "Hiện chưa có voucher toàn sàn công khai nào đang mở.",
                        "No public platform vouchers are currently active.",
                      )}
                </p>
              ) : (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "repeat(auto-fill, minmax(310px, 1fr))",
                    gap: 14,
                    marginBottom: 14,
                  }}
                >
                  {publicPlatformVouchers.map((v) => {
                    const shipping = isFreeshipVoucher(v);
                    const localizedTitle =
                      locale === "en"
                        ? v.title?.en || v.title?.vi || v.code
                        : v.title?.vi || v.title?.en || v.code;
                    return (
                      <div
                        key={v.id}
                        style={{
                          display: "flex",
                          border: "1px solid #e2e8f0",
                          borderRadius: 8,
                          overflow: "hidden",
                          background: "#ffffff",
                        }}
                      >
                        <div
                          style={{
                            width: 100,
                            background: shipping ? "#eaf7f2" : "#fff7ed",
                            color: shipping ? "#0f746c" : "#c2410c",
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            justifyContent: "center",
                            padding: 10,
                            borderRight: "1px dashed #cbd5e1",
                            textAlign: "center",
                            gap: 4,
                          }}
                        >
                          <span style={{ fontSize: 12, fontWeight: 700 }}>
                            {tx("TOÀN SÀN", "PLATFORM")}
                          </span>
                          <span style={{ fontSize: 13, fontWeight: 800 }}>
                            {formatVoucherHeadline(v, locale)}
                          </span>
                        </div>
                        <div
                          style={{
                            flex: 1,
                            padding: "10px 12px",
                            display: "flex",
                            flexDirection: "column",
                            justifyContent: "space-between",
                            gap: 6,
                          }}
                        >
                          <div>
                            <div style={{ fontSize: 13.5, fontWeight: 700, color: "#0f172a" }}>
                              {localizedTitle}
                            </div>
                            <div style={{ fontSize: 12, color: "#64748b", marginTop: 2 }}>
                              {formatVoucherSubtitle(v, locale)}
                            </div>
                            <div style={{ fontSize: 11.5, color: "#94a3b8", marginTop: 2 }}>
                              {tx("Mã:", "Code:")} <strong>{v.code}</strong> ·{" "}
                              {tx("HSD:", "Exp:")}{" "}
                              {formatVoucherExpiry(v.endsAt, locale)}
                              {typeof v.remainingTotal === "number"
                                ? tx(
                                    ` · Còn ${v.remainingTotal}`,
                                    ` · ${v.remainingTotal} left`,
                                  )
                                : ""}
                            </div>
                          </div>
                          <div style={{ display: "flex", justifyContent: "flex-end" }}>
                            <button
                              disabled={claimingId === v.id}
                              onClick={() => void handleClaim(v)}
                              style={{
                                padding: "5px 12px",
                                borderRadius: 4,
                                fontSize: 12.5,
                                fontWeight: 600,
                                border: v.claimedByMe
                                  ? "1px solid #0f746c"
                                  : "none",
                                background: v.claimedByMe ? "#f0fdfa" : "#0f746c",
                                color: v.claimedByMe ? "#0f746c" : "#ffffff",
                                cursor: "pointer",
                              }}
                              type="button"
                            >
                              {claimingId === v.id
                                ? tx("Đang lưu...", "Saving...")
                                : v.claimedByMe
                                  ? tx("Đã lưu (Sao chép)", "Saved (Copy)")
                                  : tx("Lưu voucher", "Save voucher")}
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Filter Tabs cho Kho Voucher cá nhân */}
            <div
              style={{
                display: "flex",
                borderBottom: "1px solid #f1f5f9",
                background: "#fafaf9",
                padding: "0 24px",
                gap: 20,
                flexWrap: "wrap",
              }}
            >
              {(
                [
                  { id: "ALL", label: tx("Kho của tôi (Khả dụng)", "My Wallet (Available)") },
                  { id: "PLATFORM", label: tx("Voucher Sàn", "Platform Vouchers") },
                  { id: "SHOP", label: tx("Voucher Shop", "Shop Vouchers") },
                  { id: "SHIPPING", label: tx("Vận chuyển", "Shipping") },
                  { id: "UNAVAILABLE", label: tx("Hết lượt / Hết hạn", "Used up / Expired") },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  onClick={() => setActiveCategory(tab.id)}
                  style={{
                    background: "none",
                    border: "none",
                    padding: "14px 4px",
                    fontSize: 13.5,
                    fontWeight: activeCategory === tab.id ? 700 : 500,
                    color: activeCategory === tab.id ? "#0f746c" : "#64748b",
                    borderBottom:
                      activeCategory === tab.id
                        ? "2px solid #0f746c"
                        : "2px solid transparent",
                    cursor: "pointer",
                  }}
                  type="button"
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {/* My Wallet Grid */}
            <div
              style={{
                padding: "24px",
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(320px, 1fr))",
                gap: 16,
              }}
            >
              {!isLoggedIn ? (
                <div style={{ gridColumn: "1 / -1", fontSize: 13.5, color: "#64748b" }}>
                  {tx("Hãy", "Please")}{" "}
                  <Link href="/login?redirect=/vouchers" style={{ color: "#0f746c", fontWeight: 600 }}>
                    {tx("đăng nhập", "sign in")}
                  </Link>{" "}
                  {tx(
                    "để xem các voucher đã lưu hoặc được Admin/Shop tặng riêng cho bạn.",
                    "to view your saved vouchers and special gifts from Admin/Shops.",
                  )}
                </div>
              ) : filteredWallet.length === 0 ? (
                <div style={{ gridColumn: "1 / -1", fontSize: 13.5, color: "#64748b" }}>
                  {tx(
                    "Chưa có voucher nào trong mục này. Hãy lưu voucher từ Toàn Sàn hoặc trang Shop nhé!",
                    "No vouchers in this section yet. Claim vouchers from the platform or shop pages!",
                  )}
                </div>
              ) : (
                filteredWallet.map((v) => {
                  const shipping = isFreeshipVoucher(v);
                  const unavailable = v.walletStatus && v.walletStatus !== "AVAILABLE";
                  const localizedTitle =
                    locale === "en"
                      ? v.title?.en || v.title?.vi || v.code
                      : v.title?.vi || v.title?.en || v.code;
                  return (
                    <div
                      key={v.id}
                      style={{
                        display: "flex",
                        border: "1px solid #e2e8f0",
                        borderRadius: 8,
                        overflow: "hidden",
                        background: "#ffffff",
                        opacity: unavailable ? 0.65 : 1,
                        boxShadow: "0 1px 3px rgba(0,0,0,0.03)",
                      }}
                    >
                      <div
                        style={{
                          width: 102,
                          background: shipping ? "#eaf7f2" : "#fff7ed",
                          color: shipping ? "#0f746c" : "#c2410c",
                          display: "flex",
                          flexDirection: "column",
                          alignItems: "center",
                          justifyContent: "center",
                          padding: 12,
                          borderRight: "1px dashed #cbd5e1",
                          textAlign: "center",
                          gap: 4,
                        }}
                      >
                        <span style={{ fontSize: 11, fontWeight: 700 }}>{v.code}</span>
                        <span style={{ fontSize: 13, fontWeight: 800 }}>
                          {formatVoucherHeadline(v, locale)}
                        </span>
                      </div>

                      <div
                        style={{
                          flex: 1,
                          padding: "12px 14px",
                          display: "flex",
                          flexDirection: "column",
                          justifyContent: "space-between",
                          gap: 8,
                        }}
                      >
                        <div>
                          <div
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              color: "#0f746c",
                              marginBottom: 2,
                            }}
                          >
                            {getBadgeLabel(v, locale)}
                          </div>
                          <div
                            style={{
                              fontSize: 13.5,
                              fontWeight: 700,
                              color: "#0f172a",
                              lineHeight: 1.3,
                            }}
                          >
                            {localizedTitle}
                          </div>
                          <div style={{ fontSize: 12, color: "#64748b", marginTop: 4 }}>
                            {formatVoucherSubtitle(v, locale)}
                          </div>
                          {v.claimNote && (
                            <div style={{ fontSize: 11.5, color: "#0f746c", marginTop: 4 }}>
                              {tx("Lời nhắn:", "Note:")} {v.claimNote}
                            </div>
                          )}
                        </div>

                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "space-between",
                            borderTop: "1px dashed #f1f5f9",
                            paddingTop: 8,
                          }}
                        >
                          <span style={{ fontSize: 11.5, color: "#94a3b8" }}>
                            {tx("HSD:", "Exp:")}{" "}
                            {formatVoucherExpiry(v.endsAt, locale)} ·{" "}
                            {tx("Đã dùng", "Used")} {v.usedByMeCount ?? 0}/
                            {v.perUserLimit}
                          </span>
                          {!unavailable ? (
                            <Link
                              href="/checkout"
                              style={{
                                fontSize: 12.5,
                                fontWeight: 600,
                                color: "#ee4d2d",
                                textDecoration: "none",
                              }}
                            >
                              {tx("Dùng ngay →", "Use now →")}
                            </Link>
                          ) : (
                            <span style={{ fontSize: 11.5, color: "#dc2626", fontWeight: 600 }}>
                              {v.walletStatus === "USED_UP"
                                ? tx("Hết lượt", "Used up")
                                : v.walletStatus === "PAUSED"
                                  ? tx("Đang tạm dừng", "Paused")
                                  : tx("Hết hạn", "Expired")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
}
