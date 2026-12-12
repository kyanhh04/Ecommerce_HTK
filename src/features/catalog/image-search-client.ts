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
import { useMockData } from "@/lib/api/data-source";
import { getStoredLocale } from "@/lib/i18n/client";
import { mockProducts } from "./mock";
import type { ImageSearchPage, RecommendedProductItem } from "./types";

export const MAX_IMAGE_SEARCH_BYTES = 4 * 1024 * 1024;
export const ALLOWED_IMAGE_SEARCH_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

const SESSION_CACHE_PREFIX = "app_image_search_session:";
const PREVIEW_CACHE_PREFIX = "app_image_search_preview:";
const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export class ImageSearchApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string,
    readonly retryAfterSeconds?: number,
  ) {
    super(message);
    this.name = "ImageSearchApiError";
  }
}

export function isValidImageSearchQueryId(value: string | null | undefined): boolean {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

/**
 * Safely extracts category-based related recommendations attached to an upload response.
 */
export function extractImageSearchRelatedItems(
  page?: Pick<ImageSearchPage, "relatedRecommendations"> | null,
): RecommendedProductItem[] {
  const items = page?.relatedRecommendations?.items;
  return Array.isArray(items) ? items : [];
}

export function validateImageSearchFile(file: File): string | null {
  const isEn = getStoredLocale() === "en";
  if (!file) {
    return isEn ? "Please choose an image file." : "Vui lòng chọn một tệp hình ảnh.";
  }
  const mime = file.type.toLowerCase();
  if (
    !ALLOWED_IMAGE_SEARCH_TYPES.includes(
      mime as (typeof ALLOWED_IMAGE_SEARCH_TYPES)[number],
    )
  ) {
    return isEn
      ? "Unsupported image format. Please choose a JPG, PNG, or WebP image."
      : "Định dạng ảnh chưa được hỗ trợ. Vui lòng chọn ảnh JPG, PNG hoặc WebP.";
  }
  if (file.size <= 0) {
    return isEn ? "The image file is empty or corrupted." : "Tệp ảnh rỗng hoặc bị hỏng.";
  }
  if (file.size > MAX_IMAGE_SEARCH_BYTES) {
    return isEn
      ? "Image size exceeds the 4 MB limit. Please choose a smaller image."
      : "Dung lượng ảnh vượt quá giới hạn 4 MB. Vui lòng chọn ảnh nhỏ hơn.";
  }
  return null;
}

function hasClientAuthSession(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = localStorage.getItem("app_auth_session");
    if (!raw) return false;
    const parsed = JSON.parse(raw) as {
      user?: unknown;
      sessionMode?: string;
      tokens?: { accessToken?: string };
      accessToken?: string;
    };
    return Boolean(
      parsed?.user &&
        (parsed?.sessionMode === "cookie" ||
          parsed?.tokens?.accessToken ||
          parsed?.accessToken),
    );
  } catch {
    return false;
  }
}

export function hasImageSearchSession(): boolean {
  return hasClientAuthSession();
}

async function parseErrorResponse(response: Response): Promise<ImageSearchApiError> {
  let body: {
    code?: string;
    message?: string;
    details?: { retryAfterSeconds?: number };
  } | null = null;
  try {
    body = (await response.json()) as {
      code?: string;
      message?: string;
      details?: { retryAfterSeconds?: number };
    };
  } catch {
    body = null;
  }

  const retryHeader = response.headers.get("Retry-After");
  const retryAfterSeconds =
    body?.details?.retryAfterSeconds ??
    (retryHeader && /^\d+$/.test(retryHeader) ? Number(retryHeader) : undefined);

  const isEn = getStoredLocale() === "en";
  const code = body?.code || `HTTP_${response.status}`;
  const fallbackMessages: Record<number, string> = isEn
    ? {
        400: "The uploaded image is invalid or unsupported.",
        401: "Please sign in to use search by image.",
        404: "This image search session has expired or does not exist.",
        409: "The image index was just updated. Please upload the image again.",
        413: "Image size exceeds the 4 MB limit.",
        429: "Too many requests or system is busy. Please try again in a few seconds.",
        503: "Image search service is currently unavailable.",
      }
    : {
        400: "Ảnh tải lên không hợp lệ hoặc không được hỗ trợ.",
        401: "Vui lòng đăng nhập để sử dụng tìm kiếm bằng hình ảnh.",
        404: "Phiên tìm kiếm bằng hình ảnh đã hết hạn hoặc không tồn tại.",
        409: "Chỉ mục hình ảnh vừa được cập nhật. Vui lòng tải lại ảnh để tìm mới.",
        413: "Dung lượng ảnh vượt quá giới hạn 4 MB.",
        429: "Bạn thao tác quá nhanh hoặc hệ thống đang bận. Vui lòng thử lại sau ít giây.",
        503: "Tính năng tìm kiếm bằng hình ảnh trên máy chủ hiện chưa sẵn sàng.",
      };

  return new ImageSearchApiError(
    body?.message ||
      fallbackMessages[response.status] ||
      (isEn
        ? `Image search failed (HTTP ${response.status}).`
        : `Tìm kiếm bằng hình ảnh thất bại (HTTP ${response.status}).`),
    response.status,
    code,
    retryAfterSeconds,
  );
}

/**
 * Uploads an image (`multipart/form-data`, single field `"image"`) to POST /v1/search/images.
 */
export async function uploadImageSearch(
  file: File,
  limit: 5 | 10 = 10,
): Promise<ImageSearchPage> {
  const validationError = validateImageSearchFile(file);
  if (validationError) {
    throw new ImageSearchApiError(validationError, 400, "VALIDATION_ERROR");
  }

  if (useMockData) {
    return {
      queryId: "00000000-0000-4000-8000-000000000001",
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      items: mockProducts.slice(0, limit).map((p, idx) => ({
        productId: p.productId,
        shopId: p.shopId,
        categoryId: p.categoryId,
        name: p.name,
        description: p.description ?? null,
        imageUrls: p.imageUrls,
        minPriceVnd: p.minPriceVnd,
        similarityScore: Math.max(0.5, 0.94 - idx * 0.05),
      })),
      nextCursor: null,
      modelVersion: "mock-v1",
      indexGeneration: "mock-gen",
      policyVersion: "mock-policy",
    };
  }

  if (!hasImageSearchSession()) {
    throw new ImageSearchApiError(
      getStoredLocale() === "en"
        ? "Please sign in to use search by image."
        : "Vui lòng đăng nhập để sử dụng tìm kiếm bằng hình ảnh.",
      401,
      "UNAUTHENTICATED",
    );
  }

  const formData = new FormData();
  formData.append("image", file);

  let response: Response;
  try {
    response = await authFetch(`/v1/search/images?limit=${limit}`, {
      method: "POST",
      headers: {
        "Accept-Language": getStoredLocale(),
      },
      body: formData,
      cache: "no-store",
    });
  } catch {
    throw new ImageSearchApiError(
      getStoredLocale() === "en"
        ? "Unable to connect to the image search server."
        : "Không thể kết nối đến máy chủ tìm kiếm hình ảnh.",
      503,
      "GATEWAY_UNAVAILABLE",
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as ImageSearchPage;
}

/**
 * Fetches initial or paginated results for an existing image-search query session.
 */
export async function getImageSearchPage(
  queryId: string,
  options?: { limit?: 5 | 10; cursor?: string },
): Promise<ImageSearchPage> {
  if (!isValidImageSearchQueryId(queryId)) {
    throw new ImageSearchApiError(
      getStoredLocale() === "en"
        ? "Invalid image search session ID."
        : "Mã phiên tìm kiếm hình ảnh không hợp lệ.",
      400,
      "VALIDATION_ERROR",
    );
  }

  if (useMockData) {
    return {
      queryId,
      expiresAt: new Date(Date.now() + 15 * 60 * 1000).toISOString(),
      items: mockProducts.slice(0, options?.limit ?? 10).map((p, idx) => ({
        productId: p.productId,
        shopId: p.shopId,
        categoryId: p.categoryId,
        name: p.name,
        description: p.description ?? null,
        imageUrls: p.imageUrls,
        minPriceVnd: p.minPriceVnd,
        similarityScore: Math.max(0.5, 0.94 - idx * 0.05),
      })),
      nextCursor: null,
      modelVersion: "mock-v1",
      indexGeneration: "mock-gen",
      policyVersion: "mock-policy",
    };
  }

  if (!hasImageSearchSession()) {
    throw new ImageSearchApiError(
      getStoredLocale() === "en"
        ? "Please sign in to view image search results."
        : "Vui lòng đăng nhập để xem kết quả tìm kiếm bằng hình ảnh.",
      401,
      "UNAUTHENTICATED",
    );
  }

  const limit = options?.limit === 5 ? 5 : 10;
  const params = new URLSearchParams();
  params.set("limit", String(limit));
  if (options?.cursor) {
    params.set("cursor", options.cursor);
  }

  let response: Response;
  try {
    response = await authFetch(
      `/v1/search/images/${encodeURIComponent(queryId)}?${params.toString()}`,
      {
        method: "GET",
        headers: {
          "Accept-Language": getStoredLocale(),
        },
        cache: "no-store",
      },
    );
  } catch {
    throw new ImageSearchApiError(
      getStoredLocale() === "en"
        ? "Unable to connect to the image search server."
        : "Không thể kết nối đến máy chủ tìm kiếm hình ảnh.",
      503,
      "GATEWAY_UNAVAILABLE",
    );
  }

  if (!response.ok) {
    throw await parseErrorResponse(response);
  }

  return (await response.json()) as ImageSearchPage;
}

/**
 * Revokes an active image-search session and deletes its temporary stored image.
 */
export async function deleteImageSearchSession(queryId: string): Promise<void> {
  removeCachedImageSearchData(queryId);
  if (useMockData || !isValidImageSearchQueryId(queryId)) return;
  if (!hasImageSearchSession()) return;

  try {
    const response = await authFetch(
      `/v1/search/images/${encodeURIComponent(queryId)}`,
      {
        method: "DELETE",
        headers: {
          "Accept-Language": getStoredLocale(),
        },
        cache: "no-store",
      },
    );
    if (!response.ok && response.status !== 404) {
      throw await parseErrorResponse(response);
    }
  } catch (err) {
    if (err instanceof ImageSearchApiError) throw err;
  }
}

/**
 * Generates a lightweight resized JPEG thumbnail Data URL (max 280px) so previews
 * persist cleanly across navigation and reload without hitting storage limits.
 */
export async function createThumbnailDataUrl(file: File): Promise<string | null> {
  if (typeof window === "undefined") return null;
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Image decode failed"));
      el.src = objectUrl;
    });

    const maxSide = 280;
    const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round((img.width || maxSide) * scale));
    const height = Math.max(1, Math.round((img.height || maxSide) * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);
    return canvas.toDataURL("image/jpeg", 0.82);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function cacheImageSearchResult(
  page: ImageSearchPage,
  previewUrl?: string | null,
): void {
  if (typeof window === "undefined" || !page?.queryId) return;
  try {
    sessionStorage.setItem(
      `${SESSION_CACHE_PREFIX}${page.queryId}`,
      JSON.stringify(page),
    );
    if (previewUrl) {
      sessionStorage.setItem(`${PREVIEW_CACHE_PREFIX}${page.queryId}`, previewUrl);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function readCachedImageSearchResult(
  queryId: string,
): { page: ImageSearchPage | null; previewUrl: string | null } {
  if (typeof window === "undefined" || !queryId) {
    return { page: null, previewUrl: null };
  }
  try {
    const rawPage = sessionStorage.getItem(`${SESSION_CACHE_PREFIX}${queryId}`);
    const previewUrl = sessionStorage.getItem(`${PREVIEW_CACHE_PREFIX}${queryId}`);
    if (!rawPage) {
      return { page: null, previewUrl };
    }
    const parsed = JSON.parse(rawPage) as ImageSearchPage;
    if (
      parsed.expiresAt &&
      !Number.isNaN(Date.parse(parsed.expiresAt)) &&
      Date.parse(parsed.expiresAt) <= Date.now()
    ) {
      sessionStorage.removeItem(`${SESSION_CACHE_PREFIX}${queryId}`);
      return { page: null, previewUrl: null };
    }
    return { page: parsed, previewUrl };
  } catch {
    return { page: null, previewUrl: null };
  }
}

export function removeCachedImageSearchData(queryId: string): void {
  if (typeof window === "undefined" || !queryId) return;
  try {
    sessionStorage.removeItem(`${SESSION_CACHE_PREFIX}${queryId}`);
    sessionStorage.removeItem(`${PREVIEW_CACHE_PREFIX}${queryId}`);
  } catch {
    // ignore
  }
}

export function describeImageSearchError(error: unknown): {
  message: string;
  requiresAuth: boolean;
  isConflict: boolean;
  isExpired: boolean;
} {
  if (error instanceof ImageSearchApiError) {
    return {
      message: error.message,
      requiresAuth: error.status === 401,
      isConflict: error.status === 409,
      isExpired: error.status === 404,
    };
  }
  return {
    message:
      error instanceof Error
        ? error.message
        : getStoredLocale() === "en"
          ? "Unable to search by image right now. Please try again."
          : "Không thể tìm kiếm bằng hình ảnh lúc này. Vui lòng thử lại.",
    requiresAuth: false,
    isConflict: false,
    isExpired: false,
  };
}

