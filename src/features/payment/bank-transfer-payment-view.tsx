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

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { clearCart } from "@/features/order/cart-client";
import { getCheckout } from "@/features/order/data";
import type { CheckoutReview } from "@/features/order/types";
import { formatVnd } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import {
  fetchPaymentStatus,
  getPendingOrderSnapshot,
  simulateConfirmPayment,
  type InitiatedPaymentSession,
  type PendingOrderSnapshot,
} from "./payment-client";

function formatCountdown(expiresAt?: string): string {
  if (!expiresAt) return "15:00";
  const diff = Math.max(0, Math.floor((Date.parse(expiresAt) - Date.now()) / 1000));
  const mins = String(Math.floor(diff / 60)).padStart(2, "0");
  const secs = String(diff % 60).padStart(2, "0");
  return `${mins}:${secs}`;
}

export function BankTransferPaymentView() {
  const { tx } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const paymentId = searchParams.get("paymentId") ?? "";
  const queryCheckoutId = searchParams.get("checkoutId") ?? "";

  const [session, setSession] = useState<InitiatedPaymentSession | null>(null);
  const [checkout, setCheckout] = useState<CheckoutReview | null>(null);
  const snapshot: PendingOrderSnapshot | null = useMemo(
    () => getPendingOrderSnapshot(paymentId || undefined),
    [paymentId],
  );
  const [countdown, setCountdown] = useState("15:00");
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [isPaid, setIsPaid] = useState(false);
  const [isSimulating, setIsSimulating] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const effectiveCheckoutId = session?.checkoutId || queryCheckoutId || snapshot?.checkoutId || "";

  useEffect(() => {
    if (!paymentId) return;
    let active = true;

    const load = async () => {
      try {
        const res = await fetchPaymentStatus(paymentId);
        if (!active) return;
        setSession(res);
        setErrorMsg(null);
        if (res.status === "SUCCEEDED") {
          setIsPaid(true);
          void clearCart({ localOnly: true });
          const targetCheckout = res.checkoutId || queryCheckoutId;
          router.replace(
            `/checkout/result?paymentId=${encodeURIComponent(paymentId)}${targetCheckout ? `&checkoutId=${encodeURIComponent(targetCheckout)}` : ""
            }&provider=BANK_VIETQR&status=SUCCEEDED`,
          );
        }
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : tx(
                  "Không tải được thông tin chuyển khoản.",
                  "Could not load bank transfer details.",
                ),
          );
        }
      }
    };

    const handleFocus = () => {
      if (document.visibilityState === "visible") {
        void load();
      }
    };

    void load();
    const poll = setInterval(() => void load(), 1500);
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleFocus);
    return () => {
      active = false;
      clearInterval(poll);
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleFocus);
    };
  }, [paymentId, queryCheckoutId, router, tx]);

  useEffect(() => {
    if (!effectiveCheckoutId) return;
    let active = true;
    void getCheckout(effectiveCheckoutId)
      .then((data) => {
        if (active && data) setCheckout(data);
      })
      .catch(() => { });
    return () => {
      active = false;
    };
  }, [effectiveCheckoutId]);

  useEffect(() => {
    if (!session?.expiresAt) return;
    const expiry = session.expiresAt;
    void Promise.resolve().then(() => setCountdown(formatCountdown(expiry)));
    const timer = setInterval(() => {
      setCountdown(formatCountdown(expiry));
    }, 1000);
    return () => clearInterval(timer);
  }, [session?.expiresAt]);

  const bankAction =
    session?.action?.kind === "BANK_TRANSFER"
      ? session.action
      : checkout?.payment?.action?.kind === "BANK_TRANSFER"
        ? checkout.payment.action
        : null;

  const canSimulate =
    process.env.NEXT_PUBLIC_ALLOW_PAYMENT_SIMULATOR === "true" ||
    (typeof window !== "undefined" &&
      (window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1"));
  const closed = session?.status === "FAILED" || session?.status === "EXPIRED" || countdown === "00:00";

  const handleSimulateBankPaid = async () => {
    if (!paymentId || isSimulating) return;
    setIsSimulating(true);
    setErrorMsg(null);
    try {
      const confirmed = await simulateConfirmPayment(paymentId);
      setSession(confirmed);
      setIsPaid(true);
      await clearCart({ localOnly: true });
      const targetCheckout = confirmed.checkoutId || effectiveCheckoutId;
      router.replace(
        `/checkout/result?paymentId=${encodeURIComponent(paymentId)}${targetCheckout ? `&checkoutId=${encodeURIComponent(targetCheckout)}` : ""
        }&provider=BANK_VIETQR&status=SUCCEEDED`,
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : tx(
              "Không thể xác nhận giao dịch sandbox.",
              "Could not confirm sandbox transaction.",
            ),
      );
    } finally {
      setIsSimulating(false);
    }
  };

  const handleCopy = (label: string, val: string) => {
    if (!val) return;
    void navigator.clipboard.writeText(val);
    setCopiedField(label);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const displayItems = checkout
    ? checkout.acceptedShops.flatMap((shop) =>
      shop.items.map((item) => ({
        skuId: item.skuId,
        productName: item.productName,
        quantity: item.quantity,
        unitPriceVnd: item.unitPriceVnd,
      })),
    )
    : (snapshot?.items ?? []);

  const displayRecipientName =
    checkout?.address?.recipientName || snapshot?.recipientName;
  const displayRecipientPhone =
    checkout?.address?.phone || snapshot?.recipientPhone;
  const displayOrderCode =
    effectiveCheckoutId
      ? `#${effectiveCheckoutId.slice(0, 8).toUpperCase()}`
      : snapshot?.orderCode || (paymentId ? `#${paymentId.slice(0, 8).toUpperCase()}` : "—");
  const displayAmount =
    session?.amountVnd ?? checkout?.totalAmountVnd ?? snapshot?.amountVnd ?? 0;

  return (
    <div className="pay-page-root">
      <header className="pay-header">
        <div className="pay-header-inner">
          <Link className="pay-brand-link" href="/">
            <span className="pay-brand-logo">HTK</span>
            <strong>
              {tx("Chuyển khoản ngân hàng VietQR", "VietQR Bank Transfer")}
            </strong>
          </Link>
          <span className="pay-header-badge">
            {tx("Đối soát tự động qua SePay", "Auto-reconciled via SePay")}
          </span>
        </div>
      </header>

      <div className="pay-container">
        {!paymentId ? (
          <div className="pay-card pay-card-body">
            <p>{tx("Thiếu mã giao dịch thanh toán.", "Missing payment transaction ID.")}</p>
            <Link className="pay-btn-secondary" href="/checkout">
              {tx("Quay lại trang thanh toán", "Back to checkout")}
            </Link>
          </div>
        ) : (
          <div className="pay-grid">
            <section className="pay-card">
              <div className="pay-banner is-bank">
                <div>
                  <h1 className="pay-banner-title">
                    {tx("Thanh toán cho sàn HTK", "Pay the HTK marketplace")}
                  </h1>
                  <p className="pay-banner-sub">
                    {tx(
                      "Chỉ thanh toán một lần cho toàn bộ đơn hàng, kể cả khi mua từ nhiều shop.",
                      "Pay once for the entire checkout, even when buying from multiple shops.",
                    )}
                  </p>
                </div>
                <div className="pay-countdown-pill">
                  <span className="pay-countdown-label">
                    {tx("Hết hạn sau", "Expires in")}
                  </span>
                  <span className="pay-countdown-time">{countdown}</span>
                </div>
              </div>

              <div className="pay-card-body">
                {canSimulate && !closed && (
                  <p role="note" style={{ margin: "0 0 16px", color: "var(--text)", lineHeight: 1.5 }}>
                    {tx(
                      "Để thử nghiệm, chọn “Mô phỏng thanh toán” bên dưới. Không chuyển tiền bằng ứng dụng ngân hàng vì giao dịch đó dùng tiền thật.",
                      "For a demo, choose “Simulate payment” below. Do not use a banking app: bank transfers move real money.",
                    )}
                  </p>
                )}
                {closed ? (
                  <p role="alert">{tx("Phiên thanh toán đã kết thúc. Không chuyển tiền vào mã cũ.", "Payment session closed. Do not use the old QR code.")}</p>
                ) : session?.provider === "SIMULATOR" ? (
                  <p>{tx("Đây là giao dịch mô phỏng. Không cần chuyển khoản.", "This is a simulation. No bank transfer is needed.")}</p>
                ) : bankAction ? (
                  <div className="pay-qr-layout">
                    <div className="pay-qr-box">
                      {bankAction.qrImageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          alt={tx("Mã QR chuyển khoản VietQR", "VietQR bank transfer QR code")}
                          className="pay-qr-img"
                          src={bankAction.qrImageUrl}
                        />
                      )}
                      <span className="pay-qr-caption">
                        {bankAction.qrImageUrl ? tx(
                          "Mã QR đã điền sẵn số tiền & nội dung chuyển khoản",
                          "QR code already includes amount & transfer note",
                        ) : tx("Không có mã QR cho giao dịch này.", "No QR code is available for this transaction.")}
                      </span>
                    </div>

                    <div className="pay-info-list">
                      <div className="pay-info-row">
                        <div>
                          <div className="pay-info-label">{tx("Ngân hàng", "Bank")}</div>
                          <div className="pay-info-value">{bankAction.bankName}</div>
                        </div>
                      </div>

                      <div className="pay-info-row">
                        <div>
                          <div className="pay-info-label">
                            {tx("Số tài khoản", "Account number")}
                          </div>
                          <div className="pay-info-value">{bankAction.accountNumber}</div>
                        </div>
                        <button
                          className="pay-copy-btn"
                          onClick={() => handleCopy("stk", bankAction.accountNumber)}
                          type="button"
                        >
                          {copiedField === "stk"
                            ? tx("Đã chép", "Copied")
                            : tx("Sao chép", "Copy")}
                        </button>
                      </div>

                      <div className="pay-info-row">
                        <div>
                          <div className="pay-info-label">
                            {tx("Chủ tài khoản thu hộ của sàn", "Marketplace account holder")}
                          </div>
                          <div className="pay-info-value">{bankAction.accountHolder}</div>
                        </div>
                      </div>

                      <div className="pay-info-row">
                        <div>
                          <div className="pay-info-label">
                            {tx("Số tiền chính xác", "Exact amount")}
                          </div>
                          <div className="pay-info-value is-highlight">
                            {formatVnd(bankAction.amountVnd)}
                          </div>
                        </div>
                        <button
                          className="pay-copy-btn"
                          onClick={() => handleCopy("amount", String(bankAction.amountVnd))}
                          type="button"
                        >
                          {copiedField === "amount"
                            ? tx("Đã chép", "Copied")
                            : tx("Sao chép", "Copy")}
                        </button>
                      </div>

                      <div className="pay-info-row">
                        <div>
                          <div className="pay-info-label">
                            {tx(
                              "Nội dung chuyển khoản (bắt buộc)",
                              "Transfer reference (required)",
                            )}
                          </div>
                          <div className="pay-info-value is-highlight">
                            {bankAction.transferContent}
                          </div>
                        </div>
                        <button
                          className="pay-copy-btn"
                          onClick={() => handleCopy("content", bankAction.transferContent)}
                          type="button"
                        >
                          {copiedField === "content"
                            ? tx("Đã chép", "Copied")
                            : tx("Sao chép", "Copy")}
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <p style={{ color: "#64748b", fontSize: 14 }}>
                    {tx("Đang tải thông tin mã VietQR...", "Loading VietQR details...")}
                  </p>
                )}

                {!closed && <div className="pay-status-bar">
                  <span className="pay-pulse-dot" />
                  <span>
                    {isPaid
                      ? tx(
                          "Đã xác nhận thanh toán. Đang hoàn tất đơn hàng…",
                          "Payment confirmed. Finalizing your order…",
                        )
                      : session?.provider === "SIMULATOR"
                        ? tx("Đang chờ xác nhận mô phỏng.", "Waiting for demo confirmation.")
                      : tx(
                          "Hệ thống đang tự động chờ biến động số dư — sau khi chuyển khoản xong trang sẽ tự động hoàn tất.",
                          "Waiting automatically for incoming transfer — this page will complete as soon as payment arrives.",
                        )}
                  </span>
                </div>}

                {errorMsg && (
                  <p style={{ color: "#b91c1c", fontSize: 13, margin: "12px 0 0" }}>
                    {errorMsg}
                  </p>
                )}

                <div className="pay-actions-row">
                  {canSimulate && !isPaid && session?.status === "PENDING" && countdown !== "00:00" && (
                    <button
                      className="pay-btn-primary"
                      disabled={isSimulating}
                      onClick={() => void handleSimulateBankPaid()}
                      type="button"
                    >
                      {isSimulating
                        ? tx("Đang xác nhận...", "Confirming...")
                        : tx(
                            "Mô phỏng thanh toán",
                            "Simulate payment",
                          )}
                    </button>
                  )}
                  <Link className="pay-btn-secondary" href="/checkout">
                    {tx("Đổi phương thức thanh toán", "Change payment method")}
                  </Link>
                </div>
              </div>
            </section>

            <aside className="pay-card pay-card-body">
              <h2 className="pay-summary-title">
                {tx("Thông tin đơn hàng", "Order summary")}
              </h2>
              <div className="pay-summary-line">
                <span>{tx("Mã đơn hàng", "Order code")}</span>
                <strong>{displayOrderCode}</strong>
              </div>
              <div className="pay-summary-line">
                <span>{tx("Mã giao dịch", "Transaction ID")}</span>
                <span>{paymentId.slice(0, 12)}...</span>
              </div>
              {displayRecipientName && (
                <div className="pay-summary-line">
                  <span>{tx("Người nhận", "Recipient")}</span>
                  <span>
                    {displayRecipientName} ({displayRecipientPhone})
                  </span>
                </div>
              )}
              {displayItems.length > 0 && (
                <div style={{ margin: "12px 0", borderTop: "1px solid #f1f5f9", paddingTop: 10 }}>
                  {displayItems.map((item) => (
                    <div className="pay-summary-line" key={item.skuId}>
                      <span>
                        {item.productName} × {item.quantity}
                      </span>
                      <span>{formatVnd(item.unitPriceVnd * item.quantity)}</span>
                    </div>
                  ))}
                </div>
              )}
              <div className="pay-summary-total">
                <strong>{tx("Tổng cần thanh toán", "Total due")}</strong>
                <span className="pay-summary-total-val">
                  {formatVnd(displayAmount)}
                </span>
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
