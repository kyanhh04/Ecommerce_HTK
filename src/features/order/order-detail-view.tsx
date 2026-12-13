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

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EvidenceGallery } from "@/components/evidence-gallery";
import { getStoredSession, hasAuthSession } from "@/features/user/auth-client";
import { authFetch, GatewayError } from "@/lib/api/client";
import { uploadMedia } from "@/lib/api/media";
import { formatVnd } from "@/lib/format";
import { toast as globalToast } from "@/lib/toast";
import { useI18n, type SupportedLocale } from "@/lib/i18n/client";
import {
  cancelOrder,
  getCheckout,
  getOrder,
  openOrderDispute,
} from "./data";
import {
  findBuyerShipmentForOrder,
  getBookingStateLabel,
  getBuyerShipmentEvents,
  getProviderDisplayName,
  getShipmentStatusLabel,
  isCarrierSimulatorEnabled,
  type ShipmentEventItem,
  type ShipmentView,
} from "@/features/shipping/shipping-client";
import { TrackingVisualizer } from "@/features/shipping/tracking-visualizer";
import type { ShopOrderDetail } from "./types";

export type OrderPaymentMode = "WALLET" | "COD" | "VIETQR_ESCROW";

interface OrderDetailViewProps {
  orderId?: string;
  initialMode?: OrderPaymentMode;
  customerName?: string;
  phone?: string;
  address?: string;
}

function getOrderStatusLabel(status: string, locale: SupportedLocale): string {
  const isEn = locale === "en";
  switch (status) {
    case "PENDING":
      return isEn ? "Pending confirmation" : "Chờ xác nhận";
    case "CONFIRMED":
      return isEn ? "Confirmed" : "Đã xác nhận";
    case "PACKING":
      return isEn ? "Packing" : "Đang đóng gói";
    case "SHIPPING":
      return isEn ? "Shipping" : "Đang giao hàng";
    case "DELIVERED":
      return isEn ? "Delivered" : "Đã giao thành công";
    case "CANCELLATION_PENDING":
      return isEn ? "Cancellation pending" : "Đang xử lý hủy đơn";
    case "CANCELLED":
      return isEn ? "Cancelled" : "Đã hủy";
    default:
      return status;
  }
}

function getPaymentStatusLabel(status: string, locale: SupportedLocale): string {
  const isEn = locale === "en";
  switch (status) {
    case "NOT_STARTED":
      return isEn ? "Unpaid" : "Chưa thanh toán";
    case "PENDING":
      return isEn ? "Awaiting payment" : "Đang chờ thanh toán";
    case "SUCCEEDED":
      return isEn ? "Paid" : "Đã thanh toán";
    case "FAILED":
      return isEn ? "Payment failed" : "Thanh toán thất bại";
    case "EXPIRED":
      return isEn ? "Payment expired" : "Phiên thanh toán đã hết hạn";
    case "COD_PENDING":
      return isEn
        ? "Cash on Delivery (COD)"
        : "Thu tiền mặt khi giao hàng (COD)";
    case "COD_PARTIALLY_COLLECTED":
      return isEn ? "COD reconciling" : "Đang đối soát COD";
    case "COD_COLLECTED":
      return isEn ? "COD collected" : "Đã thu tiền COD";
    case "REFUND_PENDING":
      return isEn ? "Refund pending" : "Đang hoàn tiền";
    case "REFUNDED":
      return isEn ? "Refunded" : "Đã hoàn tiền";
    default:
      return status;
  }
}

function getPaymentMethodLabel(method: string, locale: SupportedLocale): string {
  const isEn = locale === "en";
  switch (method) {
    case "COD":
      return isEn
        ? "Cash on Delivery (COD)"
        : "Thanh toán khi nhận hàng (COD)";
    case "BANK_TRANSFER":
      return isEn
        ? "Bank Transfer (VietQR)"
        : "Chuyển khoản ngân hàng (VietQR)";
    case "EWALLET":
      return isEn ? "E-Wallet (MoMo / VNPAY)" : "Ví điện tử (MoMo / VNPAY)";
    case "CARD":
      return isEn ? "Payment card" : "Thẻ thanh toán";
    default:
      return method;
  }
}

function formatDateTimeLocale(iso?: string, locale: SupportedLocale = "vi"): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(locale === "en" ? "en-US" : "vi-VN");
}

function formatFullAddress(
  address?: Partial<{
    addressLine?: string;
    streetAddress?: string;
    ward?: string;
    district?: string;
    province?: string;
  }> | null,
  locale: SupportedLocale = "vi",
): string {
  if (!address) {
    return locale === "en" ? "No address provided" : "Chưa có thông tin địa chỉ";
  }
  return [
    address.addressLine || address.streetAddress,
    address.ward,
    address.district,
    address.province,
  ]
    .filter(Boolean)
    .join(", ");
}

export function OrderDetailView({ orderId = "" }: OrderDetailViewProps) {
  const { locale, tx } = useI18n();
  const router = useRouter();
  const [order, setOrder] = useState<ShopOrderDetail | null>(null);
  const [shipment, setShipment] = useState<ShipmentView | null>(null);
  const [shipmentEvents, setShipmentEvents] = useState<ShipmentEventItem[]>([]);
  const [refreshingTracking, setRefreshingTracking] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isResumingPay, setIsResumingPay] = useState(false);
  const [disputeReason, setDisputeReason] = useState("Sản phẩm lỗi / không đúng mô tả");
  const [disputeDesc, setDisputeDesc] = useState("");
  const [disputeEvidence, setDisputeEvidence] = useState<string[]>([]);
  const [isUploadingEvidence, setIsUploadingEvidence] = useState(false);
  const [isSubmittingDispute, setIsSubmittingDispute] = useState(false);
  const [disputeError, setDisputeError] = useState<string | null>(null);
  const disputeFileInputRef = useRef<HTMLInputElement | null>(null);

  const showToast = (msg: string) => {
    globalToast.show(msg);
  };

  const loadOrder = useCallback(async () => {
    if (!orderId) {
      setErrorMsg(tx("Thiếu mã đơn hàng.", "Missing order ID."));
      setLoading(false);
      return;
    }
    const session = getStoredSession();
    if (!hasAuthSession(session)) {
      setIsUnauthenticated(true);
      setLoading(false);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const [data, ship] = await Promise.all([
        getOrder(orderId),
        findBuyerShipmentForOrder(orderId),
      ]);
      if (!data) {
        setErrorMsg(tx("Không tìm thấy đơn hàng.", "Order not found."));
      } else {
        setOrder(data);
        setShipment(ship);
        if (ship) {
          const evPage = await getBuyerShipmentEvents(ship.shipmentId, {
            pageSize: 20,
          }).catch(() => ({ items: [] as ShipmentEventItem[] }));
          setShipmentEvents(evPage.items ?? []);
        } else {
          setShipmentEvents([]);
        }
      }
    } catch (err) {
      if (err instanceof GatewayError && err.status === 401) {
        setIsUnauthenticated(true);
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : tx(
                "Không thể tải thông tin chi tiết đơn hàng.",
                "Could not load order details.",
              ),
        );
      }
    } finally {
      setLoading(false);
    }
  }, [orderId, tx]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      await Promise.resolve();
      if (!active) return;
      await loadOrder();
    };
    void run();
    return () => {
      active = false;
    };
  }, [loadOrder]);

  const refreshTrackingOnly = useCallback(async () => {
    if (!orderId) return;
    setRefreshingTracking(true);
    try {
      const [data, ship] = await Promise.all([
        getOrder(orderId),
        findBuyerShipmentForOrder(orderId),
      ]);
      if (data) setOrder(data);
      setShipment(ship);
      if (ship) {
        const evPage = await getBuyerShipmentEvents(ship.shipmentId, {
          pageSize: 30,
        }).catch(() => ({ items: [] as ShipmentEventItem[] }));
        setShipmentEvents(evPage.items ?? []);
      }
    } catch {
      // Ignore silent background polling failures
    } finally {
      setRefreshingTracking(false);
    }
  }, [orderId]);

  useEffect(() => {
    if (
      !shipment ||
      shipment.status === "DELIVERED" ||
      shipment.status === "RETURNED" ||
      shipment.status === "CANCELLED"
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        void refreshTrackingOnly();
      }
    }, 5000);
    return () => window.clearInterval(timer);
  }, [refreshTrackingOnly, shipment]);

  const handleCancelOrder = async () => {
    if (!order || isCancelling) return;
    setIsCancelling(true);
    try {
      const updated = await cancelOrder(
        order.shopOrderId,
        tx("Người mua hủy đơn hàng", "Buyer cancelled order"),
      );
      setOrder(updated);
      showToast(
        tx("Đã gửi yêu cầu hủy đơn hàng.", "Cancellation request submitted."),
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Không thể hủy đơn hàng này.", "Unable to cancel this order."),
      );
    } finally {
      setIsCancelling(false);
    }
  };

  const handleResumePayment = async () => {
    if (!order || isResumingPay) return;
    setIsResumingPay(true);
    try {
      const review = await getCheckout(order.checkoutId);
      const paymentId = review?.paymentId || review?.payment?.paymentId;
      if (!review || !paymentId) {
        showToast(
          tx("Phiên thanh toán không còn hiệu lực.", "Payment session expired."),
        );
        return;
      }
      if (review.paymentMethod === "BANK_TRANSFER") {
        router.push(
          `/checkout/payment/bank-transfer?paymentId=${encodeURIComponent(paymentId)}&checkoutId=${encodeURIComponent(order.checkoutId)}`,
        );
        return;
      }
      if (review.paymentProvider === "VNPAY") {
        router.push(
          `/checkout/payment/vnpay?paymentId=${encodeURIComponent(paymentId)}&checkoutId=${encodeURIComponent(order.checkoutId)}`,
        );
        return;
      }
      router.push(
        `/checkout/payment/momo?paymentId=${encodeURIComponent(paymentId)}&checkoutId=${encodeURIComponent(order.checkoutId)}`,
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx("Không thể mở phiên thanh toán.", "Could not open payment session."),
      );
    } finally {
      setIsResumingPay(false);
    }
  };

  if (loading) {
    return (
      <div className="order-detail-page-wrapper">
        <div className="order-detail-container">
          <div className="order-title-header-card" style={{ textAlign: "center", padding: 48 }}>
            {tx("Đang tải chi tiết đơn hàng...", "Loading order details...")}
          </div>
        </div>
      </div>
    );
  }

  if (isUnauthenticated) {
    return (
      <div className="order-detail-page-wrapper">
        <div className="order-detail-container">
          <div className="order-title-header-card" style={{ textAlign: "center", padding: 48 }}>
            <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>
              {tx("Vui lòng đăng nhập để xem đơn hàng", "Please sign in to view order")}
            </h1>
            <Link
              className="btn-back-to-orders"
              href={`/login?redirect=${encodeURIComponent(`/orders/${orderId}`)}`}
              style={{
                display: "inline-flex",
                background: "#0d6e63",
                color: "#fff",
                padding: "10px 18px",
                borderRadius: 6,
                marginTop: 8,
              }}
            >
              {tx("Đăng nhập ngay", "Sign in now")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (errorMsg || !order) {
    return (
      <div className="order-detail-page-wrapper">
        <div className="order-detail-container">
          <div className="order-title-header-card" style={{ textAlign: "center", padding: 48 }}>
            <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>
              {errorMsg || tx("Không tìm thấy đơn hàng", "Order not found")}
            </h1>
            <Link
              className="btn-back-to-orders"
              href="/account/orders"
              style={{ display: "inline-flex", justifyContent: "center", marginTop: 12 }}
            >
              {tx("← Quay lại Đơn mua", "← Back to My Orders")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const shortOrderId = `#${order.shopOrderId.slice(0, 8).toUpperCase()}`;
  const statusLabel = getOrderStatusLabel(order.status, locale);
  const paymentStatusLabel = getPaymentStatusLabel(order.paymentStatus, locale);
  const paymentMethodLabel = order.paymentMethod
    ? getPaymentMethodLabel(order.paymentMethod, locale)
    : tx("Chưa xác định", "Unspecified");
  const canPayNow =
    order.status === "PENDING" &&
    ["PENDING", "NOT_STARTED", "FAILED"].includes(order.paymentStatus);
  const canCancel = ["PENDING", "CONFIRMED", "PACKING"].includes(order.status);
  const isDelivered = order.status === "DELIVERED";

  return (
    <div className="order-detail-page-wrapper">
      <div className="order-detail-container">
        {/* Top Breadcrumb */}
        <div className="order-detail-breadcrumb-bar">
          <nav aria-label="Breadcrumb" className="order-breadcrumb-nav">
            <Link href="/">{tx("Trang chủ", "Home")}</Link>
            <span className="crumb-sep">/</span>
            <Link href="/account/orders">{tx("Đơn mua", "My Orders")}</Link>
            <span className="crumb-sep">/</span>
            <span className="crumb-current">{shortOrderId}</span>
          </nav>

          <Link className="btn-back-to-orders" href="/account/orders">
            {tx("← Quay lại danh sách đơn hàng", "← Back to orders list")}
          </Link>
        </div>

        {/* Order Header Summary */}
        <section className="order-title-header-card">
          <div className="order-title-top-row">
            <div className="order-title-left">
              <div className="order-main-heading-wrap">
                <h1 className="order-main-heading">
                  {tx("Đơn hàng", "Order")} {shortOrderId}
                </h1>
                <span className="order-pill-status-amber">{statusLabel}</span>
              </div>
              <div className="order-substatus-amber">
                {tx("Thanh toán:", "Payment:")} {paymentStatusLabel}
              </div>
              <div className="order-meta-info-row">
                <span className="order-meta-item">
                  {tx("Mã chi tiết:", "Detail ID:")} {order.shopOrderId}
                </span>
                <span className="meta-dot-sep">|</span>
                <span className="order-meta-item">
                  {tx("Đặt lúc:", "Placed at:")}{" "}
                  {formatDateTimeLocale(order.createdAt, locale)}
                </span>
                {order.shop?.name && (
                  <>
                    <span className="meta-dot-sep">|</span>
                    <Link
                      href={`/shops/${encodeURIComponent(order.shop.shopId)}`}
                      style={{ color: "#0f766e", fontWeight: 600, textDecoration: "none" }}
                    >
                      {tx("Gian hàng:", "Shop:")} {order.shop.name}
                    </Link>
                  </>
                )}
              </div>
            </div>

            <div className="order-title-right">
              <div className="total-due-label">
                {tx("Tổng thanh toán", "Total payment")}
              </div>
              <div className="total-due-amount">{formatVnd(order.shopTotalVnd)}</div>
              <div className="total-due-vat-sub">{paymentMethodLabel}</div>
            </div>
          </div>

          <div
            style={{
              display: "flex",
              gap: 10,
              flexWrap: "wrap",
              marginTop: 18,
              paddingTop: 14,
              borderTop: "1px solid #f1f5f9",
            }}
          >
            {canPayNow && (
              <button
                disabled={isResumingPay}
                onClick={() => void handleResumePayment()}
                style={{
                  background: "#0d6e63",
                  color: "#fff",
                  border: "none",
                  borderRadius: 6,
                  padding: "9px 16px",
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
                type="button"
              >
                {isResumingPay
                  ? tx("Đang chuyển...", "Redirecting...")
                  : tx("Thanh toán ngay", "Pay now")}
              </button>
            )}
            {canCancel && (
              <button
                disabled={isCancelling}
                onClick={() => void handleCancelOrder()}
                style={{
                  background: "#fff",
                  color: "#b91c1c",
                  border: "1px solid #fecaca",
                  borderRadius: 6,
                  padding: "9px 16px",
                  fontSize: 13.5,
                  fontWeight: 600,
                  cursor: "pointer",
                }}
                type="button"
              >
                {isCancelling
                  ? tx("Đang xử lý...", "Processing...")
                  : tx("Hủy đơn hàng", "Cancel order")}
              </button>
            )}
          </div>
        </section>

        {/* Middle Two Columns: Items + Timeline vs Address + Totals */}
        <div className="order-detail-status-grid">
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            {/* Product Items Card */}
            <section className="order-timeline-card" style={{ padding: "20px 24px" }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 14px" }}>
                {tx(
                  `Sản phẩm trong đơn (${order.items?.length ?? 0})`,
                  `Order items (${order.items?.length ?? 0})`,
                )}
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
                {(order.items ?? []).map((item) => (
                  <div
                    key={item.skuId}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: 12,
                      paddingBottom: 14,
                      borderBottom: "1px solid #f1f5f9",
                    }}
                  >
                    <div>
                      <Link
                        href={`/products/${encodeURIComponent(item.productId)}`}
                        style={{
                          fontWeight: 600,
                          color: "#0f172a",
                          textDecoration: "none",
                          fontSize: 14.5,
                        }}
                      >
                        {item.productName}
                      </Link>
                      <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 4 }}>
                        {tx("Phân loại:", "Variant:")} {item.variantName} ·{" "}
                        {tx("Số lượng:", "Qty:")} ×{item.quantity} ·{" "}
                        {tx("Đơn giá:", "Unit price:")}{" "}
                        {formatVnd(item.unitPriceVnd)}
                      </div>
                      {isDelivered && (
                        <Link
                          href={`/products/${encodeURIComponent(item.productId)}`}
                          style={{
                            display: "inline-block",
                            marginTop: 6,
                            fontSize: 12.5,
                            fontWeight: 600,
                            color: "#0d6e63",
                            textDecoration: "none",
                          }}
                        >
                          {tx("★ Đánh giá sản phẩm này", "★ Review this product")}
                        </Link>
                      )}
                    </div>
                    <strong style={{ fontSize: 14.5, color: "#0f172a", whiteSpace: "nowrap" }}>
                      {formatVnd(item.lineTotalVnd)}
                    </strong>
                  </div>
                ))}
              </div>
            </section>

            {/* Shipment & Carrier Tracking Card */}
            <section className="order-timeline-card" style={{ padding: "20px 24px" }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  flexWrap: "wrap",
                  gap: 10,
                  marginBottom: 14,
                }}
              >
                <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                  {tx("Vận chuyển & Mã vận đơn", "Shipment & Tracking")}
                </h2>
                {shipment && (
                  <span
                    style={{
                      padding: "4px 10px",
                      borderRadius: 999,
                      background: "#f0fdfa",
                      border: "1px solid #99f6e4",
                      color: "#0f766e",
                      fontSize: 12,
                      fontWeight: 700,
                    }}
                  >
                    {getShipmentStatusLabel(shipment.status, locale)}
                  </span>
                )}
              </div>

              {!shipment ? (
                <p style={{ margin: 0, fontSize: 13.5, color: "#64748b" }}>
                  {order.status === "CANCELLED"
                    ? tx(
                        "Đơn hàng đã hủy trước khi tạo vận đơn.",
                        "Order was cancelled before carrier booking.",
                      )
                    : tx(
                        "Nhà bán đang xác nhận / chuẩn bị hàng. Mã vận đơn sẽ hiển thị ngay khi bàn giao cho đơn vị vận chuyển.",
                        "Seller is preparing your parcel. Tracking details will appear once booked with the carrier.",
                      )}
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  <div
                    style={{
                      display: "grid",
                      gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
                      gap: 10,
                      padding: "12px 14px",
                      borderRadius: 8,
                      background: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      fontSize: 13,
                    }}
                  >
                    <div>
                      <div style={{ color: "#64748b", fontSize: 12 }}>
                        {tx("Đơn vị vận chuyển", "Carrier")}
                      </div>
                      <strong>
                        {getProviderDisplayName(shipment.provider, locale)}
                      </strong>
                    </div>
                    <div>
                      <div style={{ color: "#64748b", fontSize: 12 }}>
                        {tx("Mã vận đơn", "Tracking code")}
                      </div>
                      <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                        <strong style={{ color: "#0f766e" }}>
                          {shipment.trackingCode ||
                            getBookingStateLabel(shipment.bookingState, locale)}
                        </strong>
                        {shipment.trackingCode && (
                          <button
                            onClick={() => {
                              void navigator.clipboard?.writeText(
                                shipment.trackingCode || "",
                              );
                              showToast(
                                tx("Đã sao chép mã vận đơn", "Tracking code copied"),
                              );
                            }}
                            style={{
                              border: "1px solid #cbd5e1",
                              background: "#fff",
                              borderRadius: 4,
                              padding: "1px 6px",
                              fontSize: 11,
                              cursor: "pointer",
                            }}
                            type="button"
                          >
                            {tx("Sao chép", "Copy")}
                          </button>
                        )}
                      </div>
                    </div>
                    <div>
                      <div style={{ color: "#64748b", fontSize: 12 }}>
                        {tx("Tiền thu hộ COD", "COD amount")}
                      </div>
                      <strong>{formatVnd(shipment.codAmountVnd)}</strong>
                    </div>
                  </div>

                  <TrackingVisualizer
                    events={shipmentEvents}
                    livePolling={true}
                    locale={locale}
                    onRefresh={() => void refreshTrackingOnly()}
                    refreshing={refreshingTracking}
                    shipment={shipment}
                  />

                  {isCarrierSimulatorEnabled() &&
                    shipment.provider === "SIMULATOR" && (
                      <div style={{ display: "flex", justifyContent: "flex-end" }}>
                        <Link
                          href={`/carrier-simulator?shipmentId=${encodeURIComponent(shipment.shipmentId)}`}
                          rel="noopener noreferrer"
                          style={{
                            fontSize: 12,
                            fontWeight: 600,
                            color: "#b45309",
                            textDecoration: "none",
                            background: "#fffbeb",
                            border: "1px solid #fde68a",
                            borderRadius: 6,
                            padding: "4px 10px",
                          }}
                          target="_blank"
                        >
                          {tx(
                            "Mở Cổng giả lập ĐVVC ↗",
                            "Open Carrier Simulator ↗",
                          )}
                        </Link>
                      </div>
                    )}
                </div>
              )}
            </section>

            {/* Real History Timeline */}
            <section className="order-timeline-card" style={{ padding: "20px 24px" }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 14px" }}>
                {tx("Lịch sử trạng thái đơn hàng", "Order status history")}
              </h2>
              {!order.history?.length ? (
                <p style={{ margin: 0, fontSize: 13.5, color: "#64748b" }}>
                  {tx(
                    "Chưa có cập nhật trạng thái bổ sung.",
                    "No additional status updates yet.",
                  )}
                </p>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                  {order.history.map((entry, idx) => (
                    <div
                      key={`${entry.toStatus}-${entry.occurredAt}-${idx}`}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        gap: 12,
                        fontSize: 13.5,
                        paddingBottom: 10,
                        borderBottom: "1px solid #f1f5f9",
                      }}
                    >
                      <span>
                        {entry.fromStatus
                          ? `${getOrderStatusLabel(entry.fromStatus, locale)} → `
                          : ""}
                        <strong>
                          {getOrderStatusLabel(entry.toStatus, locale)}
                        </strong>
                      </span>
                      <span style={{ color: "#64748b", whiteSpace: "nowrap" }}>
                        {formatDateTimeLocale(entry.occurredAt, locale)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* 3-Party Return / Refund Dispute Resolution */}
            {(isDelivered || order.dispute) && (
              <section className="order-timeline-card" style={{ padding: "20px 24px" }}>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 12,
                    marginBottom: 14,
                  }}
                >
                  <h2 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>
                    {tx("Yêu cầu trả hàng & Khiếu nại", "Return & Dispute Resolution")}
                  </h2>
                  {order.dispute && (
                    <span
                      style={{
                        padding: "3px 10px",
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 600,
                        background: "#f6f6f7",
                        color:
                          order.dispute.status === "ADMIN_REFUND_BUYER" ||
                          order.dispute.status === "SELLER_AGREED"
                            ? "#18181b"
                            : "#e5482d",
                        border: "1px solid #e4e4e7",
                      }}
                    >
                      {order.dispute.status === "OPEN"
                        ? tx("Chờ Shop phản hồi (48h)", "Awaiting Shop (48h)")
                        : order.dispute.status === "SELLER_REJECTED"
                          ? tx("Shop từ chối - Chờ Admin phân xử", "Rejected by Shop - Admin Review")
                          : order.dispute.status === "SELLER_AGREED"
                            ? tx("Shop đồng ý hoàn tiền", "Shop Agreed Refund")
                            : order.dispute.status === "ADMIN_REFUND_BUYER"
                              ? tx("Admin phán quyết hoàn tiền", "Admin Ruled Refund")
                              : tx("Admin giải ngân cho Shop", "Admin Released to Shop")}
                    </span>
                  )}
                </div>

                {order.dispute ? (
                  <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13.5 }}>
                    <div>
                      <strong>{tx("Lý do:", "Reason:")}</strong> {order.dispute.reason}
                    </div>
                    <div style={{ color: "#3f3f46", lineHeight: 1.5 }}>
                      {order.dispute.description}
                    </div>
                    <EvidenceGallery urls={order.dispute.evidenceUrls} />
                    <div style={{ color: "#71717a", fontSize: 12.5 }}>
                      {tx("Hạn phản hồi của Shop:", "Shop response deadline:")}{" "}
                      {formatDateTimeLocale(order.dispute.sellerDeadlineAt, locale)}
                    </div>
                    {order.dispute.sellerNote && (
                      <div
                        style={{
                          padding: "10px 12px",
                          background: "#f6f6f7",
                          borderRadius: 4,
                          display: "flex",
                          flexDirection: "column",
                          gap: 8,
                        }}
                      >
                        <div>
                          <strong>{tx("Phản hồi của Shop:", "Shop note:")}</strong>{" "}
                          {order.dispute.sellerNote}
                        </div>
                        <EvidenceGallery urls={order.dispute.sellerEvidenceUrls} />
                      </div>
                    )}
                    {order.dispute.adminNote && (
                      <div
                        style={{
                          padding: "10px 12px",
                          background: "#f6f6f7",
                          borderRadius: 4,
                        }}
                      >
                        <strong>{tx("Phán quyết của Admin:", "Admin ruling:")}</strong>{" "}
                        {order.dispute.adminNote}
                      </div>
                    )}
                    {(order.dispute.status === "SELLER_AGREED" ||
                      order.dispute.status === "ADMIN_REFUND_BUYER") && (
                      <div
                        style={{
                          padding: "10px 12px",
                          border: "1px solid #e4e4e7",
                          borderRadius: 4,
                          fontVariantNumeric: "tabular-nums",
                        }}
                      >
                        <div>
                          {tx("Số tiền hoàn lại:", "Refund amount:")}{" "}
                          <strong style={{ color: "#e5482d" }}>
                            {formatVnd(order.dispute.refundedAmountVnd)}
                          </strong>
                        </div>
                        {order.dispute.pointsClawedBack > 0 && (
                          <div style={{ fontSize: 12.5, color: "#71717a", marginTop: 4 }}>
                            {tx(
                              `Thu hồi ${order.dispute.pointsClawedBack} điểm thưởng${order.dispute.refundDeductedVnd > 0 ? ` (khấu trừ ${formatVnd(order.dispute.refundDeductedVnd)} từ tiền hoàn)` : ""}.`,
                              `Clawed back ${order.dispute.pointsClawedBack} points${order.dispute.refundDeductedVnd > 0 ? ` (deducted ${formatVnd(order.dispute.refundDeductedVnd)} from refund)` : ""}.`,
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
                    <p style={{ margin: 0, fontSize: 13, color: "#71717a", lineHeight: 1.5 }}>
                      {tx(
                        "Sản phẩm bị lỗi hoặc không đúng mô tả? Gửi yêu cầu kèm ảnh/video bằng chứng. Shop có 48 giờ để phản hồi trước khi Admin phân xử.",
                        "Defective or mismatched item? Submit evidence photos/videos. The shop has 48h to respond before Admin arbitration.",
                      )}
                    </p>
                    <div>
                      <label
                        htmlFor="dispute-reason"
                        style={{ display: "block", fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}
                      >
                        {tx("Lý do khiếu nại", "Reason")}
                      </label>
                      <select
                        id="dispute-reason"
                        onChange={(e) => setDisputeReason(e.target.value)}
                        style={{
                          width: "100%",
                          minHeight: 40,
                          padding: "6px 10px",
                          borderRadius: 4,
                          border: "1px solid #e4e4e7",
                          fontSize: 13.5,
                        }}
                        value={disputeReason}
                      >
                        <option value="Sản phẩm lỗi / không đúng mô tả">
                          {tx("Sản phẩm lỗi / không đúng mô tả", "Defective / Not as described")}
                        </option>
                        <option value="Thiếu hàng / sai phân loại">
                          {tx("Thiếu hàng / sai phân loại", "Missing item / Wrong variant")}
                        </option>
                        <option value="Hư hỏng trong quá trình vận chuyển">
                          {tx("Hư hỏng trong quá trình vận chuyển", "Damaged in transit")}
                        </option>
                      </select>
                    </div>
                    <div>
                      <label
                        htmlFor="dispute-desc"
                        style={{ display: "block", fontSize: 12.5, fontWeight: 600, marginBottom: 4 }}
                      >
                        {tx("Mô tả chi tiết *", "Details *")}
                      </label>
                      <textarea
                        id="dispute-desc"
                        onChange={(e) => setDisputeDesc(e.target.value)}
                        placeholder={tx(
                          "Mô tả tình trạng hàng hóa nhận được...",
                          "Describe the issue with the received item...",
                        )}
                        rows={3}
                        style={{
                          width: "100%",
                          padding: "8px 10px",
                          borderRadius: 4,
                          border: "1px solid #e4e4e7",
                          fontSize: 13.5,
                        }}
                        value={disputeDesc}
                      />
                    </div>
                    <div>
                      <div
                        style={{
                          display: "block",
                          fontSize: 13,
                          fontWeight: 600,
                          color: "var(--text, #0f172a)",
                          marginBottom: 8,
                        }}
                      >
                        {tx("Bằng chứng ảnh / video", "Photo / video evidence")}
                      </div>
                      <div
                        style={{
                          display: "flex",
                          gap: 12,
                          flexWrap: "wrap",
                          alignItems: "center",
                        }}
                      >
                        <input
                          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                          disabled={isUploadingEvidence || disputeEvidence.length >= 8}
                          id="dispute-evidence-file"
                          multiple
                          onChange={async (e) => {
                            const fileList = e.target.files;
                            if (!fileList || fileList.length === 0) return;
                            const remaining = 8 - disputeEvidence.length;
                            const allowedTypes = new Set([
                              "image/jpeg",
                              "image/png",
                              "image/webp",
                              "image/gif",
                              "video/mp4",
                              "video/webm",
                              "video/quicktime",
                            ]);
                            const picked = Array.from(fileList).slice(0, Math.max(0, remaining));
                            const validFiles: File[] = [];
                            setDisputeError(null);
                            for (const file of picked) {
                              const mime = file.type.toLowerCase();
                              if (!allowedTypes.has(mime)) {
                                setDisputeError(
                                  tx(
                                    "Chỉ hỗ trợ ảnh (JPG, PNG, WebP, GIF) hoặc video (MP4, WebM, MOV).",
                                    "Only images (JPG, PNG, WebP, GIF) or videos (MP4, WebM, MOV) are supported.",
                                  ),
                                );
                                continue;
                              }
                              const isVideo = mime.startsWith("video/");
                              const maxBytes = isVideo ? 25 * 1024 * 1024 : 10 * 1024 * 1024;
                              if (file.size > maxBytes) {
                                setDisputeError(
                                  isVideo
                                    ? tx(
                                        "Video vượt quá giới hạn 25MB. Vui lòng chọn video ngắn hơn.",
                                        "Video exceeds the 25MB limit. Please choose a smaller video.",
                                      )
                                    : tx(
                                        "Ảnh vượt quá giới hạn 10MB. Vui lòng chọn ảnh nhẹ hơn.",
                                        "Image exceeds the 10MB limit. Please choose a smaller image.",
                                      ),
                                );
                                continue;
                              }
                              validFiles.push(file);
                            }
                            e.target.value = "";
                            if (validFiles.length === 0) return;
                            setIsUploadingEvidence(true);
                            const uploadedUrls: string[] = [];
                            let failedCount = 0;
                            try {
                              for (const file of validFiles) {
                                try {
                                  const uploaded = await uploadMedia(file, "dispute-evidence");
                                  if (uploaded?.url) {
                                    uploadedUrls.push(uploaded.url);
                                  }
                                } catch {
                                  failedCount += 1;
                                }
                              }
                              if (uploadedUrls.length > 0) {
                                setDisputeEvidence((prev) =>
                                  [...prev, ...uploadedUrls].slice(0, 8),
                                );
                              }
                              if (failedCount > 0) {
                                setDisputeError(
                                  tx(
                                    "Một số tệp không thể tải lên. Vui lòng thử lại.",
                                    "Some files could not be uploaded. Please try again.",
                                  ),
                                );
                              }
                            } finally {
                              setIsUploadingEvidence(false);
                            }
                          }}
                          ref={disputeFileInputRef}
                          style={{ display: "none" }}
                          type="file"
                        />
                        <button
                          className="btn btn-secondary"
                          disabled={isUploadingEvidence || disputeEvidence.length >= 8}
                          onClick={() => disputeFileInputRef.current?.click()}
                          style={{
                            minHeight: 44,
                            borderRadius: 4,
                            padding: "0 16px",
                          }}
                          type="button"
                        >
                          {isUploadingEvidence
                            ? tx("Đang tải tệp lên...", "Uploading...")
                            : tx("Chọn ảnh hoặc video", "Choose photo or video")}
                        </button>
                        <span
                          style={{
                            fontSize: 12.5,
                            color: "var(--muted, #475569)",
                            fontVariantNumeric: "tabular-nums",
                          }}
                        >
                          {tx(
                            `Đã chọn ${disputeEvidence.length}/8 · JPG, PNG, WebP, GIF (≤ 10MB) hoặc MP4, WebM, MOV (≤ 25MB)`,
                            `Selected ${disputeEvidence.length}/8 · JPG, PNG, WebP, GIF (≤ 10MB) or MP4, WebM, MOV (≤ 25MB)`,
                          )}
                        </span>
                      </div>
                      {disputeEvidence.length > 0 && (
                        <div style={{ marginTop: 10 }}>
                          <EvidenceGallery
                            onRemove={(idx) =>
                              setDisputeEvidence((prev) =>
                                prev.filter((_, i) => i !== idx),
                              )
                            }
                            urls={disputeEvidence}
                          />
                        </div>
                      )}
                    </div>
                    {disputeError && (
                      <p style={{ margin: 0, fontSize: 13, color: "#e5482d" }}>
                        {disputeError}
                      </p>
                    )}
                    <button
                      disabled={isSubmittingDispute || isUploadingEvidence}
                      onClick={async () => {
                        if (disputeDesc.trim().length < 5) {
                          setDisputeError(
                            tx(
                              "Vui lòng mô tả chi tiết tối thiểu 5 ký tự.",
                              "Please enter at least 5 characters.",
                            ),
                          );
                          return;
                        }
                        setIsSubmittingDispute(true);
                        setDisputeError(null);
                        try {
                          const created = await openOrderDispute(order.shopOrderId, {
                            reason: disputeReason,
                            description: disputeDesc.trim(),
                            evidenceUrls: disputeEvidence,
                          });
                          setOrder((prev) => (prev ? { ...prev, dispute: created } : prev));
                          showToast(
                            tx("Đã gửi yêu cầu hoàn tiền đến Shop.", "Dispute submitted to shop."),
                          );
                        } catch (err) {
                          setDisputeError(
                            err instanceof Error
                              ? err.message
                              : tx("Không thể gửi yêu cầu.", "Failed to submit dispute."),
                          );
                        } finally {
                          setIsSubmittingDispute(false);
                        }
                      }}
                      style={{
                        background: "#e5482d",
                        color: "#ffffff",
                        border: "none",
                        borderRadius: 4,
                        minHeight: 44,
                        padding: "0 16px",
                        fontWeight: 600,
                        fontSize: 14,
                        cursor: isSubmittingDispute ? "wait" : "pointer",
                      }}
                      type="button"
                    >
                      {isSubmittingDispute
                        ? tx("Đang gửi...", "Submitting...")
                        : tx("Yêu cầu trả hàng / Hoàn tiền", "Request Return / Refund")}
                    </button>
                  </div>
                )}
              </section>
            )}
          </div>

          {/* Right Column: Address & Summary */}
          <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
            <section className="order-timeline-card" style={{ padding: "20px 24px" }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 12px" }}>
                {tx("Địa chỉ nhận hàng", "Shipping address")}
              </h2>
              <p style={{ margin: "0 0 4px", fontWeight: 700, fontSize: 14 }}>
                {order.address?.recipientName || "—"}
              </p>
              <p style={{ margin: "0 0 6px", color: "#475569", fontSize: 13.5 }}>
                {order.address?.phone || "—"}
              </p>
              <p style={{ margin: 0, color: "#334155", fontSize: 13.5, lineHeight: 1.5 }}>
                {formatFullAddress(order.address, locale)}
              </p>
            </section>

            <section className="order-timeline-card" style={{ padding: "20px 24px" }}>
              <h2 style={{ fontSize: 16, fontWeight: 700, margin: "0 0 12px" }}>
                {tx("Chi tiết thanh toán", "Payment breakdown")}
              </h2>
              <div style={{ display: "flex", flexDirection: "column", gap: 10, fontSize: 13.5 }}>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#64748b" }}>{tx("Tiền hàng", "Subtotal")}</span>
                  <span>{formatVnd(order.itemTotalVnd ?? 0)}</span>
                </div>
                <div style={{ display: "flex", justifyContent: "space-between" }}>
                  <span style={{ color: "#64748b" }}>
                    {tx("Phí vận chuyển", "Shipping fee")}
                  </span>
                  <span>{formatVnd(order.shippingFeeVnd ?? 0)}</span>
                </div>
                {(order.discountAmountVnd ?? 0) > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "#64748b" }}>
                      {tx("Giảm giá voucher", "Voucher discount")}
                    </span>
                    <span style={{ color: "#0f766e", fontWeight: 600 }}>
                      -{formatVnd(order.discountAmountVnd ?? 0)}
                    </span>
                  </div>
                )}
                {(order.pointsDiscountVnd ?? 0) > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "#64748b" }}>
                      {tx("Giảm giá điểm tích lũy", "Loyalty points discount")}
                    </span>
                    <span style={{ color: "#e5482d", fontWeight: 600 }}>
                      -{formatVnd(order.pointsDiscountVnd ?? 0)}
                    </span>
                  </div>
                )}
                {(order.pointsEarned ?? 0) > 0 && (
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "#64748b" }}>
                      {tx("Điểm tích lũy đã cộng", "Loyalty points earned")}
                    </span>
                    <span style={{ color: "#18181b", fontWeight: 600 }}>
                      +{order.pointsEarned} {tx("điểm", "pts")}
                    </span>
                  </div>
                )}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    paddingTop: 10,
                    borderTop: "1px solid #e2e8f0",
                    fontSize: 15,
                    fontWeight: 700,
                  }}
                >
                  <span>{tx("Tổng cộng", "Total")}</span>
                  <span style={{ color: "#b91c1c" }}>
                    {formatVnd(order.shopTotalVnd)}
                  </span>
                </div>
                {order.refundId && (
                  <div style={{ color: "#0f766e", fontSize: 13, marginTop: 4 }}>
                    {tx("Mã hoàn tiền:", "Refund ID:")} {order.refundId} (
                    {formatVnd(order.refundAmountVnd ?? order.shopTotalVnd)})
                  </div>
                )}
                <button
                  className="btn btn-secondary"
                  onClick={async () => {
                    try {
                      const res = await authFetch(
                        `/v1/orders/${encodeURIComponent(order.shopOrderId)}/invoice`,
                        { method: "GET" },
                      );
                      if (!res.ok) throw new Error();
                      const blob = await res.blob();
                      const url = URL.createObjectURL(blob);
                      const anchor = document.createElement("a");
                      anchor.href = url;
                      anchor.download = `htk-invoice-${order.shopOrderId.slice(0, 8)}.pdf`;
                      anchor.click();
                      URL.revokeObjectURL(url);
                    } catch {
                      showToast(
                        tx(
                          "Không thể tải hóa đơn PDF lúc này.",
                          "Unable to download PDF invoice right now.",
                        ),
                      );
                    }
                  }}
                  style={{
                    marginTop: 8,
                    width: "100%",
                    minHeight: 40,
                    fontSize: 13.5,
                    fontWeight: 600,
                  }}
                  type="button"
                >
                  {tx("Tải hóa đơn PDF", "Download PDF invoice")}
                </button>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
