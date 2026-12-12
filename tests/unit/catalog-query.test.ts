import { afterEach, describe, expect, it, vi } from "vitest";
import { buildCatalogProductsQuery, searchCatalogProducts } from "@/features/catalog/data";
import { createCheckout } from "@/features/order/data";

vi.mock("@/lib/api/data-source", () => ({
  useMockData: false,
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("buildCatalogProductsQuery", () => {
  it("serializes all supported server-side filter and sort query params", () => {
    const query = buildCatalogProductsQuery({
      q: "  gốm sứ  ",
      categoryId: "11111111-1111-1111-1111-111111111111",
      shopId: "22222222-2222-2222-2222-222222222222",
      sort: "PRICE_ASC",
      minPriceVnd: 500_000,
      maxPriceVnd: 1_500_000,
      minRating: 4,
      trustedOnly: true,
      shippingFrom: "Hà Nội",
      discountedOnly: true,
      page: 2,
      pageSize: 20,
    });

    const params = new URLSearchParams(query);
    expect(params.get("q")).toBe("gốm sứ");
    expect(params.get("categoryId")).toBe("11111111-1111-1111-1111-111111111111");
    expect(params.get("shopId")).toBe("22222222-2222-2222-2222-222222222222");
    expect(params.get("sort")).toBe("PRICE_ASC");
    expect(params.get("minPriceVnd")).toBe("500000");
    expect(params.get("maxPriceVnd")).toBe("1500000");
    expect(params.get("minRating")).toBe("4");
    expect(params.get("trustedOnly")).toBe("true");
    expect(params.get("shippingFrom")).toBe("Hà Nội");
    expect(params.get("discountedOnly")).toBe("true");
    expect(params.get("page")).toBe("2");
    expect(params.get("pageSize")).toBe("20");
  });

  it("omits unset, invalid, or inverted maxPriceVnd filters", () => {
    const query = buildCatalogProductsQuery({
      minPriceVnd: 2_000_000,
      maxPriceVnd: 1_000_000,
      minRating: 0,
      trustedOnly: false,
      discountedOnly: false,
      shippingFrom: "   ",
    });

    const params = new URLSearchParams(query);
    expect(params.get("minPriceVnd")).toBe("2000000");
    expect(params.has("maxPriceVnd")).toBe(false);
    expect(params.has("minRating")).toBe(false);
    expect(params.has("trustedOnly")).toBe(false);
    expect(params.has("discountedOnly")).toBe(false);
    expect(params.has("shippingFrom")).toBe(false);
  });
});

describe("createCheckout", () => {
  it("forwards selectedSkuIds when provided and omits it when absent", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockImplementation(async () =>
      new Response(JSON.stringify({ checkoutId: "chk-1", acceptedShops: [], excludedShops: [] }), {
        status: 201,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    await createCheckout(
      {
        addressId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
        paymentMethod: "COD",
        selectedSkuIds: [
          "11111111-1111-1111-1111-111111111111",
          "22222222-2222-2222-2222-222222222222",
        ],
      },
      "idem-1",
      "token-1",
    );

    const [, selectiveInit] = fetchMock.mock.calls[0];
    expect(JSON.parse(String(selectiveInit?.body))).toEqual({
      addressId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      paymentMethod: "COD",
      selectedSkuIds: [
        "11111111-1111-1111-1111-111111111111",
        "22222222-2222-2222-2222-222222222222",
      ],
    });

    await createCheckout(
      {
        addressId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
        paymentMethod: "COD",
      },
      "idem-2",
      "token-1",
    );

    const [, fullCartInit] = fetchMock.mock.calls[1];
    expect(JSON.parse(String(fullCartInit?.body))).toEqual({
      addressId: "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa",
      paymentMethod: "COD",
    });

    await searchCatalogProducts({
      sort: "BEST_SELLER",
      trustedOnly: true,
      page: 1,
      pageSize: 20,
    });
    const [catalogUrl] = fetchMock.mock.calls[2];
    expect(String(catalogUrl)).toContain(
      "/v1/products?page=1&pageSize=20&sort=BEST_SELLER&trustedOnly=true",
    );
  });
});
