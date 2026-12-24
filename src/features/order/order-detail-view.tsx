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
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { EvidenceGallery } from "@/components/evidence-gallery";
import { getStoredSession, hasAuthSession } from "@/features/user/auth-client";
import { authFetch, GatewayError } from "@/lib/api/client";
import { uploadMedia } from "@/lib/api/media";
import { formatVnd } from "@/lib/format";
import { toast as globalToast } from "@/lib/toast";
import { useI18n, type SupportedLocale } from "@/lib/i18n/client";
import { cancelOrder, getCheckout, getOrder, openOrderDispute } from "./data";
import {
  findBuyerShipmentForOrder,
  getBookingStateLabel,
  getBuyerShipment,
  getBuyerShipmentEvents,
  getProviderDisplayName,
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

async function loadOrderWithShipment(orderId: string) {
  const order = await getOrder(orderId);
  const shipment = order?.shipmentId
    ? await getBuyerShipment(order.shipmentId).catch(() => null)
    : await findBuyerShipmentForOrder(orderId);
  return { data: order, ship: shipment };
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

function getPaymentStatusLabel(
  status: string,
  locale: SupportedLocale,
): string {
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

function getPaymentMethodLabel(
  method: string,
  locale: SupportedLocale,
): string {
  const isEn = locale === "en";
  switch (method) {
    case "COD":
      return isEn ? "Cash on Delivery (COD)" : "Thanh toán khi nhận hàng (COD)";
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

function formatDateTimeLocale(
  iso?: string,
  locale: SupportedLocale = "vi",
): string {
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
    return locale === "en"
      ? "No address provided"
      : "Chưa có thông tin địa chỉ";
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
  const [trackingError, setTrackingError] = useState(false);
  const [refreshingTracking, setRefreshingTracking] = useState(false);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);
  const [isCancelling, setIsCancelling] = useState(false);
  const [isResumingPay, setIsResumingPay] = useState(false);
  const [disputeReason, setDisputeReason] = useState(
    "Sản phẩm lỗi / không đúng mô tả",
  );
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
    setTrackingError(false);
    try {
      const { data, ship } = await loadOrderWithShipment(orderId);
      if (!data) {
        setErrorMsg(tx("Không tìm thấy đơn hàng.", "Order not found."));
      } else {
        setOrder(data);
        setShipment(ship);
        if (ship) {
          const evPage = await getBuyerShipmentEvents(ship.shipmentId, {
            pageSize: 20,
          }).catch(() => {
            setTrackingError(true);
            return { items: [] };
          });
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
      const { data, ship } = await loadOrderWithShipment(orderId);
      if (data) setOrder(data);
      setShipment(ship);
      if (ship) {
        const evPage = await getBuyerShipmentEvents(ship.shipmentId, {
          pageSize: 30,
        });
        setTrackingError(false);
        setShipmentEvents(evPage.items ?? []);
      }
    } catch {
      setTrackingError(true);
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
          tx(
            "Phiên thanh toán không còn hiệu lực.",
            "Payment session expired.",
          ),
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
          : tx(
              "Không thể mở phiên thanh toán.",
              "Could not open payment session.",
            ),
      );
    } finally {
      setIsResumingPay(false);
    }
  };

  if (loading) {
    return (
      <div className="order-detail-page-wrapper">
        <div className="order-detail-container">
          <div
            className="order-title-header-card order-loading"
            role="status"
            aria-busy="true"
          >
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
          <div
            className="order-title-header-card"
            style={{ textAlign: "center", padding: 48 }}
          >
            <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>
              {tx(
                "Vui lòng đăng nhập để xem đơn hàng",
                "Please sign in to view order",
              )}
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
          <div
            className="order-title-header-card"
            style={{ textAlign: "center", padding: 48 }}
          >
            <h1 style={{ fontSize: 18, margin: "0 0 8px" }}>
              {errorMsg || tx("Không tìm thấy đơn hàng", "Order not found")}
            </h1>
            <button
              type="button"
              className="od-button"
              onClick={() => void loadOrder()}
            >
              {tx("Thử lại", "Retry")}
            </button>
            <Link
              className="btn-back-to-orders"
              href="/account/orders"
              style={{
                display: "inline-flex",
                justifyContent: "center",
                marginTop: 12,
              }}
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
  const canOpenSimulator =
    isCarrierSimulatorEnabled() &&
    (shipment?.provider === "SIMULATOR" ||
      (order.shippingProvider === "SIMULATOR" &&
        (order.shipmentId || ["CONFIRMED", "PACKING"].includes(order.status))));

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
                <span className="od-status">{statusLabel}</span>
              </div>
              <div className="od-payment-state">
                {tx("Thanh toán:", "Payment:")} {paymentStatusLabel}
              </div>
              <div className="order-meta-info-row">
                <span className="order-meta-item">
                  {tx("Mã đơn hàng:", "Detail ID:")} {order.shopOrderId}
                </span>

                <span className="order-meta-item">
                  {tx("Đặt lúc:", "Placed at:")}{" "}
                  {formatDateTimeLocale(order.createdAt, locale)}
                </span>
                {order.shop?.name && (
                  <Link
                    href={`/shops/${encodeURIComponent(order.shop.shopId)}`}
                    className="od-link"
                  >
                    {tx("Gian hàng:", "Shop:")} {order.shop.name}
                  </Link>
                )}
              </div>
            </div>

            <div className="order-title-right">
              <div className="total-due-label">
                {tx("Tổng thanh toán", "Total payment")}
              </div>
              <div className="total-due-amount">
                {formatVnd(order.shopTotalVnd)}
              </div>
              <div className="total-due-vat-sub">{paymentMethodLabel}</div>
            </div>
          </div>

          {(canPayNow || canCancel) && (
            <div className="od-actions">
              {canPayNow && (
                <button
                  disabled={isResumingPay}
                  onClick={() => void handleResumePayment()}
                  className="od-button od-primary"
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
                  className="od-button od-cancel"
                  type="button"
                >
                  {isCancelling
                    ? tx("Đang xử lý...", "Processing...")
                    : tx("Hủy đơn hàng", "Cancel order")}
                </button>
              )}
            </div>
          )}
        </section>

        {/* Middle Two Columns: Items + Timeline vs Address + Totals */}
        <div className="order-detail-status-grid">
          <div className="od-column">
            {/* Product Items Card */}
            <section className="order-timeline-card">
              <h2>
                {tx(
                  `Sản phẩm trong đơn (${order.items?.length ?? 0})`,
                  `Order items (${order.items?.length ?? 0})`,
                )}
              </h2>
              {!order.items?.length && (
                <p>
                  {tx(
                    "Chưa có thông tin sản phẩm.",
                    "No item details available.",
                  )}
                </p>
              )}
              {order.items?.map((item) => (
                <div key={item.skuId} className="od-item">
                  {item.imageUrl && (
                    <Image
                      src={item.imageUrl}
                      alt={item.productName}
                      width={72}
                      height={72}
                      unoptimized
                    />
                  )}
                  <div className="od-item-info">
                    <Link
                      href={`/products/${encodeURIComponent(item.productId)}`}
                    >
                      {item.productName}
                    </Link>
                    <div>
                      {item.variantName && <span>{item.variantName} · </span>}
                      {formatVnd(item.unitPriceVnd)} × {item.quantity}
                    </div>
                    {isDelivered && (
                      <Link
                        className="od-link"
                        href={`/products/${encodeURIComponent(item.productId)}`}
                      >
                        {tx("Đánh giá sản phẩm", "Review product")}
                      </Link>
                    )}
                  </div>
                  <strong>{formatVnd(item.lineTotalVnd)}</strong>
                </div>
              ))}
            </section>

            {/* Shipment & Carrier Tracking Card */}
            <section className="order-timeline-card">
              <h2>{tx("Theo dõi vận chuyển", "Shipment tracking")}</h2>
              {!shipment ? (
                <p>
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
                <>
                  <dl className="od-shipment">
                    <div>
                      <dt>{tx("Đơn vị vận chuyển", "Carrier")}</dt>
                      <dd>
                        {getProviderDisplayName(shipment.provider, locale)}
                      </dd>
                    </div>
                    <div>
                      <dt>{tx("Tiền thu hộ COD", "COD amount")}</dt>
                      <dd>{formatVnd(shipment.codAmountVnd)}</dd>
                    </div>
                    <div className="od-tracking-code">
                      <dt>{tx("Mã vận đơn", "Tracking code")}</dt>
                      <dd>
                        {shipment.trackingCode ||
                          getBookingStateLabel(shipment.bookingState, locale)}
                      </dd>
                      {shipment.trackingCode && (
                        <dd className="od-copy">
                          <button
                            className="od-button"
                            type="button"
                            onClick={async () => {
                              try {
                                if (!shipment.trackingCode) return;
                                await navigator.clipboard.writeText(
                                  shipment.trackingCode,
                                );
                                showToast(
                                  tx(
                                    "Đã sao chép mã vận đơn",
                                    "Tracking code copied",
                                  ),
                                );
                              } catch {
                                showToast(
                                  tx(
                                    "Không thể sao chép. Hãy chọn mã vận đơn để sao chép thủ công.",
                                    "Select the tracking code to copy it manually.",
                                  ),
                                );
                              }
                            }}
                          >
                            {tx("Sao chép", "Copy")}
                          </button>
                        </dd>
                      )}
                    </div>
                  </dl>

                  <TrackingVisualizer
                    key={shipment.shipmentId}
                    compact
                    orderPreview
                    trackingError={trackingError}
                    events={shipmentEvents}
                    livePolling={true}
                    locale={locale}
                    onRefresh={() => void refreshTrackingOnly()}
                    refreshing={refreshingTracking}
                    shipment={shipment}
                  />
                </>
              )}
              {canOpenSimulator && (
                <Link
                  className="od-link od-simulator"
                  href={`/carrier-simulator?checkoutId=${encodeURIComponent(order.checkoutId)}&shopOrderId=${encodeURIComponent(order.shopOrderId)}`}
                  rel="noopener noreferrer"
                  target="_blank"
                >
                  {tx("Mở cổng giả lập vận chuyển", "Open carrier simulator")}
                </Link>
              )}
            </section>

            {/* 3-Party Return / Refund Dispute Resolution */}
            {(isDelivered || order.dispute) && (
              <details
                className="order-timeline-card od-dispute"
                open={Boolean(order.dispute)}
              >
                <summary>
                  {tx("Trả hàng và khiếu nại", "Returns and disputes")}
                  {!order.dispute && (
                    <span>{tx("Tạo yêu cầu", "New request")}</span>
                  )}
                </summary>
                {order.dispute && (
                  <span className="od-status">
                    {order.dispute.status === "OPEN"
                      ? tx("Chờ Shop phản hồi (48h)", "Awaiting Shop (48h)")
                      : order.dispute.status === "SELLER_REJECTED"
                        ? tx(
                            "Shop từ chối - Chờ Admin phân xử",
                            "Rejected by Shop - Admin Review",
                          )
                        : order.dispute.status === "SELLER_AGREED"
                          ? tx("Shop đồng ý hoàn tiền", "Shop Agreed Refund")
                          : order.dispute.status === "ADMIN_REFUND_BUYER"
                            ? tx(
                                "Admin phán quyết hoàn tiền",
                                "Admin Ruled Refund",
                              )
                            : tx(
                                "Admin giải ngân cho Shop",
                                "Admin Released to Shop",
                              )}
                  </span>
                )}

                {order.dispute ? (
                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 10,
                      fontSize: 13.5,
                    }}
                  >
                    <div>
                      <strong>{tx("Lý do:", "Reason:")}</strong>{" "}
                      {order.dispute.reason}
                    </div>
                    <div style={{ color: "#3f3f46", lineHeight: 1.5 }}>
                      {order.dispute.description}
                    </div>
                    <EvidenceGallery urls={order.dispute.evidenceUrls} />
                    <div style={{ color: "var(--muted)", fontSize: 12.5 }}>
                      {tx("Hạn phản hồi của Shop:", "Shop response deadline:")}{" "}
                      {formatDateTimeLocale(
                        order.dispute.sellerDeadlineAt,
                        locale,
                      )}
                    </div>
                    {order.dispute.sellerNote && (
                      <div
                        style={{
                          padding: "10px 12px",
                          background: "var(--background)",
                          borderRadius: 4,
                          display: "flex",
                          flexDirection: "column",
                          gap: 8,
                        }}
                      >
                        <div>
                          <strong>
                            {tx("Phản hồi của Shop:", "Shop note:")}
                          </strong>{" "}
                          {order.dispute.sellerNote}
                        </div>
                        <EvidenceGallery
                          urls={order.dispute.sellerEvidenceUrls}
                        />
                      </div>
                    )}
                    {order.dispute.adminNote && (
                      <div
                        style={{
                          padding: "10px 12px",
                          background: "var(--background)",
                          borderRadius: 4,
                        }}
                      >
                        <strong>
                          {tx("Phán quyết của Admin:", "Admin ruling:")}
                        </strong>{" "}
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
                          <strong style={{ color: "var(--buy)" }}>
                            {formatVnd(order.dispute.refundedAmountVnd)}
                          </strong>
                        </div>
                        {order.dispute.pointsClawedBack > 0 && (
                          <div
                            style={{
                              fontSize: 12.5,
                              color: "var(--muted)",
                              marginTop: 4,
                            }}
                          >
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
                  <div className="od-dispute-form">
                    <p>
                      {tx(
                        "Mô tả vấn đề và đính kèm ảnh hoặc video nếu có. Cửa hàng có 48 giờ để phản hồi trước khi quản trị viên xem xét.",
                        "Describe the issue and attach photos or videos if available. The shop has 48 hours to respond before admin review.",
                      )}
                    </p>
                    <div>
                      <label htmlFor="dispute-reason">
                        {tx("Lý do khiếu nại", "Reason")}
                      </label>
                      <select
                        id="dispute-reason"
                        onChange={(e) => setDisputeReason(e.target.value)}
                        value={disputeReason}
                      >
                        <option value="Sản phẩm lỗi / không đúng mô tả">
                          {tx(
                            "Sản phẩm lỗi / không đúng mô tả",
                            "Defective / Not as described",
                          )}
                        </option>
                        <option value="Thiếu hàng / sai phân loại">
                          {tx(
                            "Thiếu hàng / sai phân loại",
                            "Missing item / Wrong variant",
                          )}
                        </option>
                        <option value="Hư hỏng trong quá trình vận chuyển">
                          {tx(
                            "Hư hỏng trong quá trình vận chuyển",
                            "Damaged in transit",
                          )}
                        </option>
                      </select>
                    </div>
                    <div>
                      <label htmlFor="dispute-desc">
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
                        required
                        minLength={5}
                        value={disputeDesc}
                      />
                    </div>
                    <div>
                      <label htmlFor="dispute-evidence-file">
                        {tx("Ảnh hoặc video", "Photos or videos")}
                      </label>
                      <div className="od-evidence">
                        <input
                          accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
                          disabled={
                            isUploadingEvidence || disputeEvidence.length >= 8
                          }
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
                            const picked = Array.from(fileList).slice(
                              0,
                              Math.max(0, remaining),
                            );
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
                              const maxBytes = isVideo
                                ? 25 * 1024 * 1024
                                : 10 * 1024 * 1024;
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
                                  const uploaded = await uploadMedia(
                                    file,
                                    "dispute-evidence",
                                  );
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
                          className="od-button"
                          disabled={
                            isUploadingEvidence || disputeEvidence.length >= 8
                          }
                          onClick={() => disputeFileInputRef.current?.click()}
                          type="button"
                        >
                          {isUploadingEvidence
                            ? tx("Đang tải tệp lên...", "Uploading...")
                            : tx(
                                "Chọn ảnh hoặc video",
                                "Choose photo or video",
                              )}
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
                      <p role="alert" className="od-error">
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
                          const created = await openOrderDispute(
                            order.shopOrderId,
                            {
                              reason: disputeReason,
                              description: disputeDesc.trim(),
                              evidenceUrls: disputeEvidence,
                            },
                          );
                          setOrder((prev) =>
                            prev ? { ...prev, dispute: created } : prev,
                          );
                          showToast(
                            tx(
                              "Đã gửi yêu cầu hoàn tiền đến Shop.",
                              "Dispute submitted to shop.",
                            ),
                          );
                        } catch (err) {
                          setDisputeError(
                            err instanceof Error
                              ? err.message
                              : tx(
                                  "Không thể gửi yêu cầu.",
                                  "Failed to submit dispute.",
                                ),
                          );
                        } finally {
                          setIsSubmittingDispute(false);
                        }
                      }}
                      className="od-button od-primary"
                      type="button"
                    >
                      {isSubmittingDispute
                        ? tx("Đang gửi...", "Submitting...")
                        : tx(
                            "Gửi yêu cầu trả hàng / hoàn tiền",
                            "Request Return / Refund",
                          )}
                    </button>
                  </div>
                )}
              </details>
            )}
          </div>

          {/* Right Column: Address & Summary */}
          <div className="od-column">
            <section className="order-timeline-card">
              <h2>{tx("Địa chỉ nhận hàng", "Shipping address")}</h2>
              <div className="od-recipient">
                <strong>{order.address?.recipientName || "—"}</strong>
                <span>{order.address?.phone || "—"}</span>
              </div>
              <p>{formatFullAddress(order.address, locale)}</p>
            </section>

            <section className="order-timeline-card">
              <h2>{tx("Chi tiết thanh toán", "Payment breakdown")}</h2>
              <div className="od-totals">
                <div>
                  <span>{tx("Tiền hàng", "Subtotal")}</span>
                  <span>{formatVnd(order.itemTotalVnd ?? 0)}</span>
                </div>
                <div>
                  <span>{tx("Phí vận chuyển", "Shipping fee")}</span>
                  <span>{formatVnd(order.shippingFeeVnd ?? 0)}</span>
                </div>
                {(order.discountAmountVnd ?? 0) > 0 && (
                  <div>
                    <span>{tx("Giảm giá voucher", "Voucher discount")}</span>
                    <span>-{formatVnd(order.discountAmountVnd ?? 0)}</span>
                  </div>
                )}
                {(order.pointsDiscountVnd ?? 0) > 0 && (
                  <div>
                    <span>
                      {tx("Giảm giá điểm tích lũy", "Loyalty points discount")}
                    </span>
                    <span>-{formatVnd(order.pointsDiscountVnd ?? 0)}</span>
                  </div>
                )}
                {(order.pointsEarned ?? 0) > 0 && (
                  <div>
                    <span>
                      {tx("Điểm tích lũy đã cộng", "Loyalty points earned")}
                    </span>
                    <span>
                      +{order.pointsEarned} {tx("điểm", "pts")}
                    </span>
                  </div>
                )}
                <div className="od-total">
                  <span>{tx("Tổng cộng", "Total")}</span>
                  <span>{formatVnd(order.shopTotalVnd)}</span>
                </div>
                {order.refundId && (
                  <div
                    style={{
                      color: "var(--brand)",
                      fontSize: 13,
                      marginTop: 4,
                    }}
                  >
                    {tx("Mã hoàn tiền:", "Refund ID:")} {order.refundId} (
                    {formatVnd(order.refundAmountVnd ?? order.shopTotalVnd)})
                  </div>
                )}
                <button
                  className="od-button"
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
                  type="button"
                >
                  {tx("Tải hóa đơn PDF", "Download PDF invoice")}
                </button>
              </div>
            </section>

            {/* Real History Timeline */}
            <section className="order-timeline-card">
              <h2>{tx("Lịch sử đơn hàng", "Order history")}</h2>
              {!order.history?.length ? (
                <p>
                  {tx("Chưa có cập nhật trạng thái.", "No status updates yet.")}
                </p>
              ) : (
                <ol className="od-history">
                  {order.history.map((entry, idx) => (
                    <li key={`${entry.toStatus}-${entry.occurredAt}-${idx}`}>
                      <strong>
                        {getOrderStatusLabel(entry.toStatus, locale)}
                      </strong>
                      <time dateTime={entry.occurredAt}>
                        {formatDateTimeLocale(entry.occurredAt, locale)}
                      </time>
                    </li>
                  ))}
                </ol>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
}
