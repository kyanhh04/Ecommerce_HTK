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

import { useMockData } from "@/lib/api/data-source";
import { adminGetSettlementReceipts, adminRequest } from "./admin-api";
import { demoFinance } from "./mock";

export type WithdrawalStatus = "PENDING" | "SIMULATED" | "REJECTED";
export interface Withdrawal {
  id: string;
  shopId: string;
  status: WithdrawalStatus;
  amountVnd: number;
  reason: string | null;
  reference: string | null;
  createdAt: string;
}
export interface FinanceDashboard {
  payoutMode: "SIMULATOR" | "DISABLED";
  automaticPayouts: boolean;
  wallet: {
    pendingVnd: number;
    heldVnd: number;
    availableVnd: number;
    withdrawingVnd: number;
    debtVnd: number;
  };
  receivedVnd: number;
  unallocatedVnd: number;
  recordedOutflowVnd: number;
  simulatedPayoutVnd: number;
  accruedCommissionVnd: number;
  pendingWithdrawals: number;
  quarantinedBankEvents: number;
}
export interface StatementEntry {
  direction: "IN" | "OUT";
  amountVnd: number;
}
export interface BankStatement {
  from: string;
  to: string;
  lines: (StatementEntry & { reference: string })[];
}
export interface StatementReport {
  discrepancyCount: number;
  matchedCount: number;
  differenceVnd: number;
  truncated: boolean;
  discrepancies: {
    reference: string;
    reason:
      | "UNRECORDED"
      | "MISSING_FROM_STATEMENT"
      | "DIRECTION_MISMATCH"
      | "AMOUNT_MISMATCH";
    expected: StatementEntry | null;
    actual: StatementEntry | null;
  }[];
}

const root = "/v1/admin/settlements";
export async function loadFinance(page: number, status: WithdrawalStatus | "") {
  if (useMockData) return demoFinance(page, status);
  const query = new URLSearchParams({ page: String(page), pageSize: "10" });
  if (status) query.set("status", status);
  const [dashboard, withdrawals] = await Promise.all([
    adminRequest<FinanceDashboard>(`${root}/dashboard`, { cache: "no-store" }),
    adminRequest<{ items: Withdrawal[]; total: number; pageSize: number }>(
      `${root}/withdrawals?${query}`,
      { cache: "no-store" },
    ),
  ]);
  return { dashboard, withdrawals };
}

export function decideWithdrawal(
  id: string,
  reason: string | null,
  key: string,
) {
  if (useMockData) throw new Error("Dữ liệu mẫu chỉ để xem.");
  return adminRequest<Withdrawal>(
    `${root}/withdrawals/${encodeURIComponent(id)}/${reason === null ? "approve" : "reject"}`,
    {
      method: "POST",
      headers: { "Idempotency-Key": key },
      body: JSON.stringify(reason === null ? {} : { reason }),
    },
  );
}

export function parseStatement(text: string): BankStatement["lines"] {
  const rows = text.split(/\r?\n/).filter((row) => row.trim());
  if (rows.length > 500)
    throw new Error("Tối đa 500 dòng mỗi lần. Hãy chia nhỏ khoảng thời gian.");
  const seen = new Set<string>();
  return rows.map((row, index) => {
    const fields = row.split(/[,;\t]/).map((s) => s.trim());
    const [reference, rawDirection, amount] = fields;
    const direction = rawDirection?.toUpperCase();
    const amountVnd = Number(amount);
    if (
      fields.length !== 3 ||
      !reference ||
      reference.length > 120 ||
      (direction !== "IN" && direction !== "OUT") ||
      !/^\d+$/.test(amount) ||
      !Number.isSafeInteger(amountVnd) ||
      amountVnd <= 0
    )
      throw new Error(
        `Dòng ${index + 1}: nhập mã, IN hoặc OUT và số tiền nguyên dương.`,
      );
    if (seen.has(reference))
      throw new Error(`Dòng ${index + 1}: mã giao dịch bị trùng.`);
    seen.add(reference);
    return { reference, direction, amountVnd };
  });
}

export async function reconcileStatement(input: BankStatement, key: string) {
  if (useMockData) throw new Error("Dữ liệu mẫu chỉ để xem.");
  const { bankAccountKey } = await adminGetSettlementReceipts(1, 1);
  if (!bankAccountKey)
    throw new Error("Chưa cấu hình tài khoản đối soát của sàn.");
  return adminRequest<StatementReport>(`${root}/bank-statement`, {
    method: "POST",
    headers: { "Idempotency-Key": key },
    body: JSON.stringify({ ...input, bankAccountKey }),
  });
}
