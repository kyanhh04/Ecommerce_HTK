import { gatewayRequest } from "@/lib/api/client";

export interface SellerShop {
  id: string;
  ownerId: string;
  name: string;
  slug: string;
  status: string;
  description?: string | null;
  logoUrl?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  createdAt: string;
  updatedAt: string;
}

export function getMyShop(accessToken?: string): Promise<SellerShop> {
  return gatewayRequest<SellerShop>(
    "/v1/shops/me",
    accessToken ? { accessToken } : {},
  );
}
