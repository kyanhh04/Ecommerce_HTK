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
import Link from "next/link";
import type { FavoriteProductItem } from "@/features/user/favorites-client";
import { formatVnd } from "@/lib/format";

interface AccountFavoritesTabProps {
  favorites: FavoriteProductItem[];
  isLoading: boolean;
  error: string | null;
  onRetry: () => void;
  onRemove: (productId: string) => void;
  tx: (vi: string, en: string) => string;
}

export function AccountFavoritesTab({
  favorites,
  isLoading,
  error,
  onRetry,
  onRemove,
  tx,
}: AccountFavoritesTabProps) {
  return (
    <div className="favorites-view-wrap">
      <div className="account-page-header-bar">
        <h1 className="account-main-title">{tx("Yêu thích", "Favorites")}</h1>
      </div>

      {isLoading ? (
        <div className="account-empty-box">
          {tx("Đang tải sản phẩm yêu thích...", "Loading favorite products...")}
        </div>
      ) : error ? (
        <div className="account-empty-box">
          <p style={{ margin: "0 0 12px" }}>{error}</p>
          <button className="order-btn-outline" onClick={onRetry} type="button">
            {tx("Thử lại", "Retry")}
          </button>
        </div>
      ) : favorites.length === 0 ? (
        <div className="account-empty-box">
          <p style={{ margin: "0 0 12px" }}>
            {tx("Chưa có sản phẩm yêu thích.", "No favorite products yet.")}
          </p>
          <Link className="order-btn-outline" href="/">
            {tx("Khám phá sản phẩm", "Explore products")}
          </Link>
        </div>
      ) : (
        <div className="favorites-grid">
          {favorites.map((item) => (
            <div className="favorite-card" key={item.id}>
              <div className="favorite-img-wrap">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  alt={item.productName}
                  className="favorite-img"
                  src={item.imageUrl || "/images/cart-coffee-arabica.jpg"}
                />
              </div>
              <div className="favorite-card-body">
                <h3 className="favorite-prod-name">{item.productName}</h3>
                <div className="favorite-price-line">
                  <span className="favorite-price-current">
                    {formatVnd(item.priceVnd)}
                  </span>
                  {item.originalPriceVnd != null &&
                    item.originalPriceVnd > item.priceVnd && (
                      <span className="favorite-price-original">
                        {formatVnd(item.originalPriceVnd)}
                      </span>
                    )}
                </div>
                <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
                  <Link
                    className="favorite-btn-add"
                    href={`/p/${encodeURIComponent(item.slug || item.productId)}`}
                    style={{
                      flex: 1,
                      textAlign: "center",
                      textDecoration: "none",
                    }}
                  >
                    {tx("Xem", "View")}
                  </Link>
                  <button
                    className="order-btn-outline"
                    onClick={() => onRemove(item.productId)}
                    type="button"
                  >
                    {tx("Bỏ thích", "Remove")}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
