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

import { gatewayRequest } from "@/lib/api/client";
import { getStoredSession } from "@/features/user/auth-client";
import { createIdempotencyKey } from "@/features/order/data";
import type {
  LocalizedText,
  ShippingBenefit,
  VoucherDistributionScope,
  VoucherPage,
  VoucherRecord,
  VoucherStatus,
  VoucherType,
} from "@/features/promotion/voucher-client";

export interface SellerVoucherPayload {
  code: string;
  title: LocalizedText;
  description?: LocalizedText;
  type: VoucherType;
  amountVnd?: number;
  percentage?: number;
  maxDiscountVnd?: number;
  shippingBenefit?: ShippingBenefit;
  minSpendVnd: number;
  distributionScope?: VoucherDistributionScope;
  totalLimit: number;
  perUserLimit: number;
  startsAt: string;
  endsAt: string;
}

export interface VoucherRecipientCandidate {
  id: string;
  email: string;
  fullName: string | null;
}

export interface GrantVoucherResult {
  voucherId: string;
  grantedCount: number;
  skippedCount: number;
  recipients: VoucherRecipientCandidate[];
  notFoundEmails: string[];
}

function getToken(): string | undefined {
  return getStoredSession()?.tokens?.accessToken;
}

export async function getSellerVouchers(
  page = 1,
  pageSize = 50,
): Promise<VoucherPage> {
  return gatewayRequest<VoucherPage>(
    `/v1/seller/vouchers?page=${page}&pageSize=${pageSize}`,
    { accessToken: getToken() },
  );
}

export async function createSellerVoucher(
  payload: SellerVoucherPayload,
  idempotencyKey = createIdempotencyKey(),
): Promise<VoucherRecord> {
  return gatewayRequest<VoucherRecord>("/v1/seller/vouchers", {
    method: "POST",
    accessToken: getToken(),
    idempotencyKey,
    body: JSON.stringify(payload),
  });
}

export async function updateSellerVoucher(
  voucherId: string,
  expectedVersion: number,
  voucher: SellerVoucherPayload,
  idempotencyKey = createIdempotencyKey(),
): Promise<VoucherRecord> {
  return gatewayRequest<VoucherRecord>(
    `/v1/seller/vouchers/${encodeURIComponent(voucherId)}`,
    {
      method: "PATCH",
      accessToken: getToken(),
      idempotencyKey,
      body: JSON.stringify({ expectedVersion, voucher }),
    },
  );
}

export async function transitionSellerVoucher(
  voucherId: string,
  expectedVersion: number,
  status: Extract<VoucherStatus, "ACTIVE" | "PAUSED">,
  idempotencyKey = createIdempotencyKey(),
): Promise<VoucherRecord> {
  return gatewayRequest<VoucherRecord>(
    `/v1/seller/vouchers/${encodeURIComponent(voucherId)}/transitions`,
    {
      method: "POST",
      accessToken: getToken(),
      idempotencyKey,
      body: JSON.stringify({ expectedVersion, status }),
    },
  );
}

export async function searchVoucherRecipients(
  q: string,
): Promise<{ items: VoucherRecipientCandidate[] }> {
  const trimmed = q.trim();
  if (trimmed.length < 2) {
    return { items: [] };
  }
  return gatewayRequest<{ items: VoucherRecipientCandidate[] }>(
    `/v1/seller/voucher-recipients?q=${encodeURIComponent(trimmed)}`,
    { accessToken: getToken() },
  );
}

export async function grantSellerVoucher(
  voucherId: string,
  input: { userIds?: string[]; emails?: string[]; note?: string },
  idempotencyKey = createIdempotencyKey(),
): Promise<GrantVoucherResult> {
  return gatewayRequest<GrantVoucherResult>(
    `/v1/seller/vouchers/${encodeURIComponent(voucherId)}/grants`,
    {
      method: "POST",
      accessToken: getToken(),
      idempotencyKey,
      body: JSON.stringify(input),
    },
  );
}

