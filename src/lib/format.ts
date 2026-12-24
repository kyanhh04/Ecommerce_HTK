const vndFormatter = new Intl.NumberFormat("vi-VN", {
  style: "currency",
  currency: "VND",
  maximumFractionDigits: 0,
});

export function formatVnd(value: number): string {
  return vndFormatter.format(value);
}

export const formatVND = formatVnd;

export function formatLoyaltyTier(
  code: string | null | undefined,
  locale: "vi" | "en",
): string {
  switch (code?.toUpperCase()) {
    case "NEW":
      return locale === "en" ? "New member" : "Thành viên mới";
    case "SILVER":
      return locale === "en" ? "Silver" : "Bạc";
    case "GOLD":
      return locale === "en" ? "Gold" : "Vàng";
    case "DIAMOND":
      return locale === "en" ? "Diamond" : "Kim Cương";
    default:
      return "—";
  }
}

export function formatDateLocale(
  value: string | Date,
  locale: "vi" | "en" = "vi",
): string {
  const d = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(d.getTime())) return String(value);
  return d.toLocaleDateString(locale === "en" ? "en-US" : "vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function slugify(str: string): string {
  return str
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[đĐ]/g, "d")
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}
