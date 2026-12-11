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
import { getStoredSession, hasAuthSession } from "@/features/user/auth-client";
import { formatVnd } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";
import { getOrders } from "./data";
import {
  getProviderDisplayName,
  getShipmentStatusLabel,
  listBuyerShipments,
  type ShipmentView,
} from "@/features/shipping/shipping-client";
import type { ShopOrderSummary } from "./types";

export function OrdersClientView() {
  const { locale, tx } = useI18n();
  const [orders, setOrders] = useState<ShopOrderSummary[]>([]);
  const [shipmentByOrder, setShipmentByOrder] = useState<
    Record<string, ShipmentView>
  >({});
  const [loading, setLoading] = useState(true);
  const [isLoggedIn, setIsLoggedIn] = useState(true);

  useEffect(() => {
    const session = getStoredSession();
    if (!hasAuthSession(session)) {
      Promise.resolve().then(() => {
        setIsLoggedIn(false);
        setLoading(false);
      });
      return;
    }

    void Promise.all([
      getOrders().catch(() => ({ items: [] as ShopOrderSummary[] })),
      listBuyerShipments(1, 50).catch(() => ({ items: [] as ShipmentView[] })),
    ])
      .then(([page, shipPage]) => {
        setOrders(page.items ?? []);
        const map: Record<string, ShipmentView> = {};
        for (const s of shipPage.items ?? []) {
          map[s.shopOrderId] = s;
        }
        setShipmentByOrder(map);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div style={{ maxWidth: 960, margin: "32px auto", padding: "0 16px" }}>
        {tx("Đang tải danh sách đơn hàng...", "Loading orders...")}
      </div>
    );
  }

  if (!isLoggedIn) {
    return (
      <div style={{ maxWidth: 960, margin: "32px auto", padding: "0 16px" }}>
        <p>
          {tx(
            "Vui lòng đăng nhập để xem lịch sử đơn hàng của bạn.",
            "Please sign in to view your order history.",
          )}
        </p>
        <Link href="/login?redirect=/account/orders">
          {tx("Đăng nhập ngay", "Sign in now")}
        </Link>
      </div>
    );
  }

  return (
    <div style={{ maxWidth: 960, margin: "32px auto", padding: "0 16px" }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, marginBottom: 16 }}>
        {tx(`Đơn hàng của tôi (${orders.length})`, `My orders (${orders.length})`)}
      </h1>
      {orders.length === 0 ? (
        <p>{tx("Bạn chưa có đơn hàng nào.", "You have no orders yet.")}</p>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {orders.map((order) => (
            <Link
              href={`/orders/${encodeURIComponent(order.shopOrderId)}`}
              key={order.shopOrderId}
              style={{
                display: "flex",
                justifyContent: "space-between",
                padding: 16,
                border: "1px solid #e2e8f0",
                borderRadius: 8,
                textDecoration: "none",
                color: "inherit",
                background: "#fff",
              }}
            >
              <div>
                <strong>
                  {order.shopName || tx("Đơn hàng", "Order")} · #
                  {order.shopOrderId.slice(0, 8).toUpperCase()}
                </strong>
                <div style={{ fontSize: 13, color: "#64748b", marginTop: 4 }}>
                  {tx("Trạng thái:", "Status:")} {order.status} ·{" "}
                  {tx("Thanh toán:", "Payment:")} {order.paymentStatus}
                  {shipmentByOrder[order.shopOrderId] ? (
                    <span style={{ color: "#0f766e", fontWeight: 600 }}>
                      {" · "}
                      {getProviderDisplayName(
                        shipmentByOrder[order.shopOrderId].provider,
                        locale,
                      )}{" "}
                      ({shipmentByOrder[order.shopOrderId].trackingCode ||
                        getShipmentStatusLabel(
                          shipmentByOrder[order.shopOrderId].status,
                          locale,
                        )})
                    </span>
                  ) : null}
                </div>
              </div>
              <strong style={{ color: "#b91c1c" }}>
                {formatVnd(order.shopTotalVnd)}
              </strong>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
