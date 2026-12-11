# Spec xây dựng giao diện FE cho sàn thương mại điện tử

Tài liệu này mô tả hệ thống thiết kế và kiến trúc giao diện frontend của sàn thương mại điện tử HTK. Ưu tiên: **tối giản, rõ ràng, dễ đọc, dễ mua, đồng bộ token với cấu hình theme động**.

Hệ thống hỗ trợ chế độ API thực tế qua Gateway (`/v1/*`) và fallback chế độ mock khi bật `NEXT_PUBLIC_USE_MOCK_DATA=true`.

---

## 1. Mục tiêu

- Người dùng tìm thấy sản phẩm và đặt hàng nhanh nhất có thể.
- Giao diện sạch: nhiều khoảng trắng, chữ rõ, ảnh sản phẩm là nhân vật chính.
- Chạy tốt trên mobile trước, rồi mở rộng lên desktop.
- Ngôn ngữ giao diện: tiếng Việt. Tiền tệ: VND.

## 2. Nguyên tắc thiết kế

1. **Hệ 2 màu chính thống nhất qua CSS variables:** `--brand` (`#0F766E`, nhận diện thương hiệu/điều hướng/liên kết) và `--buy` (`#C2410C`, hành động mua hàng/giá nổi bật), cấu hình động từ `/v1/public/theme` và validate `#RRGGBB`. Mọi thành phần còn lại dùng trung tính (`--background`, `--surface`, `--text`, `--muted`, `--border`).
2. **Màu nhấn `--buy` dành cho hành động mua chính và giá.** Nút "Mua ngay", "Thêm vào giỏ", "Đặt hàng", giá khuyến mãi.
3. **Chữ ưu tiên rõ nghĩa**, dùng icon mảnh khi tăng khả năng nhận diện hành động.
4. **Phân cấp bằng cỡ chữ, độ đậm và khoảng cách**, giữ viền và đổ bóng ở mức vừa phải cho card, dropdown và modal.

## 3. Tech stack

- Next.js (App Router) + TypeScript
- CSS thuần theo biến `:root` trong `src/app/globals.css` và stylesheet từng trang trong `src/styles/*.css` (đồng bộ với `src/features/user/theme.ts`)
- Không dùng thư viện UI nặng; component tự viết trong `src/components/` và `src/features/*/`
- Dữ liệu từ API Gateway (`/v1/*`) hoặc mock fallback trong `src/features/*/mock.ts`
- Quản lý giỏ hàng & phiên đăng nhập: `localStorage` kết hợp đồng bộ backend (`/v1/cart`) qua `src/features/order/cart-client.ts`

## 4. Design tokens

### Màu

| Biến CSS | Hex mặc định | Dùng cho |
|---|---|---|
| `--brand` | `#0F766E` | Màu thương hiệu chính, header, liên kết, nút phụ |
| `--brand-hover` | `#115E59` | Hover của `--brand`, topbar |
| `--brand-soft` | `#CCFBF1` | Nền badge, tag mềm thương hiệu |
| `--buy` / `--fe-accent` | `#C2410C` | Nút mua hàng chính, giỏ hàng, giá nổi bật |
| `--buy-hover` / `--fe-accent-hover` | `#9A3412` | Hover của `--buy` |
| `--background` | `#F8FAFC` | Nền trang |
| `--surface` | `#FFFFFF` | Nền thẻ, modal, header |
| `--text` | `#0F172A` | Chữ chính |
| `--muted` | `#475569` | Chữ phụ, nhãn, placeholder |
| `--border` | `#CBD5E1` | Đường kẻ, viền input |
| `--success` / `--error` | `#15803D` / `#B91C1C` | Trạng thái thành công / lỗi |

Quy tắc:
- Mọi stylesheet trong `src/styles/*.css` và `globals.css` phải dùng biến CSS (`var(--brand, #0f766e)`, `var(--buy, #c2410c)`...) thay vì hardcode hex để tương thích trang cấu hình theme admin.
- Độ tương phản chữ/nền tối thiểu 4.5:1 (WCAG AA), được kiểm tra bởi `getThemeContrastViolations()`.
- Toàn bộ màu từ `/v1/public/theme` phải qua `sanitizeThemeColors()` kiểm định `#RRGGBB` trước khi inject vào `<style>`.

### Chữ

- Font: **Be Vietnam Pro** (hỗ trợ dấu tiếng Việt tốt). Một họ font cho toàn site. Fallback: `system-ui, sans-serif`.
- Giá và số lượng dùng `font-variant-numeric: tabular-nums`.
- Câu chữ dùng sentence case ("Thêm vào giỏ"), không viết hoa toàn bộ, không đặt nhãn nhỏ viết hoa phía trên tiêu đề.

| Cấp | Cỡ mobile / desktop | Độ đậm | Dùng cho |
|---|---|---|---|
| Display | 28 / 36 | 600 | Tiêu đề trang chủ, hiếm dùng |
| H1 | 22 / 28 | 600 | Tên trang, tên sản phẩm ở trang chi tiết |
| H2 | 18 / 20 | 600 | Tiêu đề khối |
| Body | 14 / 15 | 400 | Nội dung |
| Small | 12 / 13 | 400 | Chữ phụ, đã bán, nhãn |
| Price L | 24 / 28 | 600 | Giá ở trang chi tiết |

Độ dài dòng tối đa 70 ký tự cho đoạn mô tả. Line-height 1.5 cho body.

### Khoảng cách, bo góc, đổ bóng

- Khoảng cách theo bậc 4px: 4, 8, 12, 16, 24, 32, 48, 64.
- Bo góc: `4px` cho input, nút, thẻ ảnh. `999px` chỉ cho chip lọc. Không bo tròn mọi thứ.
- Đổ bóng: **không dùng**, ngoại trừ drawer và dropdown (một mức bóng nhẹ duy nhất).
- Đường kẻ 1px màu `line` để chia khu vực khi thật sự cần.

## 5. Quy tắc icon

Mục tiêu: giao diện đọc được ngay cả khi không có icon nào.

**Danh sách icon được phép (tối đa 7), kiểu nét mảnh 1.5px, một bộ duy nhất (Lucide):**

1. Tìm kiếm
2. Giỏ hàng (kèm số lượng bằng chữ)
3. Tài khoản
4. Đóng (X)
5. Mũi tên chuyển (chevron) cho carousel, accordion, dropdown
6. Dấu tick cho trạng thái đã chọn
7. Yêu thích (trái tim), chỉ ở trang chi tiết sản phẩm

**Không dùng icon cho:**
- Menu danh mục (dùng chữ)
- Footer, liên kết chính sách (dùng chữ)
- Thông tin giao hàng, đổi trả, bảo hành (dùng chữ ngắn, không kèm icon)
- Đánh giá sao: hiển thị bằng số, ví dụ `4,8/5`, không vẽ năm ngôi sao
- Huy hiệu, nhãn "Mall", "Yêu thích": dùng chữ nhỏ trong chip nền `surface`
- Nút: nút chỉ có chữ. Chỉ icon-only khi là tìm kiếm, đóng, giỏ hàng, tài khoản, và phải có `aria-label`

Không dùng emoji trong giao diện.

## 6. Layout và lưới

- Container tối đa `1200px`, canh giữa. Padding ngang 16px (mobile), 24px (tablet), 32px (desktop).
- Lưới sản phẩm: 2 cột (dưới 640px), 3 cột (640 đến 1023px), 5 cột (từ 1024px). Khoảng cách 12px (mobile), 16px (desktop).
- Breakpoint: `sm 640`, `md 768`, `lg 1024`, `xl 1280`.
- Căn trái cho nội dung chữ. Chỉ căn giữa tiêu đề của trạng thái rỗng.
- Header dính trên cùng (sticky), cao 56px mobile, 64px desktop, nền trắng, một đường kẻ `line` bên dưới.

## 7. Các trang cần làm

### 7.1 Trang chủ `/`

```
┌────────────────────────────────────────────┐
│ Logo      [ Tìm sản phẩm...        ]  Giỏ  │
│ Danh mục: Thời trang  Điện tử  Nhà cửa ... │
├────────────────────────────────────────────┤
│ [ Hero: 1 ảnh lớn, 1 câu, 1 nút ]          │
├────────────────────────────────────────────┤
│ Danh mục nổi bật   (chữ + ảnh vuông nhỏ)   │
├────────────────────────────────────────────┤
│ Gợi ý hôm nay                              │
│ [sp][sp][sp][sp][sp]                       │
│ [sp][sp][sp][sp][sp]                       │
│            [ Xem thêm ]                    │
├────────────────────────────────────────────┤
│ Footer: 3 cột liên kết chữ                 │
└────────────────────────────────────────────┘
```

- Hero chỉ có một ảnh, một tiêu đề, một nút. Không carousel tự chạy.
- "Danh mục nổi bật": lưới ảnh vuông kèm tên, tối đa 8 mục.
- "Gợi ý hôm nay": lưới sản phẩm, nút "Xem thêm" tải thêm 20 sản phẩm (không tự cuộn vô hạn).

### 7.2 Danh sách và tìm kiếm `/search?q=` và `/c/[slug]`

- Thanh trên: số kết quả, nút "Bộ lọc" (mobile) và dropdown "Sắp xếp".
- Sắp xếp: Liên quan, Mới nhất, Bán chạy, Giá tăng dần, Giá giảm dần.
- Bộ lọc: khoảng giá, đánh giá từ 4 trở lên, nơi bán, tình trạng. Desktop: cột trái 240px. Mobile: drawer từ dưới lên.
- Lọc đang áp dụng hiện thành chip có thể bỏ từng cái, kèm nút "Xóa tất cả".
- Phân trang kiểu số trang trên desktop, "Xem thêm" trên mobile.

### 7.3 Chi tiết sản phẩm `/p/[slug]`

```
┌──────────────────┬─────────────────────────┐
│ [ Ảnh lớn ]      │ Tên sản phẩm            │
│ [thumb][thumb].. │ 4,8/5   1,2k đánh giá   │
│                  │ 1.250.000₫  1.590.000₫  │
│                  │ Màu:  ( ) ( ) ( )       │
│                  │ Size: [S][M][L]         │
│                  │ Số lượng: [- 1 +]       │
│                  │ [ Thêm vào giỏ ][Mua ngay]│
├──────────────────┴─────────────────────────┤
│ Mô tả  |  Thông số  |  Đánh giá (tab chữ)  │
├────────────────────────────────────────────┤
│ Cửa hàng: tên, tỉ lệ phản hồi, [Xem shop]  │
├────────────────────────────────────────────┤
│ Sản phẩm tương tự                          │
└────────────────────────────────────────────┘
```

- Giá khuyến mãi dùng màu `accent`, giá gốc gạch ngang màu `muted`. Không hiện nhãn "-21%" to, chỉ chữ nhỏ cạnh giá.
- Chọn phân loại: ô chữ có viền. Đang chọn: viền và chữ `accent`. Hết hàng: nhạt và gạch chéo chữ.
- Mobile: thanh hành động dính đáy màn hình gồm "Thêm vào giỏ" và "Mua ngay".
- Ảnh: bấm để phóng to, vuốt được trên mobile.

### 7.4 Giỏ hàng `/cart`

- Nhóm sản phẩm theo cửa hàng. Mỗi dòng: ô chọn, ảnh 72px, tên, phân loại, đơn giá, bộ chỉnh số lượng, thành tiền, nút "Xóa".
- Thanh tổng tiền dính đáy: tổng tạm tính, nút "Mua hàng (n)". Chưa chọn gì thì nút bị disabled.
- Giỏ rỗng: một câu "Giỏ hàng đang trống" và nút "Tiếp tục mua sắm".

### 7.5 Thanh toán `/checkout`

- Một trang, ba khối theo thứ tự: Địa chỉ nhận hàng, Phương thức giao và thanh toán, Tóm tắt đơn.
- Tóm tắt đơn dính bên phải trên desktop, nằm cuối trang trên mobile.
- Form tối đa cần thiết: họ tên, số điện thoại, tỉnh/thành, quận/huyện, phường/xã, địa chỉ cụ thể.
- Nút chính: "Đặt hàng". Sau khi bấm chuyển sang trang cảm ơn kèm mã đơn.

### 7.6 Tài khoản

- `/login` và `/register`: một cột, tối đa 400px, chỉ có input và một nút nhấn.
- `/account/orders`: tab chữ (Tất cả, Chờ xác nhận, Đang giao, Đã giao, Đã hủy). Mỗi đơn là một dòng ngắn gồm mã, ngày, tổng tiền, trạng thái bằng chữ.
- `/account/orders/[id]`: tiến trình đơn hàng dạng danh sách dọc bằng chữ và giờ, không vẽ timeline nhiều màu.

## 8. Component cần có

| Component | Ghi chú |
|---|---|
| `Header`, `SearchBar`, `CategoryNav` | Tìm kiếm có gợi ý khi gõ (dropdown tối đa 6 dòng chữ) |
| `ProductCard` | Ảnh tỉ lệ 1:1, tên tối đa 2 dòng, giá, "Đã bán x". Không viền, không bóng |
| `ProductGrid` | Nhận danh sách và trạng thái loading |
| `PriceTag` | Giá hiện tại, giá gốc, định dạng `1.250.000₫` |
| `Button` | Biến thể: `primary` (nền accent), `secondary` (viền ink), `text` |
| `Input`, `Select`, `Checkbox`, `QuantityStepper` | Cao tối thiểu 44px để dễ bấm |
| `Chip` | Dùng cho bộ lọc và nhãn |
| `Tabs` | Chữ, gạch chân 2px dưới tab đang chọn |
| `Drawer` / `Sheet` | Cho bộ lọc, giỏ nhanh |
| `Skeleton` | Khối màu `surface`, không nhấp nháy mạnh |
| `Toast` | Một dòng chữ, tự đóng sau 3 giây |
| `EmptyState`, `ErrorState` | Chữ ngắn và một hành động rõ ràng |
| `Breadcrumb` | Chữ, ngăn cách bằng dấu `/` |

## 9. Câu chữ (microcopy)

- Nút nói rõ việc sẽ xảy ra: "Thêm vào giỏ", "Đặt hàng", "Lưu địa chỉ". Không dùng "Submit", "OK".
- Giữ cùng một tên cho cùng một hành động ở mọi nơi. Bấm "Thêm vào giỏ" thì toast hiện "Đã thêm vào giỏ".
- Lỗi nói rõ chuyện gì sai và cách sửa, không xin lỗi dài dòng. Ví dụ: "Số điện thoại cần đủ 10 số."
- Trạng thái rỗng là lời mời hành động: "Chưa có đơn hàng. Xem sản phẩm mới".
- Không dùng chữ quảng cáo kiểu "Siêu sale", "Cực HOT", "Săn ngay". Giọng trung tính, đưa thông tin.

## 10. Trạng thái và trải nghiệm

- Mọi danh sách có đủ 4 trạng thái: loading (skeleton), có dữ liệu, rỗng, lỗi (kèm nút "Thử lại").
- Ảnh dùng `next/image`, có `alt` mô tả, lazy-load, giữ tỉ lệ để tránh nhảy layout.
- Form báo lỗi ngay dưới ô nhập, không dùng popup.
- Phím tắt bàn phím: Enter để tìm kiếm, Esc để đóng drawer.

## 11. Responsive và trợ năng

- Thiết kế mobile trước. Kiểm tra ở 360px, 768px, 1280px.
- Vùng bấm tối thiểu 44x44px.
- Focus hiện rõ: viền 2px màu `ink` cách phần tử 2px.
- Mọi icon-only button có `aria-label`. Ảnh sản phẩm có `alt`. Form có `label` thật.
- Điều hướng bằng bàn phím được toàn bộ luồng từ tìm kiếm đến đặt hàng.
- Tôn trọng `prefers-reduced-motion`: tắt mọi chuyển động không thiết yếu.

## 12. Cấu trúc thư mục

```
src/
  app/
    page.tsx
    search/page.tsx
    c/[slug]/page.tsx
    p/[slug]/page.tsx
    cart/page.tsx
    checkout/page.tsx
    login/page.tsx
    register/page.tsx
    account/orders/page.tsx
    account/orders/[id]/page.tsx
  components/
    layout/      (Header, Footer, CategoryNav)
    product/     (ProductCard, ProductGrid, PriceTag, VariantPicker)
    ui/          (Button, Input, Chip, Tabs, Drawer, Toast, Skeleton)
  lib/           (format.ts, cart-store.ts)
  mocks/         (products.ts, categories.ts, orders.ts)
  styles/        (globals.css, tokens.css)
```

## 13. Dữ liệu mock

- Tối thiểu 40 sản phẩm, 8 danh mục, 3 cửa hàng, 5 đơn hàng.
- Mỗi sản phẩm: `id`, `slug`, `name`, `images[]`, `price`, `originalPrice?`, `rating`, `reviewCount`, `sold`, `variants[]`, `shop`, `description`.
- Ảnh: dùng ảnh placeholder nền `surface`, hoặc ảnh tự đặt trong `/public`. Không gọi ảnh từ nguồn bên ngoài chưa kiểm soát.
- Hàm `formatVND(n)` trả về `1.250.000₫`.

## 14. Thứ tự thực hiện

1. Cấu hình Tailwind và token ở mục 4, nạp font.
2. Các component trong `ui/`.
3. `Header`, `Footer`, `CategoryNav`.
4. `ProductCard`, `ProductGrid`, `PriceTag`.
5. Trang chủ.
6. Trang danh sách và tìm kiếm, kèm bộ lọc.
7. Trang chi tiết sản phẩm.
8. Giỏ hàng, rồi thanh toán.
9. Đăng nhập, đăng ký, đơn hàng.
10. Rà lại responsive, trợ năng, và danh sách kiểm tra bên dưới.

## 15. Danh sách kiểm tra trước khi xong

- [ ] Mỗi màn hình chỉ có một màu nhấn, và chỉ dùng cho hành động chính hoặc giá.
- [ ] Tổng số loại icon trên toàn site không quá 7, đúng danh sách ở mục 5.
- [ ] Không có gradient, không có đổ bóng ngoài drawer và dropdown.
- [ ] Không có chữ viết hoa toàn bộ, không có emoji.
- [ ] Mọi danh sách có đủ trạng thái loading, rỗng, lỗi.
- [ ] Luồng tìm kiếm → chi tiết → giỏ → thanh toán chạy trọn trên mobile 360px.
- [ ] Tương phản đạt AA, focus nhìn thấy rõ, dùng bàn phím được.
- [ ] Không còn lỗi TypeScript và cảnh báo ESLint.
