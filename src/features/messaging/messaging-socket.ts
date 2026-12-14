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

import { useCallback, useEffect, useRef, useState } from "react";
import { io, type Socket } from "socket.io-client";
import { refreshAuthSession } from "@/lib/api/client";
import {
  getSessionAccessToken,
  getStoredSession,
  hasAuthSession,
} from "@/features/user/auth-client";
import {
  createClientMessageId,
  isChatUuid,
  markGatewayConversationRead,
  normalizeMessageContext,
  sendGatewayMessage,
} from "./messaging-client";
import type { ChatConversation, ChatMessage, MessageContext } from "./types";

export interface TypingEventPayload {
  conversationId: string;
  actorId: string;
  expiresAt: number;
}

export interface SyncRequiredPayload {
  reason: string;
  conversationId?: string;
}

export interface UseMessagingSocketOptions {
  enabled: boolean;
  locale: "vi" | "en";
  activeConversationId: string | null;
  onMessageCreated?: (message: ChatMessage) => void;
  onConversationUpdated?: (conversation: ChatConversation) => void;
  onTyping?: (event: TypingEventPayload) => void;
  onSyncRequired?: (event: SyncRequiredPayload) => void;
}

interface SocketAckError {
  status?: number;
  code?: string;
  message?: string;
}

type SocketAckResult<T> =
  | { ok: true; data: T }
  | { ok: false; error?: SocketAckError };

const TYPING_THROTTLE_MS = 3000;
const SOCKET_ACK_TIMEOUT_MS = 6000;

export function resolveMessagingSocketBaseUrl(
  locationLike?: { origin: string; hostname: string; port: string },
  explicitUrl?: string,
): string {
  const override = (
    explicitUrl !== undefined
      ? explicitUrl
      : process.env.NEXT_PUBLIC_MESSAGING_SOCKET_URL ?? ""
  ).trim();
  if (override) {
    return override.replace(/\/+$/, "");
  }
  const loc =
    locationLike !== undefined
      ? locationLike
      : typeof window !== "undefined"
        ? window.location
        : undefined;
  if (!loc) return "";
  if (
    (loc.hostname === "localhost" || loc.hostname === "127.0.0.1") &&
    loc.port !== "" &&
    loc.port !== "80" &&
    loc.port !== "443" &&
    loc.port !== "3000"
  ) {
    return `http://${loc.hostname}:3000`;
  }
  return loc.origin.replace(/\/+$/, "");
}

export function buildSocketAuthPayload(
  locale: "vi" | "en",
  accessToken?: string,
): { locale: "vi" | "en"; token?: string } {
  const cleanToken = accessToken?.trim();
  return cleanToken ? { locale, token: cleanToken } : { locale };
}

export function useMessagingSocket(options: UseMessagingSocketOptions) {
  const {
    enabled,
    locale,
    activeConversationId,
    onMessageCreated,
    onConversationUpdated,
    onTyping,
    onSyncRequired,
  } = options;

  const [socketConnected, setSocketConnected] = useState(false);

  const handlersRef = useRef({
    onMessageCreated,
    onConversationUpdated,
    onTyping,
    onSyncRequired,
  });
  useEffect(() => {
    handlersRef.current = {
      onMessageCreated,
      onConversationUpdated,
      onTyping,
      onSyncRequired,
    };
  }, [onMessageCreated, onConversationUpdated, onTyping, onSyncRequired]);

  const activeIdRef = useRef<string | null>(activeConversationId);
  useEffect(() => {
    activeIdRef.current = activeConversationId;
  }, [activeConversationId]);

  const socketRef = useRef<Socket | null>(null);
  const subscribedIdRef = useRef<string | null>(null);
  const refreshedOn401Ref = useRef(false);
  const lastTypingAtRef = useRef<Record<string, number>>({});

  useEffect(() => {
    if (!enabled || typeof window === "undefined") {
      return;
    }
    const session = getStoredSession();
    if (!hasAuthSession(session)) {
      return;
    }

    const baseUrl = resolveMessagingSocketBaseUrl();
    const token = getSessionAccessToken(session);
    const socket = io(`${baseUrl}/messaging`, {
      transports: ["websocket"],
      withCredentials: true,
      reconnection: true,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 15000,
      timeout: 5000,
      auth: buildSocketAuthPayload(locale, token),
    });

    socketRef.current = socket;
    refreshedOn401Ref.current = false;

    socket.on("connect", () => {
      setSocketConnected(true);
      refreshedOn401Ref.current = false;
      const currentActive = activeIdRef.current;
      if (currentActive && isChatUuid(currentActive)) {
        subscribedIdRef.current = currentActive;
        socket.emit("conversation.subscribe", { conversationId: currentActive });
      }
    });

    socket.on("disconnect", () => {
      setSocketConnected(false);
      subscribedIdRef.current = null;
    });

    socket.on("connect_error", (err: Error & { data?: SocketAckError }) => {
      setSocketConnected(false);
      if (err?.data?.status === 401 && !refreshedOn401Ref.current) {
        refreshedOn401Ref.current = true;
        const hadToken = Boolean(getSessionAccessToken(getStoredSession()));
        void refreshAuthSession(hadToken).then((ok) => {
          if (!ok || socketRef.current !== socket) return;
          const nextToken = getSessionAccessToken(getStoredSession());
          socket.auth = buildSocketAuthPayload(locale, nextToken);
          socket.connect();
        });
      }
    });

    socket.on("message.created", (msg: ChatMessage) => {
      handlersRef.current.onMessageCreated?.(msg);
    });

    socket.on("conversation.updated", (conv: ChatConversation) => {
      handlersRef.current.onConversationUpdated?.(conv);
    });

    socket.on("conversation.typing", (ev: TypingEventPayload) => {
      handlersRef.current.onTyping?.(ev);
    });

    socket.on("sync.required", (ev: SyncRequiredPayload) => {
      handlersRef.current.onSyncRequired?.(ev);
    });

    return () => {
      if (subscribedIdRef.current && socket.connected) {
        socket.emit("conversation.unsubscribe", {
          conversationId: subscribedIdRef.current,
        });
      }
      subscribedIdRef.current = null;
      socket.disconnect();
      socket.removeAllListeners();
      if (socketRef.current === socket) {
        socketRef.current = null;
      }
    };
  }, [enabled, locale]);

  const isConnected = enabled && socketConnected;

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !isConnected || !socket.connected) return;

    const prev = subscribedIdRef.current;
    if (prev && prev !== activeConversationId) {
      socket.emit("conversation.unsubscribe", { conversationId: prev });
      subscribedIdRef.current = null;
    }

    if (
      activeConversationId &&
      isChatUuid(activeConversationId) &&
      subscribedIdRef.current !== activeConversationId
    ) {
      subscribedIdRef.current = activeConversationId;
      socket.emit("conversation.subscribe", {
        conversationId: activeConversationId,
      });
    }
  }, [activeConversationId, isConnected]);

  const sendMessage = useCallback(
    async (
      conversationId: string,
      text: string,
      context: MessageContext = { type: "NONE" },
    ): Promise<ChatMessage> => {
      const clientMessageId = createClientMessageId();
      const normalizedContext = normalizeMessageContext(context);
      const socket = socketRef.current;

      if (socket?.connected && isChatUuid(conversationId)) {
        try {
          const ack = await new Promise<
            SocketAckResult<{ message: ChatMessage }>
          >((resolve, reject) => {
            socket
              .timeout(SOCKET_ACK_TIMEOUT_MS)
              .emit(
                "message.send",
                {
                  conversationId,
                  clientMessageId,
                  text,
                  context: normalizedContext,
                },
                (
                  timeoutErr: Error | null,
                  response: SocketAckResult<{ message: ChatMessage }>,
                ) => {
                  if (timeoutErr) {
                    reject(timeoutErr);
                    return;
                  }
                  resolve(response);
                },
              );
          });

          if (ack?.ok && ack.data?.message) {
            return ack.data.message;
          }

          const errStatus = !ack?.ok ? ack?.error?.status : undefined;
          if (
            typeof errStatus === "number" &&
            errStatus >= 400 &&
            errStatus < 500 &&
            errStatus !== 401
          ) {
            const clientErr = new Error(
              (!ack?.ok && ack?.error?.message) || "Gửi tin nhắn thất bại.",
            );
            clientErr.name = "MessagingClientAckError";
            throw clientErr;
          }
        } catch (err) {
          if (err instanceof Error && err.name === "MessagingClientAckError") {
            throw err;
          }
        }
      }

      return sendGatewayMessage(
        conversationId,
        text,
        normalizedContext,
        clientMessageId,
      );
    },
    [],
  );

  const sendReceipt = useCallback(
    (
      conversationId: string,
      type: "read" | "delivered",
      sequence: number,
    ) => {
      if (!isChatUuid(conversationId) || sequence <= 0) return;
      const socket = socketRef.current;
      if (socket?.connected) {
        socket.emit("conversation.receipt", {
          conversationId,
          type,
          sequence,
        });
        return;
      }
      if (type === "read") {
        void markGatewayConversationRead(conversationId, sequence);
      }
    },
    [],
  );

  const notifyTyping = useCallback((conversationId: string) => {
    if (!isChatUuid(conversationId)) return;
    const socket = socketRef.current;
    if (!socket?.connected) return;
    const now = Date.now();
    const lastSent = lastTypingAtRef.current[conversationId] ?? 0;
    if (now - lastSent < TYPING_THROTTLE_MS) return;
    lastTypingAtRef.current[conversationId] = now;
    socket.emit("conversation.typing", { conversationId });
  }, []);

  return {
    isConnected,
    sendMessage,
    sendReceipt,
    notifyTyping,
  };
}
