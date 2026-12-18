// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  buildBehaviorEventRecord,
  clearSuggestionHistory,
  getHeaderSuggestions,
  rankSuggestions,
  requestRecommendations,
  rememberSuggestionView,
  getSuggestionView,
  subscribeSuggestionView,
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
  clearSuggestionHistory();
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
    const parsedBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body)) as {
      events: Array<{ eventId: string; type: string }>;
    };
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
      new Response(
        JSON.stringify({ items: [{ eventId: "x", duplicate: false }] }),
        {
          status: 200,
          headers: { "Content-Type": "application/json" },
        },
      ),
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

describe("header recommendations", () => {
  const product = (productId: string, categoryId = productId) => ({
    productId,
    categoryId,
    shopId: "shop",
    name: productId,
    imageUrls: [],
    minPriceVnd: 100,
  });
  const userId = "55555555-5555-5555-5555-555555555555";
  it("refreshes guest suggestions by view without tracking or persisting the view", async () => {
    const phone = product(PRODUCT_ID, "phones");
    const caseItem = product("50000000-0000-4000-8000-000000000021", "cases");
    const shoe = product("50000000-0000-4000-8000-000000000022", "shoes");
    const similar = product("50000000-0000-4000-8000-000000000023", "phones");
    const rows = [shoe, phone, caseItem, similar];
    const fetchMock = vi.fn(async (url: string) => {
      if (String(url).includes("skus/stock")) {
        return Response.json({
          items: rows.map((p) => ({
            skuId: p.productId,
            inStock: true,
            available: 1,
          })),
        });
      }
      if (String(url).includes("products/suggestions")) {
        return Response.json({
          products: rows.map((p) => ({
            ...p,
            variants: [{ skuId: p.productId, price: 100 }],
          })),
        });
      }
      return Response.json({ items: [shoe] });
    });
    vi.stubGlobal("fetch", fetchMock);
    const load = async () =>
      (
        await getHeaderSuggestions(
          "",
          "",
          undefined,
          new AbortController().signal,
        )
      ).products.map((p) => p.productId);
    const changed = vi.fn();
    const unsubscribe = subscribeSuggestionView(changed);
    try {
      expect((await load())[0]).toBe(shoe.productId);
      rememberSuggestionView(
        phone,
        [similar],
        [{ ...caseItem, matchedSkuId: caseItem.productId }],
      );
      expect(await load()).toEqual([
        similar.productId,
        caseItem.productId,
        shoe.productId,
      ]);
      rememberSuggestionView(similar, [], []);
      expect((await load())[0]).toBe(phone.productId);
      expect(changed).toHaveBeenCalledTimes(2);
      expect(localStorage.length).toBe(0);
      expect(
        fetchMock.mock.calls.some(([url]) =>
          /behavior-events|recommendation-requests/.test(url),
        ),
      ).toBe(false);
      setPersonalizationEnabled(false);
      rememberSuggestionView(phone, [similar], []);
      expect(getSuggestionView()).toBeUndefined();
      expect((await load())[0]).toBe(shoe.productId);
    } finally {
      unsubscribe();
    }
  });

  it("does not reuse a signed-in product view for a guest", async () => {
    setCookieBuyerSession();
    rememberSuggestionView(product(TRACE_ID), [product(PRODUCT_ID)], []);
    localStorage.clear();
    const fetchMock = vi.fn(async () => Response.json({ products: [] }));
    vi.stubGlobal("fetch", fetchMock);
    await getHeaderSuggestions("", "", undefined, new AbortController().signal);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      expect.not.stringContaining("ids="),
      expect.anything(),
    );
  });

  it("mixes sources, deduplicates and limits featured categories", () => {
    const personal = [
      product("a", "x"),
      product("b", "x"),
      product("c", "x"),
      product("d"),
    ];
    const accessory = product("e");
    const newest = { ...product("new"), createdAt: new Date().toISOString() };
    const ranked = rankSuggestions(
      [product("popular"), product("other"), ...personal, accessory, newest],
      { personal, accessories: [personal[0], accessory] },
      "",
    );
    expect(ranked.map((p) => p.productId)).toEqual([
      "a",
      "b",
      "d",
      "e",
      "popular",
      "new",
    ]);
  });
  it("uses preferences only within the same keyword relevance class", () => {
    const rows = [120, 90, 90].map((relevance, i) => ({
      ...product(String(i), "same"),
      relevance,
    }));
    expect(
      rankSuggestions(
        rows,
        { personal: [rows[2]], accessories: [] },
        "phone",
      ).map((p) => p.productId),
    ).toEqual(["0", "2", "1"]);
  });
  it("keeps server positions and prices the cheapest available SKU", async () => {
    const soldOut = "50000000-0000-4000-8000-000000000017";
    const emptySku = "60000000-0000-4000-8000-000000000017";
    vi.stubGlobal("fetch", vi.fn(async (url: string) => {
      if (String(url).includes("recommendation-requests")) {
        return Response.json({
          items: [
            { ...product(soldOut), position: 0 },
            { ...product(PRODUCT_ID), position: 1 },
          ],
          recommendationRequestId: TRACE_ID,
          traceable: true,
        });
      }
      if (String(url).includes("skus/stock")) {
        return Response.json({ items: [
          { skuId: emptySku, inStock: false, available: 0 },
          { skuId: SKU_ID, inStock: true, available: 3 },
        ] });
      }
      return Response.json({ products: [
        { ...product(soldOut), variants: [{ skuId: emptySku, price: 10 }] },
        { ...product(PRODUCT_ID), variants: [
          { skuId: "unavailable", price: 20 }, { skuId: SKU_ID, price: 30 },
        ] },
      ] });
    }));
    const response = await requestRecommendations({
      context: "similar", productId: TRACE_ID, checkStock: true,
    });
    expect(response?.items).toMatchObject([
      { productId: PRODUCT_ID, minPriceVnd: 30, position: 1, defaultSkuId: SKU_ID },
    ]);
    expect(response?.recommendationRequestId).toBe(TRACE_ID);
  });

  it("uses stocked catalog results when recommendations fail", async () => {
    setCookieBuyerSession();
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string) => {
        if (String(url).includes("recommendation-requests"))
          return new Response(null, { status: 503 });
        if (String(url).includes("skus/stock"))
          return Response.json({
            items: [{ skuId: SKU_ID, inStock: true, available: 1 }],
          });
        return Response.json({
          products: [
            {
              ...product(PRODUCT_ID),
              variants: [{ skuId: SKU_ID, price: 42 }],
            },
          ],
        });
      }),
    );
    const result = await getHeaderSuggestions(
      "",
      userId,
      undefined,
      new AbortController().signal,
    );
    expect(result.products).toMatchObject([
      { productId: PRODUCT_ID, minPriceVnd: 42 },
    ]);
  });
  it("caches picks but rechecks stock and stops using personal data on opt-out", async () => {
    setCookieBuyerSession();
    const requests: string[] = [];
    const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
      requests.push(String(url));
      if (String(url).includes("behavior-events")) return Response.json({});
      if (String(url).includes("recommendation-requests")) {
        const body = JSON.parse(String(init.body));
        if (body.context === "complementary")
          return Response.json({ items: [] });
        return Response.json({ items: [product(PRODUCT_ID)] });
      }
      if (String(url).includes("skus/stock"))
        return Response.json({
          items: [{ skuId: "ok", inStock: true, available: 1 }],
        });
      return Response.json({
        query: "",
        categories: [],
        keywords: [],
        products: [
          {
            ...product(PRODUCT_ID),
            variants: [
              { skuId: "empty", price: 10 },
              { skuId: "ok", price: 20 },
            ],
          },
          { ...product("sold-out"), variants: [{ skuId: "gone", price: 50 }] },
        ],
      });
    });
    vi.stubGlobal("fetch", fetchMock);
    rememberSuggestionView(product(TRACE_ID), [product(PRODUCT_ID)], []);
    const load = () =>
      getHeaderSuggestions("", userId, undefined, new AbortController().signal);
    expect((await load()).products.map((p) => p.minPriceVnd)).toEqual([20]);
    await load();
    expect(
      requests.filter((url) => url.includes("recommendation-requests")),
    ).toHaveLength(1);
    expect(requests.filter((url) => url.includes("skus/stock"))).toHaveLength(
      2,
    );
    expect(requests.some((url) => url.includes("ids=" + PRODUCT_ID))).toBe(
      true,
    );
    setPersonalizationEnabled(false);
    requests.length = 0;
    await load();
    expect(
      requests.some(
        (url) =>
          url.includes("recommendation-requests") || url.includes("ids="),
      ),
    ).toBe(false);
  });
});
