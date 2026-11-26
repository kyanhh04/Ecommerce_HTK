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

export type ChatContext =
  | { type: "policy"; query: string }
  | { type: "search"; query: string }
  | { type: "recommendation"; productId: string }
  | { type: "order"; checkoutId: string };

export interface ChatInput {
  message: string;
  clientRequestId?: string;
  conversationId?: string;
  context: ChatContext;
}

export interface ChatSource {
  key: string;
  version: string;
  contentHash: string;
  title: string;
  excerpt: string;
  href: string;
}

export interface ChatProduct {
  productId: string;
  name: string;
  minPriceVnd: number;
  href: string;
}

export interface ChatOrder {
  checkoutId: string;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod: string | null;
  shopOrders: { shopOrderId: string; status: string }[];
}

export interface ChatAnswer {
  requestId: string;
  conversationId: string | null;
  answer: string;
  answerKey: string;
  sources: ChatSource[];
  products: ChatProduct[];
  order: ChatOrder | null;
  provider: "mock" | "gemini";
  providerVersion: string;
  promptVersion: string;
  asOf: string;
  replayed: boolean;
}

export interface ChatWidgetTurn {
  id: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
  answer?: ChatAnswer;
  isError?: boolean;
}

export interface ChatConversationSummary {
  id: string;
  createdAt: string;
  expiresAt: string;
  revision: number;
  previewText?: string;
}

export interface ChatHistoryPage {
  items: {
    message: string;
    answer: ChatAnswer;
    createdAt: string;
  }[];
  nextCursor: number | null;
}

