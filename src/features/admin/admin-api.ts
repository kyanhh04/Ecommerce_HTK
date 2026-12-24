import {
  getSessionAccessToken,
  getStoredSession,
  hasAuthSession,
} from "@/features/user/auth-client";
import type { ThemeColors } from "@/features/user/types";
import { authFetch, gatewayRequest } from "@/lib/api/client";
import type {
  AdminBannerInput,
  AdminCategory,
  AdminCategoryRequest,
  AdminI18nHistoryEntry,
  AdminI18nMessage,
  AdminPaymentTransaction,
  AdminPaymentTransactionsResponse,
  AdminSettlementAllocationKind,
  AdminSettlementPosition,
  AdminSettlementReceipt,
  AdminShop,
  AdminShopAuditLog,
  AdminShopDetail,
  AdminTheme,
  AdminThemeRevision,
  AdminUser,
  AdminUserDetail,
  AdminVoucher,
  AdminVoucherListResponse,
  BanUserDto,
  CreateAdminVoucherInput,
  CreateCategoryDto,
  PaginatedShopsResponse,
  PaginatedUsersResponse,
  QueryShopsParams,
  QueryUsersParams,
  UpdateCategoryDto,
  UpdateUserRoleDto,
  Banner,
} from "./types";

type ApiAdminUser = Omit<AdminUser, "phoneNumber"> & {
  phone?: string | null;
};

type ApiAdminShop = Omit<AdminShop, "userId" | "phoneNumber"> & {
  ownerId: string;
  phone?: string | null;
};

function ensureAdminSession(): string | undefined {
  const session = getStoredSession();
  if (!hasAuthSession(session)) {
    throw new Error("Vui lòng đăng nhập bằng tài khoản quản trị.");
  }
  return getSessionAccessToken(session);
}

export function adminRequest<T>(
  path: `/v1/${string}`,
  options: RequestInit = {},
): Promise<T> {
  const accessToken = ensureAdminSession();
  return gatewayRequest<T>(path, {
    ...options,
    ...(accessToken ? { accessToken } : {}),
  });
}

function normalizeAdminUser(user: ApiAdminUser): AdminUser {
  return { ...user, phoneNumber: user.phone ?? null };
}

function normalizeAdminShop(shop: ApiAdminShop): AdminShop {
  return {
    ...shop,
    userId: shop.ownerId,
    phoneNumber: shop.phone ?? null,
  };
}

function normalizeShopAuditLog(log: AdminShopAuditLog): AdminShopAuditLog {
  const oldStatus = log.oldStatus ?? log.fromStatus ?? null;
  const newStatus = log.newStatus ?? log.toStatus ?? null;
  const operatorId = log.operatorId ?? log.performedBy ?? "";
  const action =
    log.action || (newStatus ? `Đổi trạng thái → ${newStatus}` : "Cập nhật");
  return {
    ...log,
    action,
    oldStatus,
    newStatus,
    operatorId,
  };
}

function queryString(params: Record<string, string | number | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  const value = query.toString();
  return value ? `?${value}` : "";
}

export async function adminGetUsers(
  params: QueryUsersParams = {},
): Promise<PaginatedUsersResponse> {
  const response = await adminRequest<{
    data: ApiAdminUser[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }>(
    `/v1/admin/users${queryString({
      search: params.search,
      role: params.role,
      status: params.status,
      includeTier: params.includeTier ? "true" : undefined,
      page: params.page,
      limit: params.limit,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
    })}`,
  );
  return {
    items: response.data.map(normalizeAdminUser),
    meta: {
      page: response.page,
      limit: response.limit,
      total: response.total,
      totalPages: response.totalPages,
    },
  };
}

export async function adminGetUserById(
  userId: string,
): Promise<AdminUserDetail> {
  const response = await adminRequest<
    ApiAdminUser & {
      _count?: { refreshTokens?: number };
      addresses: Array<{
        id: string;
        receiverName: string;
        phone: string;
        streetAddress: string;
        ward: string;
        district: string;
        province: string;
        isDefault: boolean;
      }>;
      oauthAccounts: Array<{
        provider: string;
        providerEmail?: string | null;
        createdAt: string;
      }>;
    }
  >(`/v1/admin/users/${encodeURIComponent(userId)}`);
  return {
    ...normalizeAdminUser(response),
    activeSessionsCount: response._count?.refreshTokens ?? 0,
    addresses: (response.addresses ?? []).map((address) => ({
      id: address.id,
      recipientName: address.receiverName,
      phoneNumber: address.phone,
      street: address.streetAddress,
      ward: address.ward,
      district: address.district,
      city: address.province,
      isDefault: address.isDefault,
    })),
    oauthAccounts: (response.oauthAccounts ?? []).map((account) => ({
      provider: account.provider,
      providerEmail: account.providerEmail,
      createdAt: account.createdAt,
    })),
  };
}

export async function adminBanUser(
  userId: string,
  dto: BanUserDto,
): Promise<{ id: string; status: AdminUser["status"] }> {
  const response = await adminRequest<{
    userId: string;
    status: AdminUser["status"];
  }>(`/v1/admin/users/${encodeURIComponent(userId)}/ban`, {
    method: "PATCH",
    body: JSON.stringify(dto),
  });
  return { id: response.userId, status: response.status };
}

export async function adminUnbanUser(
  userId: string,
): Promise<{ id: string; status: AdminUser["status"] }> {
  const response = await adminRequest<{
    userId: string;
    status: AdminUser["status"];
  }>(`/v1/admin/users/${encodeURIComponent(userId)}/unban`, {
    method: "PATCH",
  });
  return { id: response.userId, status: response.status };
}

export async function adminApproveUserDeletion(
  userId: string,
): Promise<{ deleted: boolean; userId: string }> {
  return adminRequest<{ deleted: boolean; userId: string }>(
    `/v1/admin/users/${encodeURIComponent(userId)}/approve-deletion`,
    { method: "POST" },
  );
}

export async function adminRejectUserDeletion(
  userId: string,
): Promise<{ restored: boolean; userId: string; status: AdminUser["status"] }> {
  return adminRequest<{
    restored: boolean;
    userId: string;
    status: AdminUser["status"];
  }>(`/v1/admin/users/${encodeURIComponent(userId)}/reject-deletion`, {
    method: "POST",
  });
}

export async function adminUpdateUserRole(
  userId: string,
  dto: UpdateUserRoleDto,
): Promise<AdminUser> {
  const response = await adminRequest<ApiAdminUser | { user: ApiAdminUser }>(
    `/v1/admin/users/${encodeURIComponent(userId)}/role`,
    {
      method: "PATCH",
      body: JSON.stringify(dto),
    },
  );
  const raw = "user" in response && response.user ? response.user : (response as ApiAdminUser);
  return normalizeAdminUser(raw);
}

export async function adminGetShops(
  params: QueryShopsParams = {},
): Promise<PaginatedShopsResponse> {
  const response = await adminRequest<{
    data: ApiAdminShop[];
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  }>(
    `/v1/admin/shops${queryString({
      search: params.search,
      status: params.status,
      page: params.page,
      limit: params.limit,
      sortBy: params.sortBy,
      sortOrder: params.sortOrder,
    })}`,
  );
  return {
    items: response.data.map(normalizeAdminShop),
    meta: {
      page: response.page,
      limit: response.limit,
      total: response.total,
      totalPages: response.totalPages,
    },
  };
}

export async function adminGetShopById(
  shopId: string,
): Promise<AdminShopDetail> {
  const response = await adminRequest<
    ApiAdminShop & { auditLogs?: AdminShopAuditLog[] }
  >(`/v1/admin/shops/${encodeURIComponent(shopId)}`);
  return {
    ...normalizeAdminShop(response),
    auditLogs: response.auditLogs?.map(normalizeShopAuditLog),
  };
}

export async function adminApproveShop(shopId: string): Promise<AdminShop> {
  const response = await adminRequest<{ shop: ApiAdminShop }>(
    `/v1/admin/shops/${encodeURIComponent(shopId)}/approve`,
    { method: "PATCH" },
  );
  return normalizeAdminShop(response.shop);
}

export async function adminSuspendShop(shopId: string): Promise<AdminShop> {
  const response = await adminRequest<{ shop: ApiAdminShop }>(
    `/v1/admin/shops/${encodeURIComponent(shopId)}/suspend`,
    { method: "PATCH" },
  );
  return normalizeAdminShop(response.shop);
}

export async function adminRestoreShop(shopId: string): Promise<AdminShop> {
  const response = await adminRequest<{ shop: ApiAdminShop }>(
    `/v1/admin/shops/${encodeURIComponent(shopId)}/restore`,
    { method: "POST" },
  );
  return normalizeAdminShop(response.shop);
}

export async function adminGetShopAuditLogs(
  shopId: string,
): Promise<AdminShopAuditLog[]> {
  const logs = await adminRequest<AdminShopAuditLog[]>(
    `/v1/admin/shops/${encodeURIComponent(shopId)}/audit-logs`,
  );
  return logs.map(normalizeShopAuditLog);
}

export async function adminGetCategories(): Promise<AdminCategory[]> {
  const response = await adminRequest<{ items: AdminCategory[] }>(
    "/v1/admin/categories",
  );
  return response.items;
}

export function adminCreateCategory(
  dto: CreateCategoryDto,
): Promise<AdminCategory> {
  return adminRequest("/v1/admin/categories", {
    method: "POST",
    body: JSON.stringify(dto),
  });
}

export function adminUpdateCategory(
  categoryId: string,
  dto: UpdateCategoryDto,
): Promise<AdminCategory> {
  return adminRequest(
    `/v1/admin/categories/${encodeURIComponent(categoryId)}`,
    {
      method: "PATCH",
      body: JSON.stringify(dto),
    },
  );
}

export function adminDeleteCategory(
  categoryId: string,
): Promise<{ deleted: true; categoryId: string }> {
  return adminRequest(
    `/v1/admin/categories/${encodeURIComponent(categoryId)}`,
    {
      method: "DELETE",
    },
  );
}

export async function adminGetCategoryRequests(
  status?: AdminCategoryRequest["status"],
): Promise<AdminCategoryRequest[]> {
  const response = await adminRequest<{ items: AdminCategoryRequest[] }>(
    `/v1/admin/category-requests${queryString({ status })}`,
  );
  return response.items;
}

export function adminApproveCategoryRequest(
  requestId: string,
  input: { name?: string; adminNote?: string } = {},
): Promise<{ request: AdminCategoryRequest; category: AdminCategory }> {
  return adminRequest(
    `/v1/admin/category-requests/${encodeURIComponent(requestId)}/approve`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
}

export function adminRejectCategoryRequest(
  requestId: string,
  input: { adminNote?: string } = {},
): Promise<{ request: AdminCategoryRequest }> {
  return adminRequest(
    `/v1/admin/category-requests/${encodeURIComponent(requestId)}/reject`,
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
}

export function adminGetTheme(): Promise<AdminTheme> {
  return adminRequest("/v1/admin/theme");
}

export function adminUpdateTheme(
  expectedVersion: number,
  colors: Partial<ThemeColors>,
): Promise<AdminTheme> {
  return adminRequest("/v1/admin/theme", {
    method: "PATCH",
    body: JSON.stringify({ expectedVersion, colors }),
  });
}

export function adminResetTheme(expectedVersion: number): Promise<AdminTheme> {
  return adminRequest("/v1/admin/theme/reset", {
    method: "POST",
    body: JSON.stringify({ expectedVersion }),
  });
}

export async function adminGetThemeHistory(): Promise<AdminThemeRevision[]> {
  const response = await adminRequest<{ items: AdminThemeRevision[] }>(
    "/v1/admin/theme/history",
  );
  return response.items;
}

export async function adminGetI18nMessages(): Promise<AdminI18nMessage[]> {
  const response = await adminRequest<{ items: AdminI18nMessage[] }>(
    "/v1/admin/i18n/messages",
  );
  return response.items;
}

export function adminUpdateI18nMessage(
  key: string,
  locale: string,
  value: string,
): Promise<AdminI18nMessage> {
  return adminRequest(
    `/v1/admin/i18n/messages/${encodeURIComponent(key)}/${encodeURIComponent(locale)}`,
    {
      method: "PATCH",
      body: JSON.stringify({ value }),
    },
  );
}

export function adminResetI18nMessage(
  key: string,
  locale: string,
): Promise<AdminI18nMessage> {
  return adminRequest(
    `/v1/admin/i18n/messages/${encodeURIComponent(key)}/${encodeURIComponent(locale)}/reset`,
    { method: "POST" },
  );
}

export async function adminGetI18nMessageHistory(
  key: string,
): Promise<AdminI18nHistoryEntry[]> {
  const response = await adminRequest<{ items: AdminI18nHistoryEntry[] }>(
    `/v1/admin/i18n/messages/${encodeURIComponent(key)}/history`,
  );
  return response.items;
}

export function adminGetBanners(): Promise<{ items: Banner[] }> {
  return adminRequest("/v1/admin/banners");
}

export function adminCreateBanner(data: AdminBannerInput): Promise<Banner> {
  return adminRequest("/v1/admin/banners", {
    method: "POST",
    body: JSON.stringify(data),
  });
}

export function adminUpdateBanner(
  id: string,
  data: Partial<AdminBannerInput>,
): Promise<Banner> {
  return adminRequest(`/v1/admin/banners/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
}

export function adminDeleteBanner(id: string): Promise<{ success: boolean }> {
  return adminRequest(`/v1/admin/banners/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}

export async function adminUploadMedia(file: File): Promise<string> {
  ensureAdminSession();
  const response = await authFetch("/v1/media/upload?folder=banners", {
    method: "POST",
    body: (() => {
      const formData = new FormData();
      formData.append("file", file);
      return formData;
    })(),
  });
  const result = (await response.json().catch(() => null)) as
    | { url?: unknown; message?: string }
    | null;
  if (!response.ok) {
    throw new Error(result?.message ?? "Tải ảnh lên thất bại.");
  }
  if (typeof result?.url !== "string" || !result.url) {
    throw new Error("API tải ảnh trả về dữ liệu không hợp lệ.");
  }
  return result.url;
}

// ---------------------------------------------------------------------------
// VOUCHER & PROMOTION ADMIN
// ---------------------------------------------------------------------------
export function adminGetPlatformVouchers(
  page = 1,
  pageSize = 20,
): Promise<AdminVoucherListResponse> {
  return adminRequest<AdminVoucherListResponse>(
    `/v1/admin/vouchers${queryString({ page, pageSize })}`,
  );
}

export function adminCreateVoucher(
  input: CreateAdminVoucherInput,
): Promise<AdminVoucher> {
  return adminRequest<AdminVoucher>("/v1/admin/vouchers", {
    method: "POST",
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify(input),
  });
}

export function adminGrantVoucher(voucherId: string, email: string) {
  return adminRequest<{ grantedCount: number; skippedCount: number; notFoundEmails: string[] }>(
    `/v1/admin/vouchers/${encodeURIComponent(voucherId)}/grants`,
    {
      method: "POST",
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ emails: [email] }),
    },
  );
}

export function adminTransitionVoucher(
  voucherId: string,
  expectedVersion: number,
  status: "ACTIVE" | "PAUSED",
): Promise<AdminVoucher> {
  return adminRequest<AdminVoucher>(
    `/v1/admin/vouchers/${encodeURIComponent(voucherId)}/transitions`,
    {
      method: "POST",
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ expectedVersion, status }),
    },
  );
}

export function adminDeleteVoucher(voucherId: string): Promise<AdminVoucher> {
  return adminRequest<AdminVoucher>(
    `/v1/admin/vouchers/${encodeURIComponent(voucherId)}`,
    {
      method: "DELETE",
      headers: { "Idempotency-Key": crypto.randomUUID() },
    },
  );
}

export function adminGetShopVouchers(
  page = 1,
  pageSize = 20,
  shopId?: string,
): Promise<AdminVoucherListResponse> {
  return adminRequest<AdminVoucherListResponse>(
    `/v1/admin/shop-vouchers${queryString({ page, pageSize, shopId })}`,
  );
}

export function adminGetShopVoucherModeration(voucherId: string) {
  return adminRequest<{
    moderationHistory: {
      id: string;
      action: "ADMIN_SUSPENDED" | "ADMIN_UNSUSPENDED";
      reason: string | null;
      createdAt: string;
    }[];
  }>(`/v1/admin/shop-vouchers/${encodeURIComponent(voucherId)}`);
}

export function adminSuspendShopVoucher(
  voucherId: string,
  expectedVersion: number,
  blocked: boolean,
  reason: string,
): Promise<AdminVoucher> {
  return adminRequest<AdminVoucher>(
    `/v1/admin/shop-vouchers/${encodeURIComponent(voucherId)}/suspension`,
    {
      method: "POST",
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify({ expectedVersion, blocked, reason }),
    },
  );
}

export function adminDeleteShopVoucher(
  voucherId: string,
): Promise<AdminVoucher> {
  return adminRequest<AdminVoucher>(
    `/v1/admin/shop-vouchers/${encodeURIComponent(voucherId)}`,
    {
      method: "DELETE",
      headers: { "Idempotency-Key": crypto.randomUUID() },
    },
  );
}

// ---------------------------------------------------------------------------
// PAYMENT TRANSACTIONS & SETTLEMENT RECONCILIATION
// ---------------------------------------------------------------------------
export function adminGetTransactions(params: {
  page?: number;
  pageSize?: number;
  status?: string;
  method?: string;
} = {}): Promise<AdminPaymentTransactionsResponse> {
  return adminRequest<AdminPaymentTransactionsResponse>(
    `/v1/admin/settlements/transactions${queryString(params)}`,
  );
}

export function adminGetTransactionDetail(
  transactionId: string,
): Promise<AdminPaymentTransaction> {
  return adminRequest<AdminPaymentTransaction>(
    `/v1/admin/settlements/transactions/${encodeURIComponent(transactionId)}`,
  );
}

export function adminGetSettlementReceipts(
  page = 1,
  pageSize = 20,
): Promise<{
  items: AdminSettlementReceipt[];
  page: number;
  pageSize: number;
  bankAccountKey?: string;
  providerAccountKey?: string;
}> {
  return adminRequest(`/v1/admin/settlements/receipts${queryString({ page, pageSize })}`);
}

export function adminGetSettlementPositions(params: {
  page?: number;
  pageSize?: number;
  state?: string;
} = {}): Promise<{
  total: number;
  page: number;
  pageSize: number;
  items: AdminSettlementPosition[];
}> {
  return adminRequest(
    `/v1/admin/settlements/positions${queryString(params)}`,
  );
}

export function adminGetSettlementShopOrder(
  shopOrderId: string,
): Promise<AdminSettlementPosition> {
  return adminRequest<AdminSettlementPosition>(
    `/v1/admin/settlements/shop-orders/${encodeURIComponent(shopOrderId)}`,
  );
}

export function adminCreateSettlementReceipt(input: {
  kind: "CARRIER" | "PROVIDER" | "TREASURY" | "SHOP";
  provider: string;
  sourceAccountKey: string;
  bankAccountKey: string;
  reference: string;
  amountVnd: number;
  evidenceRef: string;
  receivedAt: string;
}): Promise<{ receiptId: string }> {
  return adminRequest<{ receiptId: string }>("/v1/admin/settlements/receipts", {
    method: "POST",
    headers: { "Idempotency-Key": crypto.randomUUID() },
    body: JSON.stringify({ ...input, currency: "VND" }),
  });
}

export function adminAllocateSettlementReceipt(
  receiptId: string,
  input: {
    shopOrderId: string;
    kind: AdminSettlementAllocationKind;
    grossVnd: number;
    feeWithheldVnd: number;
    netVnd: number;
  },
): Promise<{ allocationId: string }> {
  return adminRequest<{ allocationId: string }>(
    `/v1/admin/settlements/receipts/${encodeURIComponent(receiptId)}/allocations`,
    {
      method: "POST",
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify(input),
    },
  );
}

export function adminSettlementShopOrderAction(
  shopOrderId: string,
  action: "hold" | "approve-payout" | "record-payout" | "reconcile",
  body: Record<string, unknown>,
): Promise<AdminSettlementPosition> {
  return adminRequest<AdminSettlementPosition>(
    `/v1/admin/settlements/shop-orders/${encodeURIComponent(shopOrderId)}/${action}`,
    {
      method: "POST",
      headers: { "Idempotency-Key": crypto.randomUUID() },
      body: JSON.stringify(body),
    },
  );
}
