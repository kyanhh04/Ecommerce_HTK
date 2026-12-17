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

import { authFetch } from "@/lib/api/client";
import { getStoredLocale } from "@/lib/i18n/client";

function localeText(vi: string, en: string): string {
  return getStoredLocale() === "en" ? en : vi;
}

export interface ShopDetail {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  description?: string | null;
  logoUrl?: string | null;
  status: "PENDING" | "ACTIVE" | "SUSPENDED" | "PENDING_DELETION" | "DELETION_BLOCKED" | "DELETED";
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  ratingAvg?: number;
  ratingCount?: number;
  followerCount?: number;
  verifiedAt?: string | null;
  autoQrLabel?: boolean;
  prepTimeHours?: number;
  createdAt: string;
  updatedAt?: string;
}

export interface RegisterShopInput {
  name: string;
  slug?: string;
  description?: string;
  phone?: string;
  email?: string;
  address?: string;
}

export interface UpdateShopInput {
  name?: string;
  description?: string;
  phone?: string;
  email?: string;
  address?: string;
  logoUrl?: string;
  autoQrLabel?: boolean;
  prepTimeHours?: number;
}

export interface VariantOptionGroup {
  name: string;
  values: string[];
}

export interface SellerSku {
  skuId: string;
  productId: string;
  shopId: string;
  variantName: string;
  unitPriceVnd: number;
  originalPriceVnd?: number | null;
  promoEndAt?: string | null;
  imageUrl?: string | null;
  attributes?: Record<string, string> | null;
  status: string;
}

export interface SellerProduct {
  specifications?: import("@/features/catalog/types").ProductSpecItem[];
  detailSections?: import("@/features/catalog/types").ProductDetailSections;
  productId: string;
  shopId: string;
  categoryId: string;
  name: string;
  description?: string;
  imageUrls: string[];
  variantOptions?: VariantOptionGroup[];
  status: "ACTIVE" | "INACTIVE";
  skus: SellerSku[];
}

export interface CreateProductInput {
  warranty?: import("@/features/catalog/types").ProductWarranty | null;
  specifications?: import("@/features/catalog/types").ProductSpecItem[];
  richText?: import("@tiptap/core").JSONContent;
  name: string;
  categoryId: string;
  description?: string;
  imageUrls?: string[];
  variantOptions?: VariantOptionGroup[];
}

export interface CreateSkuInput {
  variantName: string;
  unitPriceVnd: number;
  imageUrl?: string;
  attributes?: Record<string, string>;
}

export interface UpdateProductInput {
  warranty?: import("@/features/catalog/types").ProductWarranty | null;
  specifications?: import("@/features/catalog/types").ProductSpecItem[];
  richText?: import("@tiptap/core").JSONContent;
  name?: string;
  categoryId?: string;
  description?: string;
  imageUrls?: string[];
  status?: "ACTIVE" | "INACTIVE";
}

export interface SellerStockBalance {
  skuId: string;
  shopId: string;
  onHand: number;
  reserved: number;
  available: number;
  updatedAt: string;
}

export interface CategoryItem {
  categoryId: string;
  name: string;
}

export interface SellerCategoryRequest {
  requestId: string;
  shopId: string;
  requesterUserId: string;
  proposedName: string;
  reason?: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  adminNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdCategoryId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OrderItemSnapshot {
  skuId: string;
  productId: string;
  productName: string;
  variantName: string;
  unitPriceVnd: number;
  quantity: number;
  lineTotalVnd: number;
}

export interface SellerOrder {
  shopOrderId: string;
  checkoutId: string;
  shopId: string;
  status: "PENDING" | "CONFIRMED" | "PACKING" | "SHIPPING" | "DELIVERED" | "CANCELLED" | "EXPIRED";
  paymentStatus: string;
  shopTotalVnd: number;
  itemTotalVnd?: number;
  shippingFeeVnd?: number;
  createdAt: string;
  items?: OrderItemSnapshot[];
  address?: {
    recipientName?: string;
    phone?: string;
    streetAddress?: string;
    ward?: string;
    district?: string;
    province?: string;
  } | null;
  paymentMethod?: string | null;
  shippingMode?: string | null;
  hasShippingQuote?: boolean;
}

/**
 * Lấy thông tin shop của tài khoản hiện tại
 * GET /v1/shops/me
 */
export async function getMyShop(): Promise<ShopDetail | null> {
  const res = await authFetch("/v1/shops/me", {
    method: "GET",
    cache: "no-store",
  });

  if (res.status === 404) {
    return null;
  }

  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    throw new Error(
      errorBody.message ||
        localeText(
          "Không thể tải thông tin gian hàng.",
          "Unable to load shop information.",
        ),
    );
  }

  return (await res.json()) as ShopDetail;
}

/**
 * Đăng ký gian hàng mới
 * POST /v1/shops
 */
export async function registerShop(payload: RegisterShopInput): Promise<ShopDetail> {
  const res = await authFetch("/v1/shops", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      body.message ||
        localeText("Đăng ký gian hàng thất bại.", "Failed to register shop."),
    );
  }

  return (body.shop || body) as ShopDetail;
}

/**
 * Cập nhật thông tin gian hàng
 * PUT /v1/shops/me
 */
export async function updateMyShop(payload: UpdateShopInput): Promise<ShopDetail> {
  const res = await authFetch("/v1/shops/me", {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      body.message ||
        localeText("Cập nhật gian hàng thất bại.", "Failed to update shop."),
    );
  }

  return (body.shop || body) as ShopDetail;
}

/**
 * Lấy danh sách sản phẩm của shop
 * GET /v1/shops/:shopId/products
 */
export async function getSellerProducts(
  shopId: string,
  page: number = 1,
  pageSize: number = 50,
): Promise<{ items: SellerProduct[]; total: number }> {
  const res = await authFetch(
    `/v1/shops/${encodeURIComponent(shopId)}/products?page=${page}&pageSize=${pageSize}`,
    {
      method: "GET",
      cache: "no-store",
    },
  );

  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    throw new Error(
      errorBody.message ||
        localeText(
          "Không thể tải danh sách sản phẩm.",
          "Unable to load product list.",
        ),
    );
  }

  return (await res.json()) as { items: SellerProduct[]; total: number };
}

/**
 * Tạo sản phẩm mới
 * POST /v1/shops/:shopId/products
 */
export async function createProduct(
  shopId: string,
  payload: CreateProductInput,
): Promise<SellerProduct> {
  const res = await authFetch(`/v1/shops/${encodeURIComponent(shopId)}/products`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      ...payload,
      imageUrls: payload.imageUrls || [],
    }),
  });

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      body.message ||
        localeText("Tạo sản phẩm thất bại.", "Failed to create product."),
    );
  }

  return body as SellerProduct;
}

/**
 * Tạo phân loại (SKU) cho sản phẩm
 * POST /v1/shops/:shopId/products/:productId/skus
 */
export async function createProductSku(
  shopId: string,
  productId: string,
  payload: CreateSkuInput,
): Promise<SellerSku> {
  const res = await authFetch(
    `/v1/shops/${encodeURIComponent(shopId)}/products/${encodeURIComponent(productId)}/skus`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    },
  );

  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      body.message ||
        localeText(
          "Thêm biến thể sản phẩm thất bại.",
          "Failed to add product variant.",
        ),
    );
  }

  return body as SellerSku;
}

/**
 * Lấy danh sách danh mục sản phẩm từ hệ thống
 * GET /v1/categories
 */
export async function getCategories(): Promise<CategoryItem[]> {
  const res = await fetch("/v1/categories", {
    method: "GET",
    cache: "no-store",
  });

  if (!res.ok) {
    return [];
  }

  const data = (await res.json()) as { items: CategoryItem[] };
  return data.items || [];
}

/**
 * Lấy danh sách đề xuất danh mục mới của shop
 * GET /v1/shops/:shopId/category-requests
 */
export async function getShopCategoryRequests(
  shopId: string,
): Promise<SellerCategoryRequest[]> {
  const res = await authFetch(
    `/v1/shops/${encodeURIComponent(shopId)}/category-requests`,
    { method: "GET", cache: "no-store" },
  );
  if (!res.ok) {
    return [];
  }
  const data = (await res.json()) as { items?: SellerCategoryRequest[] };
  return data.items || [];
}

/**
 * Gửi đề xuất tạo danh mục mới cho Admin duyệt
 * POST /v1/shops/:shopId/category-requests
 */
export async function createShopCategoryRequest(
  shopId: string,
  payload: { name: string; reason?: string },
): Promise<SellerCategoryRequest> {
  const res = await authFetch(
    `/v1/shops/${encodeURIComponent(shopId)}/category-requests`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      body.message ||
        localeText(
          "Không thể gửi đề xuất danh mục mới.",
          "Failed to submit category request.",
        ),
    );
  }
  return body as SellerCategoryRequest;
}

/**
 * Lấy danh sách đơn hàng của shop
 * GET /v1/shops/:shopId/orders
 */
export async function getSellerOrders(
  shopId: string,
  status?: string,
  page: number = 1,
  pageSize: number = 50,
): Promise<{ items: SellerOrder[]; total: number }> {
  let url = `/v1/shops/${encodeURIComponent(shopId)}/orders?page=${page}&pageSize=${pageSize}`;
  if (status && status !== "ALL") {
    url += `&status=${encodeURIComponent(status)}`;
  }

  const res = await authFetch(url, {
    method: "GET",
    cache: "no-store",
  });

  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    throw new Error(
      errorBody.message ||
        localeText(
          "Không thể tải danh sách đơn hàng.",
          "Unable to load order list.",
        ),
    );
  }

  return (await res.json()) as { items: SellerOrder[]; total: number };
}

/**
 * Cập nhật trạng thái đơn hàng (Xác nhận, Giao hàng, Đã giao)
 * PATCH /v1/shops/:shopId/orders/:orderId/status
 */
export async function updateOrderStatus(
  shopId: string,
  orderId: string,
  status: "CONFIRMED" | "PACKING" | "SHIPPING" | "DELIVERED",
): Promise<void> {
  const res = await authFetch(
    `/v1/shops/${encodeURIComponent(shopId)}/orders/${encodeURIComponent(orderId)}/status`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ status }),
    },
  );

  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    throw new Error(
      errorBody.message ||
        localeText(
          "Cập nhật trạng thái đơn hàng thất bại.",
          "Failed to update order status.",
        ),
    );
  }
}

/**
 * Hủy đơn hàng phía người bán
 * POST /v1/shops/:shopId/orders/:orderId/cancel
 */
export async function cancelSellerOrder(
  shopId: string,
  orderId: string,
  reason: string = localeText(
    "Hết hàng hoặc người bán yêu cầu hủy",
    "Out of stock or seller cancelled",
  ),
): Promise<void> {
  const idempotencyKey =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : "00000000-0000-4000-8000-000000000000";

  const res = await authFetch(
    `/v1/shops/${encodeURIComponent(shopId)}/orders/${encodeURIComponent(orderId)}/cancel`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify({ reason }),
    },
  );

  if (!res.ok) {
    const errorBody = await res.json().catch(() => ({}));
    throw new Error(
      errorBody.message ||
        localeText("Hủy đơn hàng thất bại.", "Failed to cancel order."),
    );
  }
}

/**
 * Cập nhật thông tin hoặc trạng thái (ACTIVE/INACTIVE) sản phẩm
 * PATCH /v1/shops/:shopId/products/:productId
 */
export async function updateSellerProduct(
  shopId: string,
  productId: string,
  payload: UpdateProductInput,
): Promise<SellerProduct> {
  const res = await authFetch(
    `/v1/shops/${encodeURIComponent(shopId)}/products/${encodeURIComponent(productId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      body.message ||
        localeText("Cập nhật sản phẩm thất bại.", "Failed to update product."),
    );
  }
  return body as SellerProduct;
}

/**
 * Cập nhật phân loại / giá bán SKU
 * PATCH /v1/shops/:shopId/skus/:skuId
 */
export async function updateSellerProductSku(
  shopId: string,
  skuId: string,
  payload: {
    variantName?: string;
    unitPriceVnd?: number;
    originalPriceVnd?: number | null;
    promoEndAt?: string | null;
    status?: "ACTIVE" | "INACTIVE";
  },
): Promise<SellerSku> {
  const res = await authFetch(
    `/v1/shops/${encodeURIComponent(shopId)}/skus/${encodeURIComponent(skuId)}`,
    {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
  );
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      body.message ||
        localeText("Cập nhật SKU thất bại.", "Failed to update SKU."),
    );
  }
  return body as SellerSku;
}

/**
 * Lấy danh sách tồn kho theo shop
 * GET /v1/shops/:shopId/inventory
 */
export async function getSellerInventory(
  shopId: string,
  page: number = 1,
  pageSize: number = 100,
): Promise<{ items: SellerStockBalance[]; total: number }> {
  const res = await authFetch(
    `/v1/shops/${encodeURIComponent(shopId)}/inventory?page=${page}&pageSize=${pageSize}`,
    {
      method: "GET",
      cache: "no-store",
    },
  );
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new Error(
      body.message ||
        localeText("Không thể tải tồn kho.", "Unable to load inventory."),
    );
  }
  return (await res.json()) as { items: SellerStockBalance[]; total: number };
}

/**
 * Nhập hàng / điều chỉnh tồn kho cho SKU
 * POST /v1/shops/:shopId/inventory-adjustments
 */
export async function adjustSellerInventory(
  shopId: string,
  payload: { skuId: string; quantityDelta: number; reason: string },
): Promise<{ movementId: string; stock: SellerStockBalance }> {
  const idempotencyKey =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : "00000000-0000-4000-8000-000000000000";

  const res = await authFetch(
    `/v1/shops/${encodeURIComponent(shopId)}/inventory-adjustments`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": idempotencyKey,
      },
      body: JSON.stringify(payload),
    },
  );
  const body = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      body.message ||
        localeText("Điều chỉnh tồn kho thất bại.", "Failed to adjust inventory."),
    );
  }
  return body as { movementId: string; stock: SellerStockBalance };
}

