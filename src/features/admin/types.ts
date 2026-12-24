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

import type { LoyaltyWalletSummary } from "@/features/order/types";
import type { Role, ThemeColors } from "@/features/user/types";

export type UserStatus = "ACTIVE" | "INACTIVE" | "BANNED";
export type ShopStatus =
  | "PENDING"
  | "ACTIVE"
  | "SUSPENDED"
  | "PENDING_DELETION"
  | "DELETION_BLOCKED"
  | "DELETED";

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

// ---------------------------------------------------------------------------
// USER ADMIN TYPES
// ---------------------------------------------------------------------------
export interface AdminUser {
  id: string;
  email: string;
  fullName: string | null;
  phoneNumber: string | null;
  avatarUrl?: string | null;
  gender?: "MALE" | "FEMALE" | "OTHER" | string | null;
  dateOfBirth?: string | null;
  role: Role;
  tierCode?: NonNullable<LoyaltyWalletSummary["tier"]>["code"] | null;
  status: UserStatus;
  isEmailVerified?: boolean;
  phoneVerifiedAt?: string | null;
  lastLoginAt?: string | null;
  deletionRequestedAt?: string | null;
  deletedAt?: string | null;
  banReason?: string | null;
  bannedAt?: string | null;
  banExpiresAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminUserAddress {
  id: string;
  recipientName: string;
  phoneNumber: string;
  street: string;
  ward: string;
  district: string;
  city: string;
  isDefault: boolean;
}

export interface AdminOAuthAccount {
  provider: string;
  providerEmail?: string | null;
  providerAccountId?: string;
  createdAt: string;
}

export interface AdminUserDetail extends AdminUser {
  activeSessionsCount?: number;
  addresses: AdminUserAddress[];
  oauthAccounts: AdminOAuthAccount[];
}

export interface QueryUsersParams {
  search?: string;
  role?: Role;
  status?: UserStatus;
  includeTier?: boolean;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface PaginatedUsersResponse {
  items: AdminUser[];
  meta: PaginationMeta;
}

export interface BanUserDto {
  reason: string;
  durationDays?: number;
}

export interface UpdateUserRoleDto {
  role: Role;
}

// ---------------------------------------------------------------------------
// SHOP ADMIN TYPES
// ---------------------------------------------------------------------------
export interface AdminShop {
  id: string;
  userId: string;
  name: string;
  slug: string;
  email: string;
  phoneNumber?: string | null;
  address?: string | null;
  status: ShopStatus;
  description?: string | null;
  logoUrl?: string | null;
  bannerUrl?: string | null;
  ratingAvg?: number;
  ratingCount?: number;
  followerCount?: number;
  verifiedAt?: string | null;
  deletionRequestedAt?: string | null;
  scheduledPurgeAt?: string | null;
  deletedAt?: string | null;
  deletionReason?: string | null;
  blockedReason?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface AdminShopAuditLog {
  id: string;
  shopId: string;
  action?: string;
  oldStatus?: ShopStatus | null;
  newStatus?: ShopStatus | null;
  fromStatus?: ShopStatus | null;
  toStatus?: ShopStatus | null;
  operatorId?: string;
  performedBy?: string;
  reason?: string | null;
  createdAt: string;
}

export interface AdminShopDetail extends AdminShop {
  auditLogs?: AdminShopAuditLog[];
}

export interface QueryShopsParams {
  search?: string;
  status?: ShopStatus;
  page?: number;
  limit?: number;
  sortBy?: string;
  sortOrder?: "asc" | "desc";
}

export interface PaginatedShopsResponse {
  items: AdminShop[];
  meta: PaginationMeta;
}

// ---------------------------------------------------------------------------
// CATEGORY ADMIN TYPES
// ---------------------------------------------------------------------------
export interface AdminCategory {
  categoryId: string;
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  status: "ACTIVE" | "INACTIVE";
  productCount?: number;
}

export interface CreateCategoryDto {
  name: string;
  description?: string | null;
  imageUrl?: string | null;
  status?: AdminCategory["status"];
}

export interface UpdateCategoryDto {
  name?: string;
  description?: string | null;
  imageUrl?: string | null;
  status?: AdminCategory["status"];
}

export interface AdminCategoryRequest {
  requestId: string;
  shopId: string;
  requesterUserId: string;
  proposedName: string;
  reason?: string;
  status: "PENDING" | "APPROVED" | "REJECTED";
  adminNote?: string;
  reviewedBy?: string;
  reviewedAt?: string;
  createdCategoryId?: string;
  createdAt: string;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// UI THEME ADMIN TYPES
// ---------------------------------------------------------------------------
export interface AdminTheme {
  version: number;
  colors: ThemeColors;
  updatedAt?: string;
  updatedBy?: string;
}

export interface AdminThemeRevision {
  id?: string;
  version: number;
  colors: ThemeColors;
  action?: "SEED" | "UPDATE" | "RESET" | string;
  actorId?: string | null;
  operatorId?: string | null;
  reason?: string;
  createdAt: string;
}

export interface AdminThemeHistoryResponse {
  items: AdminThemeRevision[];
  total: number;
}

// ---------------------------------------------------------------------------
// I18N ADMIN TYPES
// ---------------------------------------------------------------------------
export interface AdminI18nMessage {
  key: string;
  namespace?: string;
  translations: Record<string, string>; // { vi: "...", en: "..." }
  updatedAt?: string;
}

export interface AdminI18nHistoryEntry {
  id: string;
  key: string;
  locale: string;
  oldValue?: string;
  newValue: string;
  operatorId: string;
  createdAt: string;
}

// ---------------------------------------------------------------------------
// BANNER / SLIDE ADMIN TYPES
// ---------------------------------------------------------------------------
export type { Banner } from "@/features/catalog/types";

export interface AdminBannerInput {
  title: string;
  description?: string | null;
  badge?: string | null;
  linkUrl?: string | null;
  linkText?: string | null;
  verifyText?: string | null;
  imageUrl: string;
  imageAlt?: string | null;
  floatingTitle?: string | null;
  floatingSub?: string | null;
  floatingChip?: string | null;
  floatingLink?: string | null;
  displayOrder?: number;
  status?: "ACTIVE" | "INACTIVE";
}

// ---------------------------------------------------------------------------
// VOUCHER & PROMOTION ADMIN TYPES
// ---------------------------------------------------------------------------
export interface AdminVoucher {
  id: string;
  code: string;
  issuer: "PLATFORM" | "SHOP";
  ownerShopId?: string | null;
  title: { vi: string; en: string };
  description?: { vi: string; en: string };
  type: "FIXED" | "PERCENT" | "SHIPPING";
  shippingBenefit?: {
    type: "FIXED" | "PERCENT";
    amountVnd: number | null;
    percentage: number | null;
    maxDiscountVnd: number | null;
  } | null;
  amountVnd: number | null;
  percentage: number | null;
  maxDiscountVnd: number | null;
  minSpendVnd: number;
  shopIds: string[];
  distributionScope: "PUBLIC" | "TARGETED" | "CODE_ONLY";
  status: "DRAFT" | "ACTIVE" | "PAUSED" | "ARCHIVED";
  adminSuspended?: boolean;
  suspendedReason?: string | null;
  totalLimit: number;
  perUserLimit: number;
  usedTotalCount?: number;
  remainingTotal?: number;
  version: number;
  startsAt: string;
  endsAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface AdminVoucherListResponse {
  total: number;
  page: number;
  pageSize: number;
  items: AdminVoucher[];
}

export interface CreateAdminVoucherInput {
  code: string;
  title: { vi: string; en: string };
  description?: { vi: string; en: string };
  type: "FIXED" | "PERCENT" | "SHIPPING";
  amountVnd?: number;
  percentage?: number;
  maxDiscountVnd?: number;
  shippingBenefit?: {
    type: "FIXED" | "PERCENT";
    amountVnd?: number;
    percentage?: number;
    maxDiscountVnd?: number;
  };
  minSpendVnd: number;
  shopIds?: string[];
  distributionScope?: "PUBLIC" | "TARGETED" | "CODE_ONLY";
  totalLimit: number;
  perUserLimit: number;
  startsAt: string;
  endsAt: string;
}

// ---------------------------------------------------------------------------
// PAYMENT TRANSACTION & SETTLEMENT RECONCILIATION TYPES
// ---------------------------------------------------------------------------
export interface AdminPaymentTransaction {
  id: string;
  checkoutId: string;
  method: "COD" | "BANK_TRANSFER" | "EWALLET" | "CARD";
  provider: string | null;
  providerTxnId: string | null;
  providerReference: string | null;
  amountVnd: number;
  refundedAmountVnd: number;
  status: string;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  collections?: Array<{
    id: string;
    shopOrderId: string;
    amountVnd: number;
    collectedAt: string;
  }>;
  refunds?: Array<{
    id: string;
    shopOrderId: string | null;
    amountVnd: number;
    reason: string;
    status: string;
    createdAt: string;
  }>;
  settlements?: AdminSettlementPosition[];
}

export interface AdminPaymentTransactionsResponse {
  total: number;
  page: number;
  pageSize: number;
  totalAmountVnd: number;
  totalRefundedVnd: number;
  items: AdminPaymentTransaction[];
}

export interface AdminSettlementReceipt {
  id: string;
  kind: string;
  provider: string;
  sourceAccountKey: string;
  bankAccountKey: string;
  reference: string;
  amountVnd: number;
  allocatedVnd: number;
  evidenceRef: string;
  receivedAt: string;
  actorId: string;
}

export type AdminSettlementAllocationKind =
  | "RECEIVABLE"
  | "FUNDING"
  | "CARRIER_REFUND"
  | "SHOP_DEBT";

export interface AdminSettlementPosition {
  shopOrderId: string;
  checkoutId: string;
  paymentId?: string;
  shopId: string;
  channel: string;
  provider?: string;
  sourceAccountKey?: string;
  carrierProvider?: string;
  carrierAccountKey?: string;
  state: string;
  manualHold: boolean;
  deliveryEligible?: boolean;
  collectionReported?: boolean;
  version: number;
  buyerPayableVnd?: number;
  platformSubsidyVnd: number;
  carrierFeeVnd: number;
  commissionVnd?: number;
  grossReceivedVnd: number;
  netReceivedVnd: number;
  carrierWithheldVnd?: number;
  providerFeeVnd: number;
  platformFundedVnd: number;
  approvedVnd?: number;
  sellerPaidVnd: number;
  carrierPaidVnd: number;
  carrierRefundedVnd?: number;
  shopDebtRecoveredVnd?: number;
  sellerDueVnd?: number;
  carrierOutstandingVnd?: number;
  cashAvailableVnd?: number;
  eligible?: boolean;
  basis?: Record<string, unknown>;
  updatedAt?: string;
}

