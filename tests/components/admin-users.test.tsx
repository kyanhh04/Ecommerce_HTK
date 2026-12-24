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
import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import AdminUsersPage from "@/app/admin/users/page";
import UserDetailPage from "@/app/admin/users/[userId]/user-detail-page";
import { gatewayRequest } from "@/lib/api/client";
import { LOCALE_STORAGE_KEY } from "@/lib/i18n/client";

vi.mock("@/features/user/auth-client", () => ({
  getStoredSession: () => ({}),
  hasAuthSession: () => true,
  getSessionAccessToken: () => "admin",
}));

vi.mock("@/lib/api/client", () => ({ gatewayRequest: vi.fn() }));

const users = ["NEW", "SILVER", "GOLD", "DIAMOND", null, "UNKNOWN"].map(
  (tierCode, i) => ({
    id: `user-${i}`,
    email: `user-${i}@example.com`,
    role: "BUYER",
    status: "ACTIVE",
    tierCode,
  }),
);
const emptyPage = { page: 1, limit: 1, totalPages: 1, total: 0, data: [] };

afterEach(() => {
  localStorage.removeItem(LOCALE_STORAGE_KEY);
  vi.clearAllMocks();
});

describe("Admin user membership tiers", () => {
  it("requests tiers for the table only and distinguishes new from unavailable", async () => {
    vi.mocked(gatewayRequest).mockImplementation(async (path) => {
      const query = new URL(path, "https://example.com").searchParams;
      return query.get("includeTier") === "true"
        ? { ...emptyPage, limit: 20, total: users.length, data: users }
        : emptyPage;
    });
    render(<AdminUsersPage />);

    await screen.findByRole("cell", { name: "Bạc" });
    const headers = screen.getAllByRole("columnheader");
    const tierIndex = headers.indexOf(
      screen.getByRole("columnheader", { name: "Hạng thành viên" }),
    );
    const rows = screen.getAllByRole("row").slice(1);
    expect(
      rows.map(
        (row) => within(row).getAllByRole("cell")[tierIndex].textContent,
      ),
    ).toEqual(["Thành viên mới", "Bạc", "Vàng", "Kim Cương", "—", "—"]);
    const tierRequests = vi
      .mocked(gatewayRequest)
      .mock.calls.filter(([path]) => path.includes("includeTier"));
    expect(tierRequests).toHaveLength(1);
    expect(tierRequests[0][0]).toContain("limit=20");
  });

  it("preserves the detail response tier and renders it in English", async () => {
    localStorage.setItem(LOCALE_STORAGE_KEY, "en");
    vi.mocked(gatewayRequest)
      .mockResolvedValueOnce(users[2])
      .mockResolvedValueOnce(emptyPage);
    render(<UserDetailPage userId="user-2" />);

    const label = await screen.findByText("Membership tier");
    expect(label.nextElementSibling).toHaveTextContent("Gold");
  });
});
