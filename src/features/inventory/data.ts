import { gatewayRequest } from "@/lib/api/client";

export interface InventoryStock {
  skuId: string;
  shopId: string;
  onHand: number;
  reserved: number;
  available: number;
  updatedAt: string;
}

export interface InventoryPage {
  items: InventoryStock[];
  page: number;
  pageSize: number;
  total: number;
}

export function getShopInventory(
  shopId: string,
  accessToken?: string,
): Promise<InventoryPage> {
  const query = new URLSearchParams({ page: "1", pageSize: "100" });
  return gatewayRequest<InventoryPage>(
    `/v1/shops/${encodeURIComponent(shopId)}/inventory?${query}`,
    accessToken ? { accessToken } : {},
  );
}
