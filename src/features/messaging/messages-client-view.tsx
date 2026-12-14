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

"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  fetchFollowedShopIds,
  fetchPublicShops,
  followShop,
  unfollowShop,
  type PublicShopRecord,
} from "@/features/shop/shop-storefront-client";
import { getProduct } from "@/features/catalog/data";
import { getOrders } from "@/features/order/data";
import type { ShopOrderSummary } from "@/features/order/types";
import {
  getSessionAccessToken,
  getStoredSession,
  hasAuthSession,
} from "@/features/user/auth-client";
import { isAdminSession } from "@/features/user/role-policy";
import { useIsAdminSession } from "@/features/user/use-role-policy";
import { formatVnd } from "@/lib/format";
import { toast as globalToast } from "@/lib/toast";
import { useI18n } from "@/lib/i18n/client";
import {
  listGatewayConversations,
  listGatewayMessages,
  markGatewayConversationRead,
  openGatewayConversation,
} from "./messaging-client";
import {
  type SyncRequiredPayload,
  type TypingEventPayload,
  useMessagingSocket,
} from "./messaging-socket";
import type {
  ChatMessage,
  EnrichedConversation,
  LinkedOrderSummary,
  LinkedProductSummary,
  MessageContext,
} from "./types";
import "@/styles/messages.css";

const QUICK_REPLIES_VI = [
  "Hàng còn không shop?",
  "Khi nào giao đến nơi?",
  "Phí ship thế nào shop?",
];

const QUICK_REPLIES_EN = [
  "Is this item in stock?",
  "When will my order arrive?",
  "How much is shipping?",
];

function formatRelativeTime(iso: string, locale: "vi" | "en"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return locale === "en" ? "Now" : "Vừa xong";
  if (diffMin < 60) return locale === "en" ? `${diffMin}m` : `${diffMin}p`;
  const isSameDay =
    date.getDate() === now.getDate() &&
    date.getMonth() === now.getMonth() &&
    date.getFullYear() === now.getFullYear();
  if (isSameDay) {
    return date.toLocaleTimeString(locale === "en" ? "en-US" : "vi-VN", {
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    });
  }
  const diffDays = Math.floor(diffMs / (24 * 3600 * 1000));
  if (diffDays === 1) return locale === "en" ? "Yesterday" : "Hôm qua";
  if (diffDays < 7) {
    return locale === "en" ? `${diffDays}d` : `${diffDays} ngày`;
  }
  return date.toLocaleDateString(locale === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
  });
}

function formatClock(iso: string, locale: "vi" | "en"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString(locale === "en" ? "en-US" : "vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

function mapOrderStatusLabel(status: string, locale: "vi" | "en"): string {
  const normalized = status.toUpperCase();
  if (normalized === "SHIPPING" || normalized === "IN_TRANSIT") {
    return locale === "en" ? "In transit" : "Đang giao";
  }
  if (normalized === "DELIVERED" || normalized === "COMPLETED") {
    return locale === "en" ? "Delivered" : "Đã giao";
  }
  if (normalized === "CANCELLED") {
    return locale === "en" ? "Cancelled" : "Đã hủy";
  }
  if (normalized === "CONFIRMED" || normalized === "PROCESSING" || normalized === "PACKING") {
    return locale === "en" ? "Preparing" : "Đang chuẩn bị";
  }
  return locale === "en" ? "Pending" : "Chờ xác nhận";
}

function mapPaymentStatusLabel(status: string, locale: "vi" | "en"): string {
  const normalized = (status || "").toUpperCase();
  if (normalized === "PAID" || normalized === "COMPLETED") {
    return locale === "en" ? "Paid" : "Đã thanh toán";
  }
  if (normalized === "FAILED" || normalized === "CANCELLED") {
    return locale === "en" ? "Cancelled" : "Đã hủy";
  }
  return locale === "en" ? "Pending payment" : "Chờ thanh toán";
}

function mapPaymentMethodLabel(
  method: string | null | undefined,
  locale: "vi" | "en",
): string {
  const normalized = (method || "COD").toUpperCase();
  if (normalized === "COD") {
    return locale === "en" ? "Cash on delivery (COD)" : "Thu hộ COD khi nhận";
  }
  if (normalized === "BANK_TRANSFER") {
    return locale === "en" ? "Bank transfer" : "Chuyển khoản ngân hàng";
  }
  if (normalized === "VNPAY") return "VNPay";
  if (normalized === "MOMO") return "MoMo";
  return normalized;
}

function toLinkedOrder(
  order: ShopOrderSummary,
  locale: "vi" | "en",
): LinkedOrderSummary {
  const firstItem = order.items?.[0];
  const shortCode = `#${order.shopOrderId.slice(0, 8).toUpperCase()}`;
  const latestHistory = order.history?.at(-1);
  const statusLabel = mapOrderStatusLabel(order.status, locale);
  return {
    shopOrderId: order.shopOrderId,
    orderCode: shortCode,
    status: order.status,
    paymentStatus: mapPaymentStatusLabel(order.paymentStatus, locale),
    paymentMethod: mapPaymentMethodLabel(order.paymentMethod, locale),
    shopTotalVnd: order.shopTotalVnd,
    itemName:
      firstItem?.productName ||
      (locale === "en" ? `Order ${shortCode}` : `Đơn hàng ${shortCode}`),
    itemQuantity: firstItem?.quantity ?? 1,
    itemImageUrl: firstItem?.imageUrl || null,
    statusLabel,
    latestNote: latestHistory
      ? `${mapOrderStatusLabel(latestHistory.toStatus, locale)} - ${formatRelativeTime(latestHistory.occurredAt, locale)}`
      : `${statusLabel} - ${formatRelativeTime(order.createdAt, locale)}`,
    latestTime: formatClock(
      latestHistory?.occurredAt || order.createdAt,
      locale,
    ),
  };
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "S";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export function MessagesClientView() {
  const { locale } = useI18n();
  const isAdmin = useIsAdminSession();
  const tx = useCallback(
    (vi: string, en: string) => (locale === "en" ? en : vi),
    [locale],
  );
  const searchParams = useSearchParams();

  const paramShopId = searchParams.get("shopId")?.trim() || "";
  const paramShopName = searchParams.get("shopName")?.trim() || "";
  const paramShopSlug = searchParams.get("shopSlug")?.trim() || "";
  const paramProductId = searchParams.get("productId")?.trim() || "";
  const paramProductName = searchParams.get("productName")?.trim() || "";
  const paramProductPrice = Number(searchParams.get("productPrice") || "0");
  const paramProductImage = searchParams.get("productImage")?.trim() || "";
  const paramOrderId = searchParams.get("orderId")?.trim() || "";

  const [conversations, setConversations] = useState<EnrichedConversation[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [ordersById, setOrdersById] = useState<Record<string, LinkedOrderSummary>>({});
  const [productsById, setProductsById] = useState<Record<string, LinkedProductSummary>>({});
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [isLoadingList, setIsLoadingList] = useState(true);
  const [isLoadingMessages, setIsLoadingMessages] = useState(false);
  const [isUnauthenticated, setIsUnauthenticated] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState("");
  const [filterMode, setFilterMode] = useState<"all" | "unread">("all");
  const [composerText, setComposerText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [followedIds, setFollowedIds] = useState<string[]>([]);
  const [mobileShowThread, setMobileShowThread] = useState(Boolean(paramShopId));
  const [reloadNonce, setReloadNonce] = useState(0);
  const [peerTyping, setPeerTyping] = useState<TypingEventPayload | null>(null);

  const streamContainerRef = useRef<HTMLDivElement>(null);
  const fetchedProductIdsRef = useRef<Set<string>>(new Set());
  const typingTimerRef = useRef<number | null>(null);
  const hasLoadedOnceRef = useRef(false);
  const sendReceiptRef = useRef<
    (conversationId: string, type: "read" | "delivered", sequence: number) => void
  >((convId, _type, seq) => {
    void markGatewayConversationRead(convId, seq);
  });

  const currentUserId = getStoredSession()?.user?.userId || "";

  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    globalToast.show(msg);
  }, []);

  const loadWorkspace = useCallback(
    async (silent = false) => {
      if (!silent) {
        setIsLoadingList(true);
        setLoadError(null);
      }

      const session = getStoredSession();
      if (!hasAuthSession(session)) {
        setIsUnauthenticated(true);
        setConversations([]);
        if (!silent) setIsLoadingList(false);
        return;
      }
      setIsUnauthenticated(false);
      const accessToken = getSessionAccessToken(session);

      try {
        const [shops, gatewayList, ordersRes, followedShopIds, queryProduct] =
          await Promise.all([
            fetchPublicShops().catch(() => [] as PublicShopRecord[]),
            listGatewayConversations("customer", 30),
            isAdminSession(session)
              ? Promise.resolve(null)
              : getOrders(accessToken, 1, 50).catch(() => null),
            typeof fetchFollowedShopIds === "function"
              ? fetchFollowedShopIds(accessToken).catch(
                  () => [] as string[],
                )
              : Promise.resolve([] as string[]),
            paramProductId && (!paramProductName || !paramProductImage || !(paramProductPrice > 0))
              ? getProduct(paramProductId).catch(() => null)
              : Promise.resolve(null),
          ]);

        const shopMap = new Map<string, PublicShopRecord>();
        for (const s of shops) {
          shopMap.set(s.id, s);
          if (s.slug) shopMap.set(s.slug, s);
        }

        const orderByShopId = new Map<string, LinkedOrderSummary>();
        const orderIdRecord: Record<string, LinkedOrderSummary> = {};
        for (const ord of ordersRes?.items ?? []) {
          const mapped = toLinkedOrder(ord, locale);
          orderIdRecord[ord.shopOrderId] = mapped;
          if (!orderByShopId.has(ord.shopId)) {
            orderByShopId.set(ord.shopId, mapped);
          }
        }
        setOrdersById(orderIdRecord);

        const resolvedProductPrice =
          queryProduct?.minPriceVnd ??
          (Number.isFinite(paramProductPrice) && paramProductPrice > 0
            ? paramProductPrice
            : 0);
        const resolvedProductName = queryProduct?.name || paramProductName;
        const resolvedProductImage =
          queryProduct?.imageUrls?.[0] || paramProductImage || null;

        const linkedProductFromQuery: LinkedProductSummary | null =
          paramProductId && resolvedProductName
            ? {
                productId: paramProductId,
                name: resolvedProductName,
                priceVnd: resolvedProductPrice,
                imageUrl: resolvedProductImage,
              }
            : null;

        if (linkedProductFromQuery) {
          fetchedProductIdsRef.current.add(linkedProductFromQuery.productId);
          setProductsById((prev) => ({
            ...prev,
            [linkedProductFromQuery.productId]: linkedProductFromQuery,
          }));
        }

        const rawConversations = [...(gatewayList.items ?? [])];
        let targetConversationId: string | null = null;

        if (!silent && paramShopId) {
          const matchedShop =
            shopMap.get(paramShopId) ||
            (paramShopSlug ? shopMap.get(paramShopSlug) : undefined);
          const resolvedShopId = matchedShop?.id || paramShopId;
          const existing = rawConversations.find(
            (c) => c.shopId === resolvedShopId,
          );
          if (existing) {
            targetConversationId = existing.id;
          } else {
            try {
              const opened = await openGatewayConversation(resolvedShopId);
              rawConversations.unshift(opened);
              targetConversationId = opened.id;
            } catch (openErr) {
              showToast(
                openErr instanceof Error
                  ? openErr.message
                  : tx(
                      "Không thể mở cuộc trò chuyện với cửa hàng này.",
                      "Unable to open conversation with this shop.",
                    ),
              );
            }
          }
        }

        const previewEntries = await Promise.all(
          rawConversations.map(async (conv) => {
            try {
              const latest = await listGatewayMessages(conv.id, 1);
              return [conv.id, latest.at(-1)?.text ?? ""] as const;
            } catch {
              return [conv.id, ""] as const;
            }
          }),
        );
        const previewMap = new Map<string, string>(previewEntries);

        const enrichedList: EnrichedConversation[] = rawConversations
          .map((conv) => {
            const matchedShop = shopMap.get(conv.shopId);
            const resolvedName =
              matchedShop?.name ||
              (conv.shopId === paramShopId && paramShopName
                ? paramShopName
                : `${tx("Gian hàng", "Shop")} #${conv.shopId.slice(0, 8)}`);
            const resolvedSlug =
              matchedShop?.slug ||
              (conv.shopId === paramShopId && paramShopSlug
                ? paramShopSlug
                : conv.shopId);

            const isShopActive = matchedShop?.status === "ACTIVE";
            const shopRating =
              typeof matchedShop?.ratingAvg === "number" &&
              matchedShop.ratingAvg > 0
                ? matchedShop.ratingAvg
                : null;

            return {
              ...conv,
              shopName: resolvedName,
              shopSlug: resolvedSlug,
              shopLogoUrl: matchedShop?.logoUrl ?? null,
              shopBadge: matchedShop?.verifiedAt
                ? tx("Gian hàng xác thực", "Verified shop")
                : null,
              shopRating,
              shopRatingCount:
                typeof matchedShop?.ratingCount === "number"
                  ? matchedShop.ratingCount
                  : 0,
              shopFollowerCount:
                typeof matchedShop?.followerCount === "number"
                  ? matchedShop.followerCount
                  : 0,
              shopStatusText: isShopActive
                ? tx("Đang hoạt động", "Active store")
                : matchedShop?.status || tx("Gian hàng", "Store"),
              isOnline: isShopActive,
              lastMessagePreview:
                previewMap.get(conv.id) ||
                tx("Chưa có tin nhắn nào", "No messages yet"),
              linkedOrder:
                (paramOrderId && conv.shopId === paramShopId
                  ? orderIdRecord[paramOrderId]
                  : undefined) ||
                orderByShopId.get(conv.shopId) ||
                null,
              linkedProduct:
                conv.shopId === paramShopId ? linkedProductFromQuery : null,
            };
          })
          .sort(
            (a, b) =>
              new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
          );

        setConversations(enrichedList);
        setFollowedIds(followedShopIds);
        setSelectedId((prev) => {
          if (targetConversationId) return targetConversationId;
          if (prev && enrichedList.some((c) => c.id === prev)) return prev;
          return enrichedList[0]?.id ?? null;
        });
        if (!silent && paramShopId && targetConversationId) {
          setMobileShowThread(true);
        }
        hasLoadedOnceRef.current = true;
      } catch (err) {
        if (!silent) {
          setLoadError(
            err instanceof Error
              ? err.message
              : tx(
                  "Không thể tải danh sách trò chuyện từ máy chủ. Vui lòng thử lại.",
                  "Unable to load conversations from server. Please try again.",
                ),
          );
        }
      } finally {
        if (!silent) setIsLoadingList(false);
      }
    },
    [
      locale,
      paramOrderId,
      paramProductId,
      paramProductImage,
      paramProductName,
      paramProductPrice,
      paramShopId,
      paramShopName,
      paramShopSlug,
      showToast,
      tx,
    ],
  );

  // Initial load for conversations (polling runs only as fallback when WebSocket is disconnected)
  useEffect(() => {
    let active = true;
    const boot = async () => {
      await Promise.resolve();
      if (active) await loadWorkspace(false);
    };
    void boot();
    return () => {
      active = false;
    };
  }, [loadWorkspace, reloadNonce]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === selectedId) ?? null,
    [conversations, selectedId],
  );

  const activeConversationId = activeConversation?.id ?? null;
  const activeConversationLastSeq = activeConversation?.lastSequence ?? 0;
  const activeConversationReadSeq = activeConversation?.customerRead ?? 0;

  const activeLastSeqRef = useRef(activeConversationLastSeq);
  const activeReadSeqRef = useRef(activeConversationReadSeq);
  useEffect(() => {
    activeLastSeqRef.current = activeConversationLastSeq;
    activeReadSeqRef.current = activeConversationReadSeq;
  }, [activeConversationLastSeq, activeConversationReadSeq]);

  const loadThreadMessages = useCallback(
    async (convId: string, lastSeq: number, readSeq: number, silent = false) => {
      if (!silent) setIsLoadingMessages(true);
      try {
        const loaded = await listGatewayMessages(convId, 50);
        setMessages(loaded);

        if (lastSeq > readSeq) {
          sendReceiptRef.current(convId, "read", lastSeq);
        }

        const lastMsg = loaded.at(-1);
        setConversations((prev) =>
          prev.map((item) =>
            item.id === convId
              ? {
                  ...item,
                  unreadCount: 0,
                  customerRead: Math.max(item.customerRead, lastSeq),
                  lastMessagePreview: lastMsg?.text || item.lastMessagePreview,
                }
              : item,
          ),
        );
      } catch (err) {
        if (!silent) {
          showToast(
            err instanceof Error
              ? err.message
              : tx(
                  "Không thể tải lịch sử tin nhắn.",
                  "Unable to load message history.",
                ),
          );
        }
      } finally {
        if (!silent) setIsLoadingMessages(false);
      }
    },
    [showToast, tx],
  );

  const handleSocketMessageCreated = useCallback(
    (msg: ChatMessage) => {
      const isCurrentThread = msg.conversationId === activeConversationId;
      const isFromPeer = !currentUserId || msg.senderId !== currentUserId;

      if (isCurrentThread) {
        setMessages((prev) => {
          if (prev.some((m) => m.id === msg.id)) return prev;
          return [...prev, msg].sort((a, b) => a.sequence - b.sequence);
        });
        if (isFromPeer) {
          setPeerTyping((prev) =>
            prev?.conversationId === msg.conversationId ? null : prev,
          );
          sendReceiptRef.current(msg.conversationId, "read", msg.sequence);
        }
        requestAnimationFrame(() => {
          const el = streamContainerRef.current;
          if (el) {
            el.scrollTop = el.scrollHeight;
          }
        });
      }

      setConversations((prev) => {
        if (!prev.some((c) => c.id === msg.conversationId)) {
          void loadWorkspace(true);
          return prev;
        }
        return prev
          .map((item) =>
            item.id === msg.conversationId
              ? {
                  ...item,
                  lastSequence: Math.max(item.lastSequence, msg.sequence),
                  customerRead:
                    isCurrentThread && isFromPeer
                      ? Math.max(item.customerRead, msg.sequence)
                      : item.customerRead,
                  updatedAt: msg.createdAt,
                  lastMessagePreview: msg.text,
                  unreadCount: isCurrentThread
                    ? 0
                    : isFromPeer
                      ? item.unreadCount + 1
                      : item.unreadCount,
                }
              : item,
          )
          .sort(
            (a, b) =>
              new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
          );
      });
    },
    [activeConversationId, currentUserId, loadWorkspace],
  );

  const handleSocketConversationUpdated = useCallback(
    (updated: import("./types").ChatConversation) => {
      setConversations((prev) => {
        if (!prev.some((c) => c.id === updated.id)) {
          void loadWorkspace(true);
          return prev;
        }
        return prev
          .map((item) =>
            item.id === updated.id
              ? {
                  ...item,
                  lastSequence: Math.max(item.lastSequence, updated.lastSequence),
                  customerRead: Math.max(item.customerRead, updated.customerRead),
                  customerDelivered: Math.max(
                    item.customerDelivered,
                    updated.customerDelivered,
                  ),
                  shopRead: Math.max(item.shopRead, updated.shopRead),
                  shopDelivered: Math.max(
                    item.shopDelivered,
                    updated.shopDelivered,
                  ),
                  updatedAt: updated.updatedAt,
                  unreadCount:
                    updated.id === activeConversationId ? 0 : updated.unreadCount,
                }
              : item,
          )
          .sort(
            (a, b) =>
              new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
          );
      });
    },
    [activeConversationId, loadWorkspace],
  );

  const handleSocketTyping = useCallback(
    (event: TypingEventPayload) => {
      if (!activeConversationId || event.conversationId !== activeConversationId) {
        return;
      }
      setPeerTyping(event);
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
      const ttl = Math.min(8000, Math.max(1000, event.expiresAt - Date.now()));
      typingTimerRef.current = window.setTimeout(() => {
        setPeerTyping((cur) =>
          cur?.conversationId === event.conversationId &&
          cur.expiresAt === event.expiresAt
            ? null
            : cur,
        );
      }, ttl);
    },
    [activeConversationId],
  );

  const handleSocketSyncRequired = useCallback(
    (event: SyncRequiredPayload) => {
      if (event.reason === "connected" && !hasLoadedOnceRef.current) {
        return;
      }
      void loadWorkspace(true);
      if (
        activeConversationId &&
        (!event.conversationId || event.conversationId === activeConversationId)
      ) {
        void loadThreadMessages(
          activeConversationId,
          activeLastSeqRef.current,
          activeReadSeqRef.current,
          true,
        );
      }
    },
    [activeConversationId, loadThreadMessages, loadWorkspace],
  );

  const {
    isConnected: isSocketConnected,
    sendMessage: socketSendMessage,
    sendReceipt,
    notifyTyping,
  } = useMessagingSocket({
    enabled: !isUnauthenticated && !isAdmin,
    locale,
    activeConversationId,
    onMessageCreated: handleSocketMessageCreated,
    onConversationUpdated: handleSocketConversationUpdated,
    onTyping: handleSocketTyping,
    onSyncRequired: handleSocketSyncRequired,
  });

  useEffect(() => {
    sendReceiptRef.current = sendReceipt;
  }, [sendReceipt]);

  const isPeerTyping = Boolean(
    peerTyping &&
      activeConversationId &&
      peerTyping.conversationId === activeConversationId,
  );

  // Fallback polling for conversation list only when WebSocket is disconnected
  useEffect(() => {
    if (isSocketConnected) return;
    const timer = window.setInterval(() => {
      void loadWorkspace(true);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [isSocketConnected, loadWorkspace]);

  // Initial load when switching active conversation
  useEffect(() => {
    if (!activeConversationId) return;
    let active = true;
    const boot = async () => {
      await Promise.resolve();
      if (active) {
        await loadThreadMessages(
          activeConversationId,
          activeLastSeqRef.current,
          activeReadSeqRef.current,
          false,
        );
      }
    };
    void boot();
    return () => {
      active = false;
    };
  }, [activeConversationId, loadThreadMessages]);

  // Fallback polling for active thread only when WebSocket is disconnected
  useEffect(() => {
    if (!activeConversationId || isSocketConnected) return;
    const timer = window.setInterval(() => {
      void loadThreadMessages(
        activeConversationId,
        activeLastSeqRef.current,
        activeReadSeqRef.current,
        true,
      );
    }, 4000);
    return () => window.clearInterval(timer);
  }, [activeConversationId, isSocketConnected, loadThreadMessages]);

  // Enrich in-chat PRODUCT context bubbles using real catalog API (/v1/products/:id)
  useEffect(() => {
    const missingIds = Array.from(
      new Set(
        messages
          .filter((m) => m.context?.type === "PRODUCT")
          .map((m) => (m.context as { type: "PRODUCT"; productId: string }).productId)
          .filter((id) => Boolean(id) && !fetchedProductIdsRef.current.has(id)),
      ),
    );
    if (missingIds.length === 0) return;

    let active = true;
    for (const id of missingIds) {
      fetchedProductIdsRef.current.add(id);
    }

    void Promise.all(
      missingIds.map(async (id) => {
        const prod = await getProduct(id).catch(() => null);
        return prod
          ? ({
              productId: prod.productId,
              name: prod.name,
              priceVnd: prod.minPriceVnd,
              imageUrl: prod.imageUrls?.[0] || null,
            } satisfies LinkedProductSummary)
          : null;
      }),
    ).then((resolved) => {
      if (!active) return;
      const updates: Record<string, LinkedProductSummary> = {};
      for (const item of resolved) {
        if (item) updates[item.productId] = item;
      }
      if (Object.keys(updates).length > 0) {
        setProductsById((prev) => ({ ...prev, ...updates }));
      }
    });

    return () => {
      active = false;
    };
  }, [messages]);

  const totalUnread = useMemo(
    () => conversations.reduce((sum, item) => sum + (item.unreadCount || 0), 0),
    [conversations],
  );

  const filteredConversations = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    return conversations.filter((conv) => {
      if (filterMode === "unread" && conv.unreadCount <= 0) return false;
      if (!query) return true;
      return (
        conv.shopName.toLowerCase().includes(query) ||
        conv.lastMessagePreview.toLowerCase().includes(query) ||
        (conv.linkedOrder?.itemName.toLowerCase().includes(query) ?? false)
      );
    });
  }, [conversations, filterMode, searchTerm]);

  const handleSendMessage = async (
    textOverride?: string,
    contextOverride?: MessageContext,
  ) => {
    if (!activeConversation || isSending) return;
    const text = (textOverride ?? composerText).trim();
    if (!text) return;

    setIsSending(true);
    setComposerText("");

    const context: MessageContext = contextOverride ?? { type: "NONE" };

    try {
      const sent = await socketSendMessage(
        activeConversation.id,
        text,
        context,
      );

      setMessages((prev) => {
        if (prev.some((m) => m.id === sent.id)) return prev;
        return [...prev, sent];
      });
      requestAnimationFrame(() => {
        const el = streamContainerRef.current;
        if (el) {
          el.scrollTop = el.scrollHeight;
        }
      });

      setConversations((prev) =>
        prev
          .map((item) =>
            item.id === activeConversation.id
              ? {
                  ...item,
                  lastSequence: Math.max(item.lastSequence, sent.sequence),
                  customerRead: Math.max(item.customerRead, sent.sequence),
                  updatedAt: sent.createdAt,
                  lastMessagePreview: sent.text,
                  unreadCount: 0,
                }
              : item,
          )
          .sort(
            (a, b) =>
              new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime(),
          ),
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx(
              "Không thể gửi tin nhắn. Vui lòng thử lại.",
              "Failed to send message. Please try again.",
            ),
      );
      setComposerText(text);
    } finally {
      setIsSending(false);
    }
  };

  const handleToggleFollow = async (shopId: string, shopName: string) => {
    const session = getStoredSession();
    if (!hasAuthSession(session)) {
      showToast(
        tx(
          "Vui lòng đăng nhập để theo dõi gian hàng.",
          "Please sign in to follow this shop.",
        ),
      );
      return;
    }
    const token = getSessionAccessToken(session);
    const currentlyFollowing = followedIds.includes(shopId);
    try {
      const result = currentlyFollowing
        ? await unfollowShop(shopId, token)
        : await followShop(shopId, token);
      setFollowedIds((prev) => {
        const next = new Set(prev);
        if (result.following) {
          next.add(shopId);
        } else {
          next.delete(shopId);
        }
        return Array.from(next);
      });
      showToast(
        result.following
          ? tx(`Đã theo dõi ${shopName}`, `Following ${shopName}`)
          : tx(`Đã bỏ theo dõi ${shopName}`, `Unfollowed ${shopName}`),
      );
    } catch (err) {
      showToast(
        err instanceof Error
          ? err.message
          : tx(
              "Không thể cập nhật trạng thái theo dõi.",
              "Unable to update follow status.",
            ),
      );
    }
  };

  const quickReplies = locale === "en" ? QUICK_REPLIES_EN : QUICK_REPLIES_VI;
  const isFollowingActive = activeConversation
    ? followedIds.includes(activeConversation.shopId)
    : false;

  if (isUnauthenticated) {
    return (
      <div className="msg-page-shell">
        <div className="msg-card" style={{ minHeight: 420 }}>
          <div className="msg-state-box">
            <h1 className="msg-sidebar-title">
              {tx("Trò chuyện với cửa hàng", "Chat with shops")}
            </h1>
            <p style={{ maxWidth: 420 }}>
              {tx(
                "Vui lòng đăng nhập tài khoản để xem lịch sử tin nhắn và trò chuyện trực tiếp với gian hàng.",
                "Please sign in to view your message history and chat directly with shops.",
              )}
            </p>
            <Link className="msg-primary-btn" href="/login?redirect=/messages">
              {tx("Đăng nhập ngay", "Sign in")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="msg-page-shell">
      <div className="msg-workspace">
        {/* LEFT COLUMN: CONVERSATION LIST */}
        <aside
          aria-label={tx("Danh sách trò chuyện", "Conversations")}
          className={`msg-card msg-sidebar ${mobileShowThread ? "is-hidden-mobile" : ""}`}
        >
          <div className="msg-sidebar-head">
            <div className="msg-sidebar-title-row">
              <h1 className="msg-sidebar-title">
                {tx("Trò chuyện", "Messages")}
              </h1>
              {totalUnread > 0 && (
                <span className="msg-unread-pill">
                  {totalUnread} {tx("mới", "new")}
                </span>
              )}
            </div>
          </div>

          <div className="msg-search-wrap">
            <div className="msg-search-box">
              <svg
                aria-hidden="true"
                fill="none"
                height="16"
                stroke="#64748b"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.5"
                viewBox="0 0 24 24"
                width="16"
              >
                <circle cx="11" cy="11" r="8" />
                <line x1="21" x2="16.65" y1="21" y2="16.65" />
              </svg>
              <input
                aria-label={tx(
                  "Tìm kiếm cuộc trò chuyện",
                  "Search conversations",
                )}
                className="msg-search-input"
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder={tx(
                  "Tìm shop, sản phẩm, tin nhắn...",
                  "Search shops, products, messages...",
                )}
                type="search"
                value={searchTerm}
              />
            </div>
          </div>

          <div className="msg-filter-tabs" role="tablist">
            <button
              aria-selected={filterMode === "all"}
              className={`msg-filter-tab ${filterMode === "all" ? "is-active" : ""}`}
              onClick={() => setFilterMode("all")}
              role="tab"
              type="button"
            >
              {tx("Tất cả", "All")}
            </button>
            <button
              aria-selected={filterMode === "unread"}
              className={`msg-filter-tab ${filterMode === "unread" ? "is-active" : ""}`}
              onClick={() => setFilterMode("unread")}
              role="tab"
              type="button"
            >
              {tx("Chưa đọc", "Unread")}
            </button>
          </div>

          <div className="msg-conv-list">
            {isLoadingList ? (
              <div>
                <div className="msg-skeleton-row" />
                <div className="msg-skeleton-row" />
                <div className="msg-skeleton-row" />
                <div className="msg-skeleton-row" />
              </div>
            ) : loadError ? (
              <div className="msg-state-box">
                <p>{loadError}</p>
                <button
                  className="msg-outline-btn"
                  onClick={() => setReloadNonce((n) => n + 1)}
                  type="button"
                >
                  {tx("Thử lại", "Retry")}
                </button>
              </div>
            ) : filteredConversations.length === 0 ? (
              <div className="msg-state-box">
                <p>
                  {filterMode === "unread"
                    ? tx("Không có tin nhắn chưa đọc.", "No unread messages.")
                    : tx(
                        "Chưa có cuộc trò chuyện nào. Chọn Chat với shop từ gian hàng hoặc giỏ hàng để bắt đầu.",
                        "No conversations yet. Click Chat with shop from any store or cart to start.",
                      )}
                </p>
                <Link className="msg-outline-btn" href="/shops">
                  {tx("Khám phá gian hàng", "Browse shops")}
                </Link>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isActive = conv.id === activeConversation?.id;
                return (
                  <button
                    className={`msg-conv-item ${isActive ? "is-active" : ""}`}
                    key={conv.id}
                    onClick={() => {
                      setSelectedId(conv.id);
                      setMobileShowThread(true);
                    }}
                    type="button"
                  >
                    <div className="msg-avatar-wrap">
                      {conv.shopLogoUrl && !failedImages[conv.shopId] ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          alt={conv.shopName}
                          className="msg-avatar-img"
                          onError={() =>
                            setFailedImages((prev) => ({
                              ...prev,
                              [conv.shopId]: true,
                            }))
                          }
                          src={conv.shopLogoUrl}
                        />
                      ) : (
                        <div className="msg-avatar-fallback">
                          {getInitials(conv.shopName)}
                        </div>
                      )}
                      {conv.isOnline && <span className="msg-online-dot" />}
                    </div>

                    <div className="msg-conv-body">
                      <div className="msg-conv-top">
                        <span className="msg-conv-name">{conv.shopName}</span>
                        <span className="msg-conv-time">
                          {formatRelativeTime(conv.updatedAt, locale)}
                        </span>
                      </div>
                      {conv.shopBadge && (
                        <div className="msg-conv-badge-row">
                          <span className="msg-shop-chip">{conv.shopBadge}</span>
                        </div>
                      )}
                      <div className="msg-conv-bottom">
                        <span className="msg-conv-preview">
                          {conv.lastMessagePreview}
                        </span>
                        {conv.unreadCount > 0 && (
                          <span className="msg-unread-dot">
                            {conv.unreadCount > 99 ? "99+" : conv.unreadCount}
                          </span>
                        )}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* CENTER COLUMN: CHAT THREAD */}
        <section
          aria-label={tx("Nội dung trò chuyện", "Chat thread")}
          className={`msg-card msg-thread-panel ${!mobileShowThread ? "is-hidden-mobile" : ""}`}
        >
          {!activeConversation ? (
            <div className="msg-state-box">
              <p>
                {tx(
                  "Chọn một cửa hàng bên trái để xem nội dung trò chuyện.",
                  "Select a shop on the left to view messages.",
                )}
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <header className="msg-thread-head">
                <div className="msg-thread-head-left">
                  <button
                    aria-label={tx("Quay lại danh sách", "Back to list")}
                    className="msg-mobile-back-btn"
                    onClick={() => setMobileShowThread(false)}
                    type="button"
                  >
                    <svg
                      aria-hidden="true"
                      fill="none"
                      height="18"
                      stroke="currentColor"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth="1.5"
                      viewBox="0 0 24 24"
                      width="18"
                    >
                      <polyline points="15 18 9 12 15 6" />
                    </svg>
                  </button>

                  <div className="msg-avatar-wrap">
                    {activeConversation.shopLogoUrl &&
                    !failedImages[activeConversation.shopId] ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        alt={activeConversation.shopName}
                        className="msg-avatar-img"
                        onError={() =>
                          setFailedImages((prev) => ({
                            ...prev,
                            [activeConversation.shopId]: true,
                          }))
                        }
                        src={activeConversation.shopLogoUrl}
                      />
                    ) : (
                      <div className="msg-avatar-fallback">
                        {getInitials(activeConversation.shopName)}
                      </div>
                    )}
                    {activeConversation.isOnline && (
                      <span className="msg-online-dot" />
                    )}
                  </div>

                  <div className="msg-thread-shop-meta">
                    <div className="msg-thread-title-row">
                      <h2 className="msg-thread-shop-name">
                        {activeConversation.shopName}
                      </h2>
                      {activeConversation.shopRating !== null && (
                        <span className="msg-rating-pill">
                          {activeConversation.shopRating
                            .toFixed(1)
                            .replace(".", ",")}
                          /5
                        </span>
                      )}
                    </div>
                    <div className="msg-thread-status">
                      <span className="msg-status-live">
                        {isPeerTyping
                          ? tx("Đang nhập...", "Typing...")
                          : activeConversation.shopStatusText}
                      </span>
                      {isSocketConnected && (
                        <span className="msg-live-pill">
                          <span className="msg-live-dot" />
                          {tx("Trực tuyến", "Live")}
                        </span>
                      )}
                      {activeConversation.shopBadge && (
                        <>
                          <span>·</span>
                          <span>{activeConversation.shopBadge}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="msg-thread-actions">
                  <Link
                    className="msg-outline-btn"
                    href={`/shops/${encodeURIComponent(activeConversation.shopSlug)}`}
                  >
                    {tx("Xem shop", "View shop")}
                  </Link>
                  <Link
                    className="msg-outline-btn"
                    href={
                      activeConversation.linkedOrder
                        ? `/orders/${encodeURIComponent(activeConversation.linkedOrder.shopOrderId)}`
                        : "/orders"
                    }
                  >
                    {tx("Khiếu nại", "Disputes")}
                  </Link>
                </div>
              </header>

              {/* Context Strip: Linked Order or Linked Product */}
              {activeConversation.linkedOrder ? (
                <div className="msg-context-strip">
                  <div className="msg-context-left">
                    {activeConversation.linkedOrder.itemImageUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        alt={activeConversation.linkedOrder.itemName}
                        className="msg-context-thumb"
                        src={activeConversation.linkedOrder.itemImageUrl}
                      />
                    ) : (
                      <div className="msg-avatar-fallback">
                        {activeConversation.linkedOrder.orderCode.slice(1, 3)}
                      </div>
                    )}
                    <div className="msg-context-info">
                      <div className="msg-context-badges">
                        <span className="msg-code-chip">
                          {tx("Đơn hàng", "Order")}{" "}
                          {activeConversation.linkedOrder.orderCode}
                        </span>
                        <span className="msg-carrier-chip">
                          {activeConversation.linkedOrder.statusLabel}
                        </span>
                      </div>
                      <div className="msg-context-title">
                        {activeConversation.linkedOrder.itemName}
                      </div>
                    </div>
                  </div>

                  <div className="msg-context-right">
                    <div className="msg-context-price-col">
                      <div className="msg-context-pay">
                        {activeConversation.linkedOrder.paymentMethod}
                      </div>
                      <div className="msg-context-price">
                        {formatVnd(activeConversation.linkedOrder.shopTotalVnd)}
                      </div>
                    </div>
                    <button
                      className="msg-outline-btn"
                      disabled={isSending}
                      onClick={() => {
                        const ord = activeConversation.linkedOrder;
                        if (!ord) return;
                        void handleSendMessage(
                          tx(
                            `Mình muốn hỏi về đơn hàng ${ord.orderCode} (${ord.itemName}).`,
                            `I have a question about order ${ord.orderCode} (${ord.itemName}).`,
                          ),
                          {
                            type: "SHOP_ORDER",
                            shopOrderId: ord.shopOrderId,
                          },
                        );
                      }}
                      type="button"
                    >
                      {tx("Gửi đơn này", "Send order")}
                    </button>
                    <Link
                      className="msg-primary-btn"
                      href={`/orders/${encodeURIComponent(activeConversation.linkedOrder.shopOrderId)}`}
                    >
                      {tx("Xem đơn hàng", "View order")}
                    </Link>
                  </div>
                </div>
              ) : activeConversation.linkedProduct ? (
                <div className="msg-context-strip">
                  <div className="msg-context-left">
                    {activeConversation.linkedProduct.imageUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        alt={activeConversation.linkedProduct.name}
                        className="msg-context-thumb"
                        src={activeConversation.linkedProduct.imageUrl}
                      />
                    ) : (
                      <div className="msg-avatar-fallback">
                        {getInitials(activeConversation.linkedProduct.name)}
                      </div>
                    )}
                    <div className="msg-context-info">
                      <div className="msg-context-badges">
                        <span className="msg-carrier-chip">
                          {tx("Sản phẩm đang quan tâm", "Product inquiry")}
                        </span>
                      </div>
                      <div className="msg-context-title">
                        {activeConversation.linkedProduct.name}
                      </div>
                    </div>
                  </div>

                  <div className="msg-context-right">
                    {activeConversation.linkedProduct.priceVnd > 0 && (
                      <div className="msg-context-price">
                        {formatVnd(activeConversation.linkedProduct.priceVnd)}
                      </div>
                    )}
                    <button
                      className="msg-outline-btn"
                      disabled={isSending}
                      onClick={() => {
                        const prod = activeConversation.linkedProduct;
                        if (!prod) return;
                        void handleSendMessage(
                          tx(
                            `Shop cho mình hỏi thêm về sản phẩm ${prod.name}.`,
                            `I have a question about ${prod.name}.`,
                          ),
                          {
                            type: "PRODUCT",
                            productId: prod.productId,
                          },
                        );
                      }}
                      type="button"
                    >
                      {tx("Gửi sản phẩm", "Send product")}
                    </button>
                    <Link
                      className="msg-primary-btn"
                      href={`/products/${encodeURIComponent(activeConversation.linkedProduct.productId)}`}
                    >
                      {tx("Xem sản phẩm", "View product")}
                    </Link>
                  </div>
                </div>
              ) : null}

              {/* Message Stream */}
              <div className="msg-stream" ref={streamContainerRef}>
                <span className="msg-date-pill">
                  {tx("Lịch sử trò chuyện", "Chat history")}
                </span>

                {isLoadingMessages ? (
                  <div>
                    <div className="msg-skeleton-row" />
                    <div className="msg-skeleton-row" />
                  </div>
                ) : messages.length === 0 ? (
                  <div className="msg-state-box">
                    <p>
                      {tx(
                        `Chưa có tin nhắn với ${activeConversation.shopName}. Hãy gửi lời chào đầu tiên.`,
                        `No messages with ${activeConversation.shopName} yet. Send the first message below.`,
                      )}
                    </p>
                  </div>
                ) : (
                  messages.map((msg) => {
                    const isOutgoing =
                      Boolean(currentUserId) && msg.senderId === currentUserId;
                    const rowClass = isOutgoing ? "is-outgoing" : "is-incoming";

                    const attachedProduct =
                      msg.context?.type === "PRODUCT"
                        ? productsById[msg.context.productId]
                        : undefined;
                    const attachedOrder =
                      msg.context?.type === "SHOP_ORDER"
                        ? ordersById[msg.context.shopOrderId]
                        : undefined;

                    return (
                      <div className={`msg-row ${rowClass}`} key={msg.id}>
                        {!isOutgoing &&
                          (activeConversation.shopLogoUrl &&
                          !failedImages[activeConversation.shopId] ? (
                            /* eslint-disable-next-line @next/next/no-img-element */
                            <img
                              alt={activeConversation.shopName}
                              className="msg-bubble-avatar"
                              src={activeConversation.shopLogoUrl}
                            />
                          ) : (
                            <div className="msg-bubble-avatar">
                              {getInitials(activeConversation.shopName)}
                            </div>
                          ))}

                        <div className="msg-bubble">
                          {msg.context?.type === "PRODUCT" && (
                            <Link
                              className="msg-context-tag"
                              href={`/products/${encodeURIComponent(msg.context.productId)}`}
                              style={{ color: "inherit", textDecoration: "none" }}
                            >
                              {attachedProduct
                                ? `${attachedProduct.name}${
                                    attachedProduct.priceVnd > 0
                                      ? ` · ${formatVnd(attachedProduct.priceVnd)}`
                                      : ""
                                  }`
                                : tx(
                                    `Sản phẩm #${msg.context.productId.slice(0, 8)}`,
                                    `Product #${msg.context.productId.slice(0, 8)}`,
                                  )}
                            </Link>
                          )}
                          {msg.context?.type === "SHOP_ORDER" && (
                            <Link
                              className="msg-context-tag"
                              href={`/orders/${encodeURIComponent(msg.context.shopOrderId)}`}
                              style={{ color: "inherit", textDecoration: "none" }}
                            >
                              {attachedOrder
                                ? `${attachedOrder.orderCode} · ${formatVnd(attachedOrder.shopTotalVnd)} (${attachedOrder.statusLabel})`
                                : tx(
                                    `Đơn hàng #${msg.context.shopOrderId.slice(0, 8).toUpperCase()}`,
                                    `Order #${msg.context.shopOrderId.slice(0, 8).toUpperCase()}`,
                                  )}
                            </Link>
                          )}

                          <div>{msg.text}</div>

                          <div className="msg-bubble-meta">
                            <span>{formatClock(msg.createdAt, locale)}</span>
                            {isOutgoing &&
                              activeConversation.shopRead >= msg.sequence && (
                                <span>{tx("Đã xem", "Seen")}</span>
                              )}
                            {isOutgoing && (
                              <svg
                                aria-hidden="true"
                                fill="none"
                                height="13"
                                stroke="currentColor"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth="1.5"
                                viewBox="0 0 24 24"
                                width="13"
                              >
                                <polyline points="20 6 9 17 4 12" />
                              </svg>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })
                )}
                {isPeerTyping && (
                  <div className="msg-row is-incoming">
                    <div className="msg-bubble msg-typing-bubble">
                      {`${activeConversation.shopName} ${tx("đang nhập...", "is typing...")}`}
                    </div>
                  </div>
                )}
              </div>

              {/* Quick Replies */}
              <div className="msg-quick-bar">
                <span className="msg-quick-label">
                  {tx("Gợi ý nhanh:", "Quick replies:")}
                </span>
                {quickReplies.map((reply) => (
                  <button
                    className="msg-quick-chip"
                    key={reply}
                    onClick={() => void handleSendMessage(reply)}
                    type="button"
                  >
                    {reply}
                  </button>
                ))}
              </div>

              {/* Composer */}
              <form
                className="msg-composer"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSendMessage();
                }}
              >
                <input
                  aria-label={tx("Nhập nội dung tin nhắn", "Message input")}
                  className="msg-composer-input"
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    setComposerText(nextValue);
                    if (nextValue.trim() && activeConversation) {
                      notifyTyping(activeConversation.id);
                    }
                  }}
                  placeholder={tx(
                    `Nhập nội dung tin nhắn gửi ${activeConversation.shopName}...`,
                    `Type a message to ${activeConversation.shopName}...`,
                  )}
                  type="text"
                  value={composerText}
                />
                <button
                  className="msg-primary-btn"
                  disabled={isSending || !composerText.trim()}
                  type="submit"
                >
                  {isSending
                    ? tx("Đang gửi...", "Sending...")
                    : tx("Gửi", "Send")}
                </button>
              </form>
            </>
          )}
        </section>

        {/* RIGHT COLUMN: SHOP SUMMARY & LINKED ORDER */}
        <aside
          aria-label={tx(
            "Thông tin gian hàng và đơn hàng liên kết",
            "Shop and linked order",
          )}
          className="msg-right-col"
        >
          {activeConversation && (
            <>
              {/* Shop Profile Card */}
              <div className="msg-card">
                <div className="msg-shop-card-body">
                  <div className="msg-shop-hero">
                    {activeConversation.shopLogoUrl &&
                    !failedImages[activeConversation.shopId] ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        alt={activeConversation.shopName}
                        className="msg-shop-seal"
                        src={activeConversation.shopLogoUrl}
                      />
                    ) : (
                      <div className="msg-shop-seal">
                        {getInitials(activeConversation.shopName)}
                      </div>
                    )}
                    <div className="msg-shop-hero-name">
                      {activeConversation.shopName}
                    </div>
                  </div>

                  <div className="msg-shop-metrics">
                    <div className="msg-metric-box">
                      <div className="msg-metric-val is-accent">
                        {activeConversation.shopRating !== null
                          ? `${activeConversation.shopRating
                              .toFixed(1)
                              .replace(".", ",")}/5`
                          : "—"}
                      </div>
                      <div className="msg-metric-label">
                        {activeConversation.shopRatingCount.toLocaleString(
                          "vi-VN",
                        )}{" "}
                        {tx("đánh giá", "reviews")}
                      </div>
                    </div>
                    <div className="msg-metric-box">
                      <div className="msg-metric-val">
                        {activeConversation.shopFollowerCount.toLocaleString(
                          "vi-VN",
                        )}
                      </div>
                      <div className="msg-metric-label">
                        {tx("Người theo dõi", "Followers")}
                      </div>
                    </div>
                  </div>

                  <div className="msg-shop-btn-row">
                    <button
                      className={`msg-follow-btn ${isFollowingActive ? "is-following" : ""}`}
                      onClick={() =>
                        handleToggleFollow(
                          activeConversation.shopId,
                          activeConversation.shopName,
                        )
                      }
                      type="button"
                    >
                      {isFollowingActive
                        ? tx("Đang theo dõi", "Following")
                        : tx("+ Theo dõi", "+ Follow")}
                    </button>
                    <Link
                      className="msg-outline-btn"
                      href={`/shops/${encodeURIComponent(activeConversation.shopSlug)}`}
                    >
                      {tx("Xem gian hàng", "Visit shop")}
                    </Link>
                  </div>
                </div>
              </div>

              {/* Linked Order Card */}
              <div className="msg-card">
                <div className="msg-order-card-head">
                  <h3 className="msg-order-card-title">
                    {tx("Đơn hàng liên kết", "Linked order")}
                  </h3>
                  {activeConversation.linkedOrder && (
                    <span className="msg-order-status-pill">
                      {activeConversation.linkedOrder.statusLabel}
                    </span>
                  )}
                </div>

                {activeConversation.linkedOrder ? (
                  <div className="msg-order-card-body">
                    <div className="msg-order-item-row">
                      {activeConversation.linkedOrder.itemImageUrl ? (
                        /* eslint-disable-next-line @next/next/no-img-element */
                        <img
                          alt={activeConversation.linkedOrder.itemName}
                          className="msg-context-thumb"
                          src={activeConversation.linkedOrder.itemImageUrl}
                        />
                      ) : (
                        <div className="msg-avatar-fallback">
                          {activeConversation.linkedOrder.orderCode.slice(1, 3)}
                        </div>
                      )}
                      <div className="msg-context-info">
                        <div className="msg-context-pay">
                          {tx("Mã:", "Code:")}{" "}
                          {activeConversation.linkedOrder.orderCode}
                        </div>
                        <div className="msg-context-title">
                          {activeConversation.linkedOrder.itemName}
                        </div>
                        <div
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            marginTop: 4,
                            gap: 8,
                          }}
                        >
                          <span className="msg-context-pay">
                            SL:{activeConversation.linkedOrder.itemQuantity}
                          </span>
                          <span className="msg-context-price">
                            {formatVnd(
                              activeConversation.linkedOrder.shopTotalVnd,
                            )}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="msg-order-meta-list">
                      <div className="msg-order-meta-row">
                        <span className="msg-order-meta-label">
                          {tx("Trạng thái thanh toán:", "Payment status:")}
                        </span>
                        <span className="msg-order-meta-val">
                          {activeConversation.linkedOrder.paymentStatus}
                        </span>
                      </div>
                      <div className="msg-order-meta-row">
                        <span className="msg-order-meta-label">
                          {tx("Hình thức:", "Payment:")}
                        </span>
                        <span className="msg-order-meta-val">
                          {activeConversation.linkedOrder.paymentMethod}
                        </span>
                      </div>
                    </div>

                    <div className="msg-order-note-box">
                      {activeConversation.linkedOrder.latestTime} -{" "}
                      {activeConversation.linkedOrder.latestNote}
                    </div>

                    <Link
                      className="msg-primary-btn"
                      href={`/orders/${encodeURIComponent(activeConversation.linkedOrder.shopOrderId)}`}
                    >
                      {tx("Tra cứu hành trình chi tiết", "Track order details")}
                    </Link>
                  </div>
                ) : (
                  <div className="msg-order-card-body">
                    <p
                      style={{
                        margin: 0,
                        fontSize: 13,
                        color: "#64748b",
                        lineHeight: 1.5,
                      }}
                    >
                      {tx(
                        "Chưa có đơn hàng nào với gian hàng này. Bạn có thể xem sản phẩm của shop hoặc kiểm tra giỏ hàng.",
                        "No orders with this shop yet. Browse products or check your cart.",
                      )}
                    </p>
                    {!isAdmin && (
                      <Link className="msg-outline-btn" href="/cart">
                        {tx("Xem giỏ hàng", "View cart")}
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
