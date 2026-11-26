# Graduation Project Frontend

Nền frontend MVP cho sàn thương mại điện tử nhiều người bán. Repo này dùng Next.js App Router, TypeScript và CSS token từ brief Stitch. Đây là bộ khung cho nhóm phát triển song song; các form/mutation chưa gọi API nghiệp vụ.

## Chạy local

Dùng Node.js 24.11.x để đồng bộ với backend. Trên PowerShell:

```powershell
npm.cmd ci
Copy-Item .env.example .env.local
npm.cmd run dev
```
   
Mở http://localhost:5173. Mặc định `NEXT_PUBLIC_DATA_SOURCE=mock` nên FE chạy độc lập, chưa cần BE. Nếu chưa có `package-lock.json` trong lần clone đầu, dùng `npm.cmd install` rồi sau đó dùng `npm.cmd ci`.

```powershell
npm.cmd run lint
npm.cmd run typecheck
npm.cmd run format:check    
npm.cmd run build
```

Node.js 25 có thể báo cảnh báo engine vì nhóm thống nhất Node 24.11.x. Không commit `.env.local`.
    
## Luồng mẫu hiện có

- `/`: trang điều hướng nền.
- `/login`, `/register`, `/account`: User. Form đang disabled vì BE chưa có auth API.
- `/products`, `/products/[productId]`: Catalog.
- `/cart`, `/checkouts/[checkoutId]`, `/orders`, `/orders/[shopOrderId]`: Order. Checkout minh họa shop hết hàng bị loại, shop còn lại giữ nguyên và bốn phương thức thanh toán.
- `/seller`, `/seller/products`, `/seller/orders`: cửa vào Seller Center và các màn mẫu.

Không có thao tác đặt hàng hoặc thanh toán thật trong bản nền. Dữ liệu mẫu là fixture theo contract đề xuất của backend, không chứng minh nghiệp vụ BE đã hoàn thành.

## Nối Gateway

FE chỉ dùng API công khai `/v1/...`. `src/lib/api/client.ts` gom cách gửi request, Bearer token tùy chọn, `Idempotency-Key` tùy chọn và định dạng lỗi `{ code, message, correlationId, details? }`. Browser gọi cùng origin; Next.js rewrite `/v1/:path*` tới `GATEWAY_URL` (mặc định `http://localhost:3000`). Server component gọi trực tiếp Gateway qua biến server `GATEWAY_URL`.

Đổi `NEXT_PUBLIC_DATA_SOURCE=api` khi API nghiệp vụ tương ứng đã chạy, rồi **khởi động/build lại** FE. Giá trị public được đưa vào bundle khi build. User/Order chưa có auth session nên màn riêng tư sẽ nhận 401 trong chế độ API; chủ User cần tích hợp session và chuyển token cho adapter. Không dùng `/internal/v1/...` từ FE, không lưu số thẻ/CVV.

Contract BE tại repo `graduation-project-backend/docs/contracts` hiện là **đề xuất để nhóm review**. Chủ FE/service cùng xác nhận DTO, lỗi và trạng thái trước khi thay mock. Xem [bàn giao FE](docs/FE_TEAM_HANDOFF.md) để biết ranh giới file và mốc phát triển.
