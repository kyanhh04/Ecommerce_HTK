# Coding guideline
Bộ quy chuẩn này gồm 2 phần chính:

Git conventions — cách tổ chức branch, commit, và PR
Code review checklist — tiêu chí bắt buộc trước khi merge

Toàn bộ được thiết kế theo nguyên tắc: tự động hóa những gì có thể, con người tập trung vào logic và nghiệp vụ.

I. GIT conventions
### Lợi ích
- Kiểm soát chất lượng, giảm lỗi
- Tăng tốc release
- Dễ audit, rollback
- Giảm technical debt

### Quy trình chuẩn từ feature đến production:
	Tạo branch từ main
	Code xong → tạo PR vào main, điền đầy đủ template
	Ít nhất 1 người review và approve
	Merge vào main → tự động lên staging
	QA test trên staging — có bug thì tạo bugfix/* từ main, fix xong merge lại
	Staging ổn → merge lên production, xóa branch đã release
	
### Các loại branch:
	main
	develop
	feature/* — tính năng mới
	staging
	release/*
	bugfix/* — sửa lỗi trên main/staging
	hotfix/* — sửa lỗi gấp trên production
	refactor/* — cải thiện code, không đổi logic

### Git workflow checklist	
- [ ]  Khóa branch chính main/master, develop, staging, release/*. Không cho commit trực tiếp
- [ ]  Tạo branch theo rule `type/{module-name}-{ticket-id}-short-description` 
- [ ]  Chia nhỏ commit. Không thay đổi quá nhiều thứ vào 1 commit.
- [ ]  Trước commit: Build + test pass, no debug logs,  lint
- [ ]  Commit message theo commit convention `type(scope): description` — viết tiếng Anh, in thường
- [ ]  Tự động check lỗi và format code với (lint-staged và precommit hook) hoặc CI
- [ ]  Tạo PR: mô tả mục đích nghiệp vụ, issue liên quan, thay đổi gì, rủi ro, cách test, checklist
Yêu cầu merge vào nhánh main.
- [ ]  Review: business logic, check security + performance, approve merge
- [ ]  Merge: Rebase Squash merge vào main, merge commit vào main.

### Commit convention
`type(scope): description` —  
- [ ] Viết prefix type phù hợp với các thay đổi:
	Bug fix?	fix
	New or changed feature in API/UI?	feat
	Performance improvement?	perf
	Code restructuring without behavior change?	refactor
	Formatting only?	style
	Tests added/corrected?	test
	Documentation only?	docs
	Build tools, dependencies, versions?	build
	DevOps, infrastructure, or backups?	ops
	Anything else	chore
- [ ]  Viết bằng tiếng Anh, chữ in thường, không viết hoa

### Examples
feat(video): add short video playback with autoplay on scroll
feat(course): add lesson progress tracking per user
feat!: remove comment list endpoint
fix(video): prevent video from replaying when switching tabs
test(video): add integration test for video progress tracking
build: update dependencies to latest stable versions
perf(video): lazy load video thumbnail on scrolling course list 
style: apply prettier format across all files
chore: update .gitignore to exclude local env files

### PR convention
PR template

## Description
<!-- Provide a brief summary of what this PR does and why it's needed. -->

## Related Issues
<!-- Link to relevant issues using keywords (e.g., Closes #123). -->

## What's Change
- [ ] List changes summary

## How Has This Been Tested?
<!-- Describe the tests you ran to verify your changes. -->

## Checklist
- [ ] My code follows the coding guidelines of this project.
- [ ] I have performed a self-review of my own code.
- [ ] I have updated the documentation accordingly.
- [ ] Unit test passed
- [ ] No hardcoded secret

II. Code review
1. Mục đích & Phạm vi áp dụng

## Tài liệu này định nghĩa các quy ước lập trình bắt buộc cho toàn bộ team. Mục tiêu:

•	Đảm bảo code nhất quán, dễ đọc — bất kỳ ai trong team cũng hiểu được code của người khác
•	Giảm thời gian code review — reviewer tập trung vào logic, không mất thời gian với style
•	Giảm bug tiềm ẩn — nhiều lỗi phổ biến được ngăn ngừa ở cấp độ convention
•	Tăng tốc onboarding — dev mới hòa nhập nhanh hơn khi codebase nhất quán

  Tài liệu này là điều kiện bắt buộc để merge PR. Code không tuân thủ sẽ bị yêu cầu sửa trước khi được review logic.

## Nguyên tắc chung áp dụng cho mọi ngôn ngữ

1.	Viết code cho người đọc — không phải cho máy chạy. Code đọc nhiều hơn viết.
2.	Tên biến/hàm/class phải nói lên mục đích. Không dùng a, b, x, temp, data trừ context toán học.
3.	Mỗi hàm chỉ làm một việc. Nếu phải dùng 'và' để mô tả, hãy tách thành hai hàm.
4.	Không comment những gì code đã nói rõ. Comment giải thích lý do (why), không phải cái gì (what).
5.	Xử lý lỗi rõ ràng — không bao giờ silent catch hoặc bỏ qua exception không có lý do.
6.	Không commit code debug (console.log, Debug.Log tạm thời, TODO không có ticket).
7.	Mọi PR phải có reviewer ít nhất 1 người.

---------------------------------------------------------------------
2. Checklist
2.1 Kiến trúc
## Backend
- [ ] Có tuân thủ Nguyên tắc đơn nhiệm không?
- [ ] Có module bị phụ thuộc vào nhau không (tigh coupling)?
- [ ] Có tách service boundary hoặc tách module rõ ràng không?

## Frontend
UI component architecturer	
**Quy tắc:** Tổ chức UI components theo nguyên tắc Atomic Design (Atoms, Molecules, Organisms, Templates, Pages)
Ý tưởng cốt lõi: xây giao diện giống cách cấu tạo vật chất — từ phần tử nhỏ nhất → kết hợp thành cấu trúc lớn hơn.
Lợi ích giúp UI nhất quán, tăng tính tái sử dụng và dễ bảo trì.
- [ ] Component có tuân thủ Atomic Design không?
- [ ] Component có tuân thủ Single Responsibility Principle không?
- [ ] Performance đã được xem xét chưa (memo, useCallback, etc.)?
- [ ] Component có dễ test không?
-----------------------------------------
2.2 Coding convention
Clean code checklist	
Trước khi commit code, kiểm tra:

- [ ] Tên biến/hàm/class có ý nghĩa rõ ràng?
- [ ] Mỗi hàm chỉ làm một việc?
- [ ] Code có tự giải thích không cần comment?
- [ ] Đã xóa code không dùng?
- [ ] Đã format code với Prettier?
- [ ] Không có magic numbers/strings?
- [ ] Error handling đầy đủ?
- [ ] Tuân thủ SOLID principles?
- [ ] Code có thể test được?
- [ ] Không duplicate code?
-----------------------------------------
2.3 Bảo mật
### Authentication & Authorization
- [ ] Passwords được hash với bcrypt (salt rounds >= 12)
- [ ] JWT tokens có expiry time
- [ ] Session cookies có httpOnly, secure, sameSite flags
- [ ] Implement rate limiting cho login endpoints
- [ ] Multi-factor authentication cho admin accounts
- [ ] Proper access control checks trước mọi operation

### Input Validation
- [ ] Validate tất cả user input với schema
- [ ] Sanitize HTML input để prevent XSS
- [ ] Use parameterized queries để prevent SQL injection
- [ ] Validate file uploads (type, size, content)
- [ ] Whitelist validation thay vì blacklist

### Data Protection
- [ ] Sensitive data được encrypt at rest
- [ ] HTTPS cho tất cả communications
- [ ] Secrets trong environment variables, không hardcode
- [ ] Không log sensitive data (passwords, tokens, credit cards)

### API Security
- [ ] CORS đúng domain
- [ ] Rate limiting cho API
- [ ] API authentication
- [ ] Input validation cho tất cả request
- [ ] CSRF protection

### Dependencies
- [ ] Cập nhật dependency thường xuyên định kỳ
- [ ] Quét lỗ hổng bảo mật vulnerability tự động
- [ ] Use npm audit / Dependabot
- [ ] Review security advisories

### Monitoring & Logging
- [ ] Log security events
- [ ] Giám sát các hoạt động bất thường
- [ ] Cảnh báo sự cố bảo mật
- [ ] Kiểm thử bảo mật thường xuyên
- [ ] Có kịch bản xử lý sự cố
---------------------------------------------------------------------
2.4 Hiệu năng
### Backend
- [ ] Database queries optimized with indexes
- [ ] N+1 query problems resolved
- [ ] Caching implemented for frequently accessed data
- [ ] API responses paginated
- [ ] Response compression enabled
- [ ] Background jobs for heavy tasks
- [ ] Connection pooling configured
- [ ] Rate limiting

### Frontend
- [ ] Code splitting implemented
- [ ] Lazy loading for routes and heavy components
- [ ] Images optimized (WebP/AVIF, lazy loading, responsive)
- [ ] Memoization for expensive computations
- [ ] Virtual scrolling for large lists
- [ ] Debouncing/throttling for frequent events
- [ ] Bundle size optimized (<300KB gzipped)
- [ ] CSS/JS minified

### Monitoring
- [ ] Theo dõi Performance metrics
- [ ] Slow queries logged
- [ ] Giám sát Error rates
- [ ] Theo dõi Resource usage (CPU, memory, disk)
- [ ] Xác định Performance budgets
- [ ] Cảnh báo vấn đề hiệu năng tự động

### Database design
- [ ] Tên bảng, cột, và index có tuân thủ quy ước không?
- [ ] Kiểu dữ liệu cho mỗi cột đã phù hợp và cụ thể nhất chưa?
- [ ] Mỗi bảng có khóa chính không?
- [ ] Các ràng buộc khóa ngoại đã được định nghĩa chưa?
- [ ] Đã đánh chỉ mục cho các cột được truy vấn thường xuyên chưa?
- [ ] Có sử dụng các ràng buộc (`NOT NULL`, `UNIQUE`, `CHECK`) để đảm bảo tính toàn vẹn dữ liệu không?
- [ ] Đã xem xét việc sử dụng soft deletes cho dữ liệu quan trọng chưa?
- [ ] Các bảng quan trọng có các cột kiểm toán (`created_at`, `updated_at`) không?
- [ ] Có tránh sử dụng các từ khóa dành riêng của SQL làm tên bảng hoặc cột không?

### Query optimizing	
- [ ] Đã sử dụng `EXPLAIN ANALYZE` để kiểm tra kế hoạch thực thi của các truy vấn quan trọng chưa?
- [ ] Mệnh đề `WHERE` có ""sargable"" không?
- [ ] Có đang sử dụng `SELECT *` không?
- [ ] Các cột trong mệnh đề `JOIN` đã được đánh chỉ mục chưa?
- [ ] Có đang lọc dữ liệu trước khi thực hiện `GROUP BY` không?
- [ ] Có đang sử dụng cursor-based pagination cho các tập dữ liệu lớn không?
- [ ] Có đang sử dụng `EXISTS` thay vì `IN` cho các subquery lớn không?
- [ ] Có tránh sử dụng hàm trên các cột được đánh chỉ mục trong mệnh đề `WHERE` không?
- [ ] Có đang sử dụng covering indexes cho các truy vấn thường xuyên không?
- [ ] Có đang sử dụng `UNION ALL` thay vì `UNION` nếu không cần loại bỏ các hàng trùng lặp không?
---------------------------------------------------------------------
2.5 Bảo trì
- [ ] Test coverage ở mức nào? 
- [ ] Có magic number/string không? 
- [ ] Error handling có consistent không? 
- [ ] Dependency version có outdated không?
- [ ] Có tài liệu readme không? 
- [ ] Có API document không?
- [ ] Có áp dụng Clean architecturer không? Tổ chức code theo Clean Architecture — tách rõ business logic ra khỏi framework, infrastructure, và UI không?
- [ ] Có vi phạm DRY không? áp dụng design pattern như DRY (Don't Repeat Yourself): không để trùng lặp code ở nhiều nơi. Khi cần thay đổi, thì chỉ sửa một chỗ.

### Testing	
- [ ] Tests pass locally (`pnpm test`)
- [ ] Coverage không giảm so với trước
- [ ] Test names mô tả rõ behavior, không phải implementation
- [ ] Mock được reset trong `beforeEach` / `afterEach`
- [ ] Test database được seed và clean đúng cách
- [ ] Không hardcode user ID trong tests (dùng factories)

### Error handling	
- [ ] API có trả về một định dạng lỗi JSON nhất quán không?
- [ ] Mã trạng thái HTTP có được sử dụng đúng ngữ nghĩa không?
- [ ] Thông báo lỗi có thân thiện với người dùng và không làm lộ thông tin nhạy cảm không?
- [ ] Có sử dụng các lớp Error tùy chỉnh để phân loại lỗi không?
- [ ] Có một middleware xử lý lỗi tập trung không?
- [ ] Tất cả các lỗi có được ghi log với đầy đủ context không?
- [ ] Lỗi validation có trả về chi tiết cho từng trường không?
- [ ] Server có crash khi gặp một lỗi không mong muốn không (graceful failure)?

### API design	
- [ ] URL có dựa trên resource và dùng danh từ số nhiều không?
- [ ] Có sử dụng đúng các phương thức HTTP (GET, POST, PUT, PATCH, DELETE) không?
- [ ] Có trả về các mã trạng thái HTTP phù hợp không?
- [ ] Định dạng dữ liệu là JSON và dùng `camelCase` không?
- [ ] Có hỗ trợ filtering, sorting, và pagination không?
- [ ] Có chiến lược versioning rõ ràng không?
- [ ] Có sử dụng HTTPS không?
- [ ] Có cơ chế authentication và authorization không?
- [ ] Có implement rate limiting không?

---------------------------------------------------------------------