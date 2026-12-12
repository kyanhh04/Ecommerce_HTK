import { authFetch, GatewayError, gatewayRequest } from "@/lib/api/client";
import { useMockData } from "@/lib/api/data-source";
import { mockBanners, mockCategories, mockProductPage, mockProducts } from "./mock";
import type {
  Banner,
  CatalogProductQueryParams,
  Category,
  Product,
  ProductPage,
  ProductReviewAiSummary,
  ProductReviewItem,
  ProductReviewPage,
  PublicPolicyDocument,
  PublicShopInfo,
  PublicSkuStock,
  RecommendedProductItem,
  ReviewEligibility,
  SearchSuggestionsResult,
} from "./types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getBanners(
  locale?: string,
  revalidateSeconds?: number,
): Promise<Banner[]> {
  if (useMockData) return mockBanners;
  try {
    const response = await gatewayRequest<{ items: Banner[] }>("/v1/banners", {
      headers: locale ? { "Accept-Language": locale } : undefined,
      revalidateSeconds,
    });
    return response.items;
  } catch {
    return mockBanners;
  }
}

export async function getCategories(
  revalidateSeconds?: number,
): Promise<Category[]> {
  if (useMockData) return mockCategories;
  const response = await gatewayRequest<{ items: Category[] }>(
    "/v1/categories",
    { revalidateSeconds },
  );
  return response.items;
}

function appendNonNegativeInt(
  searchParams: URLSearchParams,
  key: string,
  value: number | undefined,
): void {
  if (
    typeof value === "number" &&
    Number.isFinite(value) &&
    Number.isSafeInteger(value) &&
    value >= 0
  ) {
    searchParams.set(key, String(value));
  }
}

export function buildCatalogProductsQuery(
  params?: CatalogProductQueryParams,
): string {
  const searchParams = new URLSearchParams();
  searchParams.set("page", String(params?.page ?? 1));
  searchParams.set("pageSize", String(params?.pageSize ?? 20));
  if (params?.q && params.q.trim()) {
    searchParams.set("q", params.q.trim());
  }
  if (params?.categoryId && params.categoryId.trim()) {
    searchParams.set("categoryId", params.categoryId.trim());
  }
  if (params?.shopId && params.shopId.trim()) {
    searchParams.set("shopId", params.shopId.trim());
  }
  if (params?.sort) {
    searchParams.set("sort", params.sort);
  }
  appendNonNegativeInt(searchParams, "minPriceVnd", params?.minPriceVnd);
  if (
    typeof params?.maxPriceVnd === "number" &&
    (params.minPriceVnd === undefined || params.maxPriceVnd >= params.minPriceVnd)
  ) {
    appendNonNegativeInt(searchParams, "maxPriceVnd", params.maxPriceVnd);
  }
  if (
    typeof params?.minRating === "number" &&
    Number.isFinite(params.minRating) &&
    params.minRating >= 1 &&
    params.minRating <= 5
  ) {
    searchParams.set("minRating", String(params.minRating));
  }
  if (params?.trustedOnly === true) {
    searchParams.set("trustedOnly", "true");
  }
  if (params?.shippingFrom && params.shippingFrom.trim()) {
    searchParams.set("shippingFrom", params.shippingFrom.trim());
  }
  if (params?.discountedOnly === true) {
    searchParams.set("discountedOnly", "true");
  }
  return searchParams.toString();
}

export async function getProducts(
  page = 1,
  pageSize = 20,
  revalidateSeconds?: number,
): Promise<ProductPage> {
  if (useMockData) return mockProductPage;
  return gatewayRequest<ProductPage>(
    `/v1/products?${buildCatalogProductsQuery({ page, pageSize })}`,
    { revalidateSeconds },
  );
}

export async function getProduct(productId: string): Promise<Product | null> {
  if (useMockData)
    return mockProducts.find((item) => item.productId === productId) ?? null;

  const targetId = productId.trim();
  if (!UUID_REGEX.test(targetId)) {
    return null;
  }

  try {
    return await gatewayRequest<Product>(
      `/v1/products/${encodeURIComponent(targetId)}`,
    );
  } catch (err) {
    if (err instanceof GatewayError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function getProductReviews(
  productId: string,
  options?: {
    rating?: number;
    hasMedia?: boolean;
    page?: number;
    pageSize?: number;
  },
): Promise<ProductReviewPage> {
  const params = new URLSearchParams();
  if (options?.rating) params.set("rating", String(options.rating));
  if (options?.hasMedia) params.set("hasMedia", "true");
  params.set("page", String(options?.page ?? 1));
  params.set("pageSize", String(options?.pageSize ?? 20));

  return gatewayRequest<ProductReviewPage>(
    `/v1/products/${encodeURIComponent(productId)}/reviews?${params.toString()}`,
  );
}

export async function getProductReviewSummary(
  productId: string,
  locale?: string,
): Promise<ProductReviewAiSummary | null> {
  if (useMockData) return null;
  try {
    return await gatewayRequest<ProductReviewAiSummary>(
      `/v1/products/${encodeURIComponent(productId)}/review-summary`,
      {
        headers: locale ? { "Accept-Language": locale } : undefined,
      },
    );
  } catch {
    return null;
  }
}

export async function getProductReviewEligibility(
  productId: string,
): Promise<ReviewEligibility> {
  try {
    const res = await authFetch(
      `/v1/products/${encodeURIComponent(productId)}/review-eligibility`,
      { method: "GET" },
    );
    if (res.status === 401) {
      return {
        canReview: false,
        purchasedVariants: [],
        reason: "UNAUTHENTICATED",
      };
    }
    if (!res.ok) {
      return {
        canReview: false,
        purchasedVariants: [],
        reason: "NOT_PURCHASED",
      };
    }
    return (await res.json()) as ReviewEligibility;
  } catch {
    return {
      canReview: false,
      purchasedVariants: [],
      reason: "NOT_PURCHASED",
    };
  }
}

export async function submitProductReview(
  productId: string,
  input: {
    rating: number;
    comment: string;
    variantName?: string;
    reviewerName?: string;
  },
): Promise<ProductReviewItem> {
  const res = await authFetch(
    `/v1/products/${encodeURIComponent(productId)}/reviews`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    },
  );
  if (!res.ok) {
    let message = `HTTP ${res.status}`;
    try {
      const payload = (await res.json()) as { message?: string; code?: string };
      if (payload?.message) message = payload.message;
      else if (payload?.code) message = payload.code;
    } catch {
      // ignore json parse failure
    }
    const err = new Error(message) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return (await res.json()) as ProductReviewItem;
}

export async function getPublicSkuStocks(
  skuIds: string[],
  revalidateSeconds?: number,
): Promise<PublicSkuStock[]> {
  if (!skuIds.length) return [];
  const res = await gatewayRequest<{ items: PublicSkuStock[] }>(
    `/v1/skus/stock?skuIds=${encodeURIComponent(skuIds.join(","))}`,
    { revalidateSeconds },
  );
  return Array.isArray(res?.items) ? res.items : [];
}

export async function searchCatalogProducts(
  params?: CatalogProductQueryParams,
): Promise<ProductPage> {
  if (useMockData) return mockProductPage;
  const query = buildCatalogProductsQuery({
    ...params,
    pageSize: params?.pageSize ?? 100,
  });
  return gatewayRequest<ProductPage>(`/v1/products?${query}`);
}

export async function getPublicShops(
  revalidateSeconds?: number,
): Promise<PublicShopInfo[]> {
  if (useMockData) return [];
  try {
    const shops = await gatewayRequest<PublicShopInfo[]>("/v1/shops/public", {
      revalidateSeconds,
    });
    return Array.isArray(shops) ? shops : [];
  } catch {
    return [];
  }
}

export async function getSearchSuggestions(
  q: string,
  limit = 6,
): Promise<SearchSuggestionsResult> {
  const trimmed = q.trim();
  if (useMockData) {
    return {
      query: trimmed,
      keywords: mockCategories.slice(0, 4).map((c) => c.name),
      categories: mockCategories.slice(0, 4),
      products: mockProducts.slice(0, limit).map((p) => ({
        productId: p.productId,
        shopId: p.shopId,
        categoryId: p.categoryId,
        name: p.name,
        imageUrls: p.imageUrls,
        minPriceVnd: p.minPriceVnd,
      })),
    };
  }

  const params = new URLSearchParams();
  if (trimmed) params.set("q", trimmed);
  params.set("limit", String(limit));

  return gatewayRequest<SearchSuggestionsResult>(
    `/v1/products/suggestions?${params.toString()}`,
  );
}

export async function getSimilarProducts(
  productId: string,
  locale?: string,
  accessToken?: string,
): Promise<RecommendedProductItem[]> {
  if (useMockData || !UUID_REGEX.test(productId.trim())) return [];
  try {
    const res = await gatewayRequest<{ items?: RecommendedProductItem[] }>(
      "/v1/recommendation-requests",
      {
        method: "POST",
        accessToken,
        headers: locale ? { "Accept-Language": locale } : undefined,
        body: JSON.stringify({
          context: "similar",
          productId: productId.trim(),
          limit: 5,
        }),
      },
    );
    return Array.isArray(res?.items) ? res.items : [];
  } catch {
    return [];
  }
}

export async function getPublicKnowledgeDoc(
  key: string,
  locale?: string,
): Promise<PublicPolicyDocument | null> {
  if (useMockData) return null;
  try {
    return await gatewayRequest<PublicPolicyDocument>(
      `/v1/chatbot-knowledge/${encodeURIComponent(key)}`,
      {
        headers: locale ? { "Accept-Language": locale } : undefined,
      },
    );
  } catch {
    return null;
  }
}
