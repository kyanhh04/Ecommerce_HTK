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

import { describe, expect, it } from "vitest";
import { computeSidebarCategoryCounts } from "@/features/catalog/search-client-view";
import type { Category } from "@/features/catalog/types";

const categories: Category[] = [
  { categoryId: "cat-ceramic", name: "Gốm sứ & Thủ công", productCount: 6 },
  { categoryId: "cat-fashion", name: "Thời trang nam", productCount: 12 },
  { categoryId: "cat-food", name: "Food & Grocery", productCount: 4 },
];

describe("computeSidebarCategoryCounts", () => {
  it("preserves server productCount for unselected categories when filtering by a category", () => {
    const counts = computeSidebarCategoryCounts({
      categories,
      queryMatchedProducts: [{ categoryId: "cat-ceramic" }],
      facetProducts: null,
      isImageSearchActive: false,
      useMock: false,
      hasNonCategoryFilters: false,
      selectedCategoryId: "cat-ceramic",
      serverTotal: 6,
      isLoading: false,
    });

    expect(counts.get("cat-ceramic")).toBe(6);
    expect(counts.get("cat-fashion")).toBe(12);
    expect(counts.get("cat-food")).toBe(4);
  });

  it("uses un-scoped facetProducts when non-category filters are active alongside a selected category", () => {
    const counts = computeSidebarCategoryCounts({
      categories,
      queryMatchedProducts: [{ categoryId: "cat-ceramic" }],
      facetProducts: [
        { categoryId: "cat-ceramic" },
        { categoryId: "cat-fashion" },
        { categoryId: "cat-fashion" },
      ],
      isImageSearchActive: false,
      useMock: false,
      hasNonCategoryFilters: true,
      selectedCategoryId: "cat-ceramic",
      serverTotal: 1,
      isLoading: false,
    });

    expect(counts.get("cat-ceramic")).toBe(1);
    expect(counts.get("cat-fashion")).toBe(2);
    expect(counts.get("cat-food") ?? 0).toBe(0);
  });

  it("counts directly from queryMatchedProducts in image search or mock mode", () => {
    const counts = computeSidebarCategoryCounts({
      categories,
      queryMatchedProducts: [
        { categoryId: "cat-food" },
        { categoryId: "cat-food" },
      ],
      facetProducts: null,
      isImageSearchActive: true,
      useMock: false,
      hasNonCategoryFilters: false,
      selectedCategoryId: "cat-ceramic",
      serverTotal: 0,
      isLoading: false,
    });

    expect(counts.get("cat-food")).toBe(2);
    expect(counts.get("cat-ceramic") ?? 0).toBe(0);
  });
});
