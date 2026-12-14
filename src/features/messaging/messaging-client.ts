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

import { gatewayRequest } from "@/lib/api/client";
import {
  getSessionAccessToken,
  getStoredSession,
  hasAuthSession,
} from "@/features/user/auth-client";
import type {
  ChatConversation,
  ChatMessage,
  MessageContext,
  ShopChatLinkParams,
} from "./types";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function createClientMessageId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function buildShopChatHref(params: ShopChatLinkParams): string {
  const query = new URLSearchParams();
  if (params.shopId) query.set("shopId", params.shopId);
  if (params.shopName) query.set("shopName", params.shopName);
  if (params.shopSlug) query.set("shopSlug", params.shopSlug);
  if (params.productId) query.set("productId", params.productId);
  if (params.productName) query.set("productName", params.productName);
  if (typeof params.productPriceVnd === "number" && params.productPriceVnd > 0) {
    query.set("productPrice", String(params.productPriceVnd));
  }
  if (params.productImageUrl) {
    query.set("productImage", params.productImageUrl);
  }
  if (params.orderId) query.set("orderId", params.orderId);
  const qs = query.toString();
  return qs ? `/messages?${qs}` : "/messages";
}

function requireMessagingSession(): string | undefined {
  const session = getStoredSession();
  if (!hasAuthSession(session)) {
    throw new Error("Vui lòng đăng nhập để sử dụng tính năng trò chuyện.");
  }
  return getSessionAccessToken(session);
}

export function isChatUuid(value: string): boolean {
  return UUID_REGEX.test(value);
}

export function normalizeMessageContext(
  context: MessageContext = { type: "NONE" },
): MessageContext {
  if (context.type === "PRODUCT" && isChatUuid(context.productId)) {
    return { type: "PRODUCT", productId: context.productId };
  }
  if (context.type === "SHOP_ORDER" && isChatUuid(context.shopOrderId)) {
    return { type: "SHOP_ORDER", shopOrderId: context.shopOrderId };
  }
  return { type: "NONE" };
}

function isUuid(value: string): boolean {
  return isChatUuid(value);
}

const MAX_MESSAGING_PAGE_LIMIT = 50;

function clampPageLimit(limit: number, fallback: number): number {
  if (!Number.isFinite(limit)) return fallback;
  return Math.min(MAX_MESSAGING_PAGE_LIMIT, Math.max(1, Math.trunc(limit)));
}

// ---------------------------------------------------------------------------
// Real Gateway Messaging API calls (/v1/messaging/conversations)
// ---------------------------------------------------------------------------

export async function listGatewayConversations(
  mode: "customer" | "shop" = "customer",
  limit = 30,
): Promise<{ items: ChatConversation[]; nextCursor: string | null }> {
  const accessToken = requireMessagingSession();
  const safeLimit = clampPageLimit(limit, 30);
  return gatewayRequest<{
    items: ChatConversation[];
    nextCursor: string | null;
  }>(`/v1/messaging/conversations?mode=${mode}&limit=${safeLimit}`, {
    ...(accessToken ? { accessToken } : {}),
  });
}

export async function openGatewayConversation(
  shopId: string,
): Promise<ChatConversation> {
  const accessToken = requireMessagingSession();
  if (!isUuid(shopId)) {
    throw new Error("Mã gian hàng không hợp lệ.");
  }
  return gatewayRequest<ChatConversation>("/v1/messaging/conversations", {
    method: "POST",
    ...(accessToken ? { accessToken } : {}),
    body: JSON.stringify({ shopId }),
  });
}

export async function listGatewayMessages(
  conversationId: string,
  limit = 50,
): Promise<ChatMessage[]> {
  const accessToken = requireMessagingSession();
  const safeLimit = clampPageLimit(limit, 50);
  const res = await gatewayRequest<{
    items: ChatMessage[];
    nextSequence: number | null;
    direction: string;
  }>(
    `/v1/messaging/conversations/${encodeURIComponent(conversationId)}/messages?limit=${safeLimit}`,
    { ...(accessToken ? { accessToken } : {}),
    },
  );
  const items = Array.isArray(res?.items) ? res.items : [];
  return [...items].sort((a, b) => a.sequence - b.sequence);
}

export async function sendGatewayMessage(
  conversationId: string,
  text: string,
  context: MessageContext = { type: "NONE" },
  clientMessageIdOverride?: string,
): Promise<ChatMessage> {
  const accessToken = requireMessagingSession();
  const normalizedContext = normalizeMessageContext(context);

  const res = await gatewayRequest<{
    message: ChatMessage;
    replayed: boolean;
    status: string;
  }>(
    `/v1/messaging/conversations/${encodeURIComponent(conversationId)}/messages`,
    {
      method: "POST",
      ...(accessToken ? { accessToken } : {}),
      body: JSON.stringify({
        clientMessageId: clientMessageIdOverride || createClientMessageId(),
        text,
        context: normalizedContext,
      }),
    },
  );
  if (!res?.message) {
    throw new Error("Không nhận được phản hồi tin nhắn từ máy chủ.");
  }
  return res.message;
}

export async function markGatewayConversationRead(
  conversationId: string,
  sequence: number,
): Promise<void> {
  const session = getStoredSession();
  if (!hasAuthSession(session) || !isUuid(conversationId) || sequence <= 0) return;
  const accessToken = getSessionAccessToken(session);
  try {
    await gatewayRequest(
      `/v1/messaging/conversations/${encodeURIComponent(conversationId)}/receipts`,
      {
        method: "POST",
        ...(accessToken ? { accessToken } : {}),
        body: JSON.stringify({ type: "read", sequence }),
      },
    );
  } catch {
    // non-fatal receipt sync
  }
}
