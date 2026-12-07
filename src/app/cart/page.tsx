import { BuyerOnlyGuard } from "@/components/buyer-only-guard";
import { CartClientView } from "@/features/order/cart-client-view";
import "@/styles/cart.css";

export const metadata = {
  title: "Giỏ hàng - HTK E-Commerce",
  description: "Quản lý giỏ hàng và tiến hành thanh toán các sản phẩm tuyển chọn tại HTK.",
};

export default function CartPage() {
  return (
    <BuyerOnlyGuard>
      <CartClientView />
    </BuyerOnlyGuard>
  );
}
