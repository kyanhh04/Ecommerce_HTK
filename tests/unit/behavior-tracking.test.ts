// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildBehaviorEventRecord,
  isRecommendationTraceActive,
  sendBehaviorEventsWithRetry,
  setPersonalizationEnabled,
  trackProductBehaviorEventsBatch,
} from "@/features/catalog/recommendation-client";

vi.mock("@/lib/api/data-source", () => ({
  useMockData: false,
}));

const STORAGE_KEY_AUTH = "app_auth_session";
const PRODUCT_ID = "50000000-0000-4000-8000-000000000016";
const SKU_ID = "60000000-0000-4000-8000-000000000016";
const TRACE_ID = "70000000-0000-4000-8000-000000000001";

function setCookieBuyerSession(role = "BUYER") {
  localStorage.setItem(
    STORAGE_KEY_AUTH,
    JSON.stringify({
      user: {
        userId: "55555555-5555-5555-5555-555555555555",
        email: "buyer@htk.local",
        role,
      },
      sessionMode: "cookie",
    }),
  );
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("behavior tracking client", () => {
  it("builds valid event payloads with UUID, occurredAt UTC ms, skuId, and positions up to 49", () => {
    const viewEvent = buildBehaviorEventRecord(
      {
        type: "product.viewed.v1",
        productId: PRODUCT_ID.toUpperCase(),
        skuId: SKU_ID.toUpperCase(),
      },
      "2026-12-12T10:00:00.123Z",
    );
    expect(viewEvent).toMatchObject({
      type: "product.viewed.v1",
      occurredAt: "2026-12-12T10:00:00.123Z",
      productId: PRODUCT_ID,
      skuId: SKU_ID,
    });
    expect(viewEvent?.eventId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );

    const highPosImp = buildBehaviorEventRecord({
      type: "recommendation.impressed.v1",
      productId: PRODUCT_ID,
      skuId: SKU_ID,
      recommendationRequestId: TRACE_ID,
      position: 49,
    });
    expect(highPosImp).toMatchObject({
      type: "recommendation.impressed.v1",
      productId: PRODUCT_ID,
      recommendationRequestId: TRACE_ID,
      position: 49,
    });
    expect(highPosImp?.skuId).toBeUndefined();

    expect(
      buildBehaviorEventRecord({
        type: "recommendation.impressed.v1",
        productId: PRODUCT_ID,
      }),
    ).toBeNull();
    expect(
      buildBehaviorEventRecord({
        type: "recommendation.impressed.v1",
        productId: PRODUCT_ID,
        recommendationRequestId: TRACE_ID,
        position: 50,
      }),
    ).toBeNull();
  });

  it("validates recommendation trace flags and expiry timestamps", () => {
    expect(
      isRecommendationTraceActive(
        {
          traceable: true,
          recommendationRequestId: TRACE_ID,
          expiresAt: "2026-12-12T10:15:00.000Z",
        },
        Date.parse("2026-12-12T10:00:00.000Z"),
      ),
    ).toBe(true);

    expect(
      isRecommendationTraceActive(
        {
          traceable: false,
          recommendationRequestId: TRACE_ID,
          expiresAt: "2026-12-12T10:15:00.000Z",
        },
        Date.parse("2026-12-12T10:00:00.000Z"),
      ),
    ).toBe(false);

    expect(
      isRecommendationTraceActive(
        {
          traceable: true,
          recommendationRequestId: TRACE_ID,
          expiresAt: "2026-12-12T09:59:59.000Z",
        },
        Date.parse("2026-12-12T10:00:00.000Z"),
      ),
    ).toBe(false);
  });

  it("retries network errors with the exact same eventId and payload", async () => {
    const fetchMock = vi
      .fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockRejectedValueOnce(new TypeError("Failed to fetch"))
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({ items: [{ eventId: "e1", duplicate: true }] }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
      );
    const waitMock = vi.fn<(ms: number) => Promise<void>>().mockResolvedValue();

    const record = buildBehaviorEventRecord(
      {
        type: "cart.add-clicked.v1",
        productId: PRODUCT_ID,
        skuId: SKU_ID,
      },
      "2026-12-12T10:00:00.500Z",
    )!;

    const response = await sendBehaviorEventsWithRetry([record], {
      fetchFn: fetchMock,
      wait: waitMock,
      retryDelaysMs: [10, 20],
    });

    expect(response?.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(waitMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][1]?.body).toBe(
      fetchMock.mock.calls[1][1]?.body,
    );
    const parsedBody = JSON.parse(
      String(fetchMock.mock.calls[0][1]?.body),
    ) as { events: Array<{ eventId: string; type: string }> };
    expect(parsedBody.events[0].eventId).toBe(record.eventId);
    expect(parsedBody.events[0].type).toBe("cart.add-clicked.v1");
  });

  it("does not retry 4xx errors or 503 INTEGRATION_NOT_CONFIGURED", async () => {
    const fetchMock = vi
      .fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ code: "INTEGRATION_NOT_CONFIGURED" }), {
          status: 503,
          headers: { "Content-Type": "application/json" },
        }),
      );
    const waitMock = vi.fn<(ms: number) => Promise<void>>().mockResolvedValue();
    const record = buildBehaviorEventRecord({
      type: "product.viewed.v1",
      productId: PRODUCT_ID,
    })!;

    const res = await sendBehaviorEventsWithRetry([record], {
      fetchFn: fetchMock,
      wait: waitMock,
      retryDelaysMs: [10, 20],
    });

    expect(res?.status).toBe(503);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(waitMock).not.toHaveBeenCalled();
  });

  it("respects authentication, buyer role, and personalization toggle", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ items: [{ eventId: "x", duplicate: false }] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    // 1. Logged out -> skipped
    await trackProductBehaviorEventsBatch([
      { type: "product.clicked.v1", productId: PRODUCT_ID },
    ]);
    expect(fetchMock).not.toHaveBeenCalled();

    // 2. Logged in cookie buyer + personalization disabled -> skipped
    setCookieBuyerSession("BUYER");
    setPersonalizationEnabled(false);
    await trackProductBehaviorEventsBatch([
      { type: "product.clicked.v1", productId: PRODUCT_ID },
    ]);
    expect(fetchMock).not.toHaveBeenCalled();

    // 3. Admin session -> skipped
    setPersonalizationEnabled(true);
    setCookieBuyerSession("ADMIN");
    await trackProductBehaviorEventsBatch([
      { type: "product.clicked.v1", productId: PRODUCT_ID },
    ]);
    expect(fetchMock).not.toHaveBeenCalled();

    // 4. Buyer cookie session + personalization enabled -> posts to /v1/behavior-events
    setCookieBuyerSession("BUYER");
    await trackProductBehaviorEventsBatch([
      { type: "product.clicked.v1", productId: PRODUCT_ID, skuId: SKU_ID },
    ]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/v1/behavior-events");
    expect(fetchMock.mock.calls[0][1]?.credentials).toBe("include");
  });
});
