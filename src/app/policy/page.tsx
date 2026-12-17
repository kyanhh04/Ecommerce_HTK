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

import { redirect } from "next/navigation";
import { SELLER_POLICY_DOCUMENTS } from "@/features/seller/seller-policies";

export default async function PolicyPage({
  searchParams,
}: {
  searchParams: Promise<{ doc?: string | string[] }>;
}) {
  const { doc } = await searchParams;
  const key =
    typeof doc === "string" && Object.hasOwn(SELLER_POLICY_DOCUMENTS, doc)
      ? doc
      : "operating-rules";
  redirect(`/policy/${key}`);
}
