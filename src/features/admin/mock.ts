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

import type {
  FinanceDashboard,
  Withdrawal,
  WithdrawalStatus,
} from "./finance-api";

const dashboard: FinanceDashboard = {
  payoutMode: "SIMULATOR",
  automaticPayouts: true,
  receivedVnd: 500000,
  unallocatedVnd: 0,
  recordedOutflowVnd: 0,
  simulatedPayoutVnd: 190000,
  accruedCommissionVnd: 25000,
  pendingWithdrawals: 1,
  quarantinedBankEvents: 0,
  wallet: {
    pendingVnd: 0,
    heldVnd: 0,
    availableVnd: 185000,
    withdrawingVnd: 100000,
    debtVnd: 0,
  },
};
const requests: Withdrawal[] = [
  {
    id: "demo-001",
    shopId: "Shop A",
    amountVnd: 100000,
    status: "PENDING",
    createdAt: "2026-12-22T02:00:00Z",
    reference: null,
    reason: null,
  },
  {
    id: "demo-002",
    shopId: "Shop B",
    amountVnd: 190000,
    status: "SIMULATED",
    createdAt: "2026-12-21T08:00:00Z",
    reference: "SIM-demo-002",
    reason: null,
  },
];
export function demoFinance(page: number, status: WithdrawalStatus | "") {
  const rows = requests.filter((row) => !status || row.status === status);
  return {
    dashboard,
    withdrawals: {
      items: rows.slice((page - 1) * 10, page * 10),
      pageSize: 10,
      total: rows.length,
    },
  };
}
