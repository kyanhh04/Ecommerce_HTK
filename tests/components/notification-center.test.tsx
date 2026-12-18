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
import React from "react";
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AccountNotificationsTab } from "@/features/account/account-notifications-tab";
import { emitNotificationsChanged } from "@/features/notification/notification-client";
import { authFetch } from "@/lib/api/client";
import { centerRequest, labels } from "@/features/notification/center-api";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/lib/api/client", () => ({ authFetch: vi.fn() }));
vi.mock("@/features/notification/center-api", async (importOriginal) => ({
  ...(await importOriginal<
    typeof import("@/features/notification/center-api")
  >()),
  centerRequest: vi.fn(),
}));
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
describe("Notification center", () => {
  it("distinguishes server errors, loads the next cursor, filters and resyncs after a live event", async () => {
    let failed = true,
      updated = false;
    const api = vi.mocked(authFetch);
    api.mockImplementation(async (input) => {
      const path = String(input);
      if (path.endsWith("unread-count"))
        return Response.json({ unreadCount: 1 });
      if (failed) return new Response(null, { status: 503 });
      const more = path.includes("cursor=next");
      const title = updated
        ? "Giao dịch mới"
        : more
          ? "Thông báo cũ"
          : "Thông báo đầu tiên";
      return Response.json({
        items: [
          {
            notificationId: more ? "b" : "a",
            messageKey: "notifications.campaign",
            params: { title, body: "Nội dung" },
            createdAt: new Date().toISOString(),
            readAt: null,
          },
        ],
        nextCursor: more ? null : "next",
      });
    });
    render(<AccountNotificationsTab />);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Không tải được",
    );
    failed = false;
    fireEvent.click(screen.getByText("Thử lại"));
    fireEvent.click(await screen.findByText("Xem thêm"));
    expect(await screen.findByText("Thông báo cũ")).toBeInTheDocument();
    fireEvent.click(screen.getByText("Điểm thưởng"));
    fireEvent.click(screen.getByLabelText("Chỉ hiện chưa đọc"));
    await waitFor(() =>
      expect(
        api.mock.calls.some(([url]) =>
          String(url).includes("category=LOYALTY&unread=true"),
        ),
      ).toBe(true),
    );
    updated = true;
    act(() => emitNotificationsChanged());
    expect(await screen.findByText("Giao dịch mới")).toBeInTheDocument();
  });
  it("locks security, saves each channel separately and keeps the other preferences", async () => {
    vi.mocked(authFetch).mockResolvedValue(Response.json({ items: [] }));
    const settings = Object.fromEntries(
      Object.keys(labels).map((k) => [k, { web: true, email: true }]),
    );
    vi.mocked(centerRequest).mockResolvedValue(settings);
    render(<AccountNotificationsTab />);
    fireEvent.click(screen.getByText("Cài đặt"));
    expect(
      await screen.findByLabelText("Bảo mật tài khoản - email"),
    ).toBeDisabled();
    fireEvent.click(screen.getByLabelText("Đơn hàng và thanh toán - web"));
    fireEvent.click(screen.getByText("Lưu cài đặt"));
    await waitFor(() =>
      expect(centerRequest).toHaveBeenLastCalledWith("preferences", {
        ...settings,
        orders: { web: false, email: true },
      }),
    );
  });
});
