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

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getShopInfo } from "@/features/catalog/types";
import { useIsAdminSession } from "@/features/user/use-role-policy";
import { useI18n } from "@/lib/i18n/client";
import { toast as globalToast } from "@/lib/toast";
import { trackProductBehaviorEvent } from "@/features/catalog/recommendation-client";
import { addToCart } from "./cart-client";
import { CartAddedToast, useCartToast } from "./cart-toast";

interface SkuOption {
  skuId: string;
  variantName: string;
  unitPriceVnd: number;
}

interface ProductAddToCartProps {
  productId: string;
  productName: string;
  shopId: string;
  shopName: string;
  imageUrl?: string;
  defaultPriceVnd?: number;
  skus: SkuOption[];
}

export function ProductAddToCart({
  productId,
  productName,
  shopId,
  shopName,
  imageUrl,
  defaultPriceVnd,
  skus,
}: ProductAddToCartProps) {
  const router = useRouter();
  const { tx } = useI18n();
  const isAdmin = useIsAdminSession();
  const [selectedSkuId, setSelectedSkuId] = useState<string>(
    skus[0]?.skuId || productId,
  );
  const [quantity, setQuantity] = useState<number>(1);
  const { cartToast, showCartToast } = useCartToast();

  const selectedSku = skus.find((s) => s.skuId === selectedSkuId) || skus[0];
  const fallbackShop = getShopInfo(shopId);

  const handleAdd = async (goToCart = false) => {
    const variantName = selectedSku?.variantName || "Mặc định";
    const meta = {
      productId,
      productName,
      variantName,
      unitPriceVnd: selectedSku?.unitPriceVnd || defaultPriceVnd || 0,
      imageUrl,
      shopId,
      shopName: shopName || fallbackShop.name,
      shopSlug: fallbackShop.slug,
      shopLogoUrl: fallbackShop.logoUrl ?? null,
    };

    try {
      trackProductBehaviorEvent({
        type: "cart.add-clicked.v1",
        productId,
        skuId: selectedSkuId,
      });
      await addToCart(selectedSkuId, quantity, meta);

      if (goToCart) {
        router.push("/cart");
      } else {
        showCartToast({ skuId: selectedSkuId, productName, variantName, quantity });
      }
    } catch (err) {
      globalToast.show(
        err instanceof Error
          ? err.message
          : tx(
              "Không thể thêm sản phẩm vào giỏ hàng.",
              "Could not add product to cart.",
            ),
      );
    }
  };

  if (isAdmin) {
    return (
      <div
        role="status"
        style={{
          marginTop: 20,
          padding: 16,
          border: "1px solid #e4e4e7",
          borderRadius: 4,
          background: "#f6f6f7",
          color: "#18181b",
          fontSize: 14,
          lineHeight: 1.5,
        }}
      >
        <p style={{ margin: "0 0 8px" }}>
          {tx(
            "Tài khoản quản trị chỉ xem sản phẩm, không thể thêm vào giỏ hoặc đặt mua.",
            "Administrator accounts are read-only and cannot add items to cart.",
          )}
        </p>
        <Link
          href="/admin"
          style={{
            color: "var(--brand, #E5482D)",
            fontWeight: 600,
            textDecoration: "underline",
          }}
        >
          {tx("Về trang quản trị", "Back to Admin Portal")}
        </Link>
      </div>
    );
  }

  return (
    <div className="product-cart-actions-wrap" style={{ marginTop: "20px" }}>
      {/* Shared Shopee-style center Add-to-cart Toast */}
      <CartAddedToast toast={cartToast} />

      {skus.length > 1 && (
        <div style={{ marginBottom: "16px" }}>
          <label style={{ display: "block", fontSize: "13px", fontWeight: 600, color: "#475569", marginBottom: "8px" }}>
            {tx("Chọn phân loại:", "Select variant:")}
          </label>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            {skus.map((sku) => (
              <button
                key={sku.skuId}
                type="button"
                onClick={() => setSelectedSkuId(sku.skuId)}
                style={{
                  padding: "6px 14px",
                  borderRadius: "6px",
                  border: selectedSkuId === sku.skuId ? "2px solid #0f746c" : "1px solid #cbd5e1",
                  background: selectedSkuId === sku.skuId ? "#eaf7f2" : "#ffffff",
                  color: selectedSkuId === sku.skuId ? "#0f746c" : "#1e293b",
                  fontWeight: selectedSkuId === sku.skuId ? 700 : 500,
                  fontSize: "13px",
                  cursor: "pointer",
                }}
              >
                {sku.variantName}
              </button>
            ))}
          </div>
        </div>
      )}

      <div style={{ display: "flex", alignItems: "center", gap: "16px", marginBottom: "20px", flexWrap: "wrap" }}>
        <span style={{ fontSize: "13px", fontWeight: 600, color: "#475569" }}>
          {tx("Số lượng:", "Quantity:")}
        </span>
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            border: "1px solid #cbd5e1",
            borderRadius: "6px",
            background: "#ffffff",
          }}
        >
          <button
            type="button"
            disabled={quantity <= 1}
            onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            style={{
              width: "32px",
              height: "32px",
              background: "#f8fafc",
              border: "none",
              fontSize: "16px",
              fontWeight: 700,
              cursor: quantity <= 1 ? "not-allowed" : "pointer",
              opacity: quantity <= 1 ? 0.4 : 1,
            }}
          >
            −
          </button>
          <input
            type="number"
            min="1"
            value={quantity}
            onChange={(e) => {
              const val = parseInt(e.target.value, 10);
              if (!isNaN(val) && val > 0) setQuantity(val);
            }}
            style={{
              width: "44px",
              height: "32px",
              border: "none",
              borderLeft: "1px solid #e2e8f0",
              borderRight: "1px solid #e2e8f0",
              textAlign: "center",
              fontWeight: 600,
              fontSize: "13px",
            }}
          />
          <button
            type="button"
            onClick={() => setQuantity((q) => q + 1)}
            style={{
              width: "32px",
              height: "32px",
              background: "#f8fafc",
              border: "none",
              fontSize: "16px",
              fontWeight: 700,
              cursor: "pointer",
            }}
          >
            +
          </button>
        </div>
      </div>

      <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
        <button
          type="button"
          onClick={() => handleAdd(false)}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "8px",
            padding: "12px 24px",
            borderRadius: "8px",
            border: "1.5px solid #0f746c",
            background: "#eaf7f2",
            color: "#0f746c",
            fontWeight: 700,
            fontSize: "14px",
            cursor: "pointer",
            transition: "all 0.15s",
          }}
        >
          <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" viewBox="0 0 24 24">
            <circle cx="9" cy="21" r="1" />
            <circle cx="20" cy="21" r="1" />
            <path d="M1 1h4l2.68 13.39a2 2 0 002 1.61h9.72a2 2 0 002-1.61L23 6H6" />
          </svg>
          {tx("Thêm Vào Giỏ Hàng", "Add to Cart")}
        </button>

        <button
          type="button"
          onClick={() => handleAdd(true)}
          style={{
            padding: "12px 28px",
            borderRadius: "8px",
            border: "none",
            background: "#0f746c",
            color: "#ffffff",
            fontWeight: 700,
            fontSize: "14px",
            cursor: "pointer",
            boxShadow: "0 2px 8px rgba(15, 116, 108, 0.25)",
            transition: "all 0.15s",
          }}
        >
          {tx("Mua Ngay", "Buy Now")}
        </button>
      </div>
    </div>
  );
}

