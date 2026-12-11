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
  ChatAnswer,
  ChatContext,
  ChatConversationSummary,
  ChatHistoryPage,
  ChatInput,
} from "./types";

function createRequestUuid(): string {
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

function normalizeAsciiVi(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/đ/g, "d")
    .replace(/\b(?:free\s*ship|fre\s*ship|freship|freesip)\b/g, "freeship")
    .replace(/\b(?:vaucher|vocher|vourcher|voucer)\b/g, "voucher")
    .replace(/\b(?:blutooth|blutut|bluethooth|bluetoth)\b/g, "bluetooth")
    .replace(/\b(?:khieu\s*lai|kieu\s*nai)\b/g, "khieu nai")
    .replace(/\b(?:doi\s*soac|doi\s*xoat)\b/g, "doi soat")
    .replace(/\b(?:dong\s*kem)\b/g, "dong kiem")
    .replace(/\b(?:han\s*trinh|theo\s*gioi)\b/g, "hanh trinh")
    .replace(/\b(?:bnhiu|bnhieu|bao\s*nhiu)\b/g, "bao nhieu")
    .replace(/\b(?:ko|khg|hong|hok)\b/g, "khong")
    .replace(/\b(?:dc|dk)\b/g, "duoc")
    .replace(/\s+/g, " ")
    .trim();
}

const POLICY_KEYWORDS_ASCII = [
  "doi tra",
  "hoan tien",
  "bao hanh",
  "chinh hang",
  "hang gia",
  "van chuyen",
  "giao hang",
  "hanh trinh",
  "ma van don",
  "buu cuc",
  "phi ship",
  "freeship",
  "thanh toan",
  "cod",
  "vietqr",
  "momo",
  "vnpay",
  "dong kiem",
  "chinh sach",
  "bao mat",
  "khieu nai",
  "huy don",
  "voucher",
  "ma giam",
  "khuyen mai",
  "uu dai",
  "cong don",
  "ap gop",
  "tai khoan",
  "dang nhap",
  "dang ky",
  "mat khau",
  "dia chi nhan",
  "tra cuu don",
  "mo shop",
  "mo gian hang",
  "nguoi ban",
  "tao van don",
  "in phieu",
  "doi soat",
  "chon size",
  "bang size",
  "bao quan",
  "nhan tin",
  "hotline",
  "lien he",
  "cskh",
  "tim bang hinh anh",
  "tim kiem bang anh",
  "xin chao",
  "chao shop",
  "chao ban",
  "ban la ai",
  "lam duoc gi",
  "giup duoc gi",
  "ho tro nhung gi",
  "ho tro gi",
  "return",
  "refund",
  "shipping",
  "delivery",
  "track",
  "tracking",
  "how to",
  "order status",
  "cancel order",
  "policy",
  "warranty",
  "payment",
  "coupon",
  "loyalty",
  "points",
  "account",
  "seller",
  "open a shop",
  "size guide",
  "contact",
];

const SIMILAR_PRODUCT_KEYWORDS_ASCII = [
  "tuong tu",
  "giong",
  "lien quan",
  "khac cung loai",
  "cung phan khuc",
  "similar",
  "related",
  "alternative",
];

const ORDER_LOOKUP_KEYWORDS_ASCII = [
  "don hang",
  "ma don",
  "order",
  "checkout",
];

const UUID_PATTERN =
  /([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/i;
const PRODUCT_PATH_PATTERN =
  /^\/products\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;

function cleanSearchQuery(raw: string): string {
  const cleaned = raw
    .replace(
      /^(?:xin\s+ch[aà]o[,!\s]*|ch[aà]o\s+(?:b[aạ]n|shop|ad)[,!\s]*)?(?:b[aạ]n\s+[oơ]i\s+|shop\s+[oơ]i\s+)?(?:t[iì]m\s+gi[uú]p\s+(?:m[iì]nh|t[oô]i|em)|t[iì]m\s+cho\s+(?:m[iì]nh|t[oô]i|em)|g[oợ]i\s+[yý]\s+gi[uú]p\s+(?:m[iì]nh|t[oô]i|em)|g[oợ]i\s+[yý]\s+cho\s+(?:m[iì]nh|t[oô]i|em)|t[uư]\s+v[aấ]n\s+gi[uú]p\s+(?:m[iì]nh|t[oô]i|em)|t[uư]\s+v[aấ]n\s+cho\s+(?:m[iì]nh|t[oô]i|em)|cho\s+(?:m[iì]nh|t[oô]i|em)\s+(?:h[oỏ]i|xem|t[iì]m)|m[iì]nh\s+(?:mu[oố]n|c[aầ]n|[dđ]ang)\s+(?:t[iì]m|mua|xem)|s[aà]n\s+c[oó]\s+b[aá]n|shop\s+c[oó]\s+b[aá]n|t[iì]m\s+ki[eế]m|t[iì]m|g[oợ]i\s+[yý]|t[uư]\s+v[aấ]n)\s+/i,
      "",
    )
    .replace(/[?!.]+$/g, "")
    .trim();
  return (cleaned.length >= 2 ? cleaned : raw.trim()).slice(0, 100);
}

export function detectChatContext(
  message: string,
  preferredMode: "auto" | "search" | "policy" = "auto",
  options?: { pathname?: string; isAuthenticated?: boolean },
): ChatContext {
  const rawQuery = message.trim().slice(0, 100);
  const searchQuery = cleanSearchQuery(message);
  if (preferredMode === "search") {
    return { type: "search", query: searchQuery };
  }
  if (preferredMode === "policy") {
    return { type: "policy", query: rawQuery };
  }
  const ascii = normalizeAsciiVi(message);

  if (options?.isAuthenticated) {
    const uuidMatch = message.match(UUID_PATTERN);
    if (
      uuidMatch &&
      ORDER_LOOKUP_KEYWORDS_ASCII.some((kw) => ascii.includes(kw))
    ) {
      return { type: "order", checkoutId: uuidMatch[1] };
    }
  }

  if (options?.pathname) {
    const productMatch = options.pathname.match(PRODUCT_PATH_PATTERN);
    if (
      productMatch &&
      SIMILAR_PRODUCT_KEYWORDS_ASCII.some((kw) => ascii.includes(kw))
    ) {
      return { type: "recommendation", productId: productMatch[1] };
    }
  }

  if (
    ascii === "hi" ||
    ascii === "hello" ||
    ascii === "chao" ||
    ascii === "alo" ||
    POLICY_KEYWORDS_ASCII.some((kw) => ascii.includes(kw))
  ) {
    return { type: "policy", query: rawQuery };
  }
  return { type: "search", query: searchQuery };
}

export async function sendChatbotMessage(params: {
  message: string;
  mode?: "auto" | "search" | "policy";
  conversationId?: string | null;
  pathname?: string;
  locale?: "vi" | "en";
}): Promise<ChatAnswer> {
  const session = getStoredSession();
  const isAuthenticated = hasAuthSession(session);
  const accessToken = getSessionAccessToken(session);
  const trimmed = params.message.trim();
  const payload: ChatInput = {
    message: trimmed,
    context: detectChatContext(trimmed, params.mode ?? "auto", {
      pathname: params.pathname,
      isAuthenticated,
    }),
  };

  if (isAuthenticated) {
    payload.clientRequestId = createRequestUuid();
    if (params.conversationId) {
      payload.conversationId = params.conversationId;
    }
  }

  return gatewayRequest<ChatAnswer>("/v1/chatbot-requests", {
    method: "POST",
    ...(accessToken ? { accessToken } : {}),
    headers: params.locale ? { "Accept-Language": params.locale } : undefined,
    body: JSON.stringify(payload),
  });
}

export function hasChatbotAuthSession(): boolean {
  return hasAuthSession(getStoredSession());
}

export async function listChatbotConversations(): Promise<
  ChatConversationSummary[]
> {
  const session = getStoredSession();
  if (!hasAuthSession(session)) return [];
  const accessToken = getSessionAccessToken(session);
  const rows = await gatewayRequest<ChatConversationSummary[]>(
    "/v1/chatbot-conversations",
    accessToken ? { accessToken } : {},
  );
  return Array.isArray(rows) ? rows : [];
}

export async function getChatbotConversationDetail(
  conversationId: string,
  before?: number,
): Promise<ChatHistoryPage> {
  const session = getStoredSession();
  if (!hasAuthSession(session)) {
    throw new Error("Vui lòng đăng nhập để xem lịch sử trò chuyện.");
  }
  const accessToken = getSessionAccessToken(session);
  const suffix =
    before !== undefined ? `?before=${encodeURIComponent(String(before))}` : "";
  return gatewayRequest<ChatHistoryPage>(
    `/v1/chatbot-conversations/${encodeURIComponent(conversationId)}${suffix}`,
    accessToken ? { accessToken } : {},
  );
}

export async function deleteChatbotConversation(
  conversationId: string,
): Promise<void> {
  const session = getStoredSession();
  if (!hasAuthSession(session)) {
    throw new Error("Vui lòng đăng nhập để xóa lịch sử trò chuyện.");
  }
  const accessToken = getSessionAccessToken(session);
  await gatewayRequest<{ deleted: boolean }>(
    `/v1/chatbot-conversations/${encodeURIComponent(conversationId)}`,
    {
      method: "DELETE",
      ...(accessToken ? { accessToken } : {}),
    },
  );
}
