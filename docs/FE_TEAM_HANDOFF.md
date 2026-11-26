# Bàn giao nền FE cho nhóm

Nền FE này tạo route, layout, token màu, API client và fixture. Chưa có API nghiệp vụ đang chạy hoặc UI Stitch hoàn chỉnh. Những màn đang disabled/mẫu không được trình bày là tính năng đã hoàn thành.

## Quyền sở hữu file

| Chủ           | Đợt 1                                                | Đợt 2                                        | Thư mục FE chính                                                                                                   |
| ------------- | ---------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| A — User      | Auth, hồ sơ, địa chỉ, shop                           | Payment và màn kết quả online                | `src/features/user/**`, `src/app/login/**`, `register/**`, `account/**`; sau đó `src/features/payment/**`          |
| B — Catalog   | Danh sách/chi tiết, seller sản phẩm/SKU              | Inventory và màn số lượng tồn                | `src/features/catalog/**`, `src/app/products/**`, `src/app/seller/products/**`; sau đó `src/features/inventory/**` |
| C — Order     | Giỏ hàng, checkout, buyer/seller orders              | Tích hợp Inventory/Payment và lỗi nhiều shop | `src/features/order/**`, `src/app/cart/**`, `checkouts/**`, `orders/**`, `src/app/seller/orders/**`                |
| Người giữ nền | Layout, token, API client, route shell, config, docs | Tiếp tục review thay đổi phần chung          | `src/components/**`, `src/lib/**`, `src/app/globals.css`, `src/app/layout.tsx`, config gốc                         |

Tên A/B/C cần được nhóm điền trước khi chia nhánh. `src/app/seller/page.tsx` là trang ghép chung; người giữ nền quản lý. Chủ feature có thể thêm component riêng trong thư mục mình.

## Contract và kết nối

- BE đề xuất User, Catalog, Order v1 trong `graduation-project-backend/docs/contracts`. FE chưa được xem tên endpoint/field là cuối cùng cho đến khi chủ hai đầu review.
- Chỉ gọi Gateway `/v1/...`; không gọi trực tiếp database/service khác. Mọi mutation cần dùng format lỗi chung; checkout/confirm/payment retry dùng một UUID `Idempotency-Key` ổn định cho cùng một ý định.
- Cart chỉ có `skuId` và `quantity`. Giá ở FE là tham khảo. Checkout lấy snapshot giá và phí ship từ Order, không tự tính hoặc hardcode 18.000 VND.
- Checkout nhiều shop: nếu một SKU hết hàng, hiển thị toàn shop bị loại cùng tổng mới; buyer xác nhận lại. `orderStatus` và `paymentStatus` là hai trạng thái riêng. Chờ thanh toán/giữ kho tối đa 30 phút theo `expiresAt` do Order trả.
- Bốn `paymentMethod`: `COD`, `BANK_TRANSFER`, `EWALLET`, `CARD`. Chuyển khoản và redirect lấy action từ Payment/Order, không tự tạo thông tin ngân hàng hoặc thu số thẻ. Kết quả sau redirect phải đọc lại checkout từ API.
- A xây phần chọn phương thức và màn kết quả trong Payment feature ở đợt 2; C sở hữu checkout và gắn thành phần đó vào. Trong đợt 1, C có thể dùng fixture bốn phương thức có sẵn.

## Mốc chia nhánh

1. Ba người review contract liên quan và chốt thay đổi qua PR nhỏ.
2. Gán tên A/B/C; merge PR nền BE vào `develop` và PR nền FE vào `main`.
3. Mỗi người tạo feature branch từ cùng commit `main`; chỉ sửa phần sở hữu.
4. Mỗi feature tự có fixture và adapter cùng DTO đã chốt; API thật thay adapter khi service sẵn sàng.
5. Thay đổi `src/lib/**`, layout, CSS token, route shell hoặc contract cần người giữ nền và chủ feature bị ảnh hưởng review.

## Hoàn tất nền

- FE cài dependencies, lint/typecheck/build và chạy các route mẫu từ mock.
- User/Catalog/Order có route riêng; seller/buyer cùng dùng theme.
- `.env.example` có cấu hình Gateway và mock; `.env.local` bị Git bỏ qua.
- Chưa có giao diện Stitch chi tiết, auth session, mutation giỏ/checkout, thanh toán sandbox hoặc bảo vệ route seller. Đây là việc của các chủ feature.
