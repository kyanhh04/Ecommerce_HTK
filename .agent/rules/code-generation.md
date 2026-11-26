# Quy Chuẩn Bắt Buộc Khi Generate Code (Code Generation Rules)

Khi tạo mới, sửa đổi hoặc refactor bất kỳ mã nguồn nào trong dự án này, Agent **PHẢI LUÔN LUÔN** tuân theo các nguyên tắc sau:

1. **Tuân thủ Đặc tả Frontend (`ecommerce-fe-spec.md`)**:
   - Luôn đọc và tuân thủ [ecommerce-fe-spec.md](../../ecommerce-fe-spec.md) cho mọi màn hình FE.
   - Phong cách tối giản (tối đa 2% màu nhấn, chữ thay icon, không gradient, không đổ bóng, thẻ sản phẩm gọn gàng).
   - Tối đa 7 icon Lucide (tìm kiếm, giỏ hàng, tài khoản, đóng X, chevron, tick, trái tim). Đánh giá hiển thị số `4,8/5`, không dùng emoji trong UI.
   - Đủ 4 trạng thái danh sách: loading (skeleton), có dữ liệu, rỗng, lỗi.
2. **Tuân thủ Skills**: Tham khảo và tuân thủ các hướng dẫn tại `.agent/skills/` (đặc biệt là skill `code-generation`).
2. **TypeScript Chuẩn Mực**: Luôn có type/interface rõ ràng, không dùng `any`, giữ `tsc --noEmit` đạt 0 lỗi.
3. **Tuân thủ React 19 & Next.js App Router**:
   - Tránh gọi `setState` đồng bộ trực tiếp trong body của `useEffect`.
   - Sử dụng CSS variable tokens (`var(--brand)`, `var(--surface)`, `var(--text)`, v.v.).
4. **Form & UX Thân Thiện**:
   - Input OTP luôn hỗ trợ paste cả 6 số và tự động xác thực khi điền đủ.
   - Nhập ngày sinh dùng 3 dropdowns (Ngày - Tháng - Năm) trực quan.
   - Thông báo lỗi và hướng dẫn hiển thị bằng Tiếng Việt rõ nghĩa.
5. **Kiểm Tra Trước Khi Hoàn Tất**:
   - Luôn chạy `npm run typecheck` và `npm run lint` sau khi sửa code để đảm bảo không phát sinh lỗi.

