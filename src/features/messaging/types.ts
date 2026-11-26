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

export type MessageContext =
  | { type: "NONE" }
  | { type: "PRODUCT"; productId: string }
  | { type: "SHOP_ORDER"; shopOrderId: string };

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderRole?: "customer" | "shop" | "system";
  sequence: number;
  text: string;
  context: MessageContext;
  createdAt: string;
  expiresAt?: string;
  imageUrl?: string | null;
}

export interface ChatConversation {
  id: string;
  customerId: string;
  shopId: string;
  lastSequence: number;
  customerRead: number;
  customerDelivered: number;
  shopRead: number;
  shopDelivered: number;
  updatedAt: string;
  unreadCount: number;
}

export interface LinkedOrderSummary {
  shopOrderId: string;
  orderCode: string;
  status: string;
  paymentStatus: string;
  paymentMethod: string;
  shopTotalVnd: number;
  itemName: string;
  itemQuantity: number;
  itemImageUrl: string | null;
  statusLabel: string;
  latestNote: string;
  latestTime: string;
}

export interface LinkedProductSummary {
  productId: string;
  name: string;
  priceVnd: number;
  imageUrl: string | null;
}

export interface EnrichedConversation extends ChatConversation {
  shopName: string;
  shopSlug: string;
  shopLogoUrl: string | null;
  shopBadge?: string | null;
  shopRating: number | null;
  shopRatingCount: number;
  shopFollowerCount: number;
  shopStatusText: string;
  isOnline: boolean;
  lastMessagePreview: string;
  linkedOrder?: LinkedOrderSummary | null;
  linkedProduct?: LinkedProductSummary | null;
}

export interface ShopChatLinkParams {
  shopId: string;
  shopName?: string;
  shopSlug?: string;
  productId?: string;
  productName?: string;
  productPriceVnd?: number;
  productImageUrl?: string;
  orderId?: string;
}
