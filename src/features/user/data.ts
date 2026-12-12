import { gatewayRequest } from "@/lib/api/client";
import { useMockData } from "@/lib/api/data-source";
import { mockAddresses, mockBuyer } from "./mock";
import type { Address, User } from "./types";

export async function getCurrentUser(accessToken?: string): Promise<User> {
  if (useMockData) return mockBuyer;
  return gatewayRequest<User>("/v1/me", { accessToken });
}

export interface UpdateProfileInput {
  fullName?: string;
  avatarUrl?: string;
  gender?: User["gender"];
  dateOfBirth?: string;
}

export async function updateCurrentUser(
  input: UpdateProfileInput,
  accessToken?: string,
): Promise<User> {
  return gatewayRequest<User>("/v1/me", {
    method: "PATCH",
    ...(accessToken ? { accessToken } : {}),
    body: JSON.stringify(input),
  });
}

export async function getAddresses(accessToken?: string): Promise<Address[]> {
  if (useMockData) return mockAddresses;
  const response = await gatewayRequest<{ items: Address[] }>(
    "/v1/me/addresses",
    { accessToken },
  );
  return response.items;
}

export interface AddressInput {
  recipientName: string;
  phone: string;
  addressLine: string;
  ward: string;
  district?: string;
  province: string;
  isDefault?: boolean;
}

export async function createAddress(
  input: AddressInput,
  accessToken?: string,
): Promise<Address> {
  return gatewayRequest<Address>("/v1/me/addresses", {
    method: "POST",
    ...(accessToken ? { accessToken } : {}),
    body: JSON.stringify(input),
  });
}

export async function updateAddress(
  addressId: string,
  input: Partial<AddressInput>,
  accessToken?: string,
): Promise<Address> {
  return gatewayRequest<Address>(
    `/v1/me/addresses/${encodeURIComponent(addressId)}`,
    {
      method: "PATCH",
      ...(accessToken ? { accessToken } : {}),
      body: JSON.stringify(input),
    },
  );
}

export async function deleteAddress(
  addressId: string,
  accessToken?: string,
): Promise<void> {
  await gatewayRequest<void>(
    `/v1/me/addresses/${encodeURIComponent(addressId)}`,
    { method: "DELETE", ...(accessToken ? { accessToken } : {}) },
  );
}

export * from "./theme";
export * from "./theme-provider";

