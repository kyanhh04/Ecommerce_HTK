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

import React from "react";
import type { ShopLoyaltyConfig, ShopLoyaltyReport } from "@/features/order/types";
import type { ShopDetail } from "@/features/seller/seller-api";
import { formatVND } from "@/lib/format";
import { MonoIcon } from "./seller-dashboard-helpers";

export interface SellerFinanceEntry {
  id: string;
  time: string;
  type: "COD_IN" | "FEE";
  typeLabel: string;
  orderId: string;
  source: string;
  amount: string;
  amountClass: "green" | "red";
  statusLabel: string;
}

interface SellerFinanceTabProps {
  shopName: string;
  shopRecord: ShopDetail | null;
  availableWalletBalanceVnd: number;
  deliveredOrdersCount: number;
  pendingCodSettlementVnd: number;
  totalRevenueVnd: number;
  validOrdersCount: number;
  financeFilter: "ALL" | "COD_IN" | "FEE";
  onChangeFilter: (next: "ALL" | "COD_IN" | "FEE") => void;
  financeTransactions: SellerFinanceEntry[];
  shopLoyalty: ShopLoyaltyConfig | null;
  shopLoyaltyReport: ShopLoyaltyReport | null;
  tx: (vi: string, en: string) => string;
}

export function SellerFinanceTab({
  shopName,
  shopRecord,
  availableWalletBalanceVnd,
  deliveredOrdersCount,
  pendingCodSettlementVnd,
  totalRevenueVnd,
  validOrdersCount,
  financeFilter,
  onChangeFilter,
  financeTransactions,
  shopLoyalty,
  shopLoyaltyReport,
  tx,
}: SellerFinanceTabProps) {
  return (
    <main className="sc-page">
      <div className="sc-page-header">
        <div>
          <h1 className="sc-h1">
            {tx("Tài chính & Đối soát đơn hàng", "Finance & Settlement")}
          </h1>
          <p className="sc-subtitle">
            {tx(
              `Tổng hợp doanh thu thực tế từ các đơn hàng của ${shopName}`,
              `Real revenue summary across all orders for ${shopName}`,
            )}
          </p>
        </div>
      </div>

      <div className="sc-kpi-grid-3">
        <div className="sc-kpi-box">
          <div className="sc-kpi-head">
            <span className="sc-kpi-title">
              {tx("Số dư khả dụng (Đã giao)", "Available balance (Delivered)")}
            </span>
            <div className="sc-kpi-icon">
              <MonoIcon name="card" size={16} />
            </div>
          </div>
          <div className="sc-kpi-value" style={{ fontVariantNumeric: "tabular-nums" }}>
            {formatVND(availableWalletBalanceVnd)}
          </div>
          <div
            className="sc-kpi-foot"
            style={{ display: "flex", alignItems: "center", gap: 5 }}
          >
            <MonoIcon name="lock" size={13} />
            <span>
              {tx(
                `Đã trừ 4% phí nền tảng từ ${deliveredOrdersCount} đơn đã giao`,
                `Net after 4% platform fee across ${deliveredOrdersCount} delivered orders`,
              )}
            </span>
          </div>
        </div>

        <div className="sc-kpi-box">
          <div className="sc-kpi-head">
            <span className="sc-kpi-title">
              {tx("Đang chờ đối soát", "Pending settlement")}
            </span>
          </div>
          <div className="sc-kpi-value" style={{ fontVariantNumeric: "tabular-nums" }}>
            {formatVND(pendingCodSettlementVnd)}
          </div>
          <div
            className="sc-kpi-foot"
            style={{ display: "flex", alignItems: "center", gap: 5 }}
          >
            <MonoIcon name="clock" size={13} />
            <span>
              {tx(
                "Các đơn đang đóng gói và đang giao",
                "Orders currently packing or in transit",
              )}
            </span>
          </div>
        </div>

        <div className="sc-kpi-box">
          <div className="sc-kpi-head">
            <span className="sc-kpi-title">
              {tx("Tổng giá trị đơn hợp lệ (GMV)", "Gross Merchandise Value (GMV)")}
            </span>
          </div>
          <div className="sc-kpi-value" style={{ fontVariantNumeric: "tabular-nums" }}>
            {formatVND(totalRevenueVnd)}
          </div>
          <div className="sc-kpi-foot">
            {tx(
              `Tổng cộng ${validOrdersCount} đơn hàng không hủy`,
              `Total of ${validOrdersCount} active/completed orders`,
            )}
          </div>
        </div>
      </div>

      <div className="sc-filter-row">
        <div className="sc-filter-pills">
          <button
            className={`sc-filter-pill ${financeFilter === "ALL" ? "is-active" : ""}`}
            onClick={() => onChangeFilter("ALL")}
            type="button"
          >
            {tx("Tất cả bút toán", "All entries")}
          </button>
          <button
            className={`sc-filter-pill ${financeFilter === "COD_IN" ? "is-active" : ""}`}
            onClick={() => onChangeFilter("COD_IN")}
            type="button"
          >
            {tx("Tiền hàng thực nhận", "Order payouts")}
          </button>
          <button
            className={`sc-filter-pill ${financeFilter === "FEE" ? "is-active" : ""}`}
            onClick={() => onChangeFilter("FEE")}
            type="button"
          >
            {tx("Phí dịch vụ nền tảng", "Platform service fees")}
          </button>
        </div>
      </div>

      <div className="sc-table-card">
        <div className="sc-table-wrap">
          <table className="sc-table">
            <thead>
              <tr>
                <th>{tx("Mã bút toán", "Entry ID")}</th>
                <th>{tx("Thời gian", "Time")}</th>
                <th>{tx("Loại biến động", "Type")}</th>
                <th>{tx("Đơn hàng", "Order")}</th>
                <th>{tx("Nguồn / Đối tác", "Source / Counterparty")}</th>
                <th>{tx("Số tiền", "Amount")}</th>
                <th>{tx("Trạng thái", "Status")}</th>
              </tr>
            </thead>
            <tbody>
              {financeTransactions.map((entry) => (
                <tr key={entry.id}>
                  <td style={{ fontWeight: 700 }}>{entry.id}</td>
                  <td style={{ color: "#71717a", fontSize: 13 }}>{entry.time}</td>
                  <td style={{ fontWeight: 600 }}>{entry.typeLabel}</td>
                  <td>{entry.orderId}</td>
                  <td>{entry.source}</td>
                  <td
                    style={{
                      fontWeight: 700,
                      fontVariantNumeric: "tabular-nums",
                      color: entry.amountClass === "red" ? "#e5482d" : "#18181b",
                    }}
                  >
                    {entry.amount}
                  </td>
                  <td>
                    <span className="sc-pill-badge is-gray">{entry.statusLabel}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {shopRecord && (shopLoyalty || shopLoyaltyReport) && (
        <section
          className="sc-card"
          style={{
            marginTop: 20,
            padding: 18,
            display: "flex",
            flexDirection: "column",
            gap: 14,
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
              flexWrap: "wrap",
              gap: 12,
            }}
          >
            <div>
              <h2
                style={{
                  fontSize: 16,
                  fontWeight: 600,
                  margin: 0,
                  color: "#18181b",
                }}
              >
                {tx("Đối soát điểm tích lũy", "Loyalty points settlement")}
              </h2>
              <p style={{ margin: "2px 0 0", fontSize: 13, color: "#71717a" }}>
                {tx(
                  "Tỷ lệ đồng tài trợ khi khách dùng điểm do quản trị viên sàn quy định thống nhất trên toàn hệ thống.",
                  "Co-sponsorship split for buyer point redemptions is configured centrally by platform admins.",
                )}
              </p>
            </div>

            {shopLoyalty && (
              <div
                style={{
                  padding: "8px 12px",
                  borderRadius: 4,
                  border: "1px solid #e4e4e7",
                  background: "#f6f6f7",
                  fontSize: 13,
                  color: "#18181b",
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {tx("Sàn chịu:", "Platform:")}{" "}
                <strong>{shopLoyalty.platformSharePct}%</strong>
                {" · "}
                {tx("Shop chịu:", "Shop:")}{" "}
                <strong>{shopLoyalty.shopSharePct}%</strong>
              </div>
            )}
          </div>

          {shopLoyaltyReport && (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))",
                gap: 12,
                paddingTop: 12,
                borderTop: "1px solid #e4e4e7",
                fontSize: 13,
                fontVariantNumeric: "tabular-nums",
              }}
            >
              <div>
                <div style={{ color: "#71717a" }}>
                  {tx("Đơn có dùng điểm", "Orders with points")}
                </div>
                <strong style={{ fontSize: 16, color: "#18181b" }}>
                  {shopLoyaltyReport.totalOrdersWithPoints}
                </strong>
              </div>
              <div>
                <div style={{ color: "#71717a" }}>
                  {tx("Doanh thu từ đơn dùng điểm", "Revenue from point orders")}
                </div>
                <strong style={{ fontSize: 16, color: "#18181b" }}>
                  {formatVND(shopLoyaltyReport.totalRevenueVnd)}
                </strong>
              </div>
              <div>
                <div style={{ color: "#71717a" }}>
                  {tx("Sàn tài trợ lại cho Shop", "Platform subsidized")}
                </div>
                <strong style={{ fontSize: 16, color: "#18181b" }}>
                  {formatVND(shopLoyaltyReport.totalPlatformShareVnd)}
                </strong>
              </div>
              <div>
                <div style={{ color: "#71717a" }}>
                  {tx("Chi phí đồng tài trợ Shop chịu", "Shop co-sponsored")}
                </div>
                <strong style={{ fontSize: 16, color: "#e5482d" }}>
                  {formatVND(shopLoyaltyReport.totalShopShareVnd)}
                </strong>
              </div>
            </div>
          )}
        </section>
      )}
    </main>
  );
}
