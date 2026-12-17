import { cookies } from "next/headers";
import {
  getBanners,
  getCategories,
  getProducts,
  getPublicShops,
  getPublicSkuStocks,
  HOME_PRODUCT_PAGE_SIZE,
} from "@/features/catalog/data";
import { mockCategories, mockProductPage } from "@/features/catalog/mock";
import { HomeClientView } from "@/features/catalog/home-client-view";
import { useMockData } from "@/lib/api/data-source";
import "@/styles/home.css";

export default async function HomePage() {
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get("locale")?.value;
  const initialLocale = localeCookie === "en" ? "en" : "vi";

  const homeProducts = getProducts(1, 100, 15).catch(() =>
    useMockData ? mockProductPage : { items: [], page: 1, pageSize: 100, total: 0 },
  );
  const [categories, fullProductPage, banners, shops] = await Promise.all([
    getCategories(30).catch(() => (useMockData ? mockCategories : [])),
    homeProducts,
    getBanners(initialLocale, 30, homeProducts),
    getPublicShops(30).catch(() => []),
  ]);

  const initialProducts = fullProductPage.items.slice(0, HOME_PRODUCT_PAGE_SIZE);
  const initialFlashSaleProducts = fullProductPage.items.filter(
    (p) => p.originalPriceVnd != null && p.originalPriceVnd > p.minPriceVnd,
  );

  // Aggregate real product count & representative thumbnail per DB category
  const categoryProductCounts: Record<string, number> = {};
  const categoryThumbnails: Record<string, string> = {};
  for (const cat of categories) {
    if (cat.imageUrl) {
      categoryThumbnails[cat.categoryId] = cat.imageUrl;
    }
  }
  for (const item of fullProductPage.items) {
    if (!item.categoryId) continue;
    categoryProductCounts[item.categoryId] =
      (categoryProductCounts[item.categoryId] ?? 0) + 1;
    if (!categoryThumbnails[item.categoryId] && item.imageUrls?.[0]) {
      categoryThumbnails[item.categoryId] = item.imageUrls[0];
    }
  }

  // Fetch real available stock from inventory-service for Flash Sale SKUs
  const flashSkuIds = Array.from(
    new Set(
      initialFlashSaleProducts
        .map((p) => p.defaultSkuId)
        .filter((id): id is string => Boolean(id)),
    ),
  );
  const initialFlashStocks =
    flashSkuIds.length > 0
      ? await getPublicSkuStocks(flashSkuIds, 15).catch(() => [])
      : [];

  return (
    <HomeClientView
      categoryProductCounts={categoryProductCounts}
      categoryThumbnails={categoryThumbnails}
      initialBannerLocale={initialLocale}
      initialBanners={banners}
      initialCategories={categories}
      initialFlashSaleProducts={initialFlashSaleProducts}
      initialFlashStocks={initialFlashStocks}
      initialProducts={initialProducts}
      initialShops={shops}
      initialTotal={fullProductPage.total}
    />
  );
}
