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

import { notFound } from "next/navigation";
import {
  SELLER_POLICY_DOCUMENTS,
  type SellerPolicyKey,
} from "@/features/seller/seller-policies";
import { PolicyReader } from "../policy-reader";

type Props = { params: Promise<{ doc: string }> };

export function generateStaticParams() {
  return Object.keys(SELLER_POLICY_DOCUMENTS).map((doc) => ({ doc }));
}

async function getDocument({ params }: Props) {
  const { doc } = await params;
  if (!Object.hasOwn(SELLER_POLICY_DOCUMENTS, doc)) notFound();
  return SELLER_POLICY_DOCUMENTS[doc as SellerPolicyKey];
}

export async function generateMetadata(props: Props) {
  const doc = await getDocument(props);
  return { title: doc.title.vi + " | HTK Shop", description: doc.subtitle.vi };
}

export default async function PolicyPage(props: Props) {
  return <PolicyReader doc={await getDocument(props)} />;
}
