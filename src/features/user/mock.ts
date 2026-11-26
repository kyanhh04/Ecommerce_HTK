import type { Address, User } from "./types";

export const mockBuyer: User = {
  userId: "d92e8055-9952-4d9f-81d3-e880c14160c3",
  email: "buyer@example.test",
  role: "BUYER",
  shop: null,
};

export const mockSeller: User = {
  userId: "8059ce50-687b-4e65-a70b-cd7c03379a6b",
  email: "seller@example.test",
  role: "SELLER",
  shop: {
    shopId: "d1829b14-32b3-407b-9dd5-52ef32931c1e",
    name: "Shop Sen",
    status: "ACTIVE",
  },
};

export const mockAddresses: Address[] = [
  {
    addressId: "84f232ba-dff3-4962-8a54-411700f6ebbd",
    recipientName: "Nguyễn An",
    phone: "0901234567",
    addressLine: "12 Nguyễn Huệ",
    ward: "Bến Nghé",
    province: "TP. Hồ Chí Minh",
  },
];
