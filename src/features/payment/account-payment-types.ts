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

export type CardBrand = "VISA" | "MASTERCARD" | "JCB" | "NAPAS";

export interface UserCreditCard {
  id: string;
  cardNumberMasked: string;
  cardBrand: CardBrand;
  cardholderName: string;
  expiryMonth: string;
  expiryYear: string;
  isDefault: boolean;
  addedAt: string;
}

export interface UserBankAccount {
  id: string;
  bankCode: string;
  bankName: string;
  bankShortName: string;
  bankLogoText: string;
  accountNumberMasked: string;
  accountHolderName: string;
  branchOrProvince: string;
  isDefault: boolean;
  addedAt: string;
}

export interface VietnameseBankOption {
  code: string;
  name: string;
  shortName: string;
  bin: string;
  logoColor: string;
}

export const VIETNAMESE_BANKS: VietnameseBankOption[] = [
  {
    code: "VCB",
    shortName: "Vietcombank",
    name: "Ngân hàng TMCP Ngoại thương Việt Nam",
    bin: "970436",
    logoColor: "#006633",
  },
  {
    code: "MB",
    shortName: "MBBank",
    name: "Ngân hàng TMCP Quân Đội",
    bin: "970422",
    logoColor: "#10368c",
  },
  {
    code: "TCB",
    shortName: "Techcombank",
    name: "Ngân hàng TMCP Kỹ Thương Việt Nam",
    bin: "970407",
    logoColor: "#e61b24",
  },
  {
    code: "BIDV",
    shortName: "BIDV",
    name: "Ngân hàng TMCP Đầu tư và Phát triển Việt Nam",
    bin: "970418",
    logoColor: "#0b589c",
  },
  {
    code: "VBA",
    shortName: "Agribank",
    name: "Ngân hàng Nông nghiệp & Phát triển Nông thôn",
    bin: "970405",
    logoColor: "#801217",
  },
  {
    code: "VPB",
    shortName: "VPBank",
    name: "Ngân hàng TMCP Việt Nam Thịnh Vượng",
    bin: "970432",
    logoColor: "#00b14f",
  },
  {
    code: "ACB",
    shortName: "ACB",
    name: "Ngân hàng TMCP Á Châu",
    bin: "970416",
    logoColor: "#004b87",
  },
  {
    code: "TPB",
    shortName: "TPBank",
    name: "Ngân hàng TMCP Tiên Phong",
    bin: "970423",
    logoColor: "#5c2d91",
  },
];

