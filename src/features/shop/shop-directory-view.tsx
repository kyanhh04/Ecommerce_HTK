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
import { useI18n } from "@/lib/i18n/client";
import { fetchPublicShops, type PublicShopRecord } from "./shop-storefront-client";
import "@/styles/shop-storefront.css";

export function ShopDirectoryView() {
  const { locale, tx } = useI18n();
  const [shops, setShops] = useState<PublicShopRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [failedLogoIds, setFailedLogoIds] = useState<Record<string, boolean>>({});

  useEffect(() => {
    let active = true;
    fetchPublicShops()
      .then((list) => {
        if (active) setShops(list);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="sf-page-root">
      <div className="sf-container">
        <nav aria-label="Breadcrumb" className="sf-breadcrumb">
          <Link href="/">{tx("Trang chủ", "Home")}</Link>
          <span>/</span>
          <span className="sf-breadcrumb-current">
            {tx("Gian hàng chính hãng", "Official Shops")}
          </span>
        </nav>

        <div>
          <h1 style={{ margin: "0 0 6px", fontSize: 22, fontWeight: 800 }}>
            {tx("Gian hàng chính hãng trên hệ thống", "Official Stores on Marketplace")}
          </h1>
          <p style={{ margin: 0, fontSize: 13.5, color: "#64748b" }}>
            {tx(
              "Khám phá các gian hàng uy tín đã xác thực, hỗ trợ đồng kiểm COD toàn quốc.",
              "Discover verified trusted stores supporting nationwide COD with open-box inspection.",
            )}
          </p>
        </div>

        {isLoading ? (
          <div className="sf-empty-state">
            {tx("Đang tải danh sách gian hàng...", "Loading shops...")}
          </div>
        ) : shops.length === 0 ? (
          <div className="sf-empty-state">
            {tx("Chưa có gian hàng nào hoạt động.", "No active shops yet.")}
          </div>
        ) : (
          <div className="sf-dir-grid">
            {shops.map((shop) => (
              <div className="sf-dir-card" key={shop.id}>
                <div className="sf-dir-left">
                  {shop.logoUrl && !failedLogoIds[shop.id] ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      alt={shop.name}
                      className="sf-dir-avatar"
                      onError={() =>
                        setFailedLogoIds((prev) => ({ ...prev, [shop.id]: true }))
                      }
                      src={shop.logoUrl}
                    />
                  ) : (
                    <div
                      className="sf-shop-avatar-box"
                      style={{ width: 60, height: 60, fontSize: 20, borderWidth: 1 }}
                    >
                      {shop.name.trim().charAt(0).toUpperCase()}
                    </div>
                  )}
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 15.5, fontWeight: 700, color: "#0f172a" }}>
                      {shop.name}
                    </div>
                    <div style={{ fontSize: 12.5, color: "#64748b", marginTop: 4 }}>
                      {shop.ratingAvg.toFixed(1)} ★ •{" "}
                      {shop.followerCount.toLocaleString(locale === "en" ? "en-US" : "vi-VN")}{" "}
                      {tx("người theo dõi", "followers")}
                    </div>
                    {shop.description && (
                      <div
                        style={{
                          fontSize: 12.5,
                          color: "#475569",
                          marginTop: 6,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                          maxWidth: 340,
                        }}
                      >
                        {shop.description}
                      </div>
                    )}
                  </div>
                </div>

                <Link
                  className="sf-follow-btn"
                  href={`/shops/${shop.slug}`}
                  style={{ textDecoration: "none" }}
                >
                  {tx("Xem gian hàng", "Visit Shop")}
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

