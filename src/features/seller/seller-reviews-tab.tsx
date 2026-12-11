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
import type { ShopDetail } from "@/features/seller/seller-api";

interface SellerReviewsTabProps {
  shopName: string;
  shopRecord: ShopDetail | null;
  deliveredOrdersCount: number;
  tx: (vi: string, en: string) => string;
}

export function SellerReviewsTab({
  shopName,
  shopRecord,
  deliveredOrdersCount,
  tx,
}: SellerReviewsTabProps) {
  return (
    <main className="sc-page">
      <div className="sc-page-header">
        <div>
          <div className="sc-title-row">
            <h1 className="sc-h1">{tx("Đánh giá gian hàng", "Shop reviews")}</h1>
            <span style={{ fontSize: 13.5, color: "#71717a" }}>
              {shopRecord?.ratingCount ?? deliveredOrdersCount}{" "}
              {tx("lượt đánh giá", "reviews")}
            </span>
          </div>
        </div>
      </div>

      <div className="sc-kpi-grid-3">
        <div className="sc-kpi-box">
          <span className="sc-kpi-title">
            {tx("Điểm đánh giá trung bình", "Average shop rating")}
          </span>
          <div
            style={{
              fontSize: 28,
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {Number(shopRecord?.ratingAvg || 4.9).toFixed(1)}/5
          </div>
          <div className="sc-kpi-foot">
            <span>
              {tx(
                "Tổng hợp từ đơn hàng đã giao thành công",
                "Aggregated from delivered orders",
              )}
            </span>
          </div>
        </div>

        <div className="sc-kpi-box">
          <span className="sc-kpi-title">
            {tx("Đơn hàng hoàn tất", "Completed orders")}
          </span>
          <div
            style={{
              fontSize: 28,
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {deliveredOrdersCount} {tx("đơn", "orders")}
          </div>
          <div className="sc-kpi-foot">
            <span>
              {tx(
                "Đủ điều kiện ghi nhận đánh giá từ người mua",
                "Eligible for buyer review",
              )}
            </span>
          </div>
        </div>

        <div className="sc-kpi-box">
          <span className="sc-kpi-title">
            {tx("Người theo dõi gian hàng", "Shop followers")}
          </span>
          <div
            style={{
              fontSize: 28,
              fontWeight: 700,
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {shopRecord?.followerCount ?? 0}
          </div>
          <div className="sc-kpi-foot">
            <span>
              {tx(
                `Khách hàng quan tâm gian hàng ${shopName}`,
                `Customers following ${shopName}`,
              )}
            </span>
          </div>
        </div>
      </div>
    </main>
  );
}
