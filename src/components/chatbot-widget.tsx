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

import React, { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  deleteChatbotConversation,
  getChatbotConversationDetail,
  hasChatbotAuthSession,
  listChatbotConversations,
  sendChatbotMessage,
} from "@/features/chatbot/chatbot-client";
import type {
  ChatConversationSummary,
  ChatWidgetTurn,
} from "@/features/chatbot/types";
import { formatVnd } from "@/lib/format";
import { GatewayError } from "@/lib/api/client";
import { useI18n } from "@/lib/i18n/client";

function renderFormattedText(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={index}>{part.slice(2, -2)}</strong>;
    }
    return <React.Fragment key={index}>{part}</React.Fragment>;
  });
}
import "@/styles/chatbot-widget.css";

const BUYER_SUGGESTIONS_VI = [
  "Tìm giày sneaker dưới 1 triệu",
  "Tư vấn quà tặng tầm 500k",
  "Cộng dồn voucher và Freeship thế nào?",
  "Cách theo dõi hành trình đơn hàng",
  "Đổi trả 7 ngày và đồng kiểm COD",
  "Tìm loa Bluetooth chống nước",
];

const BUYER_SUGGESTIONS_EN = [
  "Find sneakers under 1 million VND",
  "Gift ideas around 500k VND",
  "How to stack discount & Freeship vouchers",
  "How to track live order delivery",
  "7-day returns & COD inspection",
  "Find waterproof Bluetooth speakers",
];

const SELLER_SUGGESTIONS_VI = [
  "Hướng dẫn tạo vận đơn và in phiếu giao hàng",
  "Quy trình đối soát COD và nhận tiền về shop",
  "Cách xử lý khi đơn hàng giao thất bại hoặc hoàn về",
  "Quy định đăng sản phẩm và đề xuất danh mục mới",
  "Cách tạo mã giảm giá và chương trình khuyến mãi cho shop",
  "Điều kiện và quy trình duyệt hồ sơ mở gian hàng",
];

const SELLER_SUGGESTIONS_EN = [
  "How to book shipments and print shipping labels",
  "COD reconciliation and shop payout process",
  "How to handle failed delivery or returning parcels",
  "Product listing rules and proposing new categories",
  "How to create shop vouchers and promotions",
  "Shop registration requirements and approval process",
];

const FAB_POS_STORAGE_KEY = "htk_ai_chat_fab_pos";
const DRAG_THRESHOLD_PX = 5;
const VIEWPORT_MARGIN_PX = 8;

interface WidgetPosition {
  left: number;
  top: number;
}

function clampPosition(
  left: number,
  top: number,
  width: number,
  height: number,
): WidgetPosition {
  const maxLeft = Math.max(VIEWPORT_MARGIN_PX, window.innerWidth - width - VIEWPORT_MARGIN_PX);
  const maxTop = Math.max(VIEWPORT_MARGIN_PX, window.innerHeight - height - VIEWPORT_MARGIN_PX);
  return {
    left: Math.min(Math.max(VIEWPORT_MARGIN_PX, left), maxLeft),
    top: Math.min(Math.max(VIEWPORT_MARGIN_PX, top), maxTop),
  };
}

function formatHistoryDate(iso: string, locale: "vi" | "en"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString(locale === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function ChatbotWidget() {
  const pathname = usePathname();
  const { locale } = useI18n();
  const tx = useCallback(
    (vi: string, en: string) => (locale === "en" ? en : vi),
    [locale],
  );

  const [isOpen, setIsOpen] = useState(false);
  const [view, setView] = useState<"chat" | "history">("chat");
  const [conversationId, setConversationId] = useState<string | null>(null);
  const [nextCursor, setNextCursor] = useState<number | null>(null);
  const [inputValue, setInputValue] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [turns, setTurns] = useState<ChatWidgetTurn[]>([]);

  const [historyList, setHistoryList] = useState<ChatConversationSummary[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const streamRef = useRef<HTMLDivElement>(null);
  const turnSeqRef = useRef(0);
  const fabRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);

  const [fabPos, setFabPos] = useState<WidgetPosition | null>(null);
  const [panelPos, setPanelPos] = useState<WidgetPosition | null>(null);
  const [isDraggingFab, setIsDraggingFab] = useState(false);
  const [isDraggingPanel, setIsDraggingPanel] = useState(false);

  const fabDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
    width: number;
    height: number;
    moved: boolean;
    lastPos: WidgetPosition;
  } | null>(null);
  const panelDragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    origLeft: number;
    origTop: number;
    width: number;
    height: number;
  } | null>(null);
  const suppressFabClickRef = useRef(false);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(FAB_POS_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as Partial<WidgetPosition>;
        if (
          typeof parsed.left === "number" &&
          Number.isFinite(parsed.left) &&
          typeof parsed.top === "number" &&
          Number.isFinite(parsed.top)
        ) {
          const rect = fabRef.current?.getBoundingClientRect();
          const width = rect?.width || 136;
          const height = rect?.height || 46;
          setFabPos(clampPosition(parsed.left, parsed.top, width, height));
        }
      } catch {
        // ignore storage errors
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const onResize = () => {
      setFabPos((prev) => {
        if (!prev) return prev;
        const rect = fabRef.current?.getBoundingClientRect();
        return clampPosition(
          prev.left,
          prev.top,
          rect?.width || 136,
          rect?.height || 46,
        );
      });
      setPanelPos((prev) => {
        if (!prev) return prev;
        const rect = panelRef.current?.getBoundingClientRect();
        return clampPosition(
          prev.left,
          prev.top,
          rect?.width || 380,
          rect?.height || 540,
        );
      });
    };
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isOpen]);

  const computePanelPosNearFab = useCallback((anchor: WidgetPosition): WidgetPosition => {
    const fabRect = fabRef.current?.getBoundingClientRect();
    const fabWidth = fabRect?.width || 136;
    const fabHeight = fabRect?.height || 46;
    const panelWidth = Math.min(380, window.innerWidth - VIEWPORT_MARGIN_PX * 2);
    const panelHeight = Math.min(540, window.innerHeight - 110);
    const openAbove = anchor.top + fabHeight / 2 > window.innerHeight / 2;
    const desiredLeft = anchor.left + fabWidth - panelWidth;
    const desiredTop = openAbove
      ? anchor.top - panelHeight - 10
      : anchor.top + fabHeight + 10;
    return clampPosition(desiredLeft, desiredTop, panelWidth, panelHeight);
  }, []);

  const handleFabPointerDown = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const el = fabRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    fabDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      width: rect.width,
      height: rect.height,
      moved: false,
      lastPos: { left: rect.left, top: rect.top },
    };
    el.setPointerCapture(event.pointerId);
  };

  const handleFabPointerMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = fabDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) >= DRAG_THRESHOLD_PX) {
      drag.moved = true;
      setIsDraggingFab(true);
    }
    if (!drag.moved) return;
    const nextPos = clampPosition(
      drag.origLeft + dx,
      drag.origTop + dy,
      drag.width,
      drag.height,
    );
    drag.lastPos = nextPos;
    setFabPos(nextPos);
  };

  const finishFabDrag = (event: React.PointerEvent<HTMLButtonElement>) => {
    const drag = fabDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (drag.moved) {
      suppressFabClickRef.current = true;
      setIsDraggingFab(false);
      try {
        window.localStorage.setItem(
          FAB_POS_STORAGE_KEY,
          JSON.stringify(drag.lastPos),
        );
      } catch {
        // ignore storage errors
      }
      if (isOpen) {
        setPanelPos(computePanelPosNearFab(drag.lastPos));
      }
    }
    fabDragRef.current = null;
  };

  const handleFabClick = () => {
    if (suppressFabClickRef.current) {
      suppressFabClickRef.current = false;
      return;
    }
    setIsOpen((prev) => {
      const nextOpen = !prev;
      if (nextOpen && fabPos) {
        setPanelPos(computePanelPosNearFab(fabPos));
      }
      return nextOpen;
    });
  };

  const handlePanelHeadPointerDown = (
    event: React.PointerEvent<HTMLElement>,
  ) => {
    if (event.pointerType === "mouse" && event.button !== 0) return;
    if ((event.target as HTMLElement).closest("button, a, input")) return;
    const panel = panelRef.current;
    if (!panel) return;
    const rect = panel.getBoundingClientRect();
    panelDragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      origLeft: rect.left,
      origTop: rect.top,
      width: rect.width,
      height: rect.height,
    };
    setIsDraggingPanel(true);
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const handlePanelHeadPointerMove = (
    event: React.PointerEvent<HTMLElement>,
  ) => {
    const drag = panelDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    setPanelPos(
      clampPosition(
        drag.origLeft + dx,
        drag.origTop + dy,
        drag.width,
        drag.height,
      ),
    );
  };

  const finishPanelDrag = (event: React.PointerEvent<HTMLElement>) => {
    const drag = panelDragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    panelDragRef.current = null;
    setIsDraggingPanel(false);
  };

  const loadHistory = useCallback(async () => {
    if (!hasChatbotAuthSession()) {
      setHistoryList([]);
      setHistoryError(null);
      return;
    }
    setIsLoadingHistory(true);
    setHistoryError(null);
    try {
      const rows = await listChatbotConversations();
      const enriched = await Promise.all(
        rows.map(async (row) => {
          try {
            const detail = await getChatbotConversationDetail(row.id);
            const firstMsg = detail.items[0]?.message;
            return {
              ...row,
              previewText: firstMsg || undefined,
            };
          } catch {
            return row;
          }
        }),
      );
      setHistoryList(enriched);
    } catch (err) {
      setHistoryError(
        err instanceof Error
          ? err.message
          : tx(
              "Không thể tải lịch sử trò chuyện.",
              "Unable to load chat history.",
            ),
      );
    } finally {
      setIsLoadingHistory(false);
    }
  }, [tx]);

  // Hide on /messages, /admin, and auth pages (/login, /register)
  if (
    pathname?.startsWith("/messages") ||
    pathname?.startsWith("/admin") ||
    pathname?.startsWith("/login") ||
    pathname?.startsWith("/register")
  ) {
    return null;
  }

  const scrollStreamToBottom = () => {
    requestAnimationFrame(() => {
      const el = streamRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
  };

  const mapPageToTurns = (
    items: { message: string; answer: ChatWidgetTurn["answer"]; createdAt: string }[],
  ): ChatWidgetTurn[] => {
    const mapped: ChatWidgetTurn[] = [];
    for (const item of items) {
      turnSeqRef.current += 1;
      mapped.push({
        id: `hu-${turnSeqRef.current}`,
        role: "user",
        text: item.message,
        createdAt: item.createdAt,
      });
      if (item.answer) {
        turnSeqRef.current += 1;
        mapped.push({
          id: item.answer.requestId || `hb-${turnSeqRef.current}`,
          role: "assistant",
          text: item.answer.answer,
          createdAt: item.answer.asOf || item.createdAt,
          answer: item.answer,
        });
      }
    }
    return mapped;
  };

  const handleOpenHistory = () => {
    if (view === "history") {
      setView("chat");
      return;
    }
    setView("history");
    void loadHistory();
  };

  const handleSelectConversation = async (convId: string) => {
    setView("chat");
    setIsLoadingMore(true);
    try {
      const page = await getChatbotConversationDetail(convId);
      setConversationId(convId);
      setNextCursor(page.nextCursor);
      setTurns(mapPageToTurns(page.items));
      scrollStreamToBottom();
    } catch (err) {
      turnSeqRef.current += 1;
      setTurns([
        {
          id: `e-${turnSeqRef.current}`,
          role: "assistant",
          text:
            err instanceof Error
              ? err.message
              : tx(
                  "Không thể mở cuộc trò chuyện này.",
                  "Unable to open this conversation.",
                ),
          createdAt: "",
          isError: true,
        },
      ]);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleLoadOlderTurns = async () => {
    if (!conversationId || nextCursor === null || isLoadingMore) return;
    setIsLoadingMore(true);
    try {
      const older = await getChatbotConversationDetail(
        conversationId,
        nextCursor,
      );
      setNextCursor(older.nextCursor);
      setTurns((prev) => [...mapPageToTurns(older.items), ...prev]);
    } catch {
      // keep existing turns on transient failure
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleDeleteConversation = async (convId: string) => {
    if (deletingId) return;
    setDeletingId(convId);
    try {
      await deleteChatbotConversation(convId);
      setHistoryList((prev) => prev.filter((item) => item.id !== convId));
      if (conversationId === convId) {
        setConversationId(null);
        setNextCursor(null);
        setTurns([]);
      }
    } catch (err) {
      setHistoryError(
        err instanceof Error
          ? err.message
          : tx("Không thể xóa hội thoại.", "Unable to delete conversation."),
      );
    } finally {
      setDeletingId(null);
    }
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? inputValue).trim();
    if (!text || isSending) return;

    turnSeqRef.current += 1;
    const userTurn: ChatWidgetTurn = {
      id: `u-${turnSeqRef.current}`,
      role: "user",
      text,
      createdAt: "",
    };

    setView("chat");
    setTurns((prev) => [...prev, userTurn]);
    setInputValue("");
    setIsSending(true);
    scrollStreamToBottom();

    try {
      const answer = await sendChatbotMessage({
        message: text,
        mode: "auto",
        conversationId,
        pathname: pathname ?? undefined,
        locale,
      });

      if (answer.conversationId) {
        setConversationId(answer.conversationId);
      }

      turnSeqRef.current += 1;
      const botTurn: ChatWidgetTurn = {
        id: answer.requestId || `b-${turnSeqRef.current}`,
        role: "assistant",
        text: answer.answer,
        createdAt: answer.asOf || "",
        answer,
      };
      setTurns((prev) => [...prev, botTurn]);
      scrollStreamToBottom();
    } catch (err) {
      const message =
        err instanceof GatewayError && err.code === "CHATBOT_SENSITIVE_INPUT"
          ? tx(
              "Hãy bỏ mật khẩu, mã OTP, token hoặc khóa bí mật khỏi tin nhắn rồi gửi lại.",
              "Remove passwords, OTP codes, tokens, or secret keys from your message before sending it again.",
            )
          : err instanceof Error
            ? err.message
            : tx(
                "Trợ lý AI tạm thời không phản hồi. Vui lòng thử lại sau.",
                "AI assistant is temporarily unavailable. Please try again.",
              );
      turnSeqRef.current += 1;
      setTurns((prev) => [
        ...prev,
        {
          id: `e-${turnSeqRef.current}`,
          role: "assistant",
          text: message,
          createdAt: "",
          isError: true,
        },
      ]);
      scrollStreamToBottom();
    } finally {
      setIsSending(false);
    }
  };

  const handleReset = () => {
    setConversationId(null);
    setNextCursor(null);
    setTurns([]);
    setView("chat");
  };

  const isSellerPage = Boolean(pathname?.startsWith("/seller"));
  const suggestions = isSellerPage
    ? locale === "en"
      ? SELLER_SUGGESTIONS_EN
      : SELLER_SUGGESTIONS_VI
    : locale === "en"
      ? BUYER_SUGGESTIONS_EN
      : BUYER_SUGGESTIONS_VI;
  const isLoggedIn = hasChatbotAuthSession();

  return (
    <>
      {isOpen && (
        <section
          aria-label={tx("Trợ lý mua sắm AI", "AI Shopping Assistant")}
          className={`ai-chat-panel ${isDraggingPanel ? "is-dragging" : ""}`}
          ref={panelRef}
          style={
            panelPos
              ? {
                  left: panelPos.left,
                  top: panelPos.top,
                  right: "auto",
                  bottom: "auto",
                }
              : undefined
          }
        >
          <header
            className="ai-chat-head"
            onPointerCancel={finishPanelDrag}
            onPointerDown={handlePanelHeadPointerDown}
            onPointerMove={handlePanelHeadPointerMove}
            onPointerUp={finishPanelDrag}
            title={tx("Giữ và kéo để di chuyển", "Drag to move")}
          >
            <div>
              <div className="ai-chat-head-title">
                {tx("Trợ lý AI · HTK", "HTK AI Assistant")}
              </div>
              <div className="ai-chat-head-sub">
                {view === "history"
                  ? tx("Lịch sử trò chuyện đã lưu", "Saved chat history")
                  : tx(
                      "Tư vấn mua sắm, chọn size & chính sách sàn",
                      "Shopping advice, size guide & platform policies",
                    )}
              </div>
            </div>
            <div className="ai-chat-head-actions">
              <button
                className="ai-chat-icon-btn"
                onClick={handleOpenHistory}
                title={tx("Xem lịch sử trò chuyện", "View chat history")}
                type="button"
              >
                {view === "history"
                  ? tx("Quay lại", "Back")
                  : tx("Lịch sử", "History")}
              </button>
              <button
                className="ai-chat-icon-btn"
                onClick={handleReset}
                title={tx("Tạo hội thoại mới", "New conversation")}
                type="button"
              >
                {tx("Mới", "New")}
              </button>
              <button
                aria-label={tx("Đóng trợ lý AI", "Close AI assistant")}
                className="ai-chat-icon-btn"
                onClick={() => setIsOpen(false)}
                type="button"
              >
                <svg
                  aria-hidden="true"
                  fill="none"
                  height="16"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.5"
                  viewBox="0 0 24 24"
                  width="16"
                >
                  <line x1="18" x2="6" y1="6" y2="18" />
                  <line x1="6" x2="18" y1="6" y2="18" />
                </svg>
              </button>
            </div>
          </header>

          {view === "history" ? (
            <div className="ai-chat-history-list">
              {!isLoggedIn ? (
                <div className="ai-chat-history-empty">
                  <p style={{ margin: 0 }}>
                    {tx(
                      "Vui lòng đăng nhập để lưu và xem lại lịch sử trò chuyện với Trợ lý AI.",
                      "Please sign in to save and review your AI chat history.",
                    )}
                  </p>
                  <Link
                    className="ai-chat-send"
                    href="/login"
                    onClick={() => setIsOpen(false)}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      textDecoration: "none",
                    }}
                  >
                    {tx("Đăng nhập", "Sign in")}
                  </Link>
                </div>
              ) : isLoadingHistory ? (
                <>
                  <div className="ai-chat-skeleton" />
                  <div className="ai-chat-skeleton" />
                  <div className="ai-chat-skeleton" />
                </>
              ) : historyError ? (
                <div className="ai-chat-history-empty">
                  <p style={{ margin: 0 }}>{historyError}</p>
                  <button
                    className="ai-chat-history-del"
                    onClick={() => void loadHistory()}
                    type="button"
                  >
                    {tx("Thử lại", "Retry")}
                  </button>
                </div>
              ) : historyList.length === 0 ? (
                <div className="ai-chat-history-empty">
                  <p style={{ margin: 0 }}>
                    {tx(
                      "Chưa có cuộc trò chuyện nào được lưu.",
                      "No saved conversations yet.",
                    )}
                  </p>
                  <button
                    className="ai-chat-send"
                    onClick={handleReset}
                    type="button"
                  >
                    {tx("Bắt đầu hỏi ngay", "Start chatting")}
                  </button>
                </div>
              ) : (
                historyList.map((item) => (
                  <div
                    className={`ai-chat-history-item ${
                      conversationId === item.id ? "is-active" : ""
                    }`}
                    key={item.id}
                  >
                    <button
                      className="ai-chat-history-open"
                      onClick={() => void handleSelectConversation(item.id)}
                      type="button"
                    >
                      <div className="ai-chat-history-title">
                        {item.previewText ||
                          tx(
                            `Phiên trò chuyện #${item.id.slice(0, 6)}`,
                            `Conversation #${item.id.slice(0, 6)}`,
                          )}
                      </div>
                      <div className="ai-chat-history-meta">
                        {formatHistoryDate(item.createdAt, locale)}
                      </div>
                    </button>
                    <button
                      aria-label={tx("Xóa hội thoại", "Delete conversation")}
                      className="ai-chat-history-del"
                      disabled={deletingId === item.id}
                      onClick={() => void handleDeleteConversation(item.id)}
                      type="button"
                    >
                      {deletingId === item.id
                        ? tx("Đang xóa...", "Deleting...")
                        : tx("Xóa", "Delete")}
                    </button>
                  </div>
                ))
              )}
            </div>
          ) : (
            <>
              <div className="ai-chat-stream" ref={streamRef}>
                {nextCursor !== null && (
                  <button
                    className="ai-chat-load-more"
                    disabled={isLoadingMore}
                    onClick={() => void handleLoadOlderTurns()}
                    type="button"
                  >
                    {isLoadingMore
                      ? tx("Đang tải...", "Loading...")
                      : tx("Xem tin nhắn cũ hơn", "Load older messages")}
                  </button>
                )}

                {turns.length === 0 ? (
                  <div className="ai-chat-turn is-assistant">
                    <div className="ai-chat-bubble">
                      {tx(
                        "Xin chào! Mình có thể gợi ý sản phẩm theo nhu cầu và ngân sách, tư vấn chọn size, hoặc giải đáp chính sách đổi trả, vận chuyển, mã giảm giá và mở gian hàng trên HTK.",
                        "Hello! I can suggest products by need and budget, help with sizing, or answer questions about returns, shipping, vouchers, and opening a shop on HTK.",
                      )}
                    </div>
                  </div>
                ) : (
                  turns.map((turn) => (
                    <div
                      className={`ai-chat-turn ${
                        turn.role === "user" ? "is-user" : "is-assistant"
                      } ${turn.isError ? "is-error" : ""}`}
                      key={turn.id}
                    >
                      <div className="ai-chat-bubble">
                        {renderFormattedText(turn.text)}
                      </div>

                      {turn.answer?.products &&
                        turn.answer.products.length > 0 && (
                          <div className="ai-chat-products">
                            {turn.answer.products.map((product) => (
                              <Link
                                className="ai-chat-product-card"
                                href={`/products/${product.productId}`}
                                key={product.productId}
                                onClick={() => setIsOpen(false)}
                              >
                                <span className="ai-chat-product-name">
                                  {product.name}
                                </span>
                                <span className="ai-chat-product-price">
                                  {formatVnd(product.minPriceVnd)}
                                </span>
                              </Link>
                            ))}
                          </div>
                        )}
                    </div>
                  ))
                )}

                {isSending && (
                  <div className="ai-chat-turn is-assistant">
                    <div className="ai-chat-bubble">
                      {tx(
                        "Đang tra cứu thông tin...",
                        "Looking up information...",
                      )}
                    </div>
                  </div>
                )}
              </div>

              {turns.length === 0 && (
                <div className="ai-chat-quick">
                  {suggestions.map((item) => (
                    <button
                      className="ai-chat-chip"
                      key={item}
                      onClick={() => void handleSend(item)}
                      type="button"
                    >
                      {item}
                    </button>
                  ))}
                </div>
              )}

              <form
                className="ai-chat-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleSend();
                }}
              >
                <input
                  aria-label={tx(
                    "Nhập câu hỏi cho trợ lý AI",
                    "Ask AI assistant",
                  )}
                  className="ai-chat-input"
                  onChange={(e) => setInputValue(e.target.value)}
                  placeholder={tx(
                    "Hỏi sản phẩm, quà tặng, chọn size, đổi trả...",
                    "Ask about products, gifts, sizing, returns...",
                  )}
                  type="text"
                  value={inputValue}
                />
                <button
                  className="ai-chat-send"
                  disabled={isSending || !inputValue.trim()}
                  type="submit"
                >
                  {tx("Gửi", "Send")}
                </button>
              </form>
            </>
          )}
        </section>
      )}

      <button
        aria-expanded={isOpen}
        aria-label={tx("Mở trợ lý AI", "Open AI assistant")}
        className={`ai-chat-fab ${isDraggingFab ? "is-dragging" : ""}`}
        onClick={handleFabClick}
        onPointerCancel={finishFabDrag}
        onPointerDown={handleFabPointerDown}
        onPointerMove={handleFabPointerMove}
        onPointerUp={finishFabDrag}
        ref={fabRef}
        style={
          fabPos
            ? {
                left: fabPos.left,
                top: fabPos.top,
                right: "auto",
                bottom: "auto",
              }
            : undefined
        }
        title={tx("Nhấn để mở hoặc giữ kéo để di chuyển", "Click to open or drag to move")}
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
          <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        </svg>
        <span>{tx("Trợ lý AI", "AI Assistant")}</span>
      </button>
    </>
  );
}
