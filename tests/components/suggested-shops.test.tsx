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
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { requestPublicShops } from "@/features/catalog/data";
import {
  rankSuggestedShops,
  SuggestedShops,
  useSearchShops,
} from "@/features/catalog/suggested-shops";

vi.mock("@/features/catalog/data", () => ({ requestPublicShops: vi.fn() }));

const shops = [
  { id: "tea", name: "Cầu Đất Farm", slug: "cau-dat-farm" },
  { id: "shoes", name: "Ananas", slug: "ananas-official" },
  { id: "store", name: "Giày Việt" },
  { id: "top", name: "Cửa hàng nổi tiếng", ratingAvg: 5, ratingCount: 100 },
];
const directory = { shops, status: "ready" as const, retry: vi.fn() };

describe("Suggested shops", () => {
  it("ranks a name match ahead of shops selling matching products and excludes unrelated shops", () => {
    const products = [
      { shopId: "shoes" },
      { shopId: "shoes" },
      { shopId: "private" },
    ];
    const { items } = rankSuggestedShops(shops, "giay", products);
    expect(items.map((shop) => shop.id)).toEqual(["store", "shoes"]);
    expect(rankSuggestedShops(shops, "cau da", []).items).toEqual([shops[0]]);
    expect(rankSuggestedShops(shops, "official", []).items).toEqual([shops[1]]);
  });

  it("keeps popular picks while typing, then links directly to the matched seller", () => {
    const props = { directory, query: "sneaker", locale: "vi" as const };
    const { rerender } = render(
      <SuggestedShops {...props} placement="dropdown" products={[]} />,
    );
    expect(screen.getByText("Gian hàng nổi bật")).toBeVisible();
    expect(screen.getAllByRole("link")).toHaveLength(3);
    expect(screen.getAllByRole("link")[0]).toHaveTextContent(shops[3].name);
    const products = [{ shopId: "shoes" }];
    rerender(
      <SuggestedShops {...props} placement="dropdown" products={products} />,
    );
    expect(screen.getByText("Gian hàng gợi ý")).toBeVisible();
    expect(screen.getByRole("link")).toHaveAttribute(
      "href",
      "/shops/ananas-official",
    );
    rerender(
      <SuggestedShops {...props} placement="results" products={products} />,
    );
    expect(screen.getByRole("link")).toHaveTextContent("Ananas");
    rerender(<SuggestedShops {...props} placement="results" products={[]} />);
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("loads shops independently of keystrokes and supports retry", async () => {
    vi.mocked(requestPublicShops)
      .mockRejectedValueOnce(new Error())
      .mockResolvedValueOnce(shops);
    function Search({ query }: { query: string }) {
      const source = useSearchShops(true);
      return (
        <SuggestedShops
          placement="dropdown"
          directory={source}
          query={query}
          locale="vi"
          products={[]}
        />
      );
    }
    const { rerender } = render(<Search query="ca" />);
    expect(screen.getByRole("status")).toBeVisible();
    fireEvent.click(await screen.findByRole("button", { name: "Thử lại" }));
    expect(
      await screen.findByRole("link", { name: "Cầu Đất Farm" }),
    ).toBeVisible();
    rerender(<Search query="giày" />);
    expect(screen.getByRole("link")).toHaveAttribute("href", "/shops/store");
    expect(requestPublicShops).toHaveBeenCalledTimes(2);
  });
});
