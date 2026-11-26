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
import { useSearchParams } from "next/navigation";
import { clearCart, syncCartFromBackend } from "@/features/order/cart-client";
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

function getProviderLabel(provider: string, locale: "vi" | "en"): string {
  const isEn = locale === "en";
  switch (provider) {
    case "COD":
      return isEn
        ? "Cash on Delivery (COD)"
        : "Thanh toán khi nhận hàng (COD)";
    case "BANK_VIETQR":
      return isEn
        ? "Bank Transfer (VietQR)"
        : "Chuyển khoản ngân hàng (VietQR)";
    case "MOMO":
      return isEn ? "MoMo E-Wallet" : "Ví điện tử MoMo";
    case "VNPAY":
      return isEn ? "VNPay Payment Gateway" : "Cổng thanh toán VNPay";
    case "SIMULATOR":
      return isEn ? "Sandbox Payment Gateway" : "Cổng thanh toán thử nghiệm";
    default:
      return "";
  }
}

export function PaymentResultView() {
  const { locale, tx } = useI18n();
  const searchParams = useSearchParams();
  const paymentId = searchParams.get("paymentId") ?? "";
  const queryCheckoutId = searchParams.get("checkoutId") ?? "";
  const queryStatus = searchParams.get("status") ?? "";
  const queryProvider = searchParams.get("provider") ?? "";
  const momoResultCode = searchParams.get("resultCode");

  const [session, setSession] = useState<InitiatedPaymentSession | null>(null);
  const [checkout, setCheckout] = useState<CheckoutReview | null>(null);
  const snapshot: PendingOrderSnapshot | null = useMemo(
    () => getPendingOrderSnapshot(paymentId || undefined),
    [paymentId],
  );
  const [isLoading, setIsLoading] = useState(Boolean(paymentId || queryCheckoutId));

  useEffect(() => {
    if (!paymentId && !queryCheckoutId) {
      if (momoResultCode === "0" || queryStatus === "SUCCEEDED") {
        void clearCart({ localOnly: true });
      }
      return;
    }
    let active = true;

    const syncStatus = async () => {
      try {
        let resolvedCheckoutId = queryCheckoutId || snapshot?.checkoutId || "";
        let paymentSucceeded =
          momoResultCode === "0" ||
          queryStatus === "SUCCEEDED" ||
          queryStatus === "COD_PENDING";

        if (paymentId) {
          const res =
            momoResultCode === "0"
              ? await simulateConfirmPayment(paymentId)
              : await fetchPaymentStatus(paymentId);
          if (!active) return;
          setSession(res);
          resolvedCheckoutId = res.checkoutId || resolvedCheckoutId;
          paymentSucceeded =
            res.status === "SUCCEEDED" ||
            res.status === "COD_PENDING" ||
            res.status === "COD_COLLECTED";
        }

        if (paymentSucceeded) {
          await clearCart({ localOnly: true });
          void syncCartFromBackend();
        }

        if (resolvedCheckoutId) {
          for (let attempt = 0; attempt < 6; attempt += 1) {
            if (!active) return;
            try {
              const review = await getCheckout(resolvedCheckoutId);
              if (!active) return;
              if (review) {
                setCheckout(review);
                if (
                  review.orderStatus === "CONFIRMED" ||
                  review.orderStatus === "CANCELLED" ||
                  review.orderStatus === "EXPIRED" ||
                  !paymentSucceeded
                ) {
                  break;
                }
              }
            } catch {
              break;
            }
            await new Promise((r) => setTimeout(r, 1200));
          }
          if (paymentSucceeded) {
            void syncCartFromBackend();
          }
        }
      } catch {
        if (momoResultCode === "0" || queryStatus === "SUCCEEDED") {
          void clearCart({ localOnly: true });
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void syncStatus();

    return () => {
      active = false;
    };
  }, [paymentId, queryCheckoutId, momoResultCode, queryStatus, snapshot?.checkoutId]);

  const momoDerivedStatus =
    momoResultCode !== null
      ? momoResultCode === "0"
        ? "SUCCEEDED"
        : "FAILED"
      : null;

  const effectiveStatus =
    momoDerivedStatus ||
    session?.status ||
    checkout?.paymentStatus ||
    queryStatus ||
    "PENDING";
  const effectiveProvider = session?.provider || queryProvider || "COD";
  const effectiveCheckoutId =
    checkout?.checkoutId || session?.checkoutId || queryCheckoutId || snapshot?.checkoutId || "";

  const isSuccess =
    effectiveStatus === "SUCCEEDED" ||
    effectiveStatus === "COD_PENDING" ||
    effectiveStatus === "COD_COLLECTED";
  const isFailed =
    effectiveStatus === "FAILED" || effectiveStatus === "EXPIRED";

  const titleText =
    effectiveStatus === "COD_PENDING"
      ? tx("Đặt hàng COD thành công!", "COD order placed successfully!")
      : isSuccess
        ? tx("Thanh toán thành công!", "Payment successful!")
        : isFailed
          ? tx("Thanh toán chưa hoàn tất", "Payment incomplete")
          : tx("Đang chờ xác nhận thanh toán", "Awaiting payment confirmation");

  const checkoutParam = effectiveCheckoutId
    ? `&checkoutId=${encodeURIComponent(effectiveCheckoutId)}`
    : "";
  const retryHref =
    effectiveProvider === "MOMO"
      ? `/checkout/payment/momo?paymentId=${encodeURIComponent(paymentId)}${checkoutParam}`
      : effectiveProvider === "VNPAY"
        ? `/checkout/payment/vnpay?paymentId=${encodeURIComponent(paymentId)}${checkoutParam}`
        : `/checkout/payment/bank-transfer?paymentId=${encodeURIComponent(paymentId)}${checkoutParam}`;

  const displayAmount =
    session?.amountVnd ?? checkout?.totalAmountVnd ?? snapshot?.amountVnd ?? 0;
  const displayRecipientName =
    checkout?.address?.recipientName || snapshot?.recipientName;
  const displayRecipientPhone =
    checkout?.address?.phone || snapshot?.recipientPhone;
  const displayOrderCode = effectiveCheckoutId
    ? `#${effectiveCheckoutId.slice(0, 8).toUpperCase()}`
    : snapshot?.orderCode || (paymentId ? `#${paymentId.slice(0, 8).toUpperCase()}` : "—");

  return (
    <div className="pay-page-root">
      <header className="pay-header">
        <div className="pay-header-inner">
          <Link className="pay-brand-link" href="/">
            <span className="pay-brand-logo">HTK</span>
            <strong>{tx("Kết quả thanh toán", "Payment result")}</strong>
          </Link>
        </div>
      </header>

      <div className="pay-result-wrap">
        <div className="pay-result-card">
          <div
            className={`pay-result-icon ${
              isSuccess ? "is-success" : isFailed ? "is-failed" : "is-pending"
            }`}
          >
            {isSuccess ? (
              <svg fill="none" height="32" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" width="32">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            ) : isFailed ? (
              <svg fill="none" height="32" stroke="currentColor" strokeWidth="2.5" viewBox="0 0 24 24" width="32">
                <line x1="18" x2="6" y1="6" y2="18" />
                <line x1="6" x2="18" y1="6" y2="18" />
              </svg>
            ) : (
              <svg fill="none" height="32" stroke="currentColor" strokeWidth="2.2" viewBox="0 0 24 24" width="32">
                <circle cx="12" cy="12" r="9" />
                <polyline points="12 7 12 12 15 14" />
              </svg>
            )}
          </div>

          <h1 style={{ margin: "0 0 8px", fontSize: 22, fontWeight: 800 }}>
            {isLoading ? tx("Đang đồng bộ đơn hàng...", "Syncing order...") : titleText}
          </h1>
          <p style={{ margin: 0, fontSize: 14, color: "#52525b" }}>
            {effectiveStatus === "COD_PENDING"
              ? tx(
                  "Đơn hàng đã được ghi nhận vào hệ thống. Quý khách vui lòng thanh toán tiền mặt khi nhận hàng.",
                  "Your order has been recorded. Please pay with cash upon delivery.",
                )
              : isSuccess
                ? checkout?.orderStatus === "CONFIRMED"
                  ? tx(
                      "Giao dịch đã được xác nhận và đơn hàng của bạn đã được tạo thành công.",
                      "Transaction confirmed and your order has been placed successfully.",
                    )
                  : tx(
                      "Giao dịch đã thành công, hệ thống đang hoàn tất xác nhận đơn hàng...",
                      "Payment succeeded, finalizing your order confirmation...",
                    )
                : isFailed
                  ? tx(
                      "Giao dịch đã bị hủy, hết hạn hoặc chưa thành công. Bạn có thể thử thanh toán lại.",
                      "Transaction was cancelled, expired, or unsuccessful. You can retry payment.",
                    )
                  : tx(
                      "Hệ thống đang chờ phản hồi từ cổng thanh toán.",
                      "Waiting for response from the payment gateway.",
                    )}
          </p>

          <div className="pay-result-meta">
            <div className="pay-result-meta-row">
              <span style={{ color: "#64748b" }}>
                {tx("Mã phiên đặt hàng", "Checkout session ID")}
              </span>
              <strong>{displayOrderCode}</strong>
            </div>
            {paymentId && (
              <div className="pay-result-meta-row">
                <span style={{ color: "#64748b" }}>
                  {tx("Mã phiên thanh toán", "Payment ID")}
                </span>
                <span>{paymentId}</span>
              </div>
            )}
            <div className="pay-result-meta-row">
              <span style={{ color: "#64748b" }}>{tx("Phương thức", "Method")}</span>
              <strong>
                {getProviderLabel(effectiveProvider, locale) ||
                  snapshot?.methodLabel ||
                  effectiveProvider}
              </strong>
            </div>
            {session?.providerTxnId && (
              <div className="pay-result-meta-row">
                <span style={{ color: "#64748b" }}>
                  {tx("Mã giao dịch cổng TT", "Gateway transaction ID")}
                </span>
                <strong>{session.providerTxnId}</strong>
              </div>
            )}
            <div className="pay-result-meta-row">
              <span style={{ color: "#64748b" }}>
                {tx("Trạng thái thanh toán", "Payment status")}
              </span>
              <strong>{effectiveStatus}</strong>
            </div>
            {checkout?.orderStatus && (
              <div className="pay-result-meta-row">
                <span style={{ color: "#64748b" }}>
                  {tx("Trạng thái đơn hàng", "Order status")}
                </span>
                <strong>{checkout.orderStatus}</strong>
              </div>
            )}
            {displayAmount > 0 && (
              <div className="pay-result-meta-row">
                <span style={{ color: "#64748b" }}>
                  {tx("Tổng thanh toán", "Total payment")}
                </span>
                <strong style={{ color: "#b91c1c", fontSize: 16 }}>
                  {formatVnd(displayAmount)}
                </strong>
              </div>
            )}
            {displayRecipientName && (
              <div className="pay-result-meta-row">
                <span style={{ color: "#64748b" }}>{tx("Người nhận", "Recipient")}</span>
                <span>
                  {displayRecipientName} ({displayRecipientPhone})
                </span>
              </div>
            )}
          </div>

          {checkout && checkout.acceptedShops.length > 0 && (
            <div
              style={{
                marginTop: 16,
                textAlign: "left",
                borderTop: "1px solid #e2e8f0",
                paddingTop: 14,
                display: "flex",
                flexDirection: "column",
                gap: 8,
              }}
            >
              <strong style={{ fontSize: 13.5, color: "#0f172a" }}>
                {tx(
                  `Đơn hàng đã tạo (${checkout.acceptedShops.length} đơn theo Shop):`,
                  `Created orders (${checkout.acceptedShops.length} shop orders):`,
                )}
              </strong>
              {checkout.acceptedShops.map((shop) => (
                <Link
                  href={`/orders/${encodeURIComponent(shop.shopOrderId)}`}
                  key={shop.shopOrderId}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "10px 12px",
                    borderRadius: 8,
                    border: "1px solid #e2e8f0",
                    background: "#f8fafc",
                    textDecoration: "none",
                    color: "#0f172a",
                    fontSize: 13,
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700 }}>
                      {tx("Đơn #", "Order #")}
                      {shop.shopOrderId.slice(0, 8).toUpperCase()}
                    </div>
                    <div style={{ fontSize: 12, color: "#64748b" }}>
                      {tx(
                        `${shop.items.length} sản phẩm · Trạng thái: ${shop.status}`,
                        `${shop.items.length} items · Status: ${shop.status}`,
                      )}
                    </div>
                  </div>
                  <strong style={{ color: "#0d6e63" }}>
                    {formatVnd(shop.shopTotalVnd)} ›
                  </strong>
                </Link>
              ))}
            </div>
          )}

          <div className="pay-actions-row" style={{ justifyContent: "center" }}>
            {isFailed && paymentId && (
              <Link className="pay-btn-primary" href={retryHref}>
                {tx("Thử thanh toán lại", "Retry payment")}
              </Link>
            )}
            <Link className="pay-btn-primary" href="/account/orders">
              {tx("Xem đơn mua", "View my orders")}
            </Link>
            <Link className="pay-btn-secondary" href="/">
              {tx("Tiếp tục mua sắm", "Continue shopping")}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
