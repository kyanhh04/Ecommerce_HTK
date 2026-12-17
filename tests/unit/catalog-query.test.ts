import { afterEach, describe, expect, it, vi } from "vitest";
import { buildCatalogProductsQuery, getBanners, searchCatalogProducts } from "@/features/catalog/data";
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

describe("homepage banner products", () => {
  const categoryId = "40000000-0000-4000-8000-000000000004";
  const product = {
    productId: "50000000-0000-4000-8000-000000000001",
    categoryId, shopId: "shop", name: "Tai nghe",
    imageUrls: ["/headphones.jpg"], minPriceVnd: 1390000,
  };
  const banner = { id: "hero", status: "ACTIVE", title: "Audio" };

  it.each([
    { target: { type: "CATEGORY", value: categoryId } },
    { target: { type: "CATEGORY", id: categoryId } },
    { linkUrl: "/products?categoryId=" + categoryId },
    { floatingLink: "/products?categoryId=" + categoryId },
  ])("resolves the matching bestseller for %o", async (source) => {
    const request = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ items: [{ ...banner, ...source }] }))
      .mockResolvedValueOnce(Response.json({ items: [product], total: 1 }));
    vi.stubGlobal("fetch", request);
    const [slide] = await getBanners("vi");
    const params = new URL(String(request.mock.calls[1][0]), "http://localhost").searchParams;
    expect(params.get("categoryId")).toBe(categoryId);
    expect(params.get("sort")).toBe("BEST_SELLER");
    expect(slide.featuredProduct).toEqual({
      productId: product.productId, name: product.name,
      imageUrls: product.imageUrls, minPriceVnd: product.minPriceVnd,
    });
  });

  it("falls back to the same category when the bestseller request fails", async () => {
    vi.stubGlobal("fetch", vi.fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ items: [{ ...banner, categoryId }] }))
      .mockResolvedValueOnce(new Response(null, { status: 503 })));
    const items = [
      { ...product, categoryId: "other", productId: "wrong", soldCount: 99 },
      product,
    ];
    const slides = await getBanners("vi", 30, Promise.resolve({
      items, page: 1, pageSize: 100, total: 2,
    }));
    expect(slides[0].featuredProduct?.productId).toBe(product.productId);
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
