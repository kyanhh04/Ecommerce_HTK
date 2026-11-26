import type { PaymentMethod } from "@/lib/api/types";
import type { SupportedLocale } from "@/lib/i18n/client";

export type CheckoutPaymentOptionId = "COD" | "BANK_TRANSFER" | "MOMO" | "VNPAY";

export interface CheckoutPaymentOption {
  id: CheckoutPaymentOptionId;
  method: PaymentMethod;
  provider?: "MOMO" | "VNPAY" | "BANK_VIETQR";
  label: string;
  note: string;
  badge: string;
}

export function getCheckoutPaymentOptions(
  locale: SupportedLocale = "vi",
): CheckoutPaymentOption[] {
  const isEn = locale === "en";
  return [
    {
      id: "COD",
      method: "COD",
      label: isEn
        ? "Cash on Delivery (COD)"
        : "Thanh toán khi nhận hàng (COD)",
      note: isEn
        ? "Pay with cash when your order arrives at your doorstep."
        : "Thanh toán bằng tiền mặt khi bưu tá giao hàng tận nơi.",
      badge: isEn ? "Cash" : "Tiền mặt",
    },
    {
      id: "BANK_TRANSFER",
      method: "BANK_TRANSFER",
      provider: "BANK_VIETQR",
      label: isEn
        ? "Bank Transfer (VietQR 24/7)"
        : "Chuyển khoản ngân hàng (VietQR 24/7)",
      note: isEn
        ? "Scan VietQR to prefill amount & reference with instant SePay verification."
        : "Quét mã VietQR tự động điền số tiền & nội dung, đối soát tự động qua SePay.",
      badge: "VietQR",
    },
    {
      id: "MOMO",
      method: "EWALLET",
      provider: "MOMO",
      label: isEn ? "MoMo E-Wallet" : "Ví điện tử MoMo",
      note: isEn
        ? "Pay quickly via the MoMo app or QR code."
        : "Thanh toán nhanh bằng ứng dụng hoặc mã QR MoMo.",
      badge: "MoMo",
    },
    {
      id: "VNPAY",
      method: "EWALLET",
      provider: "VNPAY",
      label: "VNPAY",
      note: "",
      badge: "VNPAY",
    },
  ];
}

export const checkoutPaymentOptions: CheckoutPaymentOption[] =
  getCheckoutPaymentOptions("vi");

export function getPaymentMethods(locale: SupportedLocale = "vi"): {
  code: PaymentMethod;
  label: string;
  note: string;
}[] {
  const isEn = locale === "en";
  return [
    {
      code: "COD",
      label: isEn ? "Cash on Delivery" : "Thanh toán khi nhận hàng",
      note: isEn
        ? "Pay with cash upon delivery."
        : "Thanh toán bằng tiền mặt khi nhận hàng.",
    },
    {
      code: "BANK_TRANSFER",
      label: isEn ? "Bank Transfer" : "Chuyển khoản ngân hàng",
      note: isEn
        ? "Transfer via QR code or bank account."
        : "Chuyển khoản qua mã QR hoặc tài khoản ngân hàng.",
    },
    {
      code: "EWALLET",
      label: isEn ? "MoMo E-Wallet" : "Ví điện tử MoMo",
      note: isEn
        ? "Pay via MoMo Sandbox gateway (QR / MoMo wallet)."
        : "Thanh toán qua cổng MoMo Sandbox (QR / Ví MoMo).",
    },
  ];
}

export const paymentMethods = getPaymentMethods("vi");
