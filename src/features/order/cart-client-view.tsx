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

import React, { useState, useEffect, useMemo, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { formatVnd } from "@/lib/format";
import { toast as globalToast } from "@/lib/toast";
import { useI18n } from "@/lib/i18n/client";
import { buildShopChatHref } from "@/features/messaging/messaging-client";
import {
  subscribeToCart,
  hasCartAuthSession,
  getCartSnapshot,
  getCartServerSnapshot,
  getStoredCart,
  prepareCheckoutSelection,
  restoreDeferredCartItems,
  syncCartFromBackend,
  updateCartItemQuantity,
  removeCartItem,
  resolveCartDetails,
} from "./cart-client";
import type { RichCartItem } from "./types";

interface ShopGroup {
  shopId: string;
  shopName: string;
  shopSlug?: string;
  shopLogoUrl?: string | null;
  shopBadge?: string;
  shopLocation?: string;
  shippingCarrier?: string;
  shippingEstimate?: string;
  shippingFeeVnd?: number;
  inspectionNote?: string;
  items: RichCartItem[];
}

export function CartClientView() {
  const { tx } = useI18n();
  const router = useRouter();
  const rawCart = useSyncExternalStore(
    subscribeToCart,
    getCartSnapshot,
    getCartServerSnapshot,
  );

  const [richItems, setRichItems] = useState<RichCartItem[]>([]);
  const [selectedSkuIds, setSelectedSkuIds] = useState<Set<string>>(new Set());
  const [failedShopLogos, setFailedShopLogos] = useState<Record<string, boolean>>({});
  const [isLoading, setIsLoading] = useState(true);

  const showToast = (msg: string) => {
    globalToast.show(msg);
  };

  // Restore any unselected items from an abandoned checkout before syncing cart
  useEffect(() => {
    void restoreDeferredCartItems().then(() => syncCartFromBackend());
  }, []);

  // Resolve rich details whenever cart items in localStorage change
  useEffect(() => {
    let isMounted = true;

    async function loadCart() {
      await Promise.resolve();
      if (!isMounted) return;

      const baseItems = getStoredCart();
      if (baseItems.length === 0) {
        setRichItems([]);
        setSelectedSkuIds(new Set());
        setIsLoading(false);
        return;
      }

      const resolved = await resolveCartDetails(baseItems);
      if (!isMounted) return;
      setRichItems(resolved);

      // Default select all items initially
      setSelectedSkuIds((prev) => {
        if (prev.size === 0) {
          return new Set(resolved.map((i) => i.skuId));
        }
        const next = new Set<string>();
        const currentIds = new Set(resolved.map((i) => i.skuId));
        for (const id of prev) {
          if (currentIds.has(id)) next.add(id);
        }
        return next;
      });
      setIsLoading(false);
    }

    void loadCart();

    return () => {
      isMounted = false;
    };
  }, [rawCart]);

  // Group items by shop
  const shopGroups = useMemo<ShopGroup[]>(() => {
    const groups = new Map<string, ShopGroup>();
    for (const item of richItems) {
      const sId = item.shopId || "partner-shop";
      if (!groups.has(sId)) {
        groups.set(sId, {
          shopId: sId,
          shopName: item.shopName || tx("Gian hàng đối tác", "Partner shop"),
          shopSlug: item.shopSlug || sId,
          shopLogoUrl: item.shopLogoUrl ?? null,
          shopBadge: item.shopBadge || tx("Chính hãng", "Official"),
          shopLocation: item.shopLocation || tx("Toàn Quốc", "Nationwide"),
          shippingCarrier: item.shippingCarrier || "VNPost",
          shippingEstimate:
            item.shippingEstimate ||
            tx("Dự kiến 2-3 ngày làm việc", "Estimated 2-3 business days"),
          shippingFeeVnd: item.shippingFeeVnd ?? 18000,
          inspectionNote:
            item.inspectionNote ||
            tx(
              "Đồng kiểm mở hộp trước khi thanh toán COD",
              "Open-box inspection before COD payment",
            ),
          items: [],
        });
      }
      groups.get(sId)!.items.push(item);
    }
    return Array.from(groups.values());
  }, [richItems, tx]);

  // Total quantity and total amount for SELECTED items
  const selectedItems = useMemo(() => {
    return richItems.filter((item) => selectedSkuIds.has(item.skuId));
  }, [richItems, selectedSkuIds]);

  const selectedCount = useMemo(() => {
    return selectedItems.length;
  }, [selectedItems]);

  const subtotalVnd = useMemo(() => {
    return selectedItems.reduce(
      (sum, item) => sum + (item.unitPriceVnd || 0) * item.quantity,
      0,
    );
  }, [selectedItems]);

  const isAllSelected = useMemo(() => {
    return richItems.length > 0 && selectedSkuIds.size === richItems.length;
  }, [richItems, selectedSkuIds]);

  // Toggle single item selection
  const handleToggleItem = (skuId: string) => {
    setSelectedSkuIds((prev) => {
      const next = new Set(prev);
      if (next.has(skuId)) {
        next.delete(skuId);
      } else {
        next.add(skuId);
      }
      return next;
    });
  };

  // Toggle all items in a shop
  const handleToggleShop = (shop: ShopGroup) => {
    const shopSkuIds = shop.items.map((i) => i.skuId);
    const allShopSelected = shopSkuIds.every((id) => selectedSkuIds.has(id));

    setSelectedSkuIds((prev) => {
      const next = new Set(prev);
      if (allShopSelected) {
        for (const id of shopSkuIds) next.delete(id);
      } else {
        for (const id of shopSkuIds) next.add(id);
      }
      return next;
    });
  };

  // Toggle select all
  const handleToggleSelectAll = () => {
    if (isAllSelected) {
      setSelectedSkuIds(new Set());
    } else {
      setSelectedSkuIds(new Set(richItems.map((i) => i.skuId)));
    }
  };

  // Quantity updates
  const handleQuantityChange = async (skuId: string, newQty: number) => {
    if (newQty <= 0) {
      await handleRemoveItem(skuId);
      return;
    }
    await updateCartItemQuantity(skuId, newQty);
  };

  const handleRemoveItem = async (skuId: string) => {
    const item = richItems.find((i) => i.skuId === skuId);
    await removeCartItem(skuId);
    setSelectedSkuIds((prev) => {
      const next = new Set(prev);
      next.delete(skuId);
      return next;
    });
    showToast(
      tx(
        `Đã xóa "${item?.productName || "sản phẩm"}" khỏi giỏ hàng`,
        `Removed "${item?.productName || "item"}" from cart`,
      ),
    );
  };

  const handleRemoveSelected = async () => {
    if (selectedSkuIds.size === 0) return;
    for (const skuId of selectedSkuIds) {
      await removeCartItem(skuId);
    }
    setSelectedSkuIds(new Set());
    showToast(
      tx(
        "Đã xóa các sản phẩm được chọn khỏi giỏ hàng",
        "Removed selected items from cart",
      ),
    );
  };

  const handleChatWithShop = (group: ShopGroup) => {
    const firstItem = group.items[0];
    const chatHref = buildShopChatHref({
      shopId: group.shopId,
      shopName: group.shopName,
      shopSlug: group.shopSlug,
      productId: firstItem?.productId,
      productName: firstItem?.productName,
      productPriceVnd: firstItem?.unitPriceVnd,
      productImageUrl: firstItem?.imageUrl,
    });
    if (!hasCartAuthSession()) {
      showToast(
        tx(
          "Vui lòng đăng nhập để trò chuyện với cửa hàng",
          "Please sign in to chat with the shop",
        ),
      );
      router.push(`/login?redirect=${encodeURIComponent(chatHref)}`);
      return;
    }
    router.push(chatHref);
  };

  const handleProceedToCheckout = async () => {
    if (selectedItems.length === 0) {
      showToast(
        tx(
          "Vui lòng chọn ít nhất 1 sản phẩm để thanh toán",
          "Please select at least 1 item to checkout",
        ),
      );
      return;
    }
    if (!hasCartAuthSession()) {
      showToast(
        tx(
          "Vui lòng đăng nhập để tiếp tục đặt hàng",
          "Please sign in to continue ordering",
        ),
      );
      router.push("/login?redirect=/checkout");
      return;
    }
    await prepareCheckoutSelection(
      selectedItems.map((item) => ({
        skuId: item.skuId,
        quantity: item.quantity,
      })),
      getStoredCart(),
    );
    router.push("/checkout");
  };

  if (isLoading) {
    return (
      <div className="craft-cart-container">
        <div className="craft-cart-loading">
          <div className="craft-cart-spinner" />
          <p>{tx("Đang tải thông tin giỏ hàng...", "Loading cart...")}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="craft-cart-container">
      {/* Breadcrumb Header */}
      <div className="craft-cart-breadcrumb">
        <Link href="/">{tx("Trang chủ", "Home")}</Link>
        <span className="crumb-sep">›</span>
        <span className="crumb-current">
          {tx(
            `Giỏ hàng (${richItems.length} sản phẩm)`,
            `Cart (${richItems.length} items)`,
          )}
        </span>
      </div>

      {richItems.length === 0 ? (
        /* Empty State */
        <div className="craft-cart-empty-card">
          <h2 className="empty-title">
            {tx("Giỏ hàng của bạn đang trống", "Your cart is empty")}
          </h2>
          <p className="empty-desc">
            {tx(
              "Hãy khám phá các sản phẩm chất lượng từ hàng nghìn xưởng thủ công và nhà vườn uy tín, cam kết hỗ trợ đồng kiểm COD.",
              "Explore quality products from thousands of trusted craft workshops and growers, with COD inspection guaranteed.",
            )}
          </p>
          <Link className="empty-action-btn" href="/products">
            {tx("Khám phá sản phẩm ngay", "Explore products now")}
          </Link>
        </div>
      ) : (
        /* Cart Container */
        <div className="craft-cart-main-wrapper">
          {/* Header select all row */}
          <div className="craft-cart-head-card">
            <label className="craft-checkbox-custom">
              <input
                checked={isAllSelected}
                onChange={handleToggleSelectAll}
                type="checkbox"
              />
              <span className="checkbox-text font-bold">
                {tx(
                  `Chọn tất cả (${richItems.length} sản phẩm)`,
                  `Select all (${richItems.length} items)`,
                )}
              </span>
            </label>
            <div className="head-labels">
              <span className="col-label price-col">{tx("Đơn giá", "Unit price")}</span>
              <span className="col-label qty-col">{tx("Số lượng", "Quantity")}</span>
              <span className="col-label total-col">{tx("Số tiền", "Subtotal")}</span>
              <button
                aria-label={tx("Xóa tất cả các mục đã chọn", "Remove all selected items")}
                className="head-trash-btn"
                disabled={selectedSkuIds.size === 0}
                onClick={handleRemoveSelected}
                title={tx("Xóa các mục đã chọn", "Remove selected items")}
                type="button"
              >
                <svg
                  fill="none"
                  height="17"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                  viewBox="0 0 24 24"
                  width="17"
                >
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                  <line x1="10" x2="10" y1="11" y2="17" />
                  <line x1="14" x2="14" y1="11" y2="17" />
                </svg>
              </button>
            </div>
          </div>

          {/* Shop Cards */}
          <div className="craft-cart-shop-list">
            {shopGroups.map((group) => {
              const shopSkuIds = group.items.map((i) => i.skuId);
              const isShopAllSelected = shopSkuIds.every((id) =>
                selectedSkuIds.has(id),
              );

              return (
                <div className="craft-shop-group-card" key={group.shopId}>
                  {/* Shop Header */}
                  <div className="shop-header-row">
                    <div className="shop-info-left">
                      <label className="craft-checkbox-custom">
                        <input
                          checked={isShopAllSelected}
                          onChange={() => handleToggleShop(group)}
                          type="checkbox"
                        />
                      </label>
                      <Link
                        className="shop-store-link"
                        href={`/shops/${encodeURIComponent(group.shopSlug || group.shopId)}`}
                        title={tx(`Vào gian hàng ${group.shopName}`, `Visit ${group.shopName}`)}
                      >
                        <span className="shop-avatar-wrap">
                          {group.shopLogoUrl && !failedShopLogos[group.shopId] ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              alt={group.shopName}
                              className="shop-avatar-img"
                              onError={() =>
                                setFailedShopLogos((prev) => ({
                                  ...prev,
                                  [group.shopId]: true,
                                }))
                              }
                              src={group.shopLogoUrl}
                            />
                          ) : (
                            <span aria-hidden="true" className="shop-avatar-fallback">
                              {group.shopName.trim().charAt(0).toUpperCase() || "S"}
                            </span>
                          )}
                        </span>
                        <span className="shop-title-text">{group.shopName}</span>
                        <svg
                          aria-hidden="true"
                          className="shop-link-chevron"
                          fill="none"
                          height="14"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                          viewBox="0 0 24 24"
                          width="14"
                        >
                          <polyline points="9 18 15 12 9 6" />
                        </svg>
                      </Link>
                      <span
                        className={`shop-badge-pill ${group.shopId === "shop-gommoc-saigon"
                          ? "badge-amber"
                          : "badge-green"
                          }`}
                      >
                        {group.shopBadge === "Chính hãng"
                          ? tx("Chính hãng", "Official")
                          : group.shopBadge}
                      </span>
                      <span className="shop-location-text">
                        {group.shopLocation === "Toàn Quốc"
                          ? tx("Toàn Quốc", "Nationwide")
                          : group.shopLocation}
                      </span>
                    </div>

                    <button
                      className="shop-chat-btn"
                      onClick={() => handleChatWithShop(group)}
                      type="button"
                    >
                      {group.shopId === "shop-gommoc-saigon"
                        ? tx("Chat với xưởng", "Chat with workshop")
                        : tx("Chat với shop", "Chat with shop")}
                    </button>
                  </div>

                  {/* Shop Items */}
                  <div className="shop-items-container">
                    {group.items.map((item) => {
                      const isSelected = selectedSkuIds.has(item.skuId);
                      const lineTotal =
                        (item.unitPriceVnd || 0) * item.quantity;

                      return (
                        <div
                          className={`cart-item-row ${isSelected ? "is-selected" : ""
                            }`}
                          key={item.skuId}
                        >
                          {/* Checkbox */}
                          <label className="craft-checkbox-custom item-check">
                            <input
                              checked={isSelected}
                              onChange={() => handleToggleItem(item.skuId)}
                              type="checkbox"
                            />
                          </label>

                          {/* Product Image */}
                          <Link
                            className="item-thumbnail-wrap"
                            href={`/products/${item.productId || ""}`}
                          >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                              alt={item.productName || "Product"}
                              className="item-thumbnail-img"
                              src={
                                item.imageUrl ||
                                "/images/banner-craft-ceramics.jpg"
                              }
                            />
                          </Link>

                          {/* Product Info */}
                          <div className="item-details-wrap">
                            <Link
                              className="item-name-link"
                              href={`/products/${item.productId || ""}`}
                            >
                              {item.productName}
                            </Link>
                            {item.variantName && (
                              <div className="item-variant-pill">
                                <span>
                                  {tx("Phân loại:", "Variant:")} {item.variantName}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Unit Price */}
                          <div className="item-unit-price-wrap">
                            <span className="price-number">
                              {formatVnd(item.unitPriceVnd || 0)}
                            </span>
                          </div>

                          {/* Quantity Stepper */}
                          <div className="item-stepper-wrap">
                            <div className="cart-stepper-box">
                              <button
                                aria-label={tx("Giảm số lượng", "Decrease quantity")}
                                className="stepper-action-btn"
                                disabled={item.quantity <= 1}
                                onClick={() =>
                                  handleQuantityChange(
                                    item.skuId,
                                    item.quantity - 1,
                                  )
                                }
                                type="button"
                              >
                                −
                              </button>
                              <input
                                aria-label={tx("Số lượng", "Quantity")}
                                className="stepper-num-input"
                                min="1"
                                onChange={(e) => {
                                  const val = parseInt(e.target.value, 10);
                                  if (!isNaN(val) && val > 0) {
                                    handleQuantityChange(item.skuId, val);
                                  }
                                }}
                                type="number"
                                value={item.quantity}
                              />
                              <button
                                aria-label={tx("Tăng số lượng", "Increase quantity")}
                                className="stepper-action-btn"
                                onClick={() =>
                                  handleQuantityChange(
                                    item.skuId,
                                    item.quantity + 1,
                                  )
                                }
                                type="button"
                              >
                                +
                              </button>
                            </div>
                          </div>

                          {/* Line Total */}
                          <div className="item-line-total-wrap">
                            <span className="line-total-number">
                              {formatVnd(lineTotal)}
                            </span>
                          </div>

                          {/* Delete Button */}
                          <button
                            aria-label={tx("Xóa sản phẩm", "Remove item")}
                            className="item-delete-icon-btn"
                            onClick={() => handleRemoveItem(item.skuId)}
                            title={tx("Xóa sản phẩm", "Remove item")}
                            type="button"
                          >
                            <svg
                              fill="none"
                              height="16"
                              stroke="currentColor"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                              strokeWidth="1.8"
                              viewBox="0 0 24 24"
                              width="16"
                            >
                              <polyline points="3 6 5 6 21 6" />
                              <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
                            </svg>
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Sticky Bottom Action Bar with "Thanh toán" */}
          <div className="craft-cart-bottom-bar">
            <div className="bottom-bar-left">
              <label className="craft-checkbox-custom">
                <input
                  checked={isAllSelected}
                  onChange={handleToggleSelectAll}
                  type="checkbox"
                />
                <span className="checkbox-text font-bold">
                  {tx(
                    `Chọn tất cả (${richItems.length} sản phẩm)`,
                    `Select all (${richItems.length} items)`,
                  )}
                </span>
              </label>
              <button
                aria-label={tx("Xóa các mục đã chọn", "Remove selected items")}
                className="bottom-remove-selected-btn"
                disabled={selectedSkuIds.size === 0}
                onClick={handleRemoveSelected}
                type="button"
              >
                {tx("Xóa", "Remove")}
              </button>
            </div>

            <div className="bottom-bar-right">
              <div className="bottom-total-info">
                <span className="total-label">
                  {tx(
                    `Tổng thanh toán (${selectedCount} sản phẩm):`,
                    `Total payment (${selectedCount} items):`,
                  )}
                </span>
                <span className="total-value">
                  {formatVnd(subtotalVnd)}
                </span>
              </div>

              {selectedCount > 0 && (
                <button
                  className="btn-cart-checkout"
                  onClick={handleProceedToCheckout}
                  type="button"
                >
                  {tx("Thanh toán", "Checkout")}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
