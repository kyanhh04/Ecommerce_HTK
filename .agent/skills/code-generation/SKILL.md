---
name: code-generation
description: Quy chuẩn và hướng dẫn bắt buộc khi tạo mới, chỉnh sửa, refactor code trong dự án Graduation Project. Luôn đọc và tuân theo khi generate code.
---

# Quy Chuẩn Generate Code (Code Generation Guidelines)

Tài liệu này định nghĩa các quy tắc chuẩn mực cho AI Agent khi sinh mã nguồn (generate code) hoặc chỉnh sửa trong dự án này.

---

## 0. Đặc Tả Giao Diện Bắt Buộc (Frontend Spec)

Trước khi sinh hoặc chỉnh sửa bất kỳ giao diện/component Frontend nào, Agent **BẮT BUỘC** đọc và tuân theo đặc tả chi tiết tại [ecommerce-fe-spec.md](../../ecommerce-fe-spec.md) (tham chiếu: [references/ecommerce-fe-spec.md](./references/ecommerce-fe-spec.md)):
- **Triết lý thiết kế tối giản**: Một màu nhấn duy nhất, chữ thay icon, không gradient, không đổ bóng thừa, thẻ sản phẩm gọn gàng (ảnh + chữ).
- **Design Tokens**: Tỉ lệ sử dụng 90% trắng/xám (`#FFFFFF`, `#F6F6F7`, `#E4E4E7`), 8% mực (`#18181B`), tối đa 2% màu nhấn trên một màn hình.
- **Typography & Spacing**: Font Be Vietnam Pro, sentence case ("Thêm vào giỏ"), `tabular-nums` cho số lượng và giá tiền. Thang khoảng cách bậc 4px, bo góc `4px` cho input/nút/ảnh.
- **Quy tắc Icon**: Tối đa 7 icon nét mảnh 1.5px (Lucide: Tìm kiếm, Giỏ hàng, Tài khoản, Đóng X, Chevron, Tick chọn, Yêu thích). Không dùng icon trang trí, đánh giá sao hiển thị dạng số `4,8/5`, không dùng emoji trong giao diện.
- **Layout & Lưới**: Container tối đa `1200px` canh giữa. Lưới sản phẩm 2 cột (mobile) / 3 cột (tablet) / 5 cột (desktop).
- **Bắt buộc 4 trạng thái**: Mọi danh sách phải có đủ Loading (Skeleton), Có dữ liệu, Rỗng (EmptyState), Lỗi (ErrorState kèm nút Thử lại).
- **Checklist**: Đối chiếu danh sách kiểm tra mục 15 của `ecommerce-fe-spec.md` trước khi báo hoàn thành.

---

## 1. Kiến Trúc & Công Nghệ (Tech Stack)

- **Framework**: Next.js (App Router), React 19, TypeScript (strict mode).
- **Styling**: Sử dụng CSS Tokens / CSS Variables (`var(--brand)`, `var(--surface)`, `var(--text)`, `var(--muted)`, `var(--border)`, v.v.) từ `src/app/globals.css` và `src/styles/`.
- **Cấu trúc thư mục**:
  - `src/app/`: Các route pages, layouts, loading, error handlers theo chuẩn Next.js App Router.
  - `src/components/`: Các React component tái sử dụng dùng chung.
  - `src/features/<domain>/`: Chứa logic nghiệp vụ theo từng domain (`user`, `catalog`, `order`, `payment`, `inventory`), gồm: `types.ts`, `data.ts`, `mock.ts`, và các client helper.
  - `src/lib/`: Tiện ích chung, `src/lib/api/client.ts` cho API Gateway request.

---

## 2. Quy Tắc Giao Tiếp API & Data Source

1. **Gọi API Gateway**:
   - Mọi request công khai từ Frontend phải đi qua `/v1/...` sử dụng hàm `gatewayRequest` trong `@/lib/api/client`.
   - Next.js rewrite tự động proxy các request `/v1/:path*` sang `process.env.GATEWAY_URL`.
2. **Cơ chế Dual-mode (Mock & Real API)**:
   - Sử dụng biến `useMockData` từ `@/lib/api/data-source` (`NEXT_PUBLIC_DATA_SOURCE !== "api"`).
   - Khi `useMockData` là `true`: trả về fixture từ `mock.ts`.
   - Khi `useMockData` là `false`: gọi API Gateway thật, đồng thời có cơ chế try/catch xử lý lỗi kết nối và báo lỗi bằng tiếng Việt rõ ràng.

---

## 3. Trải Nghiệm Người Dùng (UX) & Form Input

1. **Xác thực OTP**:
   - Hỗ trợ sự kiện `onPaste` cho phép người dùng dán (paste) 1 phát đủ 6 số vào các ô OTP.
   - Khi dán hoặc nhập đủ 6 số, tự động kích hoạt xác thực mà không bắt buộc bấm thêm nút phụ.
2. **Chọn ngày tháng (Date of Birth)**:
   - Không dùng `<input type="date">` đơn thuần (do khó lùi năm sinh).
   - Sử dụng 3 ô chọn chuẩn (Ngày, Tháng, Năm), tính toán số ngày hợp lệ theo từng tháng và năm nhuận.
3. **Thông báo & Ngôn ngữ**:
   - Tất cả nhãn, thông báo thành công và thông báo lỗi hiển thị cho người dùng phải bằng **Tiếng Việt** tự nhiên, thân thiện.

---

## 4. Chuẩn Mực Code React 19 & Next.js

1. **Effects & State**:
   - Tuyệt đối tránh gọi `setState()` đồng bộ trực tiếp trong `useEffect()` khi mount (tuân thủ quy tắc ESLint `react-hooks/set-state-in-effect`).
   - Sử dụng `setTimeout(() => setState(...), 0)` hoặc event handler khi cần cập nhật state từ query params / external script.
2. **TypeScript**:
   - Khai báo kiểu dữ liệu tường minh (explicit types/interfaces), không dùng `any`.
   - Giữ nguyên các comment và docstring có sẵn khi chỉnh sửa code.

---

## 5. Quy Trình Kiểm Thử Bắt Buộc (Verification Checklist)

Mỗi khi sinh mã hoặc chỉnh sửa file, Agent **BẮT BUỘC** chạy các bước kiểm tra sau trước khi bàn giao cho người dùng:
1. `npm run typecheck`: Đảm bảo TypeScript biên dịch không có lỗi.
2. `npm run lint`: Đảm bảo mã nguồn tuân thủ ESLint không có error/warning.
3. Nếu sửa logic build/config, chạy `npm run build` để kiểm tra đóng gói thành công.

