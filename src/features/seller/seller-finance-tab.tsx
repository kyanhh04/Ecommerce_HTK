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
import type { SupportedLocale } from "@/lib/i18n/client";
import { formatVND } from "@/lib/format";
import {
  formatDateTimeLocale,
  formatShortOrderId,
  MonoIcon,
} from "./seller-dashboard-helpers";

function formatLoyaltyOrderStatus(
  status: string,
  tx: (vi: string, en: string) => string,
): string {
  switch (status) {
    case "PENDING":
      return tx("Chờ xác nhận", "Pending");
    case "CONFIRMED":
      return tx("Đã xác nhận", "Confirmed");
    case "PACKING":
      return tx("Đang đóng gói", "Packing");
    case "SHIPPING":
      return tx("Đang giao", "Shipping");
    case "DELIVERED":
      return tx("Đã giao", "Delivered");
    case "CANCELLATION_PENDING":
      return tx("Chờ duyệt hủy", "Cancellation pending");
    default:
      return status;
  }
}

export interface SellerFinanceEntry {
  id: string;
  time: string;
  type: "COD_IN" | "FEE" | "LOYALTY";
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
  financeFilter: "ALL" | "COD_IN" | "FEE" | "LOYALTY";
  onChangeFilter: (next: "ALL" | "COD_IN" | "FEE" | "LOYALTY") => void;
  financeTransactions: SellerFinanceEntry[];
  shopLoyalty: ShopLoyaltyConfig | null;
  shopLoyaltyReport: ShopLoyaltyReport | null;
  locale?: SupportedLocale;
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
  locale = "vi",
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
          <button
            className={`sc-filter-pill ${financeFilter === "LOYALTY" ? "is-active" : ""}`}
            onClick={() => onChangeFilter("LOYALTY")}
            type="button"
          >
            {tx("Bù điểm tích lũy", "Loyalty subsidy")}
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
              {financeTransactions.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    style={{
                      textAlign: "center",
                      color: "#71717a",
                      fontSize: 13,
                      padding: "20px 12px",
                    }}
                  >
                    {tx(
                      "Chưa có bút toán nào phù hợp với bộ lọc hiện tại.",
                      "No financial entries match the selected filter.",
                    )}
                  </td>
                </tr>
              ) : (
                financeTransactions.map((entry) => (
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
                ))
              )}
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
                  border:
                    shopLoyalty.shopSharePct === 0
                      ? "1px solid #a7f3d0"
                      : "1px solid #e4e4e7",
                  background:
                    shopLoyalty.shopSharePct === 0 ? "#ecfdf5" : "#f6f6f7",
                  fontSize: 13,
                  color:
                    shopLoyalty.shopSharePct === 0 ? "#065f46" : "#18181b",
                  fontWeight: shopLoyalty.shopSharePct === 0 ? 600 : 400,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                {shopLoyalty.shopSharePct === 0 ? (
                  tx(
                    "Sàn tài trợ 100% · Shop không mất phí",
                    "Platform 100% · No shop fee",
                  )
                ) : (
                  <>
                    {tx("Sàn chịu:", "Platform:")}{" "}
                    <strong>{shopLoyalty.platformSharePct}%</strong>
                    {" · "}
                    {tx("Shop chịu:", "Shop:")}{" "}
                    <strong>{shopLoyalty.shopSharePct}%</strong>
                  </>
                )}
              </div>
            )}
          </div>

          {shopLoyaltyReport && (
            <>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))",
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
                  <div style={{ fontSize: 11.5, color: "#71717a", marginTop: 2 }}>
                    {tx("Đơn hợp lệ có khách đổi điểm", "Valid orders using points")}
                  </div>
                </div>
                <div>
                  <div style={{ color: "#71717a" }}>
                    {tx("Doanh thu từ đơn dùng điểm", "Revenue from point orders")}
                  </div>
                  <strong style={{ fontSize: 16, color: "#18181b" }}>
                    {formatVND(shopLoyaltyReport.totalRevenueVnd)}
                  </strong>
                  <div style={{ fontSize: 11.5, color: "#71717a", marginTop: 2 }}>
                    {tx("Giá trị đơn trước khi trừ điểm", "Gross value before point discount")}
                  </div>
                </div>
                <div>
                  <div style={{ color: "#71717a" }}>
                    {tx("Tổng tiền giảm từ điểm", "Total point discount")}
                  </div>
                  <strong style={{ fontSize: 16, color: "#18181b" }}>
                    {formatVND(shopLoyaltyReport.totalPointsDiscountVnd)}
                  </strong>
                  <div style={{ fontSize: 11.5, color: "#71717a", marginTop: 2 }}>
                    {tx("Tổng ưu đãi khách đã áp dụng", "Total buyer point discount")}
                  </div>
                </div>
                <div>
                  <div style={{ color: "#71717a" }}>
                    {tx("Sàn tài trợ lại cho Shop", "Platform subsidized")}
                  </div>
                  <strong
                    style={{
                      fontSize: 16,
                      color:
                        shopLoyaltyReport.totalPlatformShareVnd > 0
                          ? "#065f46"
                          : "#18181b",
                    }}
                  >
                    {formatVND(shopLoyaltyReport.totalPlatformShareVnd)}
                  </strong>
                  <div style={{ fontSize: 11.5, color: "#71717a", marginTop: 2 }}>
                    {tx("Sàn hoàn bù khi đối soát", "Reimbursed by platform")}
                  </div>
                </div>
                <div>
                  <div style={{ color: "#71717a" }}>
                    {tx("Chi phí đồng tài trợ Shop chịu", "Shop co-sponsored")}
                  </div>
                  <strong
                    style={{
                      fontSize: 16,
                      color:
                        shopLoyaltyReport.totalShopShareVnd > 0
                          ? "#e5482d"
                          : "#71717a",
                    }}
                  >
                    {formatVND(shopLoyaltyReport.totalShopShareVnd)}
                  </strong>
                  <div style={{ fontSize: 11.5, color: "#71717a", marginTop: 2 }}>
                    {shopLoyalty?.shopSharePct === 0
                      ? tx("Đang miễn phí (0%)", "Waived (0%)")
                      : tx("Khấu trừ từ tiền hàng Shop", "Deducted from shop payout")}
                  </div>
                </div>
              </div>

              {shopLoyaltyReport.totalPointsDiscountVnd > 0 && (
                <div
                  style={{
                    padding: "8px 12px",
                    borderRadius: 4,
                    background: "#f6f6f7",
                    border: "1px solid #e4e4e7",
                    fontSize: 12.5,
                    color: "#3f3f46",
                    fontVariantNumeric: "tabular-nums",
                  }}
                >
                  {tx(
                    `Cơ chế đối soát: Tổng giảm từ điểm (${formatVND(shopLoyaltyReport.totalPointsDiscountVnd)}) = Sàn tài trợ lại (${formatVND(shopLoyaltyReport.totalPlatformShareVnd)}) + Shop đồng tài trợ (${formatVND(shopLoyaltyReport.totalShopShareVnd)})`,
                    `Settlement formula: Total point discount (${formatVND(shopLoyaltyReport.totalPointsDiscountVnd)}) = Platform subsidy (${formatVND(shopLoyaltyReport.totalPlatformShareVnd)}) + Shop share (${formatVND(shopLoyaltyReport.totalShopShareVnd)})`,
                  )}
                </div>
              )}

              <div style={{ paddingTop: 4 }}>
                <div
                  style={{
                    fontSize: 13.5,
                    fontWeight: 600,
                    color: "#18181b",
                    marginBottom: 8,
                  }}
                >
                  {tx(
                    `Chi tiết đơn hàng có dùng điểm (${shopLoyaltyReport.orders.length})`,
                    `Point-redeemed orders breakdown (${shopLoyaltyReport.orders.length})`,
                  )}
                </div>

                {shopLoyaltyReport.orders.length === 0 ? (
                  <div
                    style={{
                      padding: "14px 16px",
                      borderRadius: 4,
                      border: "1px dashed #d4d4d8",
                      background: "#fafafa",
                      fontSize: 13,
                      color: "#71717a",
                    }}
                  >
                    {tx(
                      "Chưa có đơn hàng nào áp dụng điểm tích lũy. Số liệu đối soát và chi tiết từng đơn sẽ tự động cập nhật khi khách dùng điểm mua hàng tại gian hàng.",
                      "No orders have used loyalty points yet. Settlement totals and per-order breakdown will update automatically when buyers redeem points at your shop.",
                    )}
                  </div>
                ) : (
                  <div className="sc-table-wrap">
                    <table className="sc-table">
                      <thead>
                        <tr>
                          <th>{tx("Mã đơn", "Order ID")}</th>
                          <th>{tx("Thời gian", "Time")}</th>
                          <th>{tx("Trạng thái", "Status")}</th>
                          <th>{tx("Giá trị đơn (trước điểm)", "Order value (pre-points)")}</th>
                          <th>{tx("Giảm bằng điểm", "Point discount")}</th>
                          <th>{tx("Sàn bù cho Shop", "Platform subsidy")}</th>
                          <th>{tx("Shop chịu", "Shop share")}</th>
                        </tr>
                      </thead>
                      <tbody>
                        {shopLoyaltyReport.orders.map((o) => (
                          <tr key={o.shopOrderId}>
                            <td style={{ fontWeight: 700 }}>
                              {formatShortOrderId(o.shopOrderId)}
                            </td>
                            <td style={{ color: "#71717a", fontSize: 13 }}>
                              {formatDateTimeLocale(o.createdAt, locale)}
                            </td>
                            <td>
                              <span className="sc-pill-badge is-gray">
                                {formatLoyaltyOrderStatus(o.status, tx)}
                              </span>
                            </td>
                            <td style={{ fontVariantNumeric: "tabular-nums" }}>
                              {formatVND(o.shopTotalVnd + o.pointsDiscountVnd)}
                            </td>
                            <td style={{ fontVariantNumeric: "tabular-nums" }}>
                              -{formatVND(o.pointsDiscountVnd)}
                            </td>
                            <td
                              style={{
                                fontWeight: 600,
                                fontVariantNumeric: "tabular-nums",
                                color:
                                  o.pointsPlatformShareVnd > 0
                                    ? "#065f46"
                                    : "#18181b",
                              }}
                            >
                              {o.pointsPlatformShareVnd > 0
                                ? `+${formatVND(o.pointsPlatformShareVnd)}`
                                : formatVND(0)}
                            </td>
                            <td
                              style={{
                                fontWeight: o.pointsShopShareVnd > 0 ? 600 : 400,
                                fontVariantNumeric: "tabular-nums",
                                color:
                                  o.pointsShopShareVnd > 0 ? "#e5482d" : "#71717a",
                              }}
                            >
                              {o.pointsShopShareVnd > 0
                                ? `-${formatVND(o.pointsShopShareVnd)}`
                                : formatVND(0)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      )}
    </main>
  );
}
