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

// @vitest-environment jsdom
import React from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SearchClientView } from "@/features/catalog/search-client-view";
import { requestPublicShops, searchCatalogProducts } from "@/features/catalog/data";
import { cacheImageSearchResult } from "@/features/catalog/image-search-client";
import type { ImageSearchPage } from "@/features/catalog/types";

const routerPushMock = vi.fn();
const routerReplaceMock = vi.fn();
let currentSearchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  usePathname: () => "/products",
  useRouter: () => ({
    push: routerPushMock,
    replace: routerReplaceMock,
    refresh: vi.fn(),
  }),
  useSearchParams: () => currentSearchParams,
}));

vi.mock("next/link", () => ({
  default: ({
    href,
    children,
    ...rest
  }: {
    href: string;
    children: React.ReactNode;
  }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));

vi.mock("@/lib/i18n/client", () => ({
  getStoredLocale: () => "vi",
  translate: (key: string) => key,
  translateCategoryName: (name: string) => name,
  useI18n: () => ({
    locale: "vi" as const,
    tx: (viText: string) => viText,
  }),
}));

vi.mock("@/lib/api/data-source", () => ({
  useMockData: false,
}));

vi.mock("@/features/catalog/data", () => ({
  getCategories: vi.fn().mockResolvedValue([
    { categoryId: "40000000-0000-4000-8000-000000000003", name: "Giày dép" },
  ]),
  requestPublicShops: vi.fn().mockResolvedValue([
    { id: "shop-1", name: "Ananas Official Store", address: "TP.HCM" },
  ]),
  searchCatalogProducts: vi.fn().mockResolvedValue({
    items: [],
    total: 0,
    page: 1,
    pageSize: 15,
  }),
}));

vi.mock("@/features/catalog/recommendation-client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/catalog/recommendation-client")>();
  return {
    ...actual,
    trackProductBehaviorEvent: vi.fn(),
    trackProductBehaviorEventsBatch: vi.fn(),
  };
});

const getImageSearchPageMock = vi.fn();
const deleteImageSearchSessionMock = vi.fn().mockResolvedValue(undefined);

vi.mock("@/features/catalog/image-search-client", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/features/catalog/image-search-client")>();
  return {
    ...actual,
    getImageSearchPage: (...args: unknown[]) => getImageSearchPageMock(...args),
    deleteImageSearchSession: (...args: unknown[]) =>
      deleteImageSearchSessionMock(...args),
  };
});

describe("<SearchClientView /> visual search category recommendations", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    routerPushMock.mockReset();
    routerReplaceMock.mockReset();
    getImageSearchPageMock.mockReset();
    deleteImageSearchSessionMock.mockClear();
  });

  it("keeps counts and alternatives when filtering by shop and location", async () => {
    currentSearchParams = new URLSearchParams();
    vi.mocked(requestPublicShops).mockResolvedValueOnce([
      { id: "a", name: "Shop A" },
      { id: "b", name: "Shop B" },
    ]);
    const products = Array.from({ length: 101 }, (_, i) => ({
      productId: String(i),
      shopId: i < 100 ? "a" : "b",
      shippingFrom: i < 100 ? "Hà Nội" : "Đà Nẵng",
      categoryId: "cat",
      name: "Item " + i,
      minPriceVnd: 120000,
      imageUrls: [],
    }));
    const search = vi.mocked(searchCatalogProducts);
    await search.withImplementation(async (params = {}) => {
      const { page = 1, pageSize = 15, shopId, shippingFrom } = params;
      const matches = products.filter((p) =>
        (!shopId || p.shopId === shopId) && (!shippingFrom || p.shippingFrom === shippingFrom),
      );
      return {
        items: matches.slice((page - 1) * pageSize, page * pageSize),
        total: matches.length, page, pageSize,
      };
    }, async () => {
      const view = render(<SearchClientView />);
      const option = (name: RegExp) => view.getByRole("checkbox", { name });
      await view.findByRole("checkbox", { name: /Shop B\s*1$/ });
      fireEvent.click(option(/Shop A\s*100$/));
      await waitFor(() => expect(search).toHaveBeenCalledWith(
        expect.objectContaining({ shopId: "a" }),
        expect.any(AbortSignal),
      ));
      expect(option(/Shop B\s*1$/)).toBeTruthy();
      fireEvent.click(option(/Hà Nội\s*100$/));
      await waitFor(() => expect(search).toHaveBeenCalledWith(
        expect.objectContaining({ shopId: "a", shippingFrom: "Hà Nội" }),
        expect.any(AbortSignal),
      ));
      expect(option(/Đà Nẵng\s*1$/)).toBeTruthy();
      expect(option(/Shop B\s*1$/)).toBeTruthy();
      view.unmount();
    });
  });

  const cover = "https://cdn.example.test/shoe-cover.jpg";
  const side = "https://cdn.example.test/shoe-side.jpg";

  it.each([
    {
      label: "best matching photo",
      imageUrls: [cover, side],
      matchedImageUrl: side,
      expected: side,
      showScore: true,
    },
    {
      label: "legacy multi-photo response",
      imageUrls: [cover, side],
      matchedImageUrl: undefined,
      expected: cover,
      showScore: false,
    },
    {
      label: "non-catalog URL",
      imageUrls: [cover, side],
      matchedImageUrl: "/unlisted.jpg",
      expected: cover,
      showScore: false,
    },
    {
      label: "legacy single photo",
      imageUrls: [cover],
      matchedImageUrl: undefined,
      expected: cover,
      showScore: true,
    },
  ])("renders the direct visual match without related items: $label", async ({
    imageUrls,
    matchedImageUrl,
    expected,
    showScore,
  }) => {
    const queryId = "11111111-1111-4111-8111-111111111111";
    const page: ImageSearchPage = {
      queryId,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      items: [
        {
          productId: "prod-match-2",
          shopId: "shop-1",
          categoryId: "40000000-0000-4000-8000-000000000003",
          name: "Giày Sneaker Xanh",
          description: null,
          imageUrls: ["/shoe-blue.jpg"],
          minPriceVnd: 600_000,
          similarityScore: 0.91,
        },
        {
          productId: "prod-match-1",
          shopId: "shop-1",
          categoryId: "40000000-0000-4000-8000-000000000003",
          name: "Giày Sneaker Đỏ",
          description: null,
          imageUrls,
          matchedImageUrl,
          minPriceVnd: 650_000,
          similarityScore: 0.999,
        },
      ],
      nextCursor: null,
      modelVersion: "siglip-v1",
      indexGeneration: "gen-1",
      policyVersion: "pol-1",
      relatedRecommendations: {
        items: [
          {
            productId: "prod-rec-ignored",
            shopId: "shop-1",
            categoryId: "40000000-0000-4000-8000-000000000003",
            name: "Giày Dự Phòng Không Hiện",
            imageUrls: [],
            minPriceVnd: 500_000,
          },
        ],
      },
    };
    cacheImageSearchResult(page);
    currentSearchParams = new URLSearchParams(`imageQueryId=${queryId}`);

    render(<SearchClientView initialImageQueryId={queryId} />);

    expect(await screen.findByText("Giày Sneaker Đỏ")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Giày Sneaker Đỏ" })).toHaveAttribute(
      "src",
      expected,
    );
    const photos = screen.getAllByRole("img", { name: /Giày Sneaker/ });
    expect(photos.map((photo) => photo.getAttribute("alt"))).toEqual([
      "Giày Sneaker Đỏ",
      "Giày Sneaker Xanh",
    ]);
    expect(screen.getByText("Độ khớp: 91/100")).toBeInTheDocument();
    if (showScore) {
      expect(screen.getByText("Độ khớp: 100/100")).toHaveAttribute(
        "title",
        expect.stringContaining("không phải xác suất"),
      );
      fireEvent.error(photos[0]);
    }
    expect(screen.queryByText("Độ khớp: 100/100")).not.toBeInTheDocument();
    expect(screen.queryByText("Sản phẩm liên quan")).not.toBeInTheDocument();
    expect(
      screen.queryByText("Giày Dự Phòng Không Hiện"),
    ).not.toBeInTheDocument();
  });

  it("renders Sản phẩm liên quan in Recommendation order when items is empty and clears on session reset", async () => {
    const queryId = "22222222-2222-4222-8222-222222222222";
    const page: ImageSearchPage = {
      queryId,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      items: [],
      nextCursor: null,
      modelVersion: "siglip-v1",
      indexGeneration: "gen-1",
      policyVersion: "pol-1",
      relatedRecommendations: {
        context: "category",
        items: [
          {
            productId: "prod-shoe-run",
            shopId: "shop-1",
            categoryId: "40000000-0000-4000-8000-000000000003",
            name: "Giày Chạy Bộ Alpha",
            imageUrls: [],
            minPriceVnd: 1_200_000,
            position: 1,
          },
          {
            productId: "prod-shoe-badminton",
            shopId: "shop-1",
            categoryId: "40000000-0000-4000-8000-000000000003",
            name: "Giày Cầu Lông Beta",
            imageUrls: [],
            minPriceVnd: 750_000,
            position: 2,
          },
        ],
      },
    };
    cacheImageSearchResult(page);
    currentSearchParams = new URLSearchParams(`imageQueryId=${queryId}`);

    render(<SearchClientView initialImageQueryId={queryId} />);

    const relatedHeading = await screen.findByRole("heading", {
      name: "Sản phẩm liên quan",
    });
    expect(relatedHeading).toBeInTheDocument();

    const subCount = document.querySelector(".search-sub-count");
    expect(subCount?.textContent).toContain("0");
    expect(subCount?.textContent).toContain("sản phẩm tương đồng");

    const titles = Array.from(
      document.querySelectorAll(".search-related-section .product-title-clamp"),
    ).map((el) => el.textContent);
    expect(titles).toEqual(["Giày Chạy Bộ Alpha", "Giày Cầu Lông Beta"]);
    expect(
      screen.queryByText("Không tìm thấy sản phẩm tương đồng phù hợp"),
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("button", { name: "Xóa tìm bằng ảnh" }),
    );
    await waitFor(() => {
      expect(deleteImageSearchSessionMock).toHaveBeenCalledWith(queryId);
    });
    expect(screen.queryByText("Sản phẩm liên quan")).not.toBeInTheDocument();
  });

  it("renders empty state when items is empty and relatedRecommendations is absent", async () => {
    const queryId = "33333333-3333-4333-8333-333333333333";
    const page: ImageSearchPage = {
      queryId,
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
      items: [],
      nextCursor: null,
      modelVersion: "siglip-v1",
      indexGeneration: "gen-1",
      policyVersion: "pol-1",
    };
    cacheImageSearchResult(page);
    currentSearchParams = new URLSearchParams(`imageQueryId=${queryId}`);

    render(<SearchClientView initialImageQueryId={queryId} />);

    expect(
      await screen.findByRole("heading", {
        name: "Không tìm thấy sản phẩm tương đồng phù hợp",
      }),
    ).toBeInTheDocument();
    expect(screen.queryByText("Sản phẩm liên quan")).not.toBeInTheDocument();
  });
});
