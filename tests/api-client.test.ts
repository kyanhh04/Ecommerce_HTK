import { afterEach, describe, expect, it, vi } from "vitest";
import { gatewayRequest, GatewayError } from "../src/lib/api/client";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("gatewayRequest", () => {
  it("sends admin shop requests with the access token and returns the response", async () => {
    const responseBody = {
      items: [],
      meta: { page: 1, limit: 10, total: 0, totalPages: 1 },
    };
    const fetchMock = vi
      .fn<typeof fetch>()
      .mockResolvedValue(
        new Response(JSON.stringify(responseBody), { status: 200 }),
      );
    vi.stubGlobal("fetch", fetchMock);

    const result = await gatewayRequest<typeof responseBody>(
      "/v1/admin/shops?search=G%E1%BB%97m&page=1&limit=10",
      { accessToken: "admin-token" },
    );

    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe(
      "http://localhost:3000/v1/admin/shops?search=G%E1%BB%97m&page=1&limit=10",
    );
    expect(new Headers(options?.headers).get("Authorization")).toBe(
      "Bearer admin-token",
    );
    expect(result).toEqual(responseBody);
  });

  it("preserves gateway error details for unsuccessful responses", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(
        JSON.stringify({
          code: "FORBIDDEN",
          message: "Access denied",
          correlationId: "request-123",
        }),
        { status: 403, headers: { "Content-Type": "application/json" } },
      ),
    );
    vi.stubGlobal("fetch", fetchMock);

    await expect(gatewayRequest("/v1/admin/shops")).rejects.toMatchObject({
      name: "GatewayError",
      status: 403,
      code: "FORBIDDEN",
      correlationId: "request-123",
      message: "Access denied",
    } satisfies Partial<GatewayError>);
  });
});
