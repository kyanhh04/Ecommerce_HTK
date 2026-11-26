export type Role = "BUYER" | "SELLER" | "ADMIN";

export interface Shop {
  shopId: string;
  name: string;
  status: "ACTIVE" | "INACTIVE";
}

export interface User {
  userId: string;
  email: string;
  role: Role;
  fullName?: string | null;
  phone?: string | null;
  avatarUrl?: string | null;
  gender?: "MALE" | "FEMALE" | "OTHER";
  dateOfBirth?: string | null;
  status?: "ACTIVE" | "INACTIVE" | "BANNED";
  isEmailVerified?: boolean;
  hasPassword?: boolean;
  createdAt?: string;
  shop?: Shop | null;
}

export interface Address {
  addressId: string;
  userId?: string;
  recipientName: string;
  phone: string;
  addressLine: string;
  ward: string;
  district?: string;
  province: string;
  isDefault?: boolean;
}

export interface ThemeColors {
  brandPrimary: string;
  brandPrimaryHover: string;
  purchasePrimary: string;
  purchasePrimaryHover: string;
  background: string;
  surface: string;
  textPrimary: string;
  textSecondary: string;
  border: string;
  brandSubtle: string;
  success: string;
  error: string;
  textOnAction: string;
}

export interface UiTheme {
  version: number;
  colors: ThemeColors;
}

