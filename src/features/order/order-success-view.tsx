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

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { formatVnd } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import { getCheckout, getOrders } from "./data";
import type { CheckoutReview, ShopOrderSummary } from "./types";

interface OrderSuccessViewProps {
  orderId?: string;
}

export function OrderSuccessView({ orderId }: OrderSuccessViewProps) {
  const { tx } = useI18n();
  const searchParams = useSearchParams();
  const checkoutId = searchParams.get("checkoutId") ?? "";
  const [checkout, setCheckout] = useState<CheckoutReview | null>(null);
  const [latestOrder, setLatestOrder] = useState<ShopOrderSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const run = async () => {
      try {
        if (checkoutId) {
          const data = await getCheckout(checkoutId);
          if (active) setCheckout(data);
        } else {
          const page = await getOrders(undefined, 1, 1);
          if (active && page.items?.[0]) setLatestOrder(page.items[0]);
        }
      } catch {
        // Ignore
      } finally {
        if (active) setLoading(false);
      }
    };
    void run();
    return () => {
      active = false;
    };
  }, [checkoutId]);

  return (
    <div style={{ maxWidth: 720, margin: "40px auto", padding: "0 16px" }}>
      <div
        style={{
          background: "#fff",
          border: "1px solid #e2e8f0",
          borderRadius: 12,
          padding: 28,
          textAlign: "center",
        }}
      >
        <h1 style={{ fontSize: 22, fontWeight: 800, color: "#0d6e63", margin: "0 0 8px" }}>
          {loading
            ? tx("Đang tải thông tin đơn hàng...", "Loading order details...")
            : tx("Đặt hàng thành công", "Order placed successfully")}
        </h1>
        <p style={{ color: "#475569", fontSize: 14, margin: "0 0 20px" }}>
          {tx(
            "Đơn hàng của bạn đã được ghi nhận vào hệ thống.",
            "Your order has been recorded in our system.",
          )}
        </p>

        {checkout ? (
          <div style={{ textAlign: "left", marginBottom: 20 }}>
            <div style={{ marginBottom: 12, fontSize: 14 }}>
              <strong>{tx("Mã checkout:", "Checkout ID:")}</strong> #
              {checkout.checkoutId.slice(0, 8).toUpperCase()} ·{" "}
              <strong>{tx("Tổng tiền:", "Total:")}</strong>{" "}
              {formatVnd(checkout.totalAmountVnd)}
            </div>
            {checkout.acceptedShops.map((shop) => (
              <Link
                href={`/orders/${encodeURIComponent(shop.shopOrderId)}`}
                key={shop.shopOrderId}
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "10px 12px",
                  border: "1px solid #e2e8f0",
                  borderRadius: 8,
                  marginBottom: 8,
                  textDecoration: "none",
                  color: "inherit",
                }}
              >
                <span>
                  {tx("Đơn #", "Order #")}
                  {shop.shopOrderId.slice(0, 8).toUpperCase()}
                </span>
                <strong>{formatVnd(shop.shopTotalVnd)}</strong>
              </Link>
            ))}
          </div>
        ) : latestOrder ? (
          <div style={{ marginBottom: 20, fontSize: 14 }}>
            {tx("Đơn gần nhất:", "Latest order:")}{" "}
            <Link href={`/orders/${encodeURIComponent(latestOrder.shopOrderId)}`}>
              #{latestOrder.shopOrderId.slice(0, 8).toUpperCase()}
            </Link>{" "}
            ({formatVnd(latestOrder.shopTotalVnd)})
          </div>
        ) : orderId ? (
          <div style={{ marginBottom: 20, fontSize: 14 }}>
            {tx("Mã đơn:", "Order ID:")} {orderId}
          </div>
        ) : null}

        <div style={{ display: "flex", justifyContent: "center", gap: 12 }}>
          <Link
            href="/account/orders"
            style={{
              background: "#0d6e63",
              color: "#fff",
              padding: "10px 18px",
              borderRadius: 8,
              textDecoration: "none",
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            {tx("Xem đơn mua", "View my orders")}
          </Link>
          <Link
            href="/"
            style={{
              border: "1px solid #cbd5e1",
              color: "#0f172a",
              padding: "10px 18px",
              borderRadius: 8,
              textDecoration: "none",
              fontWeight: 600,
              fontSize: 14,
            }}
          >
            {tx("Tiếp tục mua sắm", "Continue shopping")}
          </Link>
        </div>
      </div>
    </div>
  );
}
