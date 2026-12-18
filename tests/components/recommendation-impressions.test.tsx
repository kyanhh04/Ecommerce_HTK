// @vitest-environment jsdom
import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render } from "@testing-library/react";
import { trackProductBehaviorEvent } from "@/features/catalog/recommendation-client";
import { useRecommendationImpressions } from "@/features/catalog/use-recommendation-impressions";

vi.mock("@/lib/api/data-source", () => ({
  useMockData: false,
}));

const REQ_ID = "70000000-0000-4000-8000-000000000099";
const PROD_1 = "50000000-0000-4000-8000-000000000001";
const PROD_2 = "50000000-0000-4000-8000-000000000002";

class MockIntersectionObserver {
  static instances: MockIntersectionObserver[] = [];
  observed = new Set<Element>();
  callback: IntersectionObserverCallback;

  constructor(callback: IntersectionObserverCallback) {
    this.callback = callback;
    MockIntersectionObserver.instances.push(this);
  }

  observe = (el: Element) => {
    this.observed.add(el);
  };

  unobserve = (el: Element) => {
    this.observed.delete(el);
  };

  disconnect = () => {
    this.observed.clear();
  };

  trigger(elements: Element[], isIntersecting = true, ratio = 1) {
    const entries = elements.map(
      (target) =>
        ({
          target,
          isIntersecting,
          intersectionRatio: isIntersecting ? ratio : 0,
        }) as IntersectionObserverEntry,
    );
    this.callback(entries, this as unknown as IntersectionObserver);
  }
}

function RecommendationGrid({
  requestId,
  traceable,
  tick,
}: {
  requestId: string;
  traceable: boolean;
  tick: number;
}) {
  const getImpressionRef = useRecommendationImpressions({
    requestId,
    traceable,
    expiresAt: "2099-01-01T00:00:00.000Z",
    enabled: true,
  });
  return (
    <div data-tick={tick}>
      <div
        data-testid="card-0"
        ref={traceable ? getImpressionRef(PROD_1, 0) : undefined}
      />
      <div
        data-testid="card-1"
        ref={traceable ? getImpressionRef(PROD_2, 1) : undefined}
      />
    </div>
  );
}

beforeEach(() => {
  localStorage.clear();
  MockIntersectionObserver.instances = [];
  vi.stubGlobal("IntersectionObserver", MockIntersectionObserver);
  localStorage.setItem(
    "app_auth_session",
    JSON.stringify({
      user: {
        userId: "55555555-5555-5555-5555-555555555555",
        email: "buyer@htk.local",
        role: "BUYER",
      },
      sessionMode: "cookie",
    }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("useRecommendationImpressions", () => {
  it("emits recommendation.impressed.v1 only on viewport entry and deduplicates across re-renders", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    const { getByTestId, rerender } = render(
      <RecommendationGrid requestId={REQ_ID} tick={1} traceable={true} />,
    );

    expect(fetchMock).not.toHaveBeenCalled();
    const observer = MockIntersectionObserver.instances[0];
    expect(observer.observed.size).toBe(2);

    await act(async () => {
      observer.trigger([getByTestId("card-0"), getByTestId("card-1")], true);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const body = JSON.parse(String(fetchMock.mock.calls[0][1]?.body)) as {
      events: Array<{
        type: string;
        productId: string;
        recommendationRequestId: string;
        position: number;
      }>;
    };
    expect(body.events).toHaveLength(2);
    expect(body.events[0]).toMatchObject({
      type: "recommendation.impressed.v1",
      productId: PROD_1,
      recommendationRequestId: REQ_ID,
      position: 0,
    });
    expect(body.events[1]).toMatchObject({
      type: "recommendation.impressed.v1",
      productId: PROD_2,
      recommendationRequestId: REQ_ID,
      position: 1,
    });

    // Re-render and re-trigger intersection -> must NOT send duplicates
    rerender(<RecommendationGrid requestId={REQ_ID} tick={2} traceable={true} />);
    await act(async () => {
      for (const inst of MockIntersectionObserver.instances) {
        inst.trigger([getByTestId("card-0"), getByTestId("card-1")], true);
      }
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("ignores partial visibility and stale callbacks after unmount", () => {
    const send = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", send);
    const view = render(<RecommendationGrid requestId={REQ_ID} tick={1} traceable />);
    const observer = MockIntersectionObserver.instances[0];
    const target = view.getByTestId("card-0");
    observer.trigger([target], true, 0.1);
    expect(observer.observed.has(target)).toBe(true);
    view.unmount();
    observer.trigger([target]);
    expect(send).not.toHaveBeenCalled();
  });

  it("does not observe or send impressions when traceable is false", async () => {
    const fetchMock = vi.fn<typeof fetch>();
    vi.stubGlobal("fetch", fetchMock);

    render(<RecommendationGrid requestId={REQ_ID} tick={1} traceable={false} />);
    expect(MockIntersectionObserver.instances).toHaveLength(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("preserves exact API recommendationRequestId and position even when UI filters or reorders items", async () => {
    const fetchMock = vi.fn<typeof fetch>().mockResolvedValue(
      new Response(JSON.stringify({ items: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    );
    vi.stubGlobal("fetch", fetchMock);

    // Suppose API returned positions 0..3, UI filtered out position 0 & 2 and reversed display order:
    // DOM slot 0 shows API position 3 (PROD_2), DOM slot 1 shows API position 1 (PROD_1).
    const displayedItems = [
      { productId: PROD_2, apiPosition: 3 },
      { productId: PROD_1, apiPosition: 1 },
    ];

    function ReorderedRecommendationGrid() {
      const getImpressionRef = useRecommendationImpressions({
        requestId: REQ_ID,
        traceable: true,
        expiresAt: "2099-01-01T00:00:00.000Z",
        enabled: true,
      });
      return (
        <div>
          {displayedItems.map((item, domIndex) => (
            <button
              data-dom-index={domIndex}
              data-testid={`reordered-${domIndex}`}
              key={item.productId}
              onClick={() =>
                trackProductBehaviorEvent({
                  type: "product.clicked.v1",
                  productId: item.productId,
                  recommendationRequestId: REQ_ID,
                  position: item.apiPosition,
                })
              }
              ref={getImpressionRef(item.productId, item.apiPosition)}
              type="button"
            />
          ))}
        </div>
      );
    }

    const { getByTestId } = render(<ReorderedRecommendationGrid />);
    const observer = MockIntersectionObserver.instances[0];

    await act(async () => {
      observer.trigger([getByTestId("reordered-0"), getByTestId("reordered-1")], true);
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const impBody = JSON.parse(String(fetchMock.mock.calls[0][1]?.body)) as {
      events: Array<{ productId: string; position: number; recommendationRequestId: string }>;
    };
    expect(impBody.events).toEqual([
      expect.objectContaining({
        productId: PROD_2,
        position: 3,
        recommendationRequestId: REQ_ID,
      }),
      expect.objectContaining({
        productId: PROD_1,
        position: 1,
        recommendationRequestId: REQ_ID,
      }),
    ]);

    await act(async () => {
      fireEvent.click(getByTestId("reordered-0"));
    });
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const clickBody = JSON.parse(String(fetchMock.mock.calls[1][1]?.body)) as {
      events: Array<{
        type: string;
        productId: string;
        position: number;
        recommendationRequestId: string;
      }>;
    };
    expect(clickBody.events[0]).toMatchObject({
      type: "product.clicked.v1",
      productId: PROD_2,
      position: 3,
      recommendationRequestId: REQ_ID,
    });
  });
});
