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

import type { UserCreditCard, UserBankAccount } from "./account-payment-types";

const CARDS_STORAGE_KEY = "craft_user_payment_cards_v1";
const BANKS_STORAGE_KEY = "craft_user_bank_accounts_v1";

export function getStoredCards(): UserCreditCard[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(CARDS_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as UserCreditCard[];
  } catch {
    return [];
  }
}

export function saveStoredCards(cards: UserCreditCard[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(CARDS_STORAGE_KEY, JSON.stringify(cards));
  } catch {
    // ignore
  }
}

export function getStoredBanks(): UserBankAccount[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(BANKS_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as UserBankAccount[];
  } catch {
    return [];
  }
}

export function saveStoredBanks(banks: UserBankAccount[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(BANKS_STORAGE_KEY, JSON.stringify(banks));
  } catch {
    // ignore
  }
}

