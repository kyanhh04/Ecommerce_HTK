import { gatewayRequest } from "@/lib/api/client";
import { useMockData } from "@/lib/api/data-source";
import type { PaymentMethod } from "@/lib/api/types";
import { getStoredSession } from "@/features/user/auth-client";
import { mockCart, mockCheckout, mockOrders } from "./mock";
import type {
  AdminLoyaltyConfig,
  AdminLoyaltyReport,
  CartItem,
  CheckoutReview,
  LoyaltyRewardsResponse,
  LoyaltyWalletSummary,
  OrderDisputeSummary,
  ShopLoyaltyConfig,
  ShopLoyaltyReport,
  ShopOrderDetail,
  ShopOrderPage,
} from "./types";

function resolveAccessToken(explicit?: string): string | undefined {
  if (explicit) return explicit;
  return getStoredSession()?.tokens?.accessToken;
}

export function createIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export async function getCart(accessToken?: string): Promise<CartItem[]> {
  if (useMockData) return mockCart;
  const response = await gatewayRequest<{ items: CartItem[] }>("/v1/cart", {
    accessToken: resolveAccessToken(accessToken),
  });
  return response.items ?? [];
}

export async function setCartItemQuantity(
  skuId: string,
  quantity: number,
  accessToken?: string,
): Promise<CartItem[]> {
  if (useMockData) return mockCart;
  const response = await gatewayRequest<{ items: CartItem[] }>(
    `/v1/cart/items/${encodeURIComponent(skuId)}`,
    {
      method: "PUT",
      accessToken: resolveAccessToken(accessToken),
      body: JSON.stringify({ quantity }),
    },
  );
  return response.items ?? [];
}

export async function createCheckout(
  input: {
    addressId: string;
    paymentMethod: PaymentMethod;
    paymentProvider?: "MOMO" | "VNPAY";
    selectedSkuIds?: string[];
  },
  idempotencyKey = createIdempotencyKey(),
  accessToken?: string,
): Promise<CheckoutReview> {
  if (useMockData) return mockCheckout;
  const selectedSkuIds = input.selectedSkuIds?.filter(Boolean);
  const body = {
    addressId: input.addressId,
    paymentMethod: input.paymentMethod,
    ...(input.paymentProvider ? { paymentProvider: input.paymentProvider } : {}),
    ...(selectedSkuIds && selectedSkuIds.length > 0 ? { selectedSkuIds } : {}),
  };
  return gatewayRequest<CheckoutReview>("/v1/checkouts", {
    method: "POST",
    accessToken: resolveAccessToken(accessToken),
    idempotencyKey,
    body: JSON.stringify(body),
  });
}

export async function getCheckout(
  checkoutId: string,
  accessToken?: string,
): Promise<CheckoutReview | null> {
  if (useMockData)
    return mockCheckout.checkoutId === checkoutId ? mockCheckout : null;
  return gatewayRequest<CheckoutReview>(
    `/v1/checkouts/${encodeURIComponent(checkoutId)}`,
    {
      accessToken: resolveAccessToken(accessToken),
    },
  );
}

export async function confirmCheckout(
  checkoutId: string,
  input: {
    expectedReviewVersion: number;
    expectedTotalAmountVnd: number;
    expectedAcceptedShopOrderIds: string[];
  },
  idempotencyKey = createIdempotencyKey(),
  accessToken?: string,
): Promise<CheckoutReview> {
  if (useMockData) return mockCheckout;
  return gatewayRequest<CheckoutReview>(
    `/v1/checkouts/${encodeURIComponent(checkoutId)}/confirm`,
    {
      method: "POST",
      accessToken: resolveAccessToken(accessToken),
      idempotencyKey,
      body: JSON.stringify(input),
    },
  );
}

export async function cancelCheckout(
  checkoutId: string,
  idempotencyKey = createIdempotencyKey(),
  accessToken?: string,
): Promise<CheckoutReview> {
  if (useMockData) return mockCheckout;
  return gatewayRequest<CheckoutReview>(
    `/v1/checkouts/${encodeURIComponent(checkoutId)}/cancel`,
    {
      method: "POST",
      accessToken: resolveAccessToken(accessToken),
      idempotencyKey,
      body: JSON.stringify({}),
    },
  );
}

export async function applyCheckoutVouchers(
  checkoutId: string,
  input: {
    expectedReviewVersion: number;
    platformCode?: string;
    platformShippingCode?: string;
    shopVouchers: { shopId: string; code: string }[];
    shopShippingVouchers?: { shopId: string; code: string }[];
  },
  idempotencyKey = createIdempotencyKey(),
  accessToken?: string,
): Promise<CheckoutReview> {
  if (useMockData) return mockCheckout;
  return gatewayRequest<CheckoutReview>(
    `/v1/checkouts/${encodeURIComponent(checkoutId)}/vouchers`,
    {
      method: "PUT",
      accessToken: resolveAccessToken(accessToken),
      idempotencyKey,
      body: JSON.stringify({
        expectedReviewVersion: input.expectedReviewVersion,
        ...(input.platformCode ? { platformCode: input.platformCode } : {}),
        ...(input.platformShippingCode
          ? { platformShippingCode: input.platformShippingCode }
          : {}),
        shopVouchers: input.shopVouchers,
        shopShippingVouchers: input.shopShippingVouchers ?? [],
      }),
    },
  );
}

export async function refreshCheckoutShippingQuotes(
  checkoutId: string,
  expectedReviewVersion: number,
  idempotencyKey = createIdempotencyKey(),
  accessToken?: string,
): Promise<CheckoutReview> {
  if (useMockData) return mockCheckout;
  return gatewayRequest<CheckoutReview>(
    `/v1/checkouts/${encodeURIComponent(checkoutId)}/shipping-quotes`,
    {
      method: "POST",
      accessToken: resolveAccessToken(accessToken),
      idempotencyKey,
      body: JSON.stringify({ expectedReviewVersion }),
    },
  );
}

export async function retryCheckoutPayment(
  checkoutId: string,
  idempotencyKey = createIdempotencyKey(),
  accessToken?: string,
): Promise<CheckoutReview> {
  if (useMockData) return mockCheckout;
  return gatewayRequest<CheckoutReview>(
    `/v1/checkouts/${encodeURIComponent(checkoutId)}/payment-attempts`,
    {
      method: "POST",
      accessToken: resolveAccessToken(accessToken),
      idempotencyKey,
      body: JSON.stringify({}),
    },
  );
}

export async function getOrders(
  accessToken?: string,
  page = 1,
  pageSize = 20,
  checkoutId?: string,
): Promise<ShopOrderPage> {
  if (useMockData) {
    if (!checkoutId) return mockOrders;
    const items = mockOrders.items.filter((order) => order.checkoutId === checkoutId);
    return { ...mockOrders, items, total: items.length };
  }
  const filter = checkoutId ? `&checkoutId=${encodeURIComponent(checkoutId)}` : "";
  return gatewayRequest<ShopOrderPage>(
    `/v1/orders?page=${page}&pageSize=${pageSize}${filter}`,
    {
      accessToken: resolveAccessToken(accessToken),
    },
  );
}

export async function getOrder(
  shopOrderId: string,
  accessToken?: string,
): Promise<ShopOrderDetail | null> {
  if (useMockData)
    return (
      mockOrders.items.find((item) => item.shopOrderId === shopOrderId) ?? null
    );
  return gatewayRequest<ShopOrderDetail>(
    `/v1/orders/${encodeURIComponent(shopOrderId)}`,
    {
      accessToken: resolveAccessToken(accessToken),
    },
  );
}

export async function cancelOrder(
  shopOrderId: string,
  reason?: string,
  idempotencyKey = createIdempotencyKey(),
  accessToken?: string,
): Promise<ShopOrderDetail> {
  return gatewayRequest<ShopOrderDetail>(
    `/v1/orders/${encodeURIComponent(shopOrderId)}/cancel`,
    {
      method: "POST",
      accessToken: resolveAccessToken(accessToken),
      idempotencyKey,
      body: JSON.stringify(reason ? { reason } : {}),
    },
  );
}

export async function getSellerOrders(
  shopId: string,
  accessToken: string,
): Promise<ShopOrderPage> {
  return gatewayRequest<ShopOrderPage>(
    `/v1/shops/${encodeURIComponent(shopId)}/orders?page=1&pageSize=50`,
    { accessToken },
  );
}

export async function applyCheckoutPoints(
  checkoutId: string,
  expectedReviewVersion: number,
  usePoints: number,
  idempotencyKey = createIdempotencyKey(),
  accessToken?: string,
): Promise<CheckoutReview> {
  if (useMockData) return mockCheckout;
  return gatewayRequest<CheckoutReview>(
    `/v1/checkouts/${encodeURIComponent(checkoutId)}/points`,
    {
      method: "POST",
      accessToken: resolveAccessToken(accessToken),
      idempotencyKey,
      body: JSON.stringify({ expectedReviewVersion, usePoints }),
    },
  );
}

export async function getMyLoyaltyWallet(
  accessToken?: string,
): Promise<LoyaltyWalletSummary> {
  return gatewayRequest<LoyaltyWalletSummary>("/v1/loyalty/me", {
    accessToken: resolveAccessToken(accessToken),
  });
}

export async function openOrderDispute(
  shopOrderId: string,
  input: { reason: string; description: string; evidenceUrls: string[] },
  accessToken?: string,
): Promise<OrderDisputeSummary> {
  return gatewayRequest<OrderDisputeSummary>(
    `/v1/orders/${encodeURIComponent(shopOrderId)}/disputes`,
    {
      method: "POST",
      accessToken: resolveAccessToken(accessToken),
      body: JSON.stringify(input),
    },
  );
}

export async function getOrderDispute(
  shopOrderId: string,
  accessToken?: string,
): Promise<OrderDisputeSummary | null> {
  return gatewayRequest<OrderDisputeSummary | null>(
    `/v1/orders/${encodeURIComponent(shopOrderId)}/dispute`,
    { accessToken: resolveAccessToken(accessToken) },
  );
}

export async function listShopDisputes(
  shopId: string,
  status?: string,
  accessToken?: string,
): Promise<{ items: OrderDisputeSummary[] }> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return gatewayRequest<{ items: OrderDisputeSummary[] }>(
    `/v1/shops/${encodeURIComponent(shopId)}/disputes${qs}`,
    { accessToken: resolveAccessToken(accessToken) },
  );
}

export async function respondShopDispute(
  shopId: string,
  disputeId: string,
  input: { decision: "AGREE" | "REJECT"; note?: string; evidenceUrls?: string[] },
  accessToken?: string,
): Promise<OrderDisputeSummary> {
  return gatewayRequest<OrderDisputeSummary>(
    `/v1/shops/${encodeURIComponent(shopId)}/disputes/${encodeURIComponent(disputeId)}/respond`,
    {
      method: "POST",
      accessToken: resolveAccessToken(accessToken),
      body: JSON.stringify(input),
    },
  );
}

export async function listAdminDisputes(
  status?: string,
  accessToken?: string,
): Promise<{ items: OrderDisputeSummary[] }> {
  const qs = status ? `?status=${encodeURIComponent(status)}` : "";
  return gatewayRequest<{ items: OrderDisputeSummary[] }>(
    `/v1/admin/disputes${qs}`,
    { accessToken: resolveAccessToken(accessToken) },
  );
}

export async function resolveAdminDispute(
  disputeId: string,
  input: { decision: "REFUND_BUYER" | "RELEASE_TO_SHOP"; note?: string },
  accessToken?: string,
): Promise<OrderDisputeSummary> {
  return gatewayRequest<OrderDisputeSummary>(
    `/v1/admin/disputes/${encodeURIComponent(disputeId)}/resolve`,
    {
      method: "POST",
      accessToken: resolveAccessToken(accessToken),
      body: JSON.stringify(input),
    },
  );
}

export async function listLoyaltyRewards(
  accessToken?: string,
): Promise<LoyaltyRewardsResponse> {
  return gatewayRequest<LoyaltyRewardsResponse>("/v1/loyalty/rewards", {
    accessToken: resolveAccessToken(accessToken),
  });
}

export async function redeemLoyaltyReward(
  rewardId: string,
  accessToken?: string,
): Promise<{ balancePoints: number }> {
  return gatewayRequest<{ balancePoints: number }>(
    `/v1/loyalty/rewards/${encodeURIComponent(rewardId)}/redeem`,
    { method: "POST", accessToken: resolveAccessToken(accessToken), body: "{}" },
  );
}

export async function getShopLoyalty(
  shopId: string,
  accessToken?: string,
): Promise<ShopLoyaltyConfig> {
  return gatewayRequest<ShopLoyaltyConfig>(
    `/v1/shops/${encodeURIComponent(shopId)}/loyalty`,
    { accessToken: resolveAccessToken(accessToken) },
  );
}

export async function updateShopLoyalty(
  shopId: string,
  input: {
    xtraEnabled: boolean;
    platformSharePct: number;
    shopSharePct: number;
    vendorBonusRateBps: number;
  },
  accessToken?: string,
): Promise<ShopLoyaltyConfig> {
  return gatewayRequest<ShopLoyaltyConfig>(
    `/v1/shops/${encodeURIComponent(shopId)}/loyalty`,
    {
      method: "PUT",
      accessToken: resolveAccessToken(accessToken),
      body: JSON.stringify(input),
    },
  );
}

export async function getShopLoyaltyReport(
  shopId: string,
  accessToken?: string,
): Promise<ShopLoyaltyReport> {
  return gatewayRequest<ShopLoyaltyReport>(
    `/v1/shops/${encodeURIComponent(shopId)}/loyalty/report`,
    { accessToken: resolveAccessToken(accessToken) },
  );
}

export async function getAdminLoyaltyConfig(
  accessToken?: string,
): Promise<AdminLoyaltyConfig> {
  return gatewayRequest<AdminLoyaltyConfig>("/v1/admin/loyalty/config", {
    accessToken: resolveAccessToken(accessToken),
  });
}

export async function updateAdminLoyaltyConfig(
  input: Partial<AdminLoyaltyConfig>,
  accessToken?: string,
): Promise<AdminLoyaltyConfig> {
  return gatewayRequest<AdminLoyaltyConfig>("/v1/admin/loyalty/config", {
    method: "PUT",
    accessToken: resolveAccessToken(accessToken),
    body: JSON.stringify(input),
  });
}

export async function adjustAdminUserPoints(
  input: { userId: string; deltaPoints: number; reason: string },
  accessToken?: string,
): Promise<{ userId: string; balancePoints: number }> {
  return gatewayRequest<{ userId: string; balancePoints: number }>(
    "/v1/admin/loyalty/adjust",
    {
      method: "POST",
      accessToken: resolveAccessToken(accessToken),
      body: JSON.stringify(input),
    },
  );
}

export async function getAdminLoyaltyReport(
  accessToken?: string,
): Promise<AdminLoyaltyReport> {
  return gatewayRequest<AdminLoyaltyReport>("/v1/admin/loyalty/report", {
    accessToken: resolveAccessToken(accessToken),
  });
}

export async function listAdminLoyaltyVouchers(
  accessToken?: string,
): Promise<{
  items: Array<{
    id: string;
    code: string;
    title?: Record<string, string>;
    status?: string;
    adminSuspended?: boolean;
    endsAt?: string;
  }>;
}> {
  return gatewayRequest("/v1/admin/loyalty/vouchers", {
    accessToken: resolveAccessToken(accessToken),
  });
}

export async function upsertAdminLoyaltyReward(
  input: {
    voucherId: string;
    voucherCode: string;
    title: string;
    description?: string;
    pointsCost: number;
    stock?: number | null;
    perUserLimit?: number;
    active?: boolean;
  },
  accessToken?: string,
): Promise<unknown> {
  return gatewayRequest("/v1/admin/loyalty/rewards", {
    method: "POST",
    accessToken: resolveAccessToken(accessToken),
    body: JSON.stringify(input),
  });
}
