import type { Page } from "@/lib/api/types";

export interface Category {
  categoryId: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  productCount?: number;
}

export interface Banner {
  mobileImageUrl?: string | null;
  endsAt?: string | null;
  startsAt?: string | null;
  categoryId?: string | null;
  target?:
    | { type: "PRODUCT" | "CATEGORY" | "SHOP"; id?: string; value?: string }
    | { type: "PAGE" | "NONE" };
  featuredProduct?: Pick<ProductSummary, "name" | "productId" | "minPriceVnd" | "imageUrls">;
  id: string;
  title: string;
  description?: string | null;
  badge?: string | null;
  linkUrl?: string | null;
  linkText?: string | null;
  verifyText?: string | null;
  imageUrl: string;
  imageAlt?: string | null;
  floatingTitle?: string | null;
  floatingSub?: string | null;
  floatingChip?: string | null;
  floatingLink?: string | null;
  displayOrder: number;
  status: "ACTIVE" | "INACTIVE";
  createdAt?: string;
  updatedAt?: string;
}

export type PublicProductSort =
  | "NEWEST"
  | "POPULAR"
  | "BEST_SELLER"
  | "PRICE_ASC"
  | "PRICE_DESC";

export interface CatalogProductQueryParams {
  q?: string;
  categoryId?: string;
  shopId?: string;
  sort?: PublicProductSort;
  minPriceVnd?: number;
  maxPriceVnd?: number;
  minRating?: number;
  trustedOnly?: boolean;
  shippingFrom?: string;
  discountedOnly?: boolean;
  page?: number;
  pageSize?: number;
}

export interface ProductSummary {
  productId: string;
  shopId: string;
  categoryId: string;
  name: string;
  imageUrls: string[];
  minPriceVnd: number;
  defaultSkuId?: string;
  defaultVariantName?: string;
  originalPriceVnd?: number;
  promoEndAt?: string | null;
  soldCount?: number;
  ratingAvg?: number;
  ratingCount?: number;
  originBadge?: string;
  shippingFrom?: string;
  createdAt?: string;
}

export interface PublicShopInfo {
  id: string;
  name: string;
  slug?: string;
  logoUrl?: string | null;
  ratingAvg?: number;
  ratingCount?: number;
  followerCount?: number;
  address?: string | null;
}

export interface VariantOptionGroup {
  name: string;
  values: string[];
}

export interface Sku {
  skuId: string;
  variantName: string;
  unitPriceVnd: number;
  originalPriceVnd?: number;
  promoEndAt?: string | null;
  imageUrl?: string | null;
  attributes?: Record<string, string> | null;
  status: "ACTIVE" | "INACTIVE";
}

export interface RecommendedProductItem extends ProductSummary {
  matchedSkuId?: string;
  position?: number;
  reasonKey?: string;
  reason?: string;
}

export interface PublicPolicyDocument {
  key: string;
  version: string;
  locale: string;
  title: string;
  content: string;
}

export interface ProductSpecItem {
  label: string;
  value: string;
  highlight?: boolean;
}

export interface ProductWarranty {
  provider: "SHOP" | "MANUFACTURER";
  months: number;
  terms: string;
  address: string;
}

export interface ProductDetailSections {
  warranty?: ProductWarranty | null;
  richText?: import("@tiptap/core").JSONContent | null;
  story?: string;
  highlightsTitle?: string;
  highlights?: string[];
  careTitle?: string;
  careGuide?: string;
  showcaseImageUrl?: string | null;
  showcaseCaption?: string | null;
}

export interface Product extends ProductSummary {
  categoryName?: string;
  description?: string;
  status: "ACTIVE" | "INACTIVE";
  soldCount?: number;
  ratingAvg?: number;
  ratingCount?: number;
  favoriteCount?: number;
  originBadge?: string;
  badges?: string[];
  shippingFrom?: string;
  specifications?: ProductSpecItem[];
  detailSections?: ProductDetailSections;
  variantOptions?: VariantOptionGroup[];
  skus: Sku[];
}

export interface ProductReviewItem {
  id: string;
  productId: string;
  reviewerName: string;
  rating: number;
  verifiedTag: string;
  variantName: string;
  comment: string;
  images: string[];
  shopReply?: string;
  createdAt: string;
}

export interface ProductReviewSummary {
  ratingAvg: number;
  totalCount: number;
  star5: number;
  star4: number;
  star3: number;
  star2: number;
  star1: number;
  withMedia: number;
}

export interface ProductReviewPage {
  items: ProductReviewItem[];
  summary: ProductReviewSummary;
  page: number;
  pageSize: number;
  total: number;
}

export interface ProductReviewAiSummary {
  productId: string;
  totalAnalyzed: number;
  overallSentiment: "positive" | "mixed" | "negative" | "neutral";
  summary: string;
  pros: string[];
  cons: string[];
  provider: "gemini" | "deterministic";
  asOf: string;
}

export interface PublicSkuStock {
  skuId: string;
  onHand: number;
  reserved: number;
  available: number;
  inStock: boolean;
  hasRecord: boolean;
}

export interface ReviewEligibility {
  canReview: boolean;
  purchasedVariants: string[];
  reason?: "UNAUTHENTICATED" | "NOT_PURCHASED";
}

export interface SearchSuggestedProduct {
  relevance?: number;
  createdAt?: string;
  variants?: {
    skuId: string;
    price: number;
    original?: number;
    promoEndAt?: string;
  }[];
  productId: string;
  shopId: string;
  categoryId: string;
  categoryName?: string;
  name: string;
  imageUrls: string[];
  minPriceVnd: number;
  originalPriceVnd?: number;
  soldCount?: number;
  ratingAvg?: number;
  originBadge?: string;
}

export interface SearchSuggestionsResult {
  query: string;
  keywords: string[];
  categories: Category[];
  products: SearchSuggestedProduct[];
}

export interface ImageSearchProduct {
  productId: string;
  shopId: string;
  categoryId: string;
  name: string;
  description: string | null;
  imageUrls: string[];
  matchedImageUrl?: string;
  minPriceVnd: number;
  similarityScore: number;
}

export interface ImageSearchRelatedRecommendations {
  recommendationRequestId?: string;
  context?: string;
  algorithmVersion?: string;
  traceable?: boolean;
  expiresAt?: string;
  fallbackReasonKey?: string | null;
  fallbackReason?: string | null;
  items: RecommendedProductItem[];
}

export interface ImageSearchPage {
  queryId: string;
  expiresAt: string;
  items: ImageSearchProduct[];
  nextCursor: string | null;
  modelVersion: string;
  indexGeneration: string;
  policyVersion: string;
  relatedRecommendations?: ImageSearchRelatedRecommendations | null;
}

export type ProductPage = Page<ProductSummary>;

export const SHOP_DIRECTORY: Record<
  string,
  { name: string; tag: string; location?: string; slug?: string; logoUrl?: string }
> = {
  "shop-caudat-farm": {
    name: "Cầu Đất Farm - Nông Sản Đà Lạt",
    tag: "Shop Uy Tín",
    location: "Lâm Đồng",
    slug: "cau-dat-farm",
  },
  "cau-dat-farm": {
    name: "Cầu Đất Farm - Nông Sản Đà Lạt",
    tag: "Shop Uy Tín",
    location: "Lâm Đồng",
    slug: "cau-dat-farm",
  },
  "30000000-0000-4000-8000-000000000001": {
    name: "Ananas Official Store",
    tag: "Chính hãng",
    location: "TP.HCM",
    slug: "ananas-official",
    logoUrl:
      "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=200&auto=format&fit=crop&q=80",
  },
  "30000000-0000-4000-8000-000000000002": {
    name: "Coolmate Flagship Store",
    tag: "Shop Uy Tín",
    location: "Hà Nội",
    slug: "coolmate-flagship",
    logoUrl:
      "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=200&auto=format&fit=crop&q=80",
  },
  "30000000-0000-4000-8000-000000000003": {
    name: "TechZone Official Store",
    tag: "Chính hãng",
    location: "Hà Nội",
    slug: "techzone-store",
    logoUrl:
      "https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=200&auto=format&fit=crop&q=80",
  },
  "30000000-0000-4000-8000-000000000004": {
    name: "Lock&Lock Flagship Store",
    tag: "Shop Uy Tín",
    location: "TP.HCM",
    slug: "locknlock-flagship",
    logoUrl:
      "https://images.unsplash.com/photo-1585336261026-7f093a20cb05?w=200&auto=format&fit=crop&q=80",
  },
  "d1829b14-32b3-407b-9dd5-52ef32931c1e": {
    name: "Coolmate Flagship Store",
    tag: "Chính hãng",
    location: "Hà Nội",
    slug: "coolmate-flagship",
    logoUrl:
      "https://images.unsplash.com/photo-1521572267360-ee0c2909d518?w=200&auto=format&fit=crop&q=80",
  },
  "e2930c25-43c4-418c-aee6-63f043a42d2f": {
    name: "Ananas Official Store",
    tag: "Chính hãng",
    location: "TP.HCM",
    slug: "ananas-official",
    logoUrl:
      "https://images.unsplash.com/photo-1542291026-7eec264c27ff?w=200&auto=format&fit=crop&q=80",
  },
  "f3041d36-54d5-429d-bff7-740154b53e30": {
    name: "TechZone Official Store",
    tag: "Chính hãng",
    location: "Hà Nội",
    slug: "techzone-store",
    logoUrl:
      "https://images.unsplash.com/photo-1550745165-9bc0b252726f?w=200&auto=format&fit=crop&q=80",
  },
  "a4152e47-65e6-43ae-c008-851265c64f41": {
    name: "Lock&Lock Flagship Store",
    tag: "Shop Uy Tín",
    location: "TP.HCM",
    slug: "locknlock-flagship",
    logoUrl:
      "https://images.unsplash.com/photo-1585336261026-7f093a20cb05?w=200&auto=format&fit=crop&q=80",
  },
};

export function getShopInfo(shopId?: string): {
  name: string;
  tag: string;
  location?: string;
  slug?: string;
  logoUrl?: string;
} {
  if (!shopId)
    return {
      name: "HTK Official Store",
      tag: "Chính hãng",
      location: "Toàn quốc",
    };
  return (
    SHOP_DIRECTORY[shopId] || {
      name: "HTK Official Store",
      tag: "Chính hãng",
      location: "Toàn quốc",
    }
  );
}
