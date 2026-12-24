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

import { gatewayRequest, GatewayError } from "@/lib/api/client";
import { getStoredSession } from "@/features/user/auth-client";
import type { SupportedLocale } from "@/lib/i18n/client";

export type ShippingProvider = "SIMULATOR" | "GHN";

export type ShipmentStatus =
  | "READY"
  | "PICKING"
  | "PICKED"
  | "IN_TRANSIT"
  | "DELIVERING"
  | "DELIVERED"
  | "DELIVERY_FAILED"
  | "RETURNING"
  | "RETURNED"
  | "CANCELLED";

export type ShipmentBookingState =
  | "PENDING"
  | "BOOKING"
  | "BOOKED"
  | "UNKNOWN"
  | "CANCEL_REQUESTED"
  | "CANCELLED";

export interface ShippingParcel {
  weightGram: number;
  lengthCm: number;
  widthCm: number;
  heightCm: number;
}

export interface ShippingQuoteSnapshot {
  version: "shipping-v1";
  quoteId: string;
  checkoutId: string;
  shopOrderId: string;
  buyerId: string;
  shopId: string;
  provider: ShippingProvider;
  serviceCode: string;
  feeVnd: number;
  fingerprint: string;
  expiresAt: string;
}

export interface ShipmentRouteInfo {
  fromLabel: string;
  toLabel: string;
  fromProvince: string;
  toProvince: string;
  isSameProvince: boolean;
}

export interface ShipmentCourierInfo {
  name: string;
  phone: string;
}

export type SimulatorAdvanceAction =
  | "NEXT"
  | "FAIL"
  | "RETRY"
  | "RETURN"
  | "CANCEL";

export interface ShipmentView {
  shipmentId: string;
  checkoutId: string;
  shopOrderId: string;
  shopId: string;
  provider: ShippingProvider;
  trackingCode: string | null;
  bookingState: ShipmentBookingState;
  status: ShipmentStatus;
  codAmountVnd: number;
  quotedFeeVnd: number;
  actualFeeVnd: number | null;
  createdAt?: string;
  estimatedDeliveryAt?: string;
  progressPercent?: number;
  nextRecommendedStatus?: ShipmentStatus | null;
  route?: ShipmentRouteInfo;
}

export interface ShipmentListPage {
  items: ShipmentView[];
  page: number;
  pageSize: number;
  hasMore?: boolean;
}

export interface ShipmentEventItem {
  version: number;
  observedAt: string;
  status: ShipmentStatus;
  actualFeeVnd: number;
  codCollected: boolean;
  codRemitted: boolean;
  hubName?: string;
  description?: string;
  courier?: ShipmentCourierInfo;
  note?: string;
}

export interface ShipmentEventsPage {
  items: ShipmentEventItem[];
  nextBeforeVersion?: number;
}

export interface SkuShippingProfile {
  shopId: string;
  skuId: string;
  parcel: ShippingParcel;
  version: number;
}

export interface ShippingLabelResult {
  provider: string;
  trackingCode: string;
  shopOrderId?: string;
  url?: string;
  printUrl?: string;
}

export interface SellerOrderSettlement {
  shopOrderId: string;
  commissionVnd?: number;
  sellerDueVnd?: number;
  checkoutId: string;
  shopId: string;
  channel: string;
  state: string;
  manualHold: boolean;
  version: number;
  platformSubsidyVnd: number;
  carrierFeeVnd: number;
  grossReceivedVnd: number;
  netReceivedVnd: number;
  providerFeeVnd: number;
  platformFundedVnd: number;
  sellerPaidVnd: number;
  carrierPaidVnd: number;
  sellerPayableVnd?: number;
  sellerRemainingVnd?: number;
  buyerPayableVnd?: number;
}

export interface VietnamDistrictNode {
  name: string;
  wards: string[];
}

export interface VietnamProvinceNode {
  name: string;
  districts: VietnamDistrictNode[];
}

let vietnamLocationsCache: VietnamProvinceNode[] | null = null;
let vietnamLocationsPromise: Promise<VietnamProvinceNode[]> | null = null;

export async function loadVietnamLocations(): Promise<VietnamProvinceNode[]> {
  if (vietnamLocationsCache) return vietnamLocationsCache;
  if (!vietnamLocationsPromise) {
    vietnamLocationsPromise = fetch("/data/vietnam-locations.json")
      .then((res) => (res.ok ? (res.json() as Promise<VietnamProvinceNode[]>) : []))
      .then((data) => {
        const list = Array.isArray(data) ? data : [];
        if (list.length > 0) vietnamLocationsCache = list;
        return list;
      })
      .catch(() => []);
  }
  return vietnamLocationsPromise;
}

export const VIETNAM_PROVINCES: readonly string[] = [
  "Hà Nội",
  "TP. Hồ Chí Minh",
  "Đà Nẵng",
  "Hải Phòng",
  "Cần Thơ",
  "An Giang",
  "Bà Rịa - Vũng Tàu",
  "Bắc Giang",
  "Bắc Kạn",
  "Bạc Liêu",
  "Bắc Ninh",
  "Bến Tre",
  "Bình Định",
  "Bình Dương",
  "Bình Phước",
  "Bình Thuận",
  "Cà Mau",
  "Cao Bằng",
  "Đắk Lắk",
  "Đắk Nông",
  "Điện Biên",
  "Đồng Nai",
  "Đồng Tháp",
  "Gia Lai",
  "Hà Giang",
  "Hà Nam",
  "Hà Tĩnh",
  "Hải Dương",
  "Hậu Giang",
  "Hòa Bình",
  "Hưng Yên",
  "Khánh Hòa",
  "Kiên Giang",
  "Kon Tum",
  "Lai Châu",
  "Lâm Đồng",
  "Lạng Sơn",
  "Lào Cai",
  "Long An",
  "Nam Định",
  "Nghệ An",
  "Ninh Bình",
  "Ninh Thuận",
  "Phú Thọ",
  "Phú Yên",
  "Quảng Bình",
  "Quảng Nam",
  "Quảng Ngãi",
  "Quảng Ninh",
  "Quảng Trị",
  "Sóc Trăng",
  "Sơn La",
  "Tây Ninh",
  "Thái Bình",
  "Thái Nguyên",
  "Thanh Hóa",
  "Thừa Thiên Huế",
  "Tiền Giang",
  "Trà Vinh",
  "Tuyên Quang",
  "Vĩnh Long",
  "Vĩnh Phúc",
  "Yên Bái",
] as const;

export interface AddressZonePreset {
  label: string;
  province: string;
  district: string;
  ward: string;
}

export const SHIPPING_ADDRESS_PRESETS: AddressZonePreset[] = [
  {
    label: "Hà Nội · Cầu Giấy · Dịch Vọng Hậu",
    province: "Hà Nội",
    district: "Quận Cầu Giấy",
    ward: "Phường Dịch Vọng Hậu",
  },
  {
    label: "Hà Nội · Hà Đông · Văn Quán",
    province: "Hà Nội",
    district: "Quận Hà Đông",
    ward: "Phường Văn Quán",
  },
  {
    label: "Hà Nội · Đống Đa · Láng Hạ",
    province: "Hà Nội",
    district: "Quận Đống Đa",
    ward: "Phường Láng Hạ",
  },
  {
    label: "Hà Nội · Hoàn Kiếm · Hàng Bạc",
    province: "Hà Nội",
    district: "Quận Hoàn Kiếm",
    ward: "Phường Hàng Bạc",
  },
  {
    label: "TP.HCM · Quận 1 · Bến Nghé",
    province: "TP. Hồ Chí Minh",
    district: "Quận 1",
    ward: "Phường Bến Nghé",
  },
  {
    label: "TP.HCM · Quận 7 · Tân Phong",
    province: "TP. Hồ Chí Minh",
    district: "Quận 7",
    ward: "Phường Tân Phong",
  },
  {
    label: "TP.HCM · Thủ Đức · Thảo Điền",
    province: "TP. Hồ Chí Minh",
    district: "Thành phố Thủ Đức",
    ward: "Phường Thảo Điền",
  },
  {
    label: "Đà Nẵng · Hải Châu · Thạch Thang",
    province: "Đà Nẵng",
    district: "Quận Hải Châu",
    ward: "Phường Thạch Thang",
  },
];

function resolveToken(explicit?: string): string | undefined {
  if (explicit) return explicit;
  return getStoredSession()?.tokens?.accessToken;
}

function makeUuid(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === "x" ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function getProviderDisplayName(
  provider?: string,
  locale: SupportedLocale = "vi",
): string {
  if (provider === "GHN") {
    return locale === "en" ? "GHN Express" : "Giao Hàng Nhanh (GHN)";
  }
  if (provider === "SIMULATOR") {
    return locale === "en" ? "HTK Express" : "HTK Express (Tiêu chuẩn)";
  }
  return provider || (locale === "en" ? "Standard Carrier" : "Vận chuyển tiêu chuẩn");
}

export function getShipmentStatusLabel(
  status: string,
  locale: SupportedLocale = "vi",
): string {
  const isEn = locale === "en";
  switch (status) {
    case "READY":
      return isEn ? "Ready for pickup" : "Chờ bưu tá lấy hàng";
    case "PICKING":
      return isEn ? "Courier picking up" : "Bưu tá đang đến lấy";
    case "PICKED":
      return isEn ? "Picked up" : "Đã lấy hàng thành công";
    case "IN_TRANSIT":
      return isEn ? "In transit" : "Đang luân chuyển kho";
    case "DELIVERING":
      return isEn ? "Out for delivery" : "Đang giao đến bạn";
    case "DELIVERED":
      return isEn ? "Delivered" : "Giao hàng thành công";
    case "DELIVERY_FAILED":
      return isEn ? "Delivery attempt failed" : "Giao chưa thành công";
    case "RETURNING":
      return isEn ? "Returning to sender" : "Đang hoàn về Shop";
    case "RETURNED":
      return isEn ? "Returned to sender" : "Đã hoàn hàng về Shop";
    case "CANCELLED":
      return isEn ? "Shipment cancelled" : "Vận đơn đã hủy";
    default:
      return status;
  }
}

export function getBookingStateLabel(
  state: string,
  locale: SupportedLocale = "vi",
): string {
  const isEn = locale === "en";
  switch (state) {
    case "BOOKED":
      return isEn ? "Booked" : "Đã cấp mã vận đơn";
    case "PENDING":
    case "BOOKING":
      return isEn ? "Booking..." : "Đang khởi tạo vận đơn";
    case "CANCEL_REQUESTED":
      return isEn ? "Cancelling..." : "Đang hủy vận đơn";
    case "CANCELLED":
      return isEn ? "Cancelled" : "Đã hủy";
    case "UNKNOWN":
      return isEn ? "Syncing carrier" : "Đang đồng bộ hãng vận chuyển";
    default:
      return state;
  }
}

export function getSettlementStateLabel(
  state: string,
  locale: SupportedLocale = "vi",
): string {
  const isEn = locale === "en";
  switch (state) {
    case "OPEN":
    case "PENDING":
      return isEn ? "Awaiting reconciliation" : "Chờ đối soát";
    case "READY":
      return isEn ? "Ready for approval" : "Đủ điều kiện duyệt chi";
    case "APPROVED":
      return isEn ? "Payout approved" : "Đã duyệt chi trả";
    case "SETTLED":
    case "PAID":
      return isEn ? "Settled" : "Đã thanh quyết toán";
    case "VOID":
    case "CANCELLED":
      return isEn ? "Cancelled / Void" : "Đã hủy đối soát";
    default:
      return state;
  }
}

/* --------------------------------------------------------------------------
   BUYER SHIPPING APIS
   -------------------------------------------------------------------------- */

export async function listBuyerShipments(
  page = 1,
  pageSize = 50,
  accessToken?: string,
): Promise<ShipmentListPage> {
  const token = resolveToken(accessToken);
  const session = getStoredSession();
  const hasCookieSession = Boolean(session?.user && session.sessionMode === "cookie");
  if (!token && !hasCookieSession) return { items: [], page, pageSize };
  return gatewayRequest<ShipmentListPage>(
    `/v1/shipping/shipments?page=${page}&pageSize=${pageSize}`,
    token ? { accessToken: token } : {},
  );
}

export async function findBuyerShipmentForOrder(
  shopOrderId: string,
  accessToken?: string,
): Promise<ShipmentView | null> {
  try {
    const res = await listBuyerShipments(1, 50, accessToken);
    return (
      res.items.find((item) => item.shopOrderId === shopOrderId) ?? null
    );
  } catch {
    return null;
  }
}

export async function getBuyerShipment(
  shipmentId: string,
  accessToken?: string,
): Promise<ShipmentView> {
  return gatewayRequest<ShipmentView>(
    `/v1/shipping/shipments/${encodeURIComponent(shipmentId)}`,
    { accessToken: resolveToken(accessToken) },
  );
}

export async function getBuyerShipmentEvents(
  shipmentId: string,
  options?: { beforeVersion?: number; pageSize?: number; accessToken?: string },
): Promise<ShipmentEventsPage> {
  const params = new URLSearchParams();
  if (options?.pageSize) params.set("pageSize", String(options.pageSize));
  if (options?.beforeVersion !== undefined) {
    params.set("beforeVersion", String(options.beforeVersion));
  }
  const qs = params.toString() ? `?${params.toString()}` : "";
  return gatewayRequest<ShipmentEventsPage>(
    `/v1/shipping/shipments/${encodeURIComponent(shipmentId)}/events${qs}`,
    { accessToken: resolveToken(options?.accessToken) },
  );
}

/* --------------------------------------------------------------------------
   SELLER SHIPPING & SETTLEMENT APIS
   -------------------------------------------------------------------------- */

export async function listSellerShipments(
  page = 1,
  pageSize = 50,
  accessToken?: string,
): Promise<ShipmentListPage> {
  const token = resolveToken(accessToken);
  const session = getStoredSession();
  const hasCookieSession = Boolean(session?.user && session.sessionMode === "cookie");
  if (!token && !hasCookieSession) return { items: [], page, pageSize };
  return gatewayRequest<ShipmentListPage>(
    `/v1/seller/shipping/shipments?page=${page}&pageSize=${pageSize}`,
    token ? { accessToken: token } : {},
  );
}

export async function bookSellerShipment(
  shopOrderId: string,
  accessToken?: string,
  idempotencyKey = makeUuid(),
): Promise<ShipmentView> {
  return gatewayRequest<ShipmentView>("/v1/seller/shipping/shipments", {
    method: "POST",
    accessToken: resolveToken(accessToken),
    idempotencyKey,
    body: JSON.stringify({ shopOrderId }),
  });
}

export async function cancelSellerShipment(
  shipmentId: string,
  accessToken?: string,
  idempotencyKey = makeUuid(),
): Promise<unknown> {
  return gatewayRequest(
    `/v1/seller/shipping/shipments/${encodeURIComponent(shipmentId)}/cancel`,
    {
      method: "POST",
      accessToken: resolveToken(accessToken),
      idempotencyKey,
      body: JSON.stringify({}),
    },
  );
}

export async function getSellerShipmentLabel(
  shipmentId: string,
  accessToken?: string,
): Promise<ShippingLabelResult> {
  return gatewayRequest<ShippingLabelResult>(
    `/v1/seller/shipping/shipments/${encodeURIComponent(shipmentId)}/label`,
    {
      method: "POST",
      accessToken: resolveToken(accessToken),
      body: JSON.stringify({}),
    },
  );
}

export async function getSellerShipmentEvents(
  shipmentId: string,
  accessToken?: string,
): Promise<ShipmentEventsPage> {
  return gatewayRequest<ShipmentEventsPage>(
    `/v1/seller/shipping/shipments/${encodeURIComponent(shipmentId)}/events?pageSize=30`,
    { accessToken: resolveToken(accessToken) },
  );
}

export async function getSkuShippingProfile(
  skuId: string,
  accessToken?: string,
): Promise<SkuShippingProfile | null> {
  try {
    return await gatewayRequest<SkuShippingProfile>(
      `/v1/seller/shipping/profiles/${encodeURIComponent(skuId)}`,
      { accessToken: resolveToken(accessToken) },
    );
  } catch (err) {
    if (err instanceof GatewayError && err.status === 404) {
      return null;
    }
    throw err;
  }
}

export async function saveSkuShippingProfile(
  skuId: string,
  parcel: ShippingParcel,
  expectedVersion: number,
  accessToken?: string,
  idempotencyKey = makeUuid(),
): Promise<SkuShippingProfile> {
  return gatewayRequest<SkuShippingProfile>(
    `/v1/seller/shipping/profiles/${encodeURIComponent(skuId)}`,
    {
      method: "PUT",
      accessToken: resolveToken(accessToken),
      idempotencyKey,
      body: JSON.stringify({ parcel, expectedVersion }),
    },
  );
}

export async function getSellerOrderSettlement(
  shopOrderId: string,
  accessToken?: string,
): Promise<SellerOrderSettlement | null> {
  try {
    return await gatewayRequest<SellerOrderSettlement>(
      `/v1/seller/settlements/shop-orders/${encodeURIComponent(shopOrderId)}`,
      { accessToken: resolveToken(accessToken) },
    );
  } catch (err) {
    if (err instanceof GatewayError && (err.status === 404 || err.status === 503)) {
      return null;
    }
    throw err;
  }
}

export function isCarrierSimulatorEnabled(): boolean {
  const flag = process.env.NEXT_PUBLIC_SHIPPING_SIMULATOR_ENABLED;
  if (flag === "true") return true;
  if (flag === "false") return false;
  return process.env.NODE_ENV !== "production";
}

export async function listSimulatorShipments(
  page = 1,
  pageSize = 30,
  accessToken?: string,
  checkoutId?: string,
): Promise<ShipmentListPage> {
  const filter = checkoutId ? `&checkoutId=${encodeURIComponent(checkoutId)}` : "";
  return gatewayRequest<ShipmentListPage>(
    `/v1/simulator/shipping/shipments?page=${page}&pageSize=${pageSize}${filter}`,
    { accessToken: resolveToken(accessToken) },
  );
}

export async function advanceSimulatorShipment(
  shipmentId: string,
  input: { action: SimulatorAdvanceAction; note?: string },
  accessToken?: string,
  idempotencyKey = makeUuid(),
): Promise<ShipmentView> {
  return gatewayRequest<ShipmentView>(
    `/v1/simulator/shipping/shipments/${encodeURIComponent(shipmentId)}/advance`,
    {
      method: "POST",
      accessToken: resolveToken(accessToken),
      idempotencyKey,
      body: JSON.stringify({
        action: input.action,
        ...(input.note?.trim() ? { note: input.note.trim() } : {}),
      }),
    },
  );
}

