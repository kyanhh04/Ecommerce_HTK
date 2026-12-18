import { authFetch, GatewayError, gatewayRequest } from "@/lib/api/client";
import { useMockData } from "@/lib/api/data-source";
import { mockBanners, mockCategories, mockProductPage, mockProducts } from "./mock";
import { SHOP_DIRECTORY } from "./types";
import type {
  Banner,
  CatalogProductQueryParams,
  Category,
  Product,
  ProductPage,
  ProductSummary,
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

async function resolveHero(
  banner: Banner,
  index: number,
  loadCatalog: () => Promise<ProductSummary[]>,
): Promise<Banner | null> {
  const now = Date.now();
  if (
    banner.status !== "ACTIVE" ||
    (banner.startsAt && Date.parse(banner.startsAt) > now) ||
    (banner.endsAt && Date.parse(banner.endsAt) <= now)
  ) return null;

  const target = banner.target;
  const paths = [banner.linkUrl, banner.floatingLink].filter(
    (path): path is string => Boolean(path),
  );
  const queries = paths.map((path) => new URLSearchParams(path.split("?")[1]?.split("#")[0]));
  // Legacy banners use target.value or only a link, managed banners use target.id.
  const productId = (target?.type === "PRODUCT" && (target.id || target.value)) ||
    paths.map((path) => path.match(/^\/products\/([^/?#]+)/)?.[1]).find(Boolean) ||
    queries.map((query) => query.get("productId")).find(Boolean);
  const categoryId = (target?.type === "CATEGORY" && (target.id || target.value)) ||
    queries.map((query) => query.get("categoryId")).find(Boolean) || banner.categoryId || undefined;
  const shopId = (target?.type === "SHOP" && (target.id || target.value)) ||
    queries.map((query) => query.get("shopId")).find(Boolean) || undefined;
  let linkUrl = paths[0];
  let product: ProductSummary | undefined;

  if (productId) {
    const detail = await getProduct(productId);
    if (!detail || detail.status !== "ACTIVE") return null;
    const prices = detail.skus.filter((sku) => sku.status === "ACTIVE")
      .map((sku) => sku.unitPriceVnd);
    if (!prices.length) return null;
    product = { ...detail, minPriceVnd: Math.min(...prices) };
    linkUrl ||= "/products/" + encodeURIComponent(productId);
  } else {
    const matches = (item: ProductSummary) =>
      (!categoryId || item.categoryId === categoryId) && (!shopId || item.shopId === shopId);
    if (categoryId) linkUrl ||= "/products?categoryId=" + encodeURIComponent(categoryId);
    if (shopId) linkUrl ||= "/shops/" + encodeURIComponent(shopId);
    if (!useMockData && (categoryId || shopId)) {
      const result = await searchCatalogProducts({
        categoryId, shopId, page: 1, pageSize: 1, sort: "BEST_SELLER",
      }).catch(() => null);
      product = result?.items.find(matches);
      if (result && result.total === 0) return null;
    }
    if (!product) {
      const candidates = (await loadCatalog()).filter(matches)
        .sort((a, b) => (b.soldCount ?? 0) - (a.soldCount ?? 0));
      product = candidates[categoryId || shopId ? 0 : index % candidates.length];
    }
    if (!product) return null;
  }

  return {
    ...banner,
    linkUrl: linkUrl || "/products/" + encodeURIComponent(product.productId),
    featuredProduct: {
      productId: product.productId,
      name: product.name,
      minPriceVnd: product.minPriceVnd,
      imageUrls: product.imageUrls.slice(0, 1),
    },
  };
}

export async function getBanners(
  locale?: string,
  revalidateSeconds?: number,
  homeProducts?: Promise<ProductPage>,
): Promise<Banner[]> {
  let catalog = homeProducts;
  const loadCatalog = async () => {
    catalog ??= getProducts(1, 100, revalidateSeconds);
    return (await catalog).items;
  };
  const items = useMockData ? mockBanners : (await gatewayRequest<{ items: Banner[] }>(
    "/v1/banners", {
      headers: locale ? { "Accept-Language": locale } : undefined,
      revalidateSeconds,
    },
  ).catch(() => ({ items: [] }))).items;
  const heroes = await Promise.all(
    items.map((banner, index) => resolveHero(banner, index, loadCatalog).catch(() => null)),
  );
  return heroes.filter((banner): banner is Banner => banner !== null);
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

export const HOME_PRODUCT_PAGE_SIZE = 12;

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
  signal?: AbortSignal,
): Promise<PublicSkuStock[]> {
  if (!skuIds.length) return [];
  const res = await gatewayRequest<{ items: PublicSkuStock[] }>(
    `/v1/skus/stock?skuIds=${encodeURIComponent(skuIds.join(","))}`,
    { revalidateSeconds, signal },
  );
  return Array.isArray(res?.items) ? res.items : [];
}

export async function searchCatalogProducts(
  params?: CatalogProductQueryParams,
  signal?: AbortSignal,
): Promise<ProductPage> {
  if (useMockData) return mockProductPage;
  const query = buildCatalogProductsQuery({
    ...params,
    pageSize: params?.pageSize ?? 100,
  });
  return gatewayRequest<ProductPage>(`/v1/products?${query}`, { signal });
}

export async function requestPublicShops(
  revalidateSeconds?: number,
): Promise<PublicShopInfo[]> {
  if (useMockData) {
    const ids = new Set(mockProducts.map((item) => item.shopId));
    return [...ids].flatMap((id) => {
      const shop = SHOP_DIRECTORY[id];
      return shop ? [{ id, name: shop.name, slug: shop.slug }] : [];
    });
  }
  const shops = await gatewayRequest<PublicShopInfo[]>("/v1/shops/public", {
    revalidateSeconds,
  });
  return Array.isArray(shops) ? shops : [];
}

export async function getPublicShops(
  revalidateSeconds?: number,
): Promise<PublicShopInfo[]> {
  if (useMockData) return [];
  return requestPublicShops(revalidateSeconds).catch(() => []);
}

export async function getSearchSuggestions(
  q: string,
  limit = 6,
  poolIds?: string[],
  signal?: AbortSignal,
): Promise<SearchSuggestionsResult> {
  const trimmed = q.trim();
  if (useMockData) {
    const normalize = (text: string) =>
      text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\u0111/g, "d");
    const terms = normalize(trimmed).split(/\s+/).filter(Boolean);
    const matching = mockProducts.filter((p) => {
      const category = mockCategories.find((c) => c.categoryId === p.categoryId);
      const text = normalize([p.name, category?.name].join(" "));
      return terms.every((term) => text.includes(term));
    });
    return {
      query: trimmed,
      keywords: mockCategories.slice(0, 4).map((c) => c.name),
      categories: mockCategories.slice(0, 4),
      products: matching.slice(0, limit).map((p) => ({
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

  if (poolIds) {
    params.set("pool", "true");
    if (poolIds.length) params.set("ids", poolIds.join(","));
  }
  return gatewayRequest<SearchSuggestionsResult>(
    `/v1/products/suggestions?${params.toString()}`,
    { signal },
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
