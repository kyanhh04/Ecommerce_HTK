// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  completeRegister,
  getSessionAccessToken,
  getStoredSession,
  hasAuthSession,
  loginGoogle,
  loginUser,
  logoutUser,
  syncSessionUserProfile,
} from "@/features/user/auth-client";
import { authFetch, gatewayRequest } from "@/lib/api/client";

vi.mock("@/lib/api/data-source", () => ({
  useMockData: false,
}));

const BUYER_USER = {
  userId: "55555555-5555-5555-5555-555555555555",
  email: "buyer@htk.local",
  fullName: "Nguyễn Văn Mua",
  role: "BUYER" as const,
  status: "ACTIVE" as const,
  isEmailVerified: true,
  createdAt: "2026-12-11T00:00:00.000Z",
};

beforeEach(() => {
  localStorage.clear();
  document.cookie = "accessToken=; path=/; max-age=0; SameSite=Lax";
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("HttpOnly cookie auth session mode", () => {
  it("logs in via X-Auth-Session: cookie without persisting tokens in JS storage or cookies", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ message: "OK", user: BUYER_USER }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await loginUser("buyer@htk.local", "Password@123");

    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/v1/auth/login");
    expect(init?.credentials).toBe("include");
    expect(new Headers(init?.headers).get("X-Auth-Session")).toBe("cookie");

    const session = getStoredSession();
    expect(hasAuthSession(session)).toBe(true);
    expect(getSessionAccessToken(session)).toBeUndefined();
    expect(session?.tokens).toBeUndefined();
    expect(session?.sessionMode).toBe("cookie");
    expect(document.cookie).not.toContain("accessToken=");
  });

  it("supports Google login and completeRegister extended profile sync in cookie mode", async () => {
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ user: BUYER_USER }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ user: BUYER_USER }), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ...BUYER_USER, gender: "FEMALE" }),
          {
            status: 200,
            headers: { "Content-Type": "application/json" },
          },
        ),
      );
    vi.stubGlobal("fetch", fetchMock);

    await loginGoogle("google-id-token");
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get("X-Auth-Session")).toBe(
      "cookie",
    );
    expect(getStoredSession()?.sessionMode).toBe("cookie");

    await completeRegister({
      email: "buyer@htk.local",
      verificationToken: "verify-1",
      password: "Password@123",
      confirmPassword: "Password@123",
      fullName: "Nguyễn Văn Mua",
      gender: "FEMALE",
    });

    expect(new Headers(fetchMock.mock.calls[1][1]?.headers).get("X-Auth-Session")).toBe(
      "cookie",
    );
    const [meUrl, meInit] = fetchMock.mock.calls[2];
    expect(meUrl).toBe("/v1/me");
    expect(meInit?.credentials).toBe("include");
    expect(new Headers(meInit?.headers).get("Authorization")).toBeNull();
    expect(getStoredSession()?.user.gender).toBe("FEMALE");
    expect(getStoredSession()?.tokens).toBeUndefined();
  });

  it("refreshes cookie session with {} on 401 and retries without Authorization header", async () => {
    localStorage.setItem(
      "app_auth_session",
      JSON.stringify({ user: BUYER_USER, sessionMode: "cookie" }),
    );

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(new Response(JSON.stringify({ code: "UNAUTHENTICATED" }), { status: 401 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({}), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [] }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const orders = await gatewayRequest<{ items: unknown[] }>("/v1/orders");
    expect(orders).toEqual({ items: [] });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    const [refreshUrl, refreshInit] = fetchMock.mock.calls[1];
    expect(refreshUrl).toBe("/v1/auth/refresh-token");
    expect(refreshInit?.credentials).toBe("include");
    expect(refreshInit?.body).toBe("{}");
    expect(new Headers(refreshInit?.headers).get("X-Auth-Session")).toBe("cookie");

    const [, retryInit] = fetchMock.mock.calls[2];
    expect(retryInit?.credentials).toBe("include");
    expect(new Headers(retryInit?.headers).get("Authorization")).toBeNull();

    const afRes = await authFetch("/v1/me");
    expect(afRes.ok).toBe(true);
    expect(fetchMock.mock.calls[3][1]?.credentials).toBe("include");
    expect(new Headers(fetchMock.mock.calls[3][1]?.headers).get("Authorization")).toBeNull();
  });

  it("calls POST /v1/auth/logout with {} in cookie mode and syncs/clears profile cleanly", async () => {
    localStorage.setItem(
      "app_auth_session",
      JSON.stringify({ user: BUYER_USER, sessionMode: "cookie" }),
    );

    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ ...BUYER_USER, fullName: "Tên Mới" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      )
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: "OK" }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const updated = await syncSessionUserProfile({ force: true });
    expect(updated?.fullName).toBe("Tên Mới");
    expect(getStoredSession()?.user.fullName).toBe("Tên Mới");

    await logoutUser();
    expect(getStoredSession()).toBeNull();
    const [logoutUrl, logoutInit] = fetchMock.mock.calls[1];
    expect(logoutUrl).toBe("/v1/auth/logout");
    expect(logoutInit?.credentials).toBe("include");
    expect(logoutInit?.body).toBe("{}");
    expect(new Headers(logoutInit?.headers).get("X-Auth-Session")).toBe("cookie");
  });

  it("never creates an offline mock session when Gateway returns 503 during login or register", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ message: "Service Unavailable" }), {
        status: 503,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(loginUser("admin@example.test", "any-pass")).rejects.toMatchObject({
      status: 503,
    });
    expect(getStoredSession()).toBeNull();

    await expect(
      completeRegister({
        email: "new@example.test",
        verificationToken: "tok",
        password: "Password@123",
        confirmPassword: "Password@123",
      }),
    ).rejects.toMatchObject({ status: 503 });
    expect(getStoredSession()).toBeNull();
  });
});
