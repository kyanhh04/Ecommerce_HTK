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
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SiteHeader } from "@/components/site-header";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/products",
}));
vi.mock("@/features/catalog/data", () => ({
  requestPublicShops: async () => [],
}));
vi.mock("@/features/catalog/recommendation-client", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/features/catalog/recommendation-client")
  >()),
  getHeaderSuggestions: async (query: string) => ({
    query,
    categories: [
      {
        name: "Giày dép & Sneaker",
        categoryId: "e5c1f423-3d67-409a-b201-553467890123",
      },
    ],
    keywords: ["Giày dép & Sneaker", "Giày thể thao"],
    products: [],
  }),
}));

describe("Header search navigation", () => {
  beforeEach(() => {
    localStorage.clear();
    push.mockClear();
  });

  it.each(["", "giày"])(
    "opens the category by ID from suggestions for '%s'",
    async (query) => {
      render(<SiteHeader />);
      const input = screen.getByRole("combobox");
      fireEvent.focus(input);
      if (query) fireEvent.change(input, { target: { value: query } });
      fireEvent.click(
        await screen.findByRole("button", { name: "Giày dép & Sneaker" }),
      );
      expect(push).toHaveBeenCalledWith(
        "/products?categoryId=e5c1f423-3d67-409a-b201-553467890123",
      );
    },
  );

  it("keeps non-category suggestions as keyword searches", async () => {
    render(<SiteHeader />);
    fireEvent.focus(screen.getByRole("combobox"));
    fireEvent.click(
      await screen.findByRole("button", { name: "Giày thể thao" }),
    );
    expect(push).toHaveBeenCalledWith(
      "/products?search=" + encodeURIComponent("Giày thể thao"),
    );
  });
});
