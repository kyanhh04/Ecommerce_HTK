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
import {
  listGatewayConversations,
  listGatewayMessages,
  markGatewayConversationRead,
  sendGatewayMessage,
} from "@/features/messaging/messaging-client";
import type { ChatConversation, ChatMessage } from "@/features/messaging/types";
import type { SellerOrder, SellerProduct } from "./seller-api";
import { formatVND } from "@/lib/format";
import { useI18n } from "@/lib/i18n/client";

interface SellerInboxPanelProps {
  shopName: string;
  sellerUserId?: string;
  products: SellerProduct[];
  orders: SellerOrder[];
  onUnreadCountChange?: (count: number) => void;
}

const SELLER_QUICK_REPLIES_VI = [
  "Chào bạn, sản phẩm này hiện vẫn còn sẵn hàng ạ.",
  "Shop sẽ đóng gói và bàn giao đơn vị vận chuyển ngay hôm nay.",
  "Bạn cần tư vấn thêm kích cỡ hay màu sắc nào ạ?",
];

const SELLER_QUICK_REPLIES_EN = [
  "Hello! This item is currently in stock and ready to ship.",
  "We will pack and hand over your parcel to the carrier today.",
  "Let us know if you need help choosing size or color.",
];

export function SellerInboxPanel({
  shopName,
  sellerUserId,
  products,
  orders,
  onUnreadCountChange,
}: SellerInboxPanelProps) {
  const { locale, tx } = useI18n();
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [loadingThread, setLoadingThread] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement>(null);

  const productMap = useMemo(() => {
    const map = new Map<string, SellerProduct>();
    for (const p of products) map.set(p.productId, p);
    return map;
  }, [products]);

  const orderMap = useMemo(() => {
    const map = new Map<string, SellerOrder>();
    for (const o of orders) map.set(o.shopOrderId, o);
    return map;
  }, [orders]);

  const customerNameByUserId = useMemo(() => {
    const map = new Map<string, string>();
    for (const o of orders) {
      const bId = (o as { buyerId?: string }).buyerId;
      if (o.address?.recipientName && bId) {
        map.set(bId, o.address.recipientName);
      }
    }
    return map;
  }, [orders]);

  const loadConversations = useCallback(async (silent = false) => {
    if (!silent) setLoadingList(true);
    try {
      const res = await listGatewayConversations("shop", 50);
      const list = res.items ?? [];
      setConversations(list);
      const totalUnread = list.reduce((sum, c) => sum + (c.unreadCount || 0), 0);
      onUnreadCountChange?.(totalUnread);
      setActiveId((cur) => cur || list[0]?.id || null);
      if (!silent) setError(null);
    } catch (err) {
      if (!silent) {
        setError(
          err instanceof Error
            ? err.message
            : tx("Không thể tải hộp thư khách hàng.", "Unable to load buyer messages."),
        );
      }
    } finally {
      if (!silent) setLoadingList(false);
    }
  }, [onUnreadCountChange, tx]);

  const loadMessages = useCallback(async (convId: string, silent = false) => {
    if (!silent) setLoadingThread(true);
    try {
      const items = await listGatewayMessages(convId, 50);
      setMessages(items);
      setError(null);
      const lastSeq = items.at(-1)?.sequence ?? 0;
      if (lastSeq > 0) {
        void markGatewayConversationRead(convId, lastSeq);
      }
    } catch {
      if (!silent) {
        setError(
          tx("Không thể tải nội dung cuộc trò chuyện.", "Unable to load conversation thread."),
        );
      }
    } finally {
      if (!silent) setLoadingThread(false);
    }
  }, [tx]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      await Promise.resolve();
      if (active) await loadConversations(false);
    };
    void run();
    const timer = window.setInterval(() => {
      if (active) void loadConversations(true);
    }, 5000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [loadConversations]);

  useEffect(() => {
    if (!activeId) return;
    let active = true;
    const run = async () => {
      await Promise.resolve();
      if (active) await loadMessages(activeId, false);
    };
    void run();
    const timer = window.setInterval(() => {
      if (active) void loadMessages(activeId, true);
    }, 4000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [activeId, loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages.length]);

  const activeConv = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId],
  );

  const handleSend = async (textOverride?: string) => {
    const clean = (textOverride ?? draft).trim();
    if (!activeConv || !clean || sending) return;
    setSending(true);
    setError(null);
    try {
      const sent = await sendGatewayMessage(activeConv.id, clean);
      setMessages((prev) => [...prev, sent]);
      if (!textOverride) setDraft("");
      void loadConversations(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : tx("Gửi tin nhắn thất bại.", "Failed to send message."),
      );
    } finally {
      setSending(false);
    }
  };

  const quickReplies =
    locale === "en" ? SELLER_QUICK_REPLIES_EN : SELLER_QUICK_REPLIES_VI;

  return (
    <main className="sc-page">
      <div className="sc-page-header">
        <div>
          <h1 className="sc-h1">
            {tx("Tin nhắn khách hàng", "Buyer Messages")}
          </h1>
          <p className="sc-subtitle">
            {tx(
              `Trả lời tư vấn sản phẩm và đơn hàng trực tiếp cho khách của ${shopName}`,
              `Reply directly to product and order inquiries for ${shopName}`,
            )}
          </p>
        </div>
        <button
          className="sc-btn-outline"
          onClick={() => {
            void loadConversations(false);
            if (activeId) void loadMessages(activeId, false);
          }}
          type="button"
        >
          {tx("Làm mới", "Refresh")}
        </button>
      </div>

      {error && (
        <div
          style={{
            padding: 12,
            border: "1px solid #e5482d",
            borderRadius: 4,
            color: "#e5482d",
            marginBottom: 14,
            fontSize: 13.5,
          }}
        >
          {error}
        </div>
      )}

      <div
        className="sc-card"
        style={{
          display: "grid",
          gridTemplateColumns: "320px minmax(0, 1fr)",
          height: "calc(100vh - 188px)",
          minHeight: 560,
          overflow: "hidden",
          padding: 0,
        }}
      >
        {/* Left: Conversation List */}
        <aside
          style={{
            borderRight: "1px solid #e4e4e7",
            background: "#f6f6f7",
            display: "flex",
            flexDirection: "column",
            overflowY: "auto",
          }}
        >
          <div
            style={{
              padding: "12px 14px",
              borderBottom: "1px solid #e4e4e7",
              fontWeight: 600,
              fontSize: 13.5,
              background: "#ffffff",
            }}
          >
            {tx("Hội thoại", "Conversations")} ({conversations.length})
          </div>

          {loadingList ? (
            <div style={{ padding: 16, fontSize: 13, color: "#71717a" }}>
              {tx("Đang tải...", "Loading...")}
            </div>
          ) : conversations.length === 0 ? (
            <div style={{ padding: 18, fontSize: 13, color: "#71717a", lineHeight: 1.5 }}>
              {tx(
                "Chưa có khách hàng nào nhắn tin cho gian hàng.",
                "No buyer conversations yet.",
              )}
            </div>
          ) : (
            conversations.map((conv) => {
              const isSelected = conv.id === activeId;
              const buyerLabel =
                customerNameByUserId.get(conv.customerId) ||
                `${tx("Khách hàng", "Buyer")} #${conv.customerId.slice(0, 8)}`;
              return (
                <button
                  key={conv.id}
                  onClick={() => setActiveId(conv.id)}
                  style={{
                    textAlign: "left",
                    padding: "12px 14px",
                    border: "none",
                    borderBottom: "1px solid #e4e4e7",
                    background: isSelected ? "#ffffff" : "transparent",
                    borderLeft: isSelected ? "3px solid #e5482d" : "3px solid transparent",
                    cursor: "pointer",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                  }}
                  type="button"
                >
                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: 13.5,
                        color: "#18181b",
                        whiteSpace: "nowrap",
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                      }}
                    >
                      {buyerLabel}
                    </div>
                    <div style={{ fontSize: 12, color: "#71717a", marginTop: 2 }}>
                      {new Date(conv.updatedAt).toLocaleString(
                        locale === "en" ? "en-US" : "vi-VN",
                        { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" },
                      )}
                    </div>
                  </div>
                  {conv.unreadCount > 0 && (
                    <span
                      style={{
                        padding: "2px 7px",
                        borderRadius: 999,
                        background: "#e5482d",
                        color: "#ffffff",
                        fontSize: 11.5,
                        fontWeight: 600,
                        fontVariantNumeric: "tabular-nums",
                      }}
                    >
                      {conv.unreadCount}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </aside>

        {/* Right: Active Thread */}
        <section
          style={{
            display: "flex",
            flexDirection: "column",
            background: "#ffffff",
            minHeight: 0,
            height: "100%",
          }}
        >
          {!activeConv ? (
            <div
              style={{
                flex: 1,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                color: "#71717a",
                fontSize: 14,
              }}
            >
              {tx("Chọn một cuộc trò chuyện ở bên trái để phản hồi.", "Select a conversation on the left to reply.")}
            </div>
          ) : (
            <>
              <div
                style={{
                  padding: "12px 18px",
                  borderBottom: "1px solid #e4e4e7",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <strong style={{ fontSize: 14.5, color: "#18181b" }}>
                    {customerNameByUserId.get(activeConv.customerId) ||
                      `${tx("Khách hàng", "Buyer")} #${activeConv.customerId.slice(0, 8)}`}
                  </strong>
                  <span style={{ marginLeft: 8, fontSize: 12, color: "#71717a" }}>
                    ID: {activeConv.customerId.slice(0, 8)}
                  </span>
                </div>
              </div>

              <div
                style={{
                  flex: 1,
                  minHeight: 0,
                  padding: 18,
                  overflowY: "auto",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                {loadingThread ? (
                  <div style={{ color: "#71717a", fontSize: 13 }}>
                    {tx("Đang tải tin nhắn...", "Loading messages...")}
                  </div>
                ) : messages.length === 0 ? (
                  <div style={{ color: "#71717a", fontSize: 13 }}>
                    {tx("Chưa có tin nhắn nào trong hội thoại này.", "No messages in this thread yet.")}
                  </div>
                ) : (
                  messages.map((m) => {
                    const isMine =
                      m.senderRole === "shop" ||
                      (Boolean(sellerUserId) && m.senderId === sellerUserId);
                    const attachedProduct =
                      m.context?.type === "PRODUCT"
                        ? productMap.get(m.context.productId)
                        : undefined;
                    const attachedOrder =
                      m.context?.type === "SHOP_ORDER"
                        ? orderMap.get(m.context.shopOrderId)
                        : undefined;
                    return (
                      <div
                        key={m.id}
                        style={{
                          alignSelf: isMine ? "flex-end" : "flex-start",
                          maxWidth: "74%",
                          display: "flex",
                          flexDirection: "column",
                          gap: 4,
                        }}
                      >
                        {m.context?.type === "PRODUCT" && (
                          <div
                            style={{
                              padding: "8px 10px",
                              borderRadius: 4,
                              border: "1px solid #e4e4e7",
                              background: "#f6f6f7",
                              fontSize: 12.5,
                              color: "#18181b",
                            }}
                          >
                            <strong>{tx("Sản phẩm đính kèm:", "Attached product:")}</strong>{" "}
                            {attachedProduct?.name || `#${m.context.productId.slice(0, 8)}`}
                          </div>
                        )}
                        {m.context?.type === "SHOP_ORDER" && (
                          <div
                            style={{
                              padding: "8px 10px",
                              borderRadius: 4,
                              border: "1px solid #e4e4e7",
                              background: "#f6f6f7",
                              fontSize: 12.5,
                              color: "#18181b",
                              fontVariantNumeric: "tabular-nums",
                            }}
                          >
                            <strong>{tx("Đơn hàng:", "Order:")}</strong> #
                            {m.context.shopOrderId.slice(0, 8)}
                            {attachedOrder
                              ? ` · ${formatVND(attachedOrder.shopTotalVnd)} (${attachedOrder.status})`
                              : ""}
                          </div>
                        )}
                        <div
                          style={{
                            padding: "9px 13px",
                            borderRadius: 4,
                            background: isMine ? "#18181b" : "#f6f6f7",
                            color: isMine ? "#ffffff" : "#18181b",
                            fontSize: 13.5,
                            lineHeight: 1.45,
                            whiteSpace: "pre-wrap",
                          }}
                        >
                          {m.text}
                        </div>
                        <span
                          style={{
                            fontSize: 11,
                            color: "#71717a",
                            alignSelf: isMine ? "flex-end" : "flex-start",
                          }}
                        >
                          {new Date(m.createdAt).toLocaleTimeString(
                            locale === "en" ? "en-US" : "vi-VN",
                            { hour: "2-digit", minute: "2-digit" },
                          )}
                        </span>
                      </div>
                    );
                  })
                )}
                <div ref={bottomRef} />
              </div>

              <div
                style={{
                  padding: "10px 16px 14px",
                  borderTop: "1px solid #e4e4e7",
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                }}
              >
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {quickReplies.map((q) => (
                    <button
                      key={q}
                      onClick={() => void handleSend(q)}
                      style={{
                        padding: "4px 10px",
                        borderRadius: 999,
                        border: "1px solid #e4e4e7",
                        background: "#f6f6f7",
                        color: "#18181b",
                        fontSize: 12,
                        cursor: "pointer",
                      }}
                      type="button"
                    >
                      {q}
                    </button>
                  ))}
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleSend();
                  }}
                  style={{ display: "flex", gap: 8 }}
                >
                  <input
                    className="sc-input"
                    onChange={(e) => setDraft(e.target.value)}
                    placeholder={tx("Nhập phản hồi gửi khách hàng...", "Write a reply to buyer...")}
                    style={{ flex: 1, minHeight: 42 }}
                    type="text"
                    value={draft}
                  />
                  <button
                    className="sc-btn-primary"
                    disabled={sending || !draft.trim()}
                    style={{ minHeight: 42, padding: "0 18px" }}
                    type="submit"
                  >
                    {sending ? tx("Đang gửi...", "Sending...") : tx("Gửi", "Send")}
                  </button>
                </form>
              </div>
            </>
          )}
        </section>
      </div>
    </main>
  );
}
