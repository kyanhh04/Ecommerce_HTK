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

import { SearchClientView } from "@/features/catalog/search-client-view";

export default async function ProductsPage({
  searchParams,
}: {
  searchParams: Promise<{
    search?: string;
    q?: string;
    categoryId?: string;
    category?: string;
    mode?: string;
    imageQueryId?: string;
    discountedOnly?: string;
    flashSale?: string;
  }>;
}) {
  const params = await searchParams;
  const initialQuery = params.search ?? params.q ?? "";
  const initialCategoryId = params.categoryId ?? params.category ?? null;
  const initialImageQueryId = params.imageQueryId ?? null;
  const initialImageMode =
    params.mode === "image" || Boolean(initialImageQueryId);
  const initialDiscountedOnly =
    params.discountedOnly === "true" ||
    params.discountedOnly === "1" ||
    params.flashSale === "true";

  return (
    <SearchClientView
      initialCategoryId={initialCategoryId}
      initialDiscountedOnly={initialDiscountedOnly}
      initialImageMode={initialImageMode}
      initialImageQueryId={initialImageQueryId}
      initialSearchQuery={initialQuery}
    />
  );
}
