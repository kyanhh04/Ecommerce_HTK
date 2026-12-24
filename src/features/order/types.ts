import type { Page, PaymentMethod } from "@/lib/api/types";
import type { Address } from "@/features/user/types";
import type { ShippingQuoteSnapshot } from "@/features/shipping/shipping-client";

export interface CartItem {
  skuId: string;
  quantity: number;
}

export interface RichCartItem {
  skuId: string;
  quantity: number;
  productId?: string;
  productName?: string;
  variantName?: string;
  unitPriceVnd?: number;
  originalPriceVnd?: number;
  imageUrl?: string;
  shopId?: string;
  shopName?: string;
  shopSlug?: string;
  shopLogoUrl?: string | null;
  shopBadge?: string;
  shopLocation?: string;
  shippingCarrier?: string;
  shippingEstimate?: string;
  shippingFeeVnd?: number;
  inspectionNote?: string;
  selected?: boolean;
}

export interface CheckoutItem {
  skuId: string;
  productId: string;
  productName: string;
  variantName: string;
  imageUrl?: string;
  unitPriceVnd: number;
  quantity: number;
  lineTotalVnd: number;
  discountAmountVnd?: number;
}

export interface AcceptedShop {
  shopId: string;
  shopOrderId: string;
  status: string;
  items: CheckoutItem[];
  itemTotalVnd: number;
  shippingFeeVnd: number;
  shippingQuote?: ShippingQuoteSnapshot;
  shippingStatus?: string;
  shopShippingDiscountVnd?: number;
  platformShippingDiscountVnd?: number;
  buyerShippingFeeVnd?: number;
  shopTotalVnd: number;
  discountAmountVnd?: number;
  platformDiscountAmountVnd?: number;
  shopDiscountAmountVnd?: number;
  pointsDiscountVnd?: number;
}

export interface ExcludedShop {
  shopId: string;
  reason: "OUT_OF_STOCK" | "SKU_UNAVAILABLE";
  unavailableSkuIds: string[];
}

export type CheckoutPaymentAction =
  | { kind: "REDIRECT"; actionUrl: string }
  | {
    kind: "BANK_TRANSFER";
    bankName: string;
    bankBin?: string;
    accountNumber: string;
    accountHolder: string;
    transferContent: string;
    amountVnd: number;
    expiresAt: string;
    qrImageUrl?: string;
  };

export interface CheckoutPaymentSnapshot {
  paymentId: string;
  status: string;
  action?: CheckoutPaymentAction;
}

export interface CheckoutReview {
  checkoutId: string;
  orderStatus: string;
  paymentStatus: string;
  paymentMethod: PaymentMethod;
  paymentProvider?: "MOMO" | "VNPAY";
  reviewVersion: number;
  createdAt: string;
  expiresAt: string;
  address: Address;
  acceptedShops: AcceptedShop[];
  excludedShops: ExcludedShop[];
  totalAmountVnd: number;
  discountAmountVnd?: number;
  platformDiscountAmountVnd?: number;
  shopDiscountAmountVnd?: number;
  pointsUsed?: number;
  pointsDiscountVnd?: number;
  grossAmountVnd?: number;
  voucherState?: string | null;
  paymentId?: string;
  payment?: CheckoutPaymentSnapshot;
}

export interface ShopOrderHistoryEntry {
  fromStatus: string | null;
  toStatus: string;
  occurredAt: string;
}

export interface ShopOrderSummary {
  shopOrderId: string;
  checkoutId: string;
  shopId: string;
  shopName?: string;
  shippingProvider?: ShippingQuoteSnapshot["provider"] | null;
  shipmentId?: string | null;
  status: string;
  paymentStatus: string;
  shopTotalVnd: number;
  itemTotalVnd?: number;
  shippingFeeVnd?: number;
  discountAmountVnd?: number;
  paymentMethod?: PaymentMethod | null;
  address?: Partial<Address> | null;
  items?: CheckoutItem[];
  createdAt: string;
  shop?: { shopId: string; name: string };
  history?: Array<{
    fromStatus: string | null;
    toStatus: string;
    occurredAt: string;
  }>;
}

export type OrderDisputeStatus =
  | "OPEN"
  | "SELLER_AGREED"
  | "SELLER_REJECTED"
  | "ADMIN_REFUND_BUYER"
  | "ADMIN_RELEASE_TO_SHOP";

export interface OrderDisputeSummary {
  id: string;
  shopOrderId: string;
  checkoutId: string;
  buyerId: string;
  shopId: string;
  status: OrderDisputeStatus;
  reason: string;
  description: string;
  evidenceUrls: string[];
  sellerDeadlineAt: string;
  sellerDecision?: string | null;
  sellerNote?: string | null;
  sellerEvidenceUrls?: string[];
  sellerRespondedAt?: string | null;
  adminId?: string | null;
  adminDecision?: string | null;
  adminNote?: string | null;
  resolvedAt?: string | null;
  refundedAmountVnd: number;
  pointsClawedBack: number;
  refundDeductedVnd: number;
  refundId?: string | null;
  createdAt: string;
  updatedAt?: string;
  order?: {
    shopOrderId: string;
    shopName?: string;
    status: string;
    paymentMethod?: string;
    paymentStatus?: string;
    shopTotalVnd: number;
    pointsEarned?: number;
    items?: Array<{
      productName: string;
      variantName: string;
      quantity: number;
      lineTotalVnd: number;
    }>;
  };
}

export interface LoyaltyLedgerEntry {
  id: string;
  checkoutId?: string | null;
  shopOrderId?: string | null;
  kind: string;
  deltaPoints: number;
  balanceAfter: number;
  note: string;
  createdAt: string;
}

export interface LoyaltyWalletSummary {
  userId: string;
  balancePoints: number;
  pendingPoints?: number;
  expiringSoonPoints?: number;
  nextExpiryAt?: string | null;
  balanceVnd: number;
  pointValueVnd: number;
  earnRatePercent: number;
  limits?: {
    minRedeemPoints: number;
    maxRedeemPercent: number;
    pendingHoldDays?: number;
    pointExpiryDays?: number;
  };
  tier?: {
    code: "NEW" | "SILVER" | "GOLD" | "DIAMOND";
    multiplier: number;
    lifetimeSpent12mVnd: number;
    currentTier: string;
    nextTier: string | null;
    nextThresholdVnd: number | null;
    remainingVnd: number;
    progressPercent: number;
  };
  pendingLots?: Array<{
    id: string;
    shopOrderId?: string | null;
    points: number;
    unlockAt: string;
    expiresAt?: string | null;
  }>;
  ledger: LoyaltyLedgerEntry[];
}

export interface LoyaltyRewardItem {
  id: string;
  voucherId: string;
  voucherCode: string;
  title: string;
  description?: string | null;
  pointsCost: number;
  issuer: string;
  shopId?: string | null;
  stock?: number | null;
  perUserLimit: number;
  usedByUser: number;
  redeemable: boolean;
}

export interface LoyaltyRewardsResponse {
  balancePoints: number;
  items: LoyaltyRewardItem[];
}

export interface ShopLoyaltyConfig {
  shopId: string;
  xtraEnabled: boolean;
  platformSharePct: number;
  shopSharePct: number;
  vendorBonusRateBps: number;
}

export interface ShopLoyaltyReport {
  shopId: string;
  totalOrdersWithPoints: number;
  totalRevenueVnd: number;
  totalPointsDiscountVnd: number;
  totalPlatformShareVnd: number;
  totalShopShareVnd: number;
  orders: Array<{
    shopOrderId: string;
    status: string;
    shopTotalVnd: number;
    pointsDiscountVnd: number;
    pointsPlatformShareVnd: number;
    pointsShopShareVnd: number;
    createdAt: string;
  }>;
}

export interface AdminLoyaltyConfig {
  pointValueVnd: number;
  earnRateBps: number;
  pendingHoldDays?: number;
  pointExpiryDays?: number;
  minRedeemPoints: number;
  maxRedeemPercent: number;
  defaultPlatformSharePct: number;
  defaultShopSharePct: number;
  tierThresholdsJson: Record<string, number>;
  tierMultipliersJson: Record<string, number>;
}

export interface AdminLoyaltyReport {
  walletsCount: number;
  totalAvailablePoints: number;
  totalPendingPoints: number;
  totalSpentPoints: number;
  totalExpiredPoints: number;
  expiringSoon30dPoints: number;
  totalNegativeDebtPoints: number;
  negativeWalletsCount: number;
  recentAdjustments: LoyaltyLedgerEntry[];
  rewards: Array<{
    id: string;
    voucherId: string;
    voucherCode: string;
    title: string;
    pointsCost: number;
    stock?: number | null;
    perUserLimit: number;
    active: boolean;
    voucherStatus?: string | null;
    voucherAdminSuspended?: boolean;
    voucherEndsAt?: string | null;
  }>;
}

export interface ShopOrderDetail extends ShopOrderSummary {
  shop?: { shopId: string; name: string };
  history?: ShopOrderHistoryEntry[];
  refundId?: string;
  refundAmountVnd?: number;
  pointsDiscountVnd?: number;
  pointsEarned?: number;
  dispute?: OrderDisputeSummary | null;
}

export type ShopOrderPage = Page<ShopOrderSummary>;
