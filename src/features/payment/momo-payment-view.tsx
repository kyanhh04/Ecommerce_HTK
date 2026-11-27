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

export function MomoPaymentView() {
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
            }&provider=MOMO&status=SUCCEEDED`,
          );
        }
      } catch (err) {
        if (active) {
          setErrorMsg(
            err instanceof Error
              ? err.message
              : tx("Không tải được phiên MoMo.", "Could not load MoMo session."),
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
    const timer = setInterval(() => {
      setCountdown(formatCountdown(session.expiresAt));
    }, 1000);
    return () => clearInterval(timer);
  }, [session?.expiresAt]);

  const rawAction =
    session?.action?.kind === "REDIRECT"
      ? session.action.actionUrl
      : checkout?.payment?.action?.kind === "REDIRECT"
        ? checkout.payment.action.actionUrl
        : null;

  const externalUrl =
    rawAction &&
      rawAction.startsWith("http") &&
      !rawAction.includes("/checkout/payment/momo")
      ? rawAction
      : null;

  const isLocalhost =
    process.env.NEXT_PUBLIC_ALLOW_PAYMENT_SIMULATOR === "true" ||
    (typeof window !== "undefined" &&
      (window.location.hostname === "localhost" ||
        window.location.hostname === "127.0.0.1"));

  const handleSimulateMomoPaid = async () => {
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
        }&provider=MOMO&status=SUCCEEDED`,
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

  const displayAmount =
    session?.amountVnd ?? checkout?.totalAmountVnd ?? snapshot?.amountVnd ?? 0;

  const qrTarget =
    externalUrl ||
    session?.qrConfirmUrl ||
    `momo://app?action=payWithApp&amount=${displayAmount}&orderId=${paymentId}`;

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

  return (
    <div className="pay-page-root">
      <header className="pay-header">
        <div className="pay-header-inner">
          <Link className="pay-brand-link" href="/">
            <span className="pay-brand-logo" style={{ background: "#a50064" }}>
              MoMo
            </span>
            <strong>{tx("Thanh toán Ví MoMo", "MoMo Wallet Payment")}</strong>
          </Link>
        </div>
      </header>

      <div className="pay-container">
        {!paymentId ? (
          <div className="pay-card pay-card-body">
            <p>{tx("Thiếu mã giao dịch MoMo.", "Missing MoMo payment ID.")}</p>
            <Link className="pay-btn-secondary" href="/checkout">
              {tx("Quay lại trang thanh toán", "Back to checkout")}
            </Link>
          </div>
        ) : (
          <div className="pay-grid">
            <section className="pay-card">
              <div className="pay-banner is-momo">
                <div>
                  <h1 className="pay-banner-title">
                    {tx("Thanh toán qua Ví MoMo", "Pay with MoMo Wallet")}
                  </h1>
                  <p className="pay-banner-sub">
                    {tx(
                      "Quét mã QR bằng ứng dụng MoMo hoặc chuyển sang trang thanh toán MoMo Sandbox",
                      "Scan QR with your MoMo app or open the MoMo Sandbox payment gateway",
                    )}
                  </p>
                </div>
                <div className="pay-countdown-pill">
                  <span className="pay-countdown-label">
                    {tx("Đơn hết hạn", "Expires in")}
                  </span>
                  <span className="pay-countdown-time">{countdown}</span>
                </div>
              </div>

              <div className="pay-card-body">
                <div className="pay-qr-layout">
                  <div className="pay-qr-box">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      alt={tx("Mã QR thanh toán MoMo", "MoMo payment QR code")}
                      className="pay-qr-img"
                      src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(qrTarget)}`}
                    />
                  </div>

                  <div className="pay-info-list">
                    <div className="pay-info-row">
                      <div>
                        <div className="pay-info-label">
                          {tx("Nhà cung cấp", "Provider")}
                        </div>
                        <div className="pay-info-value">
                          {tx("Ví điện tử MoMo", "MoMo E-Wallet")}
                        </div>
                      </div>
                    </div>

                    <div className="pay-info-row">
                      <div>
                        <div className="pay-info-label">
                          {tx("Mã đơn hàng", "Order code")}
                        </div>
                        <div className="pay-info-value">{displayOrderCode}</div>
                      </div>
                    </div>

                    <div className="pay-info-row">
                      <div>
                        <div className="pay-info-label">
                          {tx("Số tiền thanh toán", "Payment amount")}
                        </div>
                        <div
                          className="pay-info-value is-highlight"
                          style={{ color: "#a50064" }}
                        >
                          {formatVnd(displayAmount)}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div
                  className="pay-status-bar"
                  style={{
                    background: "#fdf2f8",
                    borderColor: "#fbcfe8",
                    color: "#831843",
                  }}
                >
                  <span className="pay-pulse-dot" style={{ background: "#db2777" }} />
                  <span>
                    {isPaid
                      ? tx(
                        "Thanh toán MoMo thành công! Đang hoàn tất đơn hàng...",
                        "MoMo payment succeeded! Finalizing your order...",
                      )
                      : tx(
                        "Đang chờ xác nhận từ MoMo — trang sẽ tự động chuyển ngay khi thanh toán xong.",
                        "Waiting for MoMo confirmation — this page will redirect once paid.",
                      )}
                  </span>
                </div>

                {errorMsg && (
                  <p style={{ color: "#b91c1c", fontSize: 13, margin: "12px 0 0" }}>
                    {errorMsg}
                  </p>
                )}

                <div className="pay-actions-row">
                  {externalUrl && (
                    <a
                      className="pay-btn-primary is-momo"
                      href={externalUrl}
                      rel="noreferrer"
                    >
                      {tx("Mở cổng thanh toán MoMo", "Open MoMo payment gateway")}
                    </a>
                  )}
                  {isLocalhost && !isPaid && (
                    <button
                      className={externalUrl ? "pay-btn-secondary" : "pay-btn-primary is-momo"}
                      disabled={isSimulating}
                      onClick={() => void handleSimulateMomoPaid()}
                      type="button"
                    >
                      {isSimulating
                        ? tx("Đang xác nhận...", "Confirming...")
                        : tx(
                          "Xác nhận thanh toán MoMo (Sandbox)",
                          "Confirm MoMo payment (Sandbox)",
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
                {tx("Chi tiết đơn hàng", "Order details")}
              </h2>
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
                <strong>{tx("Tổng thanh toán", "Total payment")}</strong>
                <span className="pay-summary-total-val" style={{ color: "#a50064" }}>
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
