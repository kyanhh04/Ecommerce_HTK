import { mockAddresses } from "@/features/user/mock";
import type { CartItem, CheckoutReview, RichCartItem, ShopOrderPage } from "./types";

export const mockCart: CartItem[] = [
  { skuId: "sku-coffee-arabica", quantity: 2 },
  { skuId: "sku-honey-jar", quantity: 1 },
  { skuId: "sku-ceramic-set", quantity: 1 },
];

export const mockRichCartItems: RichCartItem[] = [
  {
    skuId: "sku-coffee-arabica",
    quantity: 2,
    productId: "prod-coffee-arabica",
    productName: "Cà phê hạt Arabica Cầu Đất rang mộc nguyên chất",
    variantName: "Gu Mộc Chậm / Túi Zip",
    unitPriceVnd: 195000,
    imageUrl: "/images/cart-coffee-arabica.jpg",
    shopId: "shop-caudat-farm",
    shopName: "Cầu Đất Farm - Nông Sản Đà Lạt",
    shopBadge: "Shop Uy Tín",
    shopLocation: "Lâm Đồng",
    shippingCarrier: "VNPost",
    shippingEstimate: "Giao bởi VNPost. Dự kiến 2-3 ngày làm việc.",
    shippingFeeVnd: 32000,
    inspectionNote: "Đồng kiểm mở hộp trước khi thanh toán COD",
    selected: true,
  },
  {
    skuId: "sku-honey-jar",
    quantity: 1,
    productId: "prod-honey-jar",
    productName: "Mật ong hoa cà phê nguyên chất 350ml tự nhiên",
    variantName: "Chai thủy tinh",
    unitPriceVnd: 100000,
    imageUrl: "/images/cart-honey-jar.jpg",
    shopId: "shop-caudat-farm",
    shopName: "Cầu Đất Farm - Nông Sản Đà Lạt",
    shopBadge: "Shop Uy Tín",
    shopLocation: "Lâm Đồng",
    shippingCarrier: "VNPost",
    shippingEstimate: "Giao bởi VNPost. Dự kiến 2-3 ngày làm việc.",
    shippingFeeVnd: 32000,
    inspectionNote: "Đồng kiểm mở hộp trước khi thanh toán COD",
    selected: true,
  },
  {
    skuId: "sku-ceramic-set",
    quantity: 1,
    productId: "prod-ceramic-set",
    productName: "Bộ chén đĩa gốm mộc men mờ thủ công gia đình",
    variantName: "Men ngọc rạn",
    unitPriceVnd: 490000,
    imageUrl: "/images/cart-ceramic-set.jpg",
    shopId: "shop-gommoc-saigon",
    shopName: "Gốm Mộc Sài Gòn",
    shopBadge: "Xưởng Bản Địa",
    shopLocation: "TP.HCM",
    shippingCarrier: "Viettel Post",
    shippingEstimate: "Đóng gói xốp 3 lớp tiêu chuẩn xưởng, kiểm tra bể vỡ cùng bưu tá Viettel Post.",
    shippingFeeVnd: 38000,
    inspectionNote: "Bảo hiểm 100% khi bể vỡ",
    selected: true,
  },
];

export const mockCheckout: CheckoutReview = {
  checkoutId: "798734c6-c1a4-4d69-a8de-232fd81e9d50",
  orderStatus: "REVIEW_REQUIRED",
  paymentStatus: "NOT_STARTED",
  paymentMethod: "EWALLET",
  reviewVersion: 1,
  createdAt: "2026-10-06T10:00:00.000Z",
  expiresAt: "2026-10-06T10:30:00.000Z",
  address: mockAddresses[0],
  acceptedShops: [
    {
      shopId: "d1829b14-32b3-407b-9dd5-52ef32931c1e",
      shopOrderId: "45f06b7d-0ee3-4579-9534-21a2fe1b4abe",
      status: "PENDING",
      items: [
        {
          skuId: "8851fcc7-fd5a-4c58-8467-eb4053f23f2b",
          productId: "47e13f35-c150-4f55-842d-4a414696936d",
          productName: "Áo thun basic",
          variantName: "Đen / M",
          unitPriceVnd: 120000,
          quantity: 2,
          lineTotalVnd: 240000,
        },
      ],
      itemTotalVnd: 240000,
      shippingFeeVnd: 18000,
      shopTotalVnd: 258000,
    },
  ],
  excludedShops: [
    {
      shopId: "ef950734-02d5-4582-93d2-f19b4c7e982f",
      reason: "OUT_OF_STOCK",
      unavailableSkuIds: ["a0241c90-89bb-4699-9186-dd1b3065fba3"],
    },
  ],
  totalAmountVnd: 258000,
};

export const mockOrders: ShopOrderPage = {
  items: [
    {
      shopOrderId: "45f06b7d-0ee3-4579-9534-21a2fe1b4abe",
      checkoutId: mockCheckout.checkoutId,
      shopId: "d1829b14-32b3-407b-9dd5-52ef32931c1e",
      status: "CONFIRMED",
      paymentStatus: "SUCCEEDED",
      shopTotalVnd: 258000,
      createdAt: mockCheckout.createdAt,
    },
  ],
  page: 1,
  pageSize: 20,
  total: 1,
};
