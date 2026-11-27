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
import {
  type UserCreditCard,
  type UserBankAccount,
  type CardBrand,
  VIETNAMESE_BANKS,
} from "./account-payment-types";
import {
  getStoredCards,
  saveStoredCards,
  getStoredBanks,
  saveStoredBanks,
} from "./account-payment-storage";
import { AccountSidebar } from "@/features/user/account-sidebar";
import { useI18n } from "@/lib/i18n/client";
import { toast as globalToast } from "@/lib/toast";

export function AccountPaymentView() {
  const { tx } = useI18n();
  // State for user data
  const [cards, setCards] = useState<UserCreditCard[]>([]);
  const [banks, setBanks] = useState<UserBankAccount[]>([]);
  const [isLoaded, setIsLoaded] = useState(false);

  // Popup / Modal visibility states
  const [isAddCardOpen, setIsAddCardOpen] = useState(false);
  const [isAddBankOpen, setIsAddBankOpen] = useState(false);
  const [isOtpOpen, setIsOtpOpen] = useState(false);
  const [isSuccessOpen, setIsSuccessOpen] = useState(false);
  const [successInfo, setSuccessInfo] = useState<{
    title: string;
    desc: string;
  } | null>(null);

  // Pending action while waiting for OTP
  const [pendingOtpAction, setPendingOtpAction] = useState<
    (() => void) | null
  >(null);

  // Form states for Add Card
  const [cardNumber, setCardNumber] = useState("");
  const [cardHolder, setCardHolder] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvv, setCardCvv] = useState("");
  const [cardBillingAddress, setCardBillingAddress] = useState("");
  const [isCardDefault, setIsCardDefault] = useState(false);

  // Form states for Add Bank
  const [selectedBankCode, setSelectedBankCode] = useState(
    VIETNAMESE_BANKS[0].code,
  );
  const [bankAccountNumber, setBankAccountNumber] = useState("");
  const [bankAccountHolder, setBankAccountHolder] = useState("");
  const [bankBranch, setBankBranch] = useState("");
  const [isBankDefault, setIsBankDefault] = useState(false);

  // OTP inputs (6 digits)
  const [otpDigits, setOtpDigits] = useState<string[]>([
    "",
    "",
    "",
    "",
    "",
    "",
  ]);
  const [otpCountdown, setOtpCountdown] = useState(58);

  // Load initial stored cards and banks
  useEffect(() => {
    let mounted = true;
    async function load() {
      await Promise.resolve();
      if (!mounted) return;
      setCards(getStoredCards());
      setBanks(getStoredBanks());
      setIsLoaded(true);
    }
    void load();
    return () => {
      mounted = false;
    };
  }, []);

  // OTP Countdown timer
  useEffect(() => {
    if (!isOtpOpen) return;
    if (otpCountdown <= 0) return;
    const timer = setInterval(() => {
      setOtpCountdown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [isOtpOpen, otpCountdown]);

  // Card brand detection helper
  const detectCardBrand = (num: string): CardBrand => {
    const clean = num.replace(/\s+/g, "");
    if (/^4/.test(clean)) return "VISA";
    if (/^(5[1-5]|2[2-7])/.test(clean)) return "MASTERCARD";
    if (/^35/.test(clean)) return "JCB";
    return "NAPAS";
  };

  // Format card number with spaces (e.g. 4000 1234 5678 9010)
  const handleCardNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value.replace(/\D/g, "").slice(0, 16);
    const formatted = val.replace(/(.{4})/g, "$1 ").trim();
    setCardNumber(formatted);
  };

  // Format expiry MM/YY
  const handleExpiryChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let val = e.target.value.replace(/\D/g, "").slice(0, 4);
    if (val.length > 2) {
      val = `${val.slice(0, 2)}/${val.slice(2)}`;
    }
    setCardExpiry(val);
  };

  // Submit Add Card -> Proceed to OTP
  const handleSubmitCard = (e: React.FormEvent) => {
    e.preventDefault();
    if (!cardNumber || !cardHolder || !cardExpiry) {
      globalToast.error(
        tx("Vui lòng điền đầy đủ thông tin thẻ", "Please fill in all card details"),
      );
      return;
    }

    const brand = detectCardBrand(cardNumber);
    const clean = cardNumber.replace(/\s+/g, "");
    const masked = `•••• •••• •••• ${clean.slice(-4) || "8888"}`;
    const [expMonth = "12", expYear = "28"] = cardExpiry.split("/");

    const newCard: UserCreditCard = {
      id: `card-${Date.now()}`,
      cardNumberMasked: masked,
      cardBrand: brand,
      cardholderName: cardHolder.toUpperCase(),
      expiryMonth: expMonth,
      expiryYear: expYear,
      isDefault: isCardDefault || cards.length === 0,
      addedAt: new Date().toISOString(),
    };

    setIsAddCardOpen(false);
    // Queue the save action after OTP
    setPendingOtpAction(() => () => {
      const updated = isCardDefault
        ? cards.map((c) => ({ ...c, isDefault: false }))
        : [...cards];
      const next = [newCard, ...updated];
      setCards(next);
      saveStoredCards(next);
      // Reset form
      setCardNumber("");
      setCardHolder("");
      setCardExpiry("");
      setCardCvv("");
      setCardBillingAddress("");
      setIsCardDefault(false);
      // Show success
      setSuccessInfo({
        title: tx("Liên kết thẻ thành công!", "Card linked successfully!"),
        desc: tx(
          `Thẻ ${brand} (${masked}) đã được kích hoạt và sẵn sàng thanh toán.`,
          `Card ${brand} (${masked}) has been activated and is ready for payments.`,
        ),
      });
      setIsSuccessOpen(true);
    });

    setOtpDigits(["", "", "", "", "", ""]);
    setOtpCountdown(58);
    setIsOtpOpen(true);
  };

  // Submit Add Bank -> Proceed to OTP
  const handleSubmitBank = (e: React.FormEvent) => {
    e.preventDefault();
    if (!bankAccountNumber || !bankAccountHolder) {
      globalToast.error(
        tx(
          "Vui lòng nhập số tài khoản và tên chủ tài khoản",
          "Please enter account number and account holder name",
        ),
      );
      return;
    }

    const selectedBank =
      VIETNAMESE_BANKS.find((b) => b.code === selectedBankCode) ||
      VIETNAMESE_BANKS[0];
    const masked = `••••••••${bankAccountNumber.slice(-4) || "9888"}`;

    const newBank: UserBankAccount = {
      id: `bank-${Date.now()}`,
      bankCode: selectedBank.code,
      bankName: selectedBank.name,
      bankShortName: selectedBank.shortName,
      bankLogoText: selectedBank.shortName,
      accountNumberMasked: masked,
      accountHolderName: bankAccountHolder.toUpperCase(),
      branchOrProvince: bankBranch || tx("Hội sở chính", "Head office"),
      isDefault: isBankDefault || banks.length === 0,
      addedAt: new Date().toISOString(),
    };

    setIsAddBankOpen(false);
    // Queue save action after OTP
    setPendingOtpAction(() => () => {
      const updated = isBankDefault
        ? banks.map((b) => ({ ...b, isDefault: false }))
        : [...banks];
      const next = [newBank, ...updated];
      setBanks(next);
      saveStoredBanks(next);
      // Reset form
      setBankAccountNumber("");
      setBankAccountHolder("");
      setBankBranch("");
      setIsBankDefault(false);
      // Show success
      setSuccessInfo({
        title: tx("Liên kết ngân hàng thành công!", "Bank account linked!"),
        desc: tx(
          `Tài khoản ${selectedBank.shortName} (${masked}) đã được thêm để nhận tiền hoàn trả.`,
          `${selectedBank.shortName} account (${masked}) has been added for refunds.`,
        ),
      });
      setIsSuccessOpen(true);
    });

    setOtpDigits(["", "", "", "", "", ""]);
    setOtpCountdown(58);
    setIsOtpOpen(true);
  };

  // Verify OTP handler
  const handleVerifyOtp = () => {
    setIsOtpOpen(false);
    if (pendingOtpAction) {
      pendingOtpAction();
      setPendingOtpAction(null);
    } else {
      setSuccessInfo({
        title: tx("Xác thực OTP thành công!", "OTP verified!"),
        desc: tx(
          "Mã OTP hợp lệ. Tài khoản và thông tin bảo mật đã được đồng bộ.",
          "Valid OTP code. Account and security info have been synced.",
        ),
      });
      setIsSuccessOpen(true);
    }
  };

  // Handle OTP digit changes
  const handleOtpChange = (index: number, val: string) => {
    const char = val.slice(-1).replace(/\D/g, "");
    const next = [...otpDigits];
    next[index] = char;
    setOtpDigits(next);

    // Auto advance focus to next input
    if (char && index < 5) {
      const nextInput = document.getElementById(`otp-input-${index + 1}`);
      nextInput?.focus();
    }
  };

  // Delete card
  const handleDeleteCard = (cardId: string) => {
    const updated = cards.filter((c) => c.id !== cardId);
    if (updated.length > 0 && !updated.some((c) => c.isDefault)) {
      updated[0].isDefault = true;
    }
    setCards(updated);
    saveStoredCards(updated);
  };

  // Set card default
  const handleSetDefaultCard = (cardId: string) => {
    const updated = cards.map((c) => ({
      ...c,
      isDefault: c.id === cardId,
    }));
    setCards(updated);
    saveStoredCards(updated);
  };

  // Delete bank
  const handleDeleteBank = (bankId: string) => {
    const updated = banks.filter((b) => b.id !== bankId);
    if (updated.length > 0 && !updated.some((b) => b.isDefault)) {
      updated[0].isDefault = true;
    }
    setBanks(updated);
    saveStoredBanks(updated);
  };

  // Set bank default
  const handleSetDefaultBank = (bankId: string) => {
    const updated = banks.map((b) => ({
      ...b,
      isDefault: b.id === bankId,
    }));
    setBanks(updated);
    saveStoredBanks(updated);
  };

  return (
    <div className="account-payment-page-wrapper">
      <div className="account-payment-container">
        {/* ================================================================ */}
        {/* BREADCRUMB                                                       */}
        {/* ================================================================ */}
        <nav aria-label="Breadcrumb" className="account-breadcrumb">
          <Link href="/">{tx("Trang chủ", "Home")}</Link>
          <span className="crumb-sep">/</span>
          <Link href="/account">{tx("Tài Khoản Của Tôi", "My Account")}</Link>
          <span className="crumb-sep">/</span>
          <span className="crumb-current">
            {tx(
              "Phương Thức Thanh Toán & Thẻ / Ngân Hàng",
              "Payment Methods & Cards / Banks",
            )}
          </span>
        </nav>

        {/* ================================================================ */}
        {/* MAIN 2-COLUMN LAYOUT                                             */}
        {/* ================================================================ */}
        <div className="account-main-layout">
          {/* Reusable Clean Account Sidebar */}
          <AccountSidebar activeTab="payment-methods" />

          {/* ============================================================== */}
          {/* RIGHT CONTENT: PAYMENT METHODS CARDS                           */}
          {/* ============================================================== */}
          <main className="account-content-col">
            {/* ------------------------------------------------------------ */}
            {/* CARD 1: THẺ TÍN DỤNG / GHI NỢ                                */}
            {/* ------------------------------------------------------------ */}
            <section className="account-section-card">
              <div className="section-card-header">
                <div className="header-title-block">
                  <div className="header-title-row">
                    <h2 className="section-main-title">
                      {tx("Thẻ Tín Dụng / Ghi Nợ", "Credit / Debit Cards")}
                    </h2>
                    <span className="pci-badge">
                      {tx("Bảo mật PCI-DSS", "PCI-DSS Secured")}
                    </span>
                  </div>
                  <p className="section-sub-desc">
                    {tx(
                      "Quản lý thẻ thanh toán quốc tế và nội địa đã liên kết để thanh toán tức thì.",
                      "Manage linked international and domestic payment cards for instant checkout.",
                    )}
                  </p>
                </div>

                <button
                  className="btn-primary-add"
                  onClick={() => setIsAddCardOpen(true)}
                  type="button"
                >
                  <svg
                    fill="none"
                    height="16"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.5"
                    viewBox="0 0 24 24"
                    width="16"
                  >
                    <line x1="12" x2="12" y1="5" y2="19" />
                    <line x1="5" x2="19" y1="12" y2="12" />
                  </svg>
                  {tx("+ Thêm Thẻ Mới", "+ Add New Card")}
                </button>
              </div>

              <div className="section-card-body">
                {isLoaded && cards.length === 0 ? (
                  /* Empty state matching the design mockup */
                  <div className="empty-state-box">
                    <div className="empty-icon-circle">
                      <svg
                        fill="none"
                        height="30"
                        stroke="#94a3b8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.8"
                        viewBox="0 0 24 24"
                        width="30"
                      >
                        <rect height="14" rx="2" width="20" x="2" y="5" />
                        <line x1="2" x2="22" y1="10" y2="10" />
                      </svg>
                    </div>
                    <h3 className="empty-heading">
                      {tx("Bạn chưa liên kết thẻ.", "You haven't linked any cards yet.")}
                    </h3>
                    <p className="empty-subtext">
                      {tx(
                        "Liên kết thẻ tín dụng hoặc ghi nợ (Visa, Mastercard, JCB) để trải nghiệm thanh toán 1 chạm an toàn và nhận thêm ưu đãi.",
                        "Link a credit or debit card (Visa, Mastercard, JCB) for secure 1-tap checkout and exclusive perks.",
                      )}
                    </p>
                    <button
                      className="btn-link-action"
                      onClick={() => setIsAddCardOpen(true)}
                      type="button"
                    >
                      {tx("+ Liên kết thẻ ngay", "+ Link card now")}
                    </button>
                  </div>
                ) : (
                  /* Populated Cards Grid */
                  <div className="payment-items-grid">
                    {cards.map((card) => (
                      <div
                        className={`payment-item-card ${card.isDefault ? "is-default" : ""
                          }`}
                        key={card.id}
                      >
                        <div className="item-card-top">
                          <span
                            className={`item-brand-badge brand-${card.cardBrand.toLowerCase()}`}
                          >
                            {card.cardBrand}
                          </span>
                          {card.isDefault && (
                            <span className="item-default-pill">
                              {tx("Mặc định", "Default")}
                            </span>
                          )}
                        </div>

                        <div className="item-card-number">
                          {card.cardNumberMasked}
                        </div>

                        <div className="item-card-meta">
                          <span className="holder-name">
                            {card.cardholderName}
                          </span>
                          <span>
                            {tx("Hết hạn:", "Expires:")} {card.expiryMonth}/
                            {card.expiryYear}
                          </span>
                        </div>

                        <div className="item-card-actions">
                          {!card.isDefault && (
                            <button
                              className="btn-card-action"
                              onClick={() => handleSetDefaultCard(card.id)}
                              type="button"
                            >
                              {tx("Thiết lập mặc định", "Set as default")}
                            </button>
                          )}
                          <button
                            className="btn-card-action danger"
                            onClick={() => handleDeleteCard(card.id)}
                            type="button"
                          >
                            {tx("Xóa", "Remove")}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* ------------------------------------------------------------ */}
            {/* CARD 2: TÀI KHOẢN NGÂN HÀNG CỦA TÔI                           */}
            {/* ------------------------------------------------------------ */}
            <section className="account-section-card">
              <div className="section-card-header">
                <div className="header-title-block">
                  <div className="header-title-row">
                    <h2 className="section-main-title">
                      {tx("Tài Khoản Ngân Hàng Của Tôi", "My Bank Accounts")}
                    </h2>
                    <span className="napas-badge">VietQR / NAPAS</span>
                  </div>
                  <p className="section-sub-desc">
                    {tx(
                      "Tài khoản dùng để nhận tiền hoàn trả hoặc rút tiền số dư sàn.",
                      "Account used for receiving refunds or withdrawing platform balance.",
                    )}
                  </p>
                </div>

                <button
                  className="btn-primary-add"
                  onClick={() => setIsAddBankOpen(true)}
                  type="button"
                >
                  <svg
                    fill="none"
                    height="16"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.5"
                    viewBox="0 0 24 24"
                    width="16"
                  >
                    <line x1="12" x2="12" y1="5" y2="19" />
                    <line x1="5" x2="19" y1="12" y2="12" />
                  </svg>
                  {tx("+ Thêm Ngân Hàng Liên Kết", "+ Add Bank Account")}
                </button>
              </div>

              <div className="section-card-body">
                {isLoaded && banks.length === 0 ? (
                  /* Empty state matching the design mockup */
                  <div className="empty-state-box">
                    <div className="empty-icon-circle">
                      <svg
                        fill="none"
                        height="30"
                        stroke="#94a3b8"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth="1.8"
                        viewBox="0 0 24 24"
                        width="30"
                      >
                        <path d="M3 21h18" />
                        <path d="M3 10h18" />
                        <path d="M5 6l7-3 7 3" />
                        <path d="M4 10v11" />
                        <path d="M20 10v11" />
                        <path d="M8 14v4" />
                        <path d="M12 14v4" />
                        <path d="M16 14v4" />
                      </svg>
                    </div>
                    <h3 className="empty-heading">
                      {tx(
                        "Bạn chưa có tài khoản ngân hàng.",
                        "You have no bank accounts yet.",
                      )}
                    </h3>
                    <p className="empty-subtext">
                      {tx(
                        "Vui lòng thêm tài khoản ngân hàng chính chủ để thuận tiện trong việc nhận tiền hoàn trả khi hủy đơn hàng hoặc trả hàng.",
                        "Please add a bank account in your own name to easily receive refunds on cancellations or returns.",
                      )}
                    </p>
                    <button
                      className="btn-link-action"
                      onClick={() => setIsAddBankOpen(true)}
                      type="button"
                    >
                      {tx("+ Thêm tài khoản ngân hàng", "+ Add bank account")}
                    </button>
                  </div>
                ) : (
                  /* Populated Bank Accounts Grid */
                  <div className="payment-items-grid">
                    {banks.map((b) => (
                      <div
                        className={`payment-item-card ${b.isDefault ? "is-default" : ""
                          }`}
                        key={b.id}
                      >
                        <div className="item-card-top">
                          <span className="item-brand-badge brand-bank">
                            🏛️ {b.bankShortName}
                          </span>
                          {b.isDefault && (
                            <span className="item-default-pill">
                              {tx("Mặc định", "Default")}
                            </span>
                          )}
                        </div>

                        <div className="item-card-number">
                          {b.accountNumberMasked}
                        </div>

                        <div className="item-card-meta">
                          <span className="holder-name">
                            {b.accountHolderName}
                          </span>
                          <span>{b.branchOrProvince}</span>
                        </div>

                        <div className="item-card-actions">
                          {!b.isDefault && (
                            <button
                              className="btn-card-action"
                              onClick={() => handleSetDefaultBank(b.id)}
                              type="button"
                            >
                              {tx("Thiết lập mặc định", "Set as default")}
                            </button>
                          )}
                          <button
                            className="btn-card-action danger"
                            onClick={() => handleDeleteBank(b.id)}
                            type="button"
                          >
                            {tx("Xóa", "Remove")}
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </section>

            {/* ------------------------------------------------------------ */}
            {/* BOTTOM SECURITY GUARANTEE BANNER                             */}
            {/* ------------------------------------------------------------ */}
            <div className="security-guarantee-card">
              <div className="security-icon-wrap">
                <svg
                  fill="none"
                  height="22"
                  stroke="#0f746c"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="2"
                  viewBox="0 0 24 24"
                  width="22"
                >
                  <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
                  <polyline points="9 12 11 14 15 10" />
                </svg>
              </div>
              <div className="security-text-block">
                <h4 className="security-title">
                  {tx(
                    "Cam kết bảo mật thông tin thanh toán chuẩn quốc tế",
                    "International-standard payment security commitment",
                  )}
                </h4>
                <p className="security-desc">
                  {tx(
                    "Sàn thương mại tuân thủ các quy định bảo mật ngân hàng cao nhất, toàn bộ dữ liệu thẻ và tài khoản được mã hóa đầu cuối với chuẩn PCI-DSS Level 1. Chúng tôi không lưu giữ mã CVV/CVC của bạn.",
                    "Our marketplace complies with top banking security standards; all card and bank data is end-to-end encrypted under PCI-DSS Level 1. We never store your CVV/CVC code.",
                  )}
                </p>
              </div>
            </div>
          </main>
        </div>

        {/* ================================================================ */}
        {/* POPUP 1: MODAL THÊM THẺ MỚI                                     */}
        {/* ================================================================ */}
        {isAddCardOpen && (
          <div className="account-modal-backdrop">
            <div className="account-modal-card">
              <div className="modal-header">
                <h3 className="modal-title">
                  {tx("Thêm Thẻ Tín Dụng / Ghi Nợ", "Add Credit / Debit Card")}
                </h3>
                <button
                  aria-label={tx("Đóng", "Close")}
                  className="modal-close-btn"
                  onClick={() => setIsAddCardOpen(false)}
                  type="button"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSubmitCard}>
                <div className="modal-body">
                  <div className="modal-notice-banner">
                    <span>🛡️</span>
                    <span>
                      {tx(
                        "Thông tin thẻ được mã hóa bảo mật chuẩn PCI-DSS cấp độ 1",
                        "Card info is encrypted under PCI-DSS Level 1 security",
                      )}
                    </span>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="card-number-input">
                      {tx("Số thẻ", "Card number")}
                    </label>
                    <input
                      className="form-input"
                      id="card-number-input"
                      maxLength={19}
                      onChange={handleCardNumberChange}
                      placeholder="4000 1234 5678 9010"
                      required
                      type="text"
                      value={cardNumber}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="card-holder-input">
                      {tx("Tên in trên thẻ (không dấu)", "Name on card")}
                    </label>
                    <input
                      className="form-input"
                      id="card-holder-input"
                      onChange={(e) =>
                        setCardHolder(e.target.value.toUpperCase())
                      }
                      placeholder="NGUYEN VAN A"
                      required
                      type="text"
                      value={cardHolder}
                    />
                  </div>

                  <div className="form-row-2">
                    <div className="form-group">
                      <label className="form-label" htmlFor="card-expiry-input">
                        {tx("Ngày hết hạn (MM/YY)", "Expiry date (MM/YY)")}
                      </label>
                      <input
                        className="form-input"
                        id="card-expiry-input"
                        maxLength={5}
                        onChange={handleExpiryChange}
                        placeholder="MM/YY"
                        required
                        type="text"
                        value={cardExpiry}
                      />
                    </div>

                    <div className="form-group">
                      <label className="form-label" htmlFor="card-cvv-input">
                        {tx("Mã CVV / CVC", "CVV / CVC")}
                      </label>
                      <input
                        className="form-input"
                        id="card-cvv-input"
                        maxLength={4}
                        onChange={(e) =>
                          setCardCvv(e.target.value.replace(/\D/g, ""))
                        }
                        placeholder="123"
                        required
                        type="password"
                        value={cardCvv}
                      />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="card-billing-input">
                      {tx("Địa chỉ thanh toán", "Billing address")}
                    </label>
                    <input
                      className="form-input"
                      id="card-billing-input"
                      onChange={(e) => setCardBillingAddress(e.target.value)}
                      placeholder={tx(
                        "Ví dụ: 123 Nguyễn Huệ, Quận 1, TP.HCM",
                        "e.g. 123 Nguyen Hue, District 1, HCMC",
                      )}
                      type="text"
                      value={cardBillingAddress}
                    />
                  </div>

                  <label className="form-checkbox-label">
                    <input
                      checked={isCardDefault}
                      onChange={(e) => setIsCardDefault(e.target.checked)}
                      type="checkbox"
                    />
                    <span>
                      {tx(
                        "Đặt làm thẻ thanh toán mặc định",
                        "Set as default payment card",
                      )}
                    </span>
                  </label>
                </div>

                <div className="modal-footer">
                  <button
                    className="btn-modal-cancel"
                    onClick={() => setIsAddCardOpen(false)}
                    type="button"
                  >
                    {tx("Hủy", "Cancel")}
                  </button>
                  <button className="btn-modal-submit" type="submit">
                    {tx("Lưu & Xác thực", "Save & Verify")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* POPUP 2: MODAL THÊM TÀI KHOẢN NGÂN HÀNG                          */}
        {/* ================================================================ */}
        {isAddBankOpen && (
          <div className="account-modal-backdrop">
            <div className="account-modal-card">
              <div className="modal-header">
                <h3 className="modal-title">
                  {tx("Thêm Tài Khoản Ngân Hàng", "Add Bank Account")}
                </h3>
                <button
                  aria-label={tx("Đóng", "Close")}
                  className="modal-close-btn"
                  onClick={() => setIsAddBankOpen(false)}
                  type="button"
                >
                  ✕
                </button>
              </div>

              <form onSubmit={handleSubmitBank}>
                <div className="modal-body">
                  <div className="modal-notice-banner">
                    <span>ℹ️</span>
                    <span>
                      {tx(
                        "Vui lòng nhập tài khoản chính chủ để thuận tiện nhận tiền hoàn trả.",
                        "Please enter an account in your own name to receive refunds smoothly.",
                      )}
                    </span>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="bank-select">
                      {tx("Chọn Ngân hàng", "Select Bank")}
                    </label>
                    <select
                      className="form-select"
                      id="bank-select"
                      onChange={(e) => setSelectedBankCode(e.target.value)}
                      value={selectedBankCode}
                    >
                      {VIETNAMESE_BANKS.map((b) => (
                        <option key={b.code} value={b.code}>
                          {b.shortName} - {b.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="bank-acc-input">
                      {tx("Số tài khoản ngân hàng", "Bank account number")}
                    </label>
                    <input
                      className="form-input"
                      id="bank-acc-input"
                      onChange={(e) =>
                        setBankAccountNumber(
                          e.target.value.replace(/\D/g, ""),
                        )
                      }
                      placeholder={tx("Ví dụ: 0071000123456", "e.g. 0071000123456")}
                      required
                      type="text"
                      value={bankAccountNumber}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="bank-holder-input">
                      {tx(
                        "Tên chủ tài khoản (in hoa không dấu)",
                        "Account holder name (uppercase)",
                      )}
                    </label>
                    <input
                      className="form-input"
                      id="bank-holder-input"
                      onChange={(e) =>
                        setBankAccountHolder(e.target.value.toUpperCase())
                      }
                      placeholder="NGUYEN VAN A"
                      required
                      type="text"
                      value={bankAccountHolder}
                    />
                  </div>

                  <div className="form-group">
                    <label className="form-label" htmlFor="bank-branch-input">
                      {tx("Chi nhánh / Tỉnh thành", "Branch / Province")}
                    </label>
                    <input
                      className="form-input"
                      id="bank-branch-input"
                      onChange={(e) => setBankBranch(e.target.value)}
                      placeholder={tx(
                        "Ví dụ: Chi nhánh Ba Đình, Hà Nội",
                        "e.g. Ba Dinh Branch, Hanoi",
                      )}
                      type="text"
                      value={bankBranch}
                    />
                  </div>

                  <label className="form-checkbox-label">
                    <input
                      checked={isBankDefault}
                      onChange={(e) => setIsBankDefault(e.target.checked)}
                      type="checkbox"
                    />
                    <span>
                      {tx(
                        "Đặt làm tài khoản nhận tiền mặc định",
                        "Set as default payout account",
                      )}
                    </span>
                  </label>
                </div>

                <div className="modal-footer">
                  <button
                    className="btn-modal-cancel"
                    onClick={() => setIsAddBankOpen(false)}
                    type="button"
                  >
                    {tx("Hủy", "Cancel")}
                  </button>
                  <button className="btn-modal-submit" type="submit">
                    {tx("Hoàn tất liên kết", "Complete linking")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* POPUP 3: MODAL XÁC THỰC OTP                                     */}
        {/* ================================================================ */}
        {isOtpOpen && (
          <div className="account-modal-backdrop">
            <div className="account-modal-card" style={{ maxWidth: 440 }}>
              <div className="modal-header">
                <h3 className="modal-title">
                  {tx("Xác Thực Bảo Mật (OTP)", "Security Verification (OTP)")}
                </h3>
                <button
                  aria-label={tx("Đóng", "Close")}
                  className="modal-close-btn"
                  onClick={() => setIsOtpOpen(false)}
                  type="button"
                >
                  ✕
                </button>
              </div>

              <div className="modal-body" style={{ textAlign: "center" }}>
                <p style={{ fontSize: 13.5, color: "#64748b", margin: 0 }}>
                  {tx(
                    "Mã xác thực gồm 6 chữ số đã được gửi qua SMS đến số điện thoại ",
                    "A 6-digit verification code was sent via SMS to ",
                  )}
                  <strong style={{ color: "#0f172a" }}>+84 98***678</strong>
                </p>

                <div className="otp-inputs-row">
                  {otpDigits.map((digit, idx) => (
                    <input
                      aria-label={tx(
                        `Chữ số OTP thứ ${idx + 1}`,
                        `OTP digit ${idx + 1}`,
                      )}
                      className="otp-box-input"
                      id={`otp-input-${idx}`}
                      key={idx}
                      maxLength={1}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      type="text"
                      value={digit}
                    />
                  ))}
                </div>

                <div className="otp-resend-row">
                  {otpCountdown > 0 ? (
                    <span>
                      {tx("Gửi lại mã sau:", "Resend code in:")}{" "}
                      <strong style={{ color: "#0f746c" }}>
                        {otpCountdown}s
                      </strong>
                    </span>
                  ) : (
                    <button
                      className="otp-resend-btn"
                      onClick={() => setOtpCountdown(58)}
                      type="button"
                    >
                      {tx("Gửi lại mã OTP ngay", "Resend OTP now")}
                    </button>
                  )}
                </div>
              </div>

              <div className="modal-footer" style={{ justifyContent: "center" }}>
                <button
                  className="btn-modal-cancel"
                  onClick={() => setIsOtpOpen(false)}
                  type="button"
                >
                  {tx("Hủy", "Cancel")}
                </button>
                <button
                  className="btn-modal-submit"
                  onClick={handleVerifyOtp}
                  type="button"
                >
                  {tx("Xác nhận mã OTP", "Verify OTP")}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* ================================================================ */}
        {/* POPUP 4: THÔNG BÁO THÀNH CÔNG                                    */}
        {/* ================================================================ */}
        {isSuccessOpen && (
          <div className="account-modal-backdrop">
            <div className="account-modal-card" style={{ maxWidth: 420 }}>
              <div className="success-modal-body">
                <div className="success-check-circle">
                  <svg
                    fill="none"
                    height="36"
                    stroke="currentColor"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeWidth="2.5"
                    viewBox="0 0 24 24"
                    width="36"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </div>
                <h3 className="success-title">
                  {successInfo?.title ??
                    tx("Thao tác thành công!", "Action succeeded!")}
                </h3>
                <p className="success-desc">
                  {successInfo?.desc ??
                    tx(
                      "Thông tin thẻ / tài khoản đã được xác thực an toàn.",
                      "Card / bank account information has been verified securely.",
                    )}
                </p>
                <button
                  className="btn-modal-submit"
                  onClick={() => setIsSuccessOpen(false)}
                  style={{ width: "100%", padding: "12px 20px" }}
                  type="button"
                >
                  {tx("Đóng & Tiếp tục", "Close & Continue")}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

