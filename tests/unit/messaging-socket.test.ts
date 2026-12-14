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

// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
  mockIo,
  mockSendGatewayMessage,
  mockMarkGatewayConversationRead,
  mockHasAuthSession,
  mockGetStoredSession,
  mockGetSessionAccessToken,
} = vi.hoisted(() => ({
  mockIo: vi.fn(),
  mockSendGatewayMessage: vi.fn(),
  mockMarkGatewayConversationRead: vi.fn(),
  mockHasAuthSession: vi.fn(),
  mockGetStoredSession: vi.fn(),
  mockGetSessionAccessToken: vi.fn(),
}));

vi.mock("socket.io-client", () => ({
  io: mockIo,
}));

vi.mock("@/features/messaging/messaging-client", () => ({
  createClientMessageId: () => "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  isChatUuid: (v: string) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v),
  markGatewayConversationRead: mockMarkGatewayConversationRead,
  normalizeMessageContext: (ctx: unknown) => ctx ?? { type: "NONE" },
  sendGatewayMessage: mockSendGatewayMessage,
}));

vi.mock("@/features/user/auth-client", () => ({
  getStoredSession: mockGetStoredSession,
  hasAuthSession: mockHasAuthSession,
  getSessionAccessToken: mockGetSessionAccessToken,
}));

import {
  buildSocketAuthPayload,
  resolveMessagingSocketBaseUrl,
  useMessagingSocket,
} from "@/features/messaging/messaging-socket";

function createFakeSocket() {
  const listeners = new Map<string, Array<(...args: unknown[]) => void>>();
  const emitCalls: Array<{ event: string; payload: unknown }> = [];
  let ackHandler:
    | ((err: Error | null, res: unknown) => void)
    | undefined;

  const socket = {
    connected: false,
    auth: {} as Record<string, unknown>,
    on: vi.fn((event: string, fn: (...args: unknown[]) => void) => {
      const list = listeners.get(event) ?? [];
      list.push(fn);
      listeners.set(event, list);
      return socket;
    }),
    emit: vi.fn((event: string, payload: unknown) => {
      emitCalls.push({ event, payload });
      return socket;
    }),
    timeout: vi.fn(() => ({
      emit: (
        event: string,
        payload: unknown,
        cb: (err: Error | null, res: unknown) => void,
      ) => {
        emitCalls.push({ event, payload });
        ackHandler = cb;
      },
    })),
    connect: vi.fn(() => socket),
    disconnect: vi.fn(() => {
      socket.connected = false;
      return socket;
    }),
    removeAllListeners: vi.fn(() => {
      listeners.clear();
      return socket;
    }),
    trigger(event: string, ...args: unknown[]) {
      if (event === "connect") socket.connected = true;
      if (event === "disconnect") socket.connected = false;
      for (const fn of listeners.get(event) ?? []) {
        fn(...args);
      }
    },
    resolveLastAck(err: Error | null, res: unknown) {
      ackHandler?.(err, res);
    },
    emitCalls,
  };

  return socket;
}

describe("messaging-socket helpers & hook", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetStoredSession.mockReturnValue({
      user: { userId: "11111111-1111-4111-8111-111111111111" },
      sessionMode: "cookie",
    });
    mockHasAuthSession.mockReturnValue(true);
    mockGetSessionAccessToken.mockReturnValue(undefined);
  });

  it("resolves same-origin in production, port 3000 on local dev, and honors explicit override", () => {
    expect(
      resolveMessagingSocketBaseUrl(
        { origin: "https://shop.htk.vn", hostname: "shop.htk.vn", port: "" },
        "",
      ),
    ).toBe("https://shop.htk.vn");
    expect(
      resolveMessagingSocketBaseUrl(
        { origin: "http://localhost:5173", hostname: "localhost", port: "5173" },
        "",
      ),
    ).toBe("http://localhost:3000");
    expect(
      resolveMessagingSocketBaseUrl(
        { origin: "https://shop.htk.vn", hostname: "shop.htk.vn", port: "" },
        "https://ws.htk.vn/",
      ),
    ).toBe("https://ws.htk.vn");
  });

  it("omits token key in cookie mode and includes token when provided", () => {
    const cookieAuth = buildSocketAuthPayload("vi");
    expect(cookieAuth).toEqual({ locale: "vi" });
    expect("token" in cookieAuth).toBe(false);

    const tokenAuth = buildSocketAuthPayload("en", "jwt-token");
    expect(tokenAuth).toEqual({ locale: "en", token: "jwt-token" });
  });

  it("subscribes, dispatches events, sends via WS ack, falls back to REST on disconnect, and throttles typing", async () => {
    const fakeSocket = createFakeSocket();
    mockIo.mockReturnValue(fakeSocket);

    const conv1 = "22222222-2222-4222-8222-222222222222";
    const conv2 = "33333333-3333-4333-8333-333333333333";
    const onMessageCreated = vi.fn();
    const onConversationUpdated = vi.fn();
    const onTyping = vi.fn();

    const { result, rerender, unmount } = renderHook(
      (props: { activeConversationId: string | null }) =>
        useMessagingSocket({
          enabled: true,
          locale: "vi",
          activeConversationId: props.activeConversationId,
          onMessageCreated,
          onConversationUpdated,
          onTyping,
        }),
      { initialProps: { activeConversationId: conv1 } },
    );

    expect(mockIo).toHaveBeenCalledWith(
      expect.stringMatching(/\/messaging$/),
      expect.objectContaining({
        transports: ["websocket"],
        withCredentials: true,
        auth: { locale: "vi" },
      }),
    );

    act(() => {
      fakeSocket.trigger("connect");
    });

    expect(result.current.isConnected).toBe(true);
    expect(fakeSocket.emitCalls).toContainEqual({
      event: "conversation.subscribe",
      payload: { conversationId: conv1 },
    });

    rerender({ activeConversationId: conv2 });
    expect(fakeSocket.emitCalls).toContainEqual({
      event: "conversation.unsubscribe",
      payload: { conversationId: conv1 },
    });
    expect(fakeSocket.emitCalls).toContainEqual({
      event: "conversation.subscribe",
      payload: { conversationId: conv2 },
    });

    act(() => {
      fakeSocket.trigger("message.created", { id: "m1", text: "Hi" });
      fakeSocket.trigger("conversation.typing", {
        conversationId: conv2,
        actorId: "44444444-4444-4444-8444-444444444444",
        expiresAt: Date.now() + 5000,
      });
      fakeSocket.trigger("conversation.updated", { id: conv2, lastSequence: 2 });
    });

    expect(onMessageCreated).toHaveBeenCalledWith({ id: "m1", text: "Hi" });
    expect(onTyping).toHaveBeenCalledTimes(1);
    expect(onConversationUpdated).toHaveBeenCalledWith({
      id: conv2,
      lastSequence: 2,
    });

    // Typing throttle within 3000ms
    act(() => {
      result.current.notifyTyping(conv2);
      result.current.notifyTyping(conv2);
    });
    expect(
      fakeSocket.emitCalls.filter((c) => c.event === "conversation.typing"),
    ).toHaveLength(1);

    // Send over WebSocket ack
    const sendPromise = result.current.sendMessage(conv2, "Hello WS");
    fakeSocket.resolveLastAck(null, {
      ok: true,
      data: { message: { id: "m2", text: "Hello WS" } },
    });
    await expect(sendPromise).resolves.toEqual({ id: "m2", text: "Hello WS" });
    expect(mockSendGatewayMessage).not.toHaveBeenCalled();

    // Fall back to REST with identical clientMessageId when socket disconnects
    act(() => {
      fakeSocket.trigger("disconnect");
    });
    expect(result.current.isConnected).toBe(false);

    mockSendGatewayMessage.mockResolvedValueOnce({ id: "m3", text: "Fallback" });
    await expect(
      result.current.sendMessage(conv2, "Fallback"),
    ).resolves.toEqual({ id: "m3", text: "Fallback" });
    expect(mockSendGatewayMessage).toHaveBeenCalledWith(
      conv2,
      "Fallback",
      { type: "NONE" },
      "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
    );

    unmount();
    expect(fakeSocket.disconnect).toHaveBeenCalled();
  });
});
