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
import type { PaymentMethod } from "@/lib/api/types";
import type { CheckoutPaymentOptionId } from "./methods";

export type PaymentAction =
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

export interface InitiatedPaymentSession {
  paymentId: string;
  checkoutId: string;
  method: PaymentMethod;
  provider?: "COD" | "BANK_VIETQR" | "MOMO" | "VNPAY" | "SIMULATOR";
  providerTxnId?: string;
  amountVnd: number;
  status:
    | "PENDING"
    | "SUCCEEDED"
    | "FAILED"
    | "EXPIRED"
    | "COD_PENDING"
    | "COD_PARTIALLY_COLLECTED"
    | "COD_COLLECTED";
  expiresAt?: string;
  qrConfirmUrl?: string;
  action?: PaymentAction;
  createdAt?: string;
}

export interface PendingOrderItemSnapshot {
  skuId: string;
  productName: string;
  variantName?: string;
  quantity: number;
  unitPriceVnd: number;
  imageUrl?: string;
}

export interface PendingOrderSnapshot {
  orderCode: string;
  paymentId: string;
  checkoutId: string;
  selectedOptionId: CheckoutPaymentOptionId;
  methodLabel: string;
  amountVnd: number;
  shippingFeeVnd: number;
  discountVnd: number;
  recipientName: string;
  recipientPhone: string;
  recipientAddress: string;
  deliveryNote?: string;
  items: PendingOrderItemSnapshot[];
  createdAt: string;
}

const STORAGE_KEY_ACTIVE_PAYMENT = "app_active_payment_order";

export async function initiatePaymentSession(input: {
  amountVnd: number;
  method: PaymentMethod;
  provider?: "MOMO" | "VNPAY";
  orderInfo?: string;
  returnUrl?: string;
}): Promise<InitiatedPaymentSession> {
  return gatewayRequest<InitiatedPaymentSession>("/v1/payments/initiate", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function fetchPaymentStatus(
  paymentId: string,
): Promise<InitiatedPaymentSession> {
  return gatewayRequest<InitiatedPaymentSession>(
    `/v1/payments/${encodeURIComponent(paymentId)}/status`,
  );
}

export async function simulateConfirmPayment(
  paymentId: string,
): Promise<InitiatedPaymentSession> {
  return gatewayRequest<InitiatedPaymentSession>(
    `/v1/payments/${encodeURIComponent(paymentId)}/simulate-confirm`,
    {
      method: "POST",
      body: JSON.stringify({}),
    },
  );
}

export function savePendingOrderSnapshot(snapshot: PendingOrderSnapshot): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(STORAGE_KEY_ACTIVE_PAYMENT, JSON.stringify(snapshot));
  } catch {
    // Ignore storage errors
  }
}

export function getPendingOrderSnapshot(
  paymentId?: string | null,
): PendingOrderSnapshot | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY_ACTIVE_PAYMENT);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingOrderSnapshot;
    if (paymentId && parsed.paymentId !== paymentId) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

