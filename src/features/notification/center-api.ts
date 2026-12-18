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
import {
  getSessionAccessToken,
  getStoredSession,
} from "@/features/user/auth-client";
import { useMockData } from "@/lib/api/data-source";
import { mockCenter } from "./mock";

export const labels = {
  orders: "Đơn hàng và thanh toán",
  promotions: "Khuyến mãi và voucher",
  loyalty: "Điểm thưởng và hạng thành viên",
  favorites: "Sản phẩm yêu thích",
  reviews: "Đánh giá sản phẩm",
  inventory: "Tồn kho cửa hàng",
  system: "Hệ thống và cửa hàng",
  security: "Bảo mật tài khoản",
};
export type Settings = Record<
  keyof typeof labels,
  { web: boolean; email: boolean }
>;
export interface CampaignInput {
  id: string;
  audience: string;
  target: string | null;
  category: string;
  title: string;
  body: string;
  href: string;
  image: string;
  scheduledAt: string | null;
}
export interface Campaign extends Omit<
  CampaignInput,
  "title" | "body" | "href" | "image"
> {
  content: Pick<CampaignInput, "title" | "body" | "href" | "image">;
  completedAt: string | null;
  sent: number;
  read: number;
  authorId: string;
}
export function centerRequest<T>(
  path: "preferences" | "campaigns",
  data?: Settings | CampaignInput,
) {
  if (useMockData) return mockCenter(path, data) as Promise<T>;
  return gatewayRequest<T>(`/v1/notifications/${path}`, {
    accessToken: getSessionAccessToken(getStoredSession()),
    method: data ? (path === "preferences" ? "PATCH" : "POST") : "GET",
    body: data ? JSON.stringify(data) : undefined,
  });
}
