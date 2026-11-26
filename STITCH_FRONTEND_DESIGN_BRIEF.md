# Brief thiết kế frontend sàn thương mại điện tử

Tài liệu này là đầu vào cho Stitch để thiết kế **toàn bộ giao diện frontend MVP** của đồ án sàn thương mại điện tử nhiều người bán. Hãy tạo một hệ thống giao diện nhất quán cho người mua, Seller Center và trang quản trị. Tất cả chữ hiển thị trên giao diện dùng tiếng Việt; giá tiền dùng VND. Tên thương hiệu chưa được chốt: dùng wordmark tạm **TÊN SÀN** để nhóm dễ thay sau này.

## 1. Tinh thần thiết kế

- Hiện đại, thân thiện, đáng tin và dễ mua hàng. Ảnh sản phẩm là yếu tố nổi bật nhất.
- Bố cục thoáng, dễ quét thông tin; tránh banner dày đặc, màu bão hòa trên diện rộng và bóng đổ nặng.
- Có nét riêng, không sao chép logo, biểu tượng, bố cục hay hình minh họa của Shopee hoặc sàn khác.
- Dùng một hệ thống thành phần chung để buyer, seller và admin trông như cùng một sản phẩm.
- Ưu tiên thiết kế có thể triển khai bằng Next.js sau này, nhưng file này chỉ mô tả giao diện và hành vi người dùng, không yêu cầu sinh code.

## 2. Bảng màu bắt buộc

| Vai trò | Mã màu | Cách dùng |
| --- | --- | --- |
| Xanh teal thương hiệu | `#0F766E` | Logo chữ, liên kết, tab đang chọn, bộ lọc đang chọn, nút chính của Seller Center và Admin |
| Xanh teal đậm | `#115E59` | Hover/pressed của nút teal |
| Cam đất mua hàng | `#C2410C` | Nút **Thêm vào giỏ**, **Mua ngay**, **Đặt hàng**; dùng chữ trắng |
| Cam đất đậm | `#9A3412` | Hover/pressed của nút mua hàng |
| Nền trang | `#F8FAFC` | Nền chung phía sau nội dung |
| Bề mặt | `#FFFFFF` | Card, form, menu, modal |
| Chữ chính | `#0F172A` | Tiêu đề, tên sản phẩm, nội dung quan trọng |
| Chữ phụ | `#475569` | Mô tả, thông tin bổ sung |
| Viền | `#CBD5E1` | Viền input, bảng và card |
| Nền teal nhạt | `#CCFBF1` | Nền cho lựa chọn đang bật hoặc thông tin nhẹ |
| Thành công | `#15803D` | Trạng thái đơn thành công, còn hàng |
| Lỗi | `#B91C1C` | Lỗi form, thao tác thất bại |

**Quy tắc sử dụng:** teal là màu nhận diện xuyên suốt; cam đất chỉ nhấn vào hành động mua và giá cần chú ý. Phần lớn giao diện dùng trắng và xám rất nhạt để ảnh sản phẩm nổi bật. Dùng chữ trắng trên `#0F766E` hoặc `#C2410C`. Không dùng màu làm tín hiệu trạng thái duy nhất; luôn có chữ hoặc biểu tượng đi kèm. Giữ tương phản dễ đọc cho chữ, viền điều khiển và trạng thái focus.

## 3. Chữ, khoảng cách và responsive

- Font ưu tiên: **Be Vietnam Pro**; có thể dùng một font sans-serif hỗ trợ tiếng Việt tốt nếu cần.
- Dùng thang khoảng cách 8 px, bo góc card khoảng 12 px, cùng một kiểu icon nét đơn giản.
- Thiết kế desktop ở khung 1440 px và mobile ở khung 390 px. Nội dung co giãn hợp lý ở kích thước trung gian.
- Nút và vùng chạm trên mobile đủ lớn. Tìm kiếm, bộ lọc, lưới sản phẩm, giỏ hàng và checkout phải có bố cục mobile riêng, không chỉ thu nhỏ bản desktop.
- Có trạng thái hover, focus, loading, disabled, lỗi và rỗng cho các thành phần quan trọng.

## 4. Hệ thống thành phần dùng chung

Thiết kế các thành phần có thể tái sử dụng: header, thanh tìm kiếm, điều hướng desktop/mobile, footer, product card, shop card, gallery ảnh, lựa chọn SKU, bộ lọc, sort, breadcrumb, nút teal, nút mua hàng màu cam đất, input, dropdown, modal, toast, badge trạng thái, bảng dữ liệu, phân trang và skeleton loading. Các trang dùng cùng typography, khoảng cách, viền và quy tắc màu.

## 5. Màn hình người mua

### Trang chủ

- Header có **TÊN SÀN**, tìm kiếm nổi bật, tài khoản và giỏ hàng có số lượng. Desktop có điều hướng danh mục; mobile có thanh điều hướng dưới.
- Một hero quảng bá gọn, danh mục nổi bật và lưới gợi ý sản phẩm. Tránh nhiều banner cạnh tranh nhau.
- Product card gồm ảnh, tên sản phẩm tiếng Việt, giá VND, tên shop, đánh giá và nhãn nhỏ khi phù hợp.

### Danh sách và tìm kiếm sản phẩm

- Tiêu đề kết quả, số sản phẩm, lọc danh mục/khoảng giá, sắp xếp và phân trang hoặc tải thêm.
- Desktop dùng sidebar lọc; mobile dùng filter sheet. Bộ lọc đã chọn phải dễ nhìn và dễ bỏ.
- Có trạng thái không tìm thấy sản phẩm.

### Chi tiết sản phẩm

- Gallery ảnh, tên, giá, biến thể/SKU như màu và kích cỡ, số lượng, tình trạng kho và thông tin shop.
- Hai hành động rõ ràng: **Thêm vào giỏ** và **Mua ngay**. SKU hết hàng có trạng thái disabled dễ hiểu.
- Mô tả, thông số và đánh giá mẫu đặt dưới phần mua hàng.

### Giỏ hàng và checkout nhiều phương thức

- Nhóm sản phẩm theo shop; chỉnh số lượng, chọn biến thể, xóa sản phẩm, xem tạm tính.
- Checkout có địa chỉ nhận hàng, phí vận chuyển theo từng shop, tổng tiền từ Order và bốn lựa chọn: **COD, chuyển khoản ngân hàng, ví điện tử, thẻ tín dụng/ghi nợ**. Chuyển khoản, ví và thẻ dùng sandbox/bộ mô phỏng; không nhập số thẻ hoặc CVV vào giao diện của sàn.
- Thể hiện checkout nhiều shop: nếu một SKU hết hàng, loại cả shop đó, giữ shop còn lại và hiển thị tổng mới để buyer xác nhận lại. Có màn đang chờ thanh toán, thành công, thất bại, hết hạn và lỗi; trạng thái đơn và trạng thái thanh toán hiển thị riêng.

### Tài khoản và đơn hàng

- Đăng ký, đăng nhập, hồ sơ, sổ địa chỉ và danh sách đơn hàng của buyer.
- Chi tiết đơn hiển thị trạng thái, các shop, sản phẩm, giá và lịch sử trạng thái. Dùng nhãn chữ bên cạnh màu trạng thái.

## 6. Seller Center

- Dùng cùng hệ màu nhưng bố cục thiên về quản lý: sidebar, tên shop, khu vực nội dung và bảng dữ liệu thoáng.
- Màn tổng quan: số sản phẩm, đơn mới, đơn cần xử lý và danh sách đơn gần đây.
- Tạo/cập nhật shop; danh sách sản phẩm; form thêm/sửa sản phẩm có ảnh, danh mục, giá và SKU.
- Quản lý tồn kho theo SKU và danh sách đơn của shop. Trạng thái mẫu: **Đang bán**, **Hết hàng**, **Ẩn**, **Chờ xử lý**, **Đã xác nhận**, **Đã hủy**.
- Nút hành động quản lý như **Thêm sản phẩm** dùng teal. Không dùng cam mua hàng khắp dashboard.

## 7. Trang quản trị MVP

- Giao diện quản lý đơn giản, cùng typography và token màu với Seller Center.
- Có màn tổng quan, danh sách người dùng/shop và quản lý danh mục sản phẩm cơ bản.
- Ưu tiên khả năng đọc bảng, tìm kiếm, lọc và xác nhận thao tác; không thêm biểu đồ hoặc tính năng quản trị chưa có nhu cầu rõ.

## 8. Dữ liệu mẫu và giới hạn MVP

- Dùng tên sản phẩm, tên shop, địa chỉ và giá **hư cấu nhưng tự nhiên tại Việt Nam**. Không dùng logo hoặc nội dung thuộc thương hiệu thật.
- Thiết kế đủ COD và ba phương thức online ở chế độ sandbox/bộ mô phỏng. Chưa có thu tiền thật, flash sale, livestream, chat, voucher phức tạp hoặc vận chuyển thời gian thực.
- Nếu cần minh họa phần chưa triển khai, dùng trạng thái đơn giản và không khiến người xem hiểu rằng tính năng đó đã hoạt động.

## 9. Kết quả mong muốn từ Stitch

Trước tiên tạo các màn hình có độ chi tiết cao cho **trang chủ desktop/mobile, danh sách sản phẩm, chi tiết sản phẩm và checkout nhiều shop với bốn phương thức thanh toán**. Sau đó mở rộng cùng design system sang **Seller Center và Admin**. Giữ các thành phần, màu và cách điều hướng nhất quán giữa mọi màn hình. Kết quả phải đủ rõ để nhóm thảo luận và triển khai frontend từ bản thiết kế.
