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
import { useMockData } from "@/lib/api/data-source";
import { getSessionAccessToken } from "@/features/user/auth-client";
import { mockSellerWallet } from "./mock";

export interface WalletAmounts {
  availableVnd: number;
  pendingVnd: number;
  heldVnd: number;
  withdrawingVnd: number;
  paidVnd: number;
  debtVnd: number;
}

export interface WalletSummary extends WalletAmounts {
  payoutMode: "SIMULATOR" | "DISABLED";
  maxWithdrawalVnd: number;
}

export interface WalletEntry extends WalletAmounts {
  id: number;
  shopOrderId: string;
  withdrawalId: string | null;
  createdAt: string;
  kind: string;
}

export interface Withdrawal {
  id: string;
  createdAt: string;
  amountVnd: number;
  reference: string | null;
  reason: string | null;
  status: "PENDING" | "SIMULATED" | "REJECTED";
}

const walletPath = (shopId: string) =>
  `/v1/seller/settlements/wallet/${encodeURIComponent(shopId)}` as const;

export const pageSize = 8;

export async function getSellerWallet(
  shopId: string,
  page: number,
  signal: AbortSignal,
) {
  if (useMockData)
    return { summary: mockSellerWallet, entries: [], requests: [], total: 0 };
  const path = walletPath(shopId);
  const options = { accessToken: getSessionAccessToken(), signal };
  const [summary, history, withdrawals] = await Promise.all([
    gatewayRequest<WalletSummary>(path, options),
    gatewayRequest<{ items: WalletEntry[] }>(
      `${path}/history?page=${page}&pageSize=${pageSize}`,
      options,
    ),
    gatewayRequest<{ items: Withdrawal[]; total: number }>(
      `${path}/withdrawals?page=${page}&pageSize=${pageSize}`,
      options,
    ),
  ]);
  return {
    summary,
    entries: history.items,
    requests: withdrawals.items,
    total: withdrawals.total,
  };
}

export function requestSellerWithdrawal(
  shopId: string,
  amountVnd: number,
  idempotencyKey: string,
) {
  if (useMockData) throw new Error("Không thể rút tiền từ dữ liệu mẫu.");
  return gatewayRequest<Withdrawal>(`${walletPath(shopId)}/withdrawals`, {
    method: "POST",
    accessToken: getSessionAccessToken(),
    idempotencyKey,
    body: JSON.stringify({ amountVnd }),
  });
}
