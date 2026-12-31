# Kế hoạch Phát triển Dự án FO (Living Roadmap & Tracker)

Tệp theo dõi kế hoạch phát triển sống cho **Hệ thống Quản lý, Giám sát & Truy xuất Nguồn gốc Thực phẩm Trường học (FO)**.

## Quy ước cập nhật bắt buộc (dành cho Developer & AI Agent)
- **Khi phát triển hoặc sửa đổi tính năng:** Bắt buộc ghi nhận hạng mục vào đúng phân mục bên dưới trước hoặc ngay sau khi hoàn tất.
- **Ký hiệu trạng thái:**
  - `- [ ]` Chưa thực hiện / đang lên kế hoạch
  - `- [x]` Đã hoàn thành (ghi kèm ngày hoàn tất dạng `(YYYY-MM-DD)` nếu phù hợp)
  - `- [x] ~~Nội dung tính năng~~ *(Đã gỡ bỏ – YYYY-MM-DD: lý do)*` hoặc `- [ ] ~~Nội dung~~ *(Đã hủy – YYYY-MM-DD: lý do)*` — **không xóa hẳn dòng cũ**, luôn dùng gạch ngang (`~~...~~`) để giữ lịch sử thay đổi rõ ràng.

---

## Phần 1. Nền tảng đã hoàn thành & các hạng mục đã gỡ bỏ (v0.1 – v0.2)

### Đã hoàn thành
- [x] Khởi tạo kiến trúc Modular Monorepo (`apps/web` + `services/backend-api` + `database`) và script chạy song song `npm run dev`
- [x] ~~Thiết kế và khởi tạo cơ sở dữ liệu SQLite chuẩn hóa 16 bảng~~ *(Đã thay thế – 2026-12-25: nâng cấp lên 22 bảng, xem mục 2.2 và 3.2)*
- [x] Xây dựng 8 nhóm vai trò RBAC (`SYSTEM_ADMIN`, `REGULATOR`, `INSPECTOR`, `SCHOOL_ADMIN`, `KITCHEN_STAFF`, `SUPPLIER`, `DELIVERY_STAFF`, `PARENT`) với 3 chế độ giao diện (`operational`, `field_mobile`, `parent`)
- [x] Xây dựng các màn hình lõi: Dashboard tổng quan, Tra cứu lô hàng & timeline 5 chặng, Đơn hàng, Kho hàng, Nhà cung cấp & Trường học, Báo cáo tóm tắt, Cổng Phụ huynh và 6 không gian làm việc theo vai trò
- [x] Chuyển xác thực sang cookie ký HMAC-SHA256 `fo_session` (`HttpOnly; SameSite=Lax`), thêm `POST /api/auth/logout` và middleware `requireAuth` (2026-12-24)
- [x] Thiết kế lại màn hình đăng nhập và toàn hệ thống theo phong cách Light iOS Frosted Glass, nền xanh ngọc động `EmeraldAmbientBackdrop`, chữ đen rõ nét, font `Plus Jakarta Sans`, hiệu ứng bấm `.fo-press-fx` và thanh tab đáy cho mobile/tablet (2026-12-24)
- [x] Hợp nhất tài liệu kỹ thuật vào `docs/ARCHITECTURE.md` và xuất tài liệu Word chuẩn (v0.3.0) có mục lục, 4 sơ đồ luồng 22 bảng, kết quả kiểm thử tự động và 8 ảnh màn hình demo vận hành thực tế tại `docs/Tai_Lieu_Thiet_Ke_He_Thong_FO.docx` (2026-12-25)

### Đã gỡ bỏ / thay thế (giữ lịch sử theo quy ước gạch ngang)
- [x] ~~Hiển thị danh sách 8 tài khoản mẫu kèm `demoPasswordHint` và nút đăng nhập nhanh trên trang Login~~ *(Đã gỡ bỏ – 2026-12-24: vi phạm bảo mật xác thực frontend)*
- [x] ~~Endpoint công khai `GET /api/auth/demo-accounts`~~ *(Đã gỡ bỏ – 2026-12-24: chống lộ danh sách tài khoản & gợi ý mật khẩu)*
- [x] ~~Modal "Đổi đối tượng (8)" tự động đăng nhập không cần mật khẩu trong `AppShell`~~ *(Đã gỡ bỏ – 2026-12-24: thay bằng đăng xuất & đăng nhập chuẩn)*
- [x] ~~Xác thực bằng `localStorage` (`fo_active_user_id`) và header `x-user-id`~~ *(Đã gỡ bỏ – 2026-12-24: thay bằng cookie `fo_session` `HttpOnly`)*
- [x] ~~Hardcode mật khẩu mặc định `Fo@2026` trong form tạo tài khoản của `SystemAdminWorkspace`~~ *(Đã gỡ bỏ – 2026-12-24)*
- [x] ~~6 file `README.md` rời rạc và 4 thư mục giữ chỗ trống (`apps/mobile`, `services/ai-engine`, `packages/shared-types`, `infra`)~~ *(Đã gỡ bỏ – 2026-12-24: gom tài liệu về `docs/` cho gọn mã nguồn)*
- [x] ~~Lưới QR mô phỏng trong `BatchDetailDrawer`~~ *(Đã thay thế – 2026-12-25: bộ mã hóa QR ISO/IEC 18004 thật tại `apps/web/src/lib/qrcode.tsx`)*
- [x] ~~Băm mật khẩu SHA-256 không salt~~ *(Đã thay thế – 2026-12-25: salted `scrypt`, tự nâng cấp hash cũ khi đăng nhập)*
- [x] ~~Ngưỡng cảnh báo nhiệt độ gắn cứng `> 8.0°C`~~ *(Đã thay thế – 2026-12-25: ngưỡng theo `food_categories`)*

---

## Phần 2. Bước 1 — Khóa chặt phân quyền, bảo mật & sửa lỗi luồng lõi (Ưu tiên P0)

### 2.1. Phân quyền RBAC & Chống IDOR phía Backend
- [x] Bổ sung kiểm tra `hasPermission(...)` trên toàn bộ route API ghi trong `services/backend-api/src/server.ts` (2026-12-25):
  - [x] `POST /api/batches` (`batch:create`)
  - [x] `PATCH /api/batches/:id/ai-decision` (`batch:verify_ai`)
  - [x] `POST /api/batches/:id/delivery-log` (`delivery:update`)
  - [x] `POST /api/batches/:id/kitchen-receive` (`batch:receive`)
  - [x] `POST /api/orders` (`order:create`) và `PATCH /api/orders/:id/status` (`order:approve` / `order:dispatch`)
  - [x] `PATCH /api/warehouses/:id/check` (`warehouse:check`)
  - [x] `POST /api/menus/dishes` (`menu:edit` / `menu:publish`) và `POST /api/notifications` (`notification:create`)
  - [x] `POST /api/parent-portal/feedback` (`feedback:submit`, bỏ qua `parentName` gửi lên, lấy từ tài khoản đăng nhập)
- [x] Ép cô lập phạm vi dữ liệu (Tenant Isolation) theo `actor.schoolId` và `actor.supplierId` cho các API đọc & ghi (2026-12-25)

### 2.2. Bảo mật mật khẩu, phiên & kiểm tra đầu vào
- [x] Băm mật khẩu `crypto.scrypt` có salt riêng từng tài khoản, tự nâng cấp hash SHA-256 cũ khi đăng nhập (2026-12-25)
- [x] **Đổi mật khẩu** (`POST /api/auth/change-password`) và **Đặt lại mật khẩu** cho `SYSTEM_ADMIN` (`POST /api/users/:id/reset-password`); `session_version` trong cookie giúp thu hồi phiên cũ ngay lập tức (2026-12-25)
- [x] Rate-limiting chống brute-force trên `POST /api/auth/login` (trả `429`), giới hạn payload JSON 8 MB và HTTP security headers (2026-12-25)
- [x] Xóa cột `demo_password_hint` khỏi `schema.sql` và `schema.mysql.sql`, có migration tự gỡ trên DB cũ (2026-12-25)
- [x] Chuẩn hóa validate đầu vào (email, username, ngày, số dương, độ dài chuỗi) tại `src/auth/validation.ts` (2026-12-25)

### 2.3. Sửa lỗi logic & State Machine nghiệp vụ cốt lõi
- [x] Dùng `crypto.randomUUID()` cho ID và bảng `sequence_counters` sinh mã `batch_code` / `order_code` tăng đơn điệu, không trùng khi xóa bản ghi (2026-12-25)
- [x] State Machine đơn hàng (`PENDING → APPROVED/REJECTED`, `APPROVED → DELIVERING → COMPLETED`), chặn chuyển trạng thái sai với `400` (2026-12-25)
- [x] Chặn bếp tiếp nhận lô `ANOMALY` / `REJECTED` ở cả backend lẫn giao diện (2026-12-25)
- [x] Ngưỡng nhiệt độ và hạn sử dụng tối thiểu lấy từ `food_categories` (2026-12-25)
- [x] Tự sinh cảnh báo AI khi nhiệt độ giao nhận/kho vượt ngưỡng danh mục hoặc HSD dưới chuẩn (2026-12-25)
- [x] Chọn tài xế giao hàng thực tế khi tạo lô (`GET /api/users/drivers`) (2026-12-25)

---

## Phần 3. Bước 2 — Hoàn thiện đầy đủ nghiệp vụ chức năng & trải nghiệm Web (Ưu tiên P1 – P2)

### 3.1. Hoàn thiện CRUD cho 9 đối tượng nghiệp vụ
- [x] **Nhà cung cấp:** tạo mới, sửa hồ sơ, quản lý chứng nhận kèm ngày hết hạn (cảnh báo đỏ khi hết hạn) (2026-12-25)
- [x] **Trường học:** sửa thông tin và chuyển trạng thái `ACTIVE` / `INACTIVE` (2026-12-25)
- [x] **Danh mục thực phẩm chuẩn:** sửa và xóa an toàn (từ chối xóa khi đang được lô hàng sử dụng) (2026-12-25)
- [x] **Nhân sự:** sửa thông tin (đơn vị, trường, NCC, biển số xe, thông tin lớp của học sinh), đặt lại mật khẩu (2026-12-25)
- [x] **Kho hàng:** tạo/sửa kho, bảng `warehouse_check_logs` lưu lịch sử đo, tồn kho FEFO với `inventory_movements` (nhập, xuất nấu) và cảnh báo lô sắp hết hạn dưới 48 giờ (2026-12-25)

### 3.2. Liên kết khép kín Đơn hàng – Lô hàng – Giao nhận – Thực đơn
- [x] Bảng `order_items` và form tạo đơn nhiều dòng tự tính tổng tiền (2026-12-25)
- [x] Liên kết `order_id` khi xuất lô từ đơn đã duyệt; đơn tự chuyển `APPROVED → DELIVERING` khi xuất lô và `→ COMPLETED` khi bếp tiếp nhận (2026-12-25)
- [x] Sửa lô hàng trước khi bàn giao; upload ảnh/PDF chứng từ thật (`POST /api/uploads`, kiểm tra MIME và magic bytes, tối đa 5 MB) cho chứng từ, ảnh bàn giao xe lạnh, ảnh kiểm thực, ảnh món ăn (2026-12-25)
- [x] Mã QR chuẩn quét được và trang tra cứu công khai `/trace/:batchCode` (`GET /api/public/trace/:code`) (2026-12-25)

### 3.3. Nâng cấp Thực đơn & Cổng Phụ huynh
- [x] Tạo và xem thực đơn theo từng ngày (bộ chọn ngày ở Bếp và Cổng Phụ huynh, `availableDates`) (2026-12-25)
- [x] Gắn nhiều lô nguyên liệu cho một món ăn, sửa/xóa món ăn (2026-12-25)
- [x] Ban giám hiệu duyệt và công bố thực đơn (`DRAFT → PUBLISHED`) (2026-12-25)
- [x] Upload ảnh khay ăn thực tế, hiển thị giờ chia suất, nhiệt độ tủ lưu mẫu 24h và nhận xét AI bữa ăn (2026-12-25)
- [x] Tương tác 2 chiều: Ban giám hiệu / Bếp trả lời góp ý, phụ huynh đánh dấu đã đọc thông báo (`notification_reads`) (2026-12-25)

### 3.4. Báo cáo, Thống kê, Audit Log & Điều hướng Web
- [x] API báo cáo theo khoảng ngày, trường, nhà cung cấp (`GET /api/reports/summary`), xuất CSV UTF-8 có BOM mở được bằng Excel (`GET /api/reports/export`) và In / Lưu PDF từ trình duyệt (2026-12-25)
- [x] ~~Tự động tổng hợp biểu đồ xu hướng 7 ngày trên Dashboard từ dữ liệu lô hàng thực tế (hiện báo cáo theo kỳ đã tính trực tiếp; biểu đồ Dashboard vẫn đọc `daily_supply_metrics`)~~ *(Đã hoàn thành – 2026-12-26: tính động hoàn toàn từ `food_batches` theo 7 ngày gần nhất & lọc theo trường)*
- [x] Bảng `audit_logs` ghi vết thao tác quan trọng, xem tại màn Phân quyền sử dụng và Báo cáo tổng hợp (`GET /api/audit-logs`, quyền `audit:read`) (2026-12-25)
- [x] Chuẩn hóa ngôn ngữ hiển thị tự nhiên, chuyên nghiệp, hạn chế mở ngoặc và mã kỹ thuật trên thanh menu bên trái, trang Phân quyền sử dụng (`/admin/rbac`) và Lịch sử thao tác hệ thống (`/reports`) thông qua bộ ánh xạ tiếng Việt tại `apps/web/src/config/rbac.ts` (2026-12-25)
- [x] Chuẩn hóa bố cục hiển thị xuống dòng đồng đều thay cho cắt chữ ba chấm (`...`) trên thanh bên, header, bảng dữ liệu, modal/drawer, thẻ kho, thẻ KPI và danh sách chọn lô nguyên liệu; kiểm chứng Playwright `0` lỗi cắt chữ trên Desktop, Tablet và Mobile (2026-12-25)
- [x] URL Router thật dựa trên History API (Back/Forward, chia sẻ link `/batches`, `/trace/:code`, `/parent-portal`) (2026-12-25)
- [x] Tách bundle bằng `React.lazy` + `Suspense` và `manualChunks`, tự động quay về đăng nhập khi `401`, hệ thống Toast thống nhất (2026-12-25)

---

## Phần 4. Bước 3 — Tích hợp chức năng AI nghiệp vụ (Ưu tiên P3)

- [x] **OCR kiểm tra chứng từ:** trích chuỗi văn bản từ tệp tải lên và đối soát số chứng từ, ngày, hạn sử dụng với thông tin lô, cập nhật `ai_verifications` (`POST /api/batches/:id/ocr-check`) (2026-12-25)
  - [ ] Tích hợp mô hình OCR ảnh thật (Tesseract/Cloud Vision) cho ảnh chụp không có lớp văn bản
- [x] **Đánh giá bữa ăn:** phân tích dinh dưỡng thực đơn, độ phủ truy xuất QR và trạng thái ảnh khay ăn (`ai_meal_review_json`) (2026-12-25)
  - [ ] Nhận diện hình ảnh món ăn bằng mô hình thị giác máy tính thật
- [x] **Phát hiện bất thường chuỗi cung ứng:** chấm điểm rủi ro nhà cung cấp theo 4 chiều (chuỗi lạnh, hạn sử dụng, vi phạm, giá bất thường) (`GET /api/ai/anomalies`) (2026-12-25)

---

## Phần 5. Nâng cấp v0.4 — Nghiệp vụ Chuẩn Bộ Y tế, Thu hồi, Đa thiết bị & Tái cấu trúc Modular (2026-12-26)

### 5.1. Nghiệp vụ sát thực tế bếp ăn trường học (Nhóm 1)
- [x] **Sổ Kiểm thực 3 bước & Sổ Lưu mẫu 24h theo QĐ 1246/QĐ-BYT:** bổ sung 2 bảng `kitchen_inspections`, `food_samples`, REST API `/api/kitchen-compliance/*`, giao diện `KitchenCompliancePanels.tsx` tích hợp trong `KitchenWorkspace` & `SchoolAdminWorkspace`, hỗ trợ in biểu mẫu chuẩn Bộ Y tế (`@media print`) (2026-12-26)
- [x] **Luồng Thu hồi khẩn cấp & Truy vết tác động 1 chạm:** bổ sung bảng `batch_recalls`, cột `is_recalled`/`recall_reason` trên `food_batches`, API `/api/recalls/impact/:codeOrId`, `POST /api/recalls`, `PATCH /api/recalls/:id/resolve`, khóa tồn kho FEFO tự động, chặn xuất nấu/tiếp nhận, phát thông báo khẩn phụ huynh, hộp thoại `RecallModal.tsx` và banner cảnh báo thu hồi trên trang QR công khai `/trace/:code` (2026-12-26)
- [x] **Giao hàng từng phần & Đối soát thực nhận vs. Đơn đặt hàng:** bổ sung `accepted_quantity`, `rejected_quantity`, `rejection_reason` trên `food_batches` và `delivered_quantity`, `rejected_quantity`, `discrepancy_note` trên `order_items`; cập nhật form tiếp nhận bếp & màn hình `OrdersView` hiển thị thanh tiến độ giao hàng và giá trị thực nhận (2026-12-26)
- [x] **Tách thực thể Học sinh & Cảnh báo dị ứng thực phẩm:** bổ sung bảng `students`, API `/api/students/*` và `PATCH /api/students/:id/allergens` cho phụ huynh tự cập nhật dị ứng con em mình (có chống IDOR), tự động đối chiếu từ khóa dị ứng với thực đơn ngày trên `ParentPortalPage`, `KitchenWorkspace` và `SchoolAdminWorkspace` (`StudentAllergyPanel.tsx`) (2026-12-26)

### 5.2. Tối ưu dữ liệu, Quét QR & Phân trang Server (Nhóm 2)
- [x] **Biểu đồ Dashboard 7 ngày tính động trực tiếp từ `food_batches`** (bỏ phụ thuộc bảng tĩnh `daily_supply_metrics`) (2026-12-26)
- [x] **Sinh mã lô/đơn/thu hồi theo năm hiện hành động (`LO-YYYY-xxxx`, `DH-YYYY-xxxx`, `TH-YYYY-xxxx`)** thay cho tiền tố cố định `2026` (2026-12-26)
- [x] **Quét mã QR bằng Camera trình duyệt (`QrScannerModal.tsx`):** dùng `BarcodeDetector` gốc + fallback nhập/dán mã lô, tích hợp trực tiếp tại `DeliveryWorkspace`, `KitchenWorkspace` và `BatchesPage` (2026-12-26)
- [x] **Phân trang phía Server (`PaginationBar.tsx`):** bổ sung phân trang server-side cho `/api/orders?paginated=true`, `/api/inventory/movements`, `/api/audit-logs?paginated=true` và `/api/students` (2026-12-26)

### 5.3. Tái cấu trúc Modular & Bảo vệ Tệp tải lên (Nhóm 3)
- [x] **Tách nhỏ Backend:** chia `server.ts` (~2.010 dòng) thành `middleware/authMiddleware.ts` và 5 router theo nghiệp vụ (`publicAndAuthRoutes.ts`, `adminRoutes.ts`, `supplyChainRoutes.ts`, `kitchenWarehouseRoutes.ts`, `menuPortalReportRoutes.ts`), cùng 3 repository chuyên biệt (`kitchenComplianceRepository.ts`, `recallRepository.ts`, `studentRepository.ts`) (2026-12-26)
- [x] **Tách nhỏ Frontend:** chia `OperationsModules.tsx` (~2.058 dòng) thành 4 module độc lập (`OrdersView.tsx`, `SuppliersView.tsx`, `WarehousesView.tsx`, `ReportsSummaryView.tsx`) và lazy-load trực tiếp từng module trong `App.tsx` (2026-12-26)
- [x] **Phân tách quyền tệp tải lên (`uploaded_files`):** tách `/uploads/public/*` (ảnh món ăn công khai) với `/uploads/private/*` (chứng từ/hóa đơn nội bộ bắt buộc đăng nhập, chặn `PARENT` `403`, cô lập theo trường/NCC, không lộ trên `/api/public/trace/:code`) (2026-12-26)

---

## Phần 6. Kiểm thử tự động

- [x] Bộ kiểm thử tích hợp `services/backend-api/tests/api.integration.test.ts` (`node:test`, DB tạm riêng, không ảnh hưởng `fo.sqlite`), chạy bằng `npm test` — **15/15 nhóm đạt** (2026-12-31):
  - [x] Nhóm 1–6: Truy xuất QR công khai, quét sạch thông tin nhạy cảm FE, xác thực scrypt + thu hồi phiên + rate-limit `429`, RBAC/IDOR, luồng khép kín đơn–lô–giao–bếp–FEFO, ngưỡng nhiệt độ/OCR, thực đơn đa lô & báo cáo CSV
  - [x] Nhóm 7: Sổ Kiểm thực 3 bước & Sổ Lưu mẫu 24h (QĐ 1246/QĐ-BYT) + RBAC
  - [x] Nhóm 8: Truy vết tác động 1 chạm, Lệnh thu hồi khẩn cấp, khóa tồn kho FEFO & banner thu hồi trên QR công khai
  - [x] Nhóm 9: Giao hàng từng phần, đối soát chênh lệch đơn hàng, phân trang server-side & biểu đồ Dashboard 7 ngày động
  - [x] Nhóm 10: Hồ sơ học sinh, cảnh báo dị ứng tự động, chống IDOR cập nhật dị ứng & phân tách quyền tệp `/uploads/private/*` vs `/uploads/public/*`
  - [x] Nhóm 11: Trung tâm thông báo (chuông) & đánh dấu đã đọc, Tìm kiếm nhanh toàn hệ thống (`Ctrl+K`), Cập nhật hồ sơ & lịch sử đăng nhập, Quên mật khẩu chống dò tài khoản & hàng đợi xử lý Admin
  - [x] Nhóm 12: Thư viện món chuẩn, Thực đơn tuần T2–T6 (nhân bản/công bố/dự trù mua hàng), Chốt suất ăn hằng ngày, Bảng giá hợp đồng & Đối soát công nợ tháng
  - [x] Nhóm 13: Hồ sơ pháp lý & khám sức khỏe nhân viên (tính trạng thái hạn `VALID`/`EXPIRING_SOON`/`EXPIRED`), Biên bản thanh tra định kỳ/đột xuất (`TT-YYYY-xxxx`) & theo dõi khắc phục
  - [x] Nhóm 14: Nhập hàng loạt học sinh qua CSV, Xuất báo cáo Excel đa sheet `.xlsx` (kiểm tra MIME & PKZIP magic bytes), Lọc nâng cao & sắp xếp lô hàng phía server
  - [x] Nhóm 15: Cảm biến nhiệt độ IoT (xác thực API key băm SHA-256, thu hồi `401`), Cấu hình kênh Email/Zalo OA/Webhook kèm log gửi mô phỏng, Adapter trích xuất chứng từ AI (Gemini API + fallback cục bộ)
- [x] Kiểm chứng giao diện đa thiết bị bằng Playwright Chromium không đầu trên Desktop (`1440×900`), Tablet (`768×1024`) và Mobile (`390×844`) — toàn bộ màn hình v0.4 & v0.5 đạt `0` lỗi tràn ngang, `0` lỗi console và `0` lỗi runtime, `/favicon.svg` trả HTTP `200` (2026-12-31)
- [ ] Bổ sung bộ kiểm thử giao diện tự động tích hợp vào script `npm test` (Vitest + Testing Library / Playwright CI)

---

## Phần 7. Nâng cấp v0.5.0 — Hoàn thiện 11 nhóm tính năng lõi, quản trị & hỗ trợ (2026-12-31)

*(Không bao gồm cấu hình Docker/Nginx/CI theo đúng phạm vi yêu cầu.)*

### 7.1. Nhóm 1 — Tính năng lõi vận hành
- [x] **Trung tâm thông báo chủ động (Chuông trên Header):** bảng `user_alert_reads`, API `/api/alerts/center`, `/api/alerts/read`, `/api/alerts/read-all`, thành phần `NotificationBell.tsx` tự tổng hợp cảnh báo hết hạn, bất thường nhiệt độ, thu hồi, hồ sơ sắp hết hạn và yêu cầu đặt lại mật khẩu theo vai trò (2026-12-31)
- [x] **Thư viện món chuẩn, Thực đơn Tuần (T2–T6) & Dự trù mua hàng:** bảng `recipes`, API `/api/recipes`, `/api/menus/week*`, giao diện `MealFinancePage.tsx` (hỗ trợ nhân bản tuần, công bố cả tuần và tính định lượng nguyên liệu theo sĩ số) (2026-12-31)
- [x] **Chốt suất ăn hằng ngày, Bảng giá hợp đồng & Đối soát công nợ tháng:** bảng `meal_attendance`, `supplier_price_contracts`, API `/api/attendance`, `/api/price-contracts`, `/api/finance/reconciliation` (2026-12-31)
- [x] **In tem nhãn QR hàng loạt & Tiêu đề biểu mẫu chuẩn Bộ Y tế:** `BatchQrPrintModal.tsx` (chọn nhiều lô trên `BatchesPage`), `OfficialPrintHeader.tsx` & `OfficialPrintSignatures` gắn vào `ReportsSummaryView` và `KitchenCompliancePanels` (2026-12-31)

### 7.2. Nhóm 2 — Quản trị, Tuân thủ & Tinh chỉnh UX
- [x] **Hồ sơ pháp lý & Giấy khám sức khỏe nhân viên bếp:** bảng `compliance_documents`, API `/api/compliance-docs`, tự tính số ngày còn lại & trạng thái `VALID`/`EXPIRING_SOON`/`EXPIRED` trên `GovernancePage.tsx` (2026-12-31)
- [x] **Biên bản thanh tra định kỳ/đột xuất & Theo dõi khắc phục:** bảng `inspection_audits`, bộ đếm `audit_code` sinh mã `TT-YYYY-xxxx`, chấm điểm theo checklist và quy trình cập nhật khắc phục `OPEN → RESOLVED` (2026-12-31)
- [x] **Mobile Card View (`md:hidden`) cho các bảng dữ liệu lớn:** `BatchTable.tsx`, `OrdersView.tsx`, `KitchenCompliancePanels.tsx`, `StudentAllergyPanel.tsx` (2026-12-31)
- [x] **Hộp thoại xác nhận thống nhất (`ConfirmDialog.tsx`):** thay thế các thao tác xóa 1 chạm trong `KitchenCompliancePanels`, `KitchenWorkspace`, `StudentAllergyPanel`, `MealFinancePage`, `GovernancePage` (2026-12-31)
- [x] **Lọc/Sắp xếp lô hàng nâng cao & Tìm kiếm nhanh toàn cục (`Ctrl+K`):** thêm `fromDate`, `toDate`, `expiryFilter`, sắp xếp cột whitelist trên `GET /api/batches` & `BatchToolbar`/`BatchTable`; `QuickSearchModal.tsx` gọi `GET /api/search/quick` (2026-12-31)
- [x] **Biểu đồ tương tác SVG & Tooltip:** `TrendCharts.tsx` (`WeeklySupplyBarChart` có tooltip/focus trên `DashboardPage`, `TemperatureTrendSvgChart` trên `DashboardPage` và modal lịch sử đo nhiệt độ `WarehousesView`) (2026-12-31)
- [x] **SVG Favicon & Trang trạng thái 404/403 thân thiện:** `public/favicon.svg` (HTTP `200`), `RouteGuardStates.tsx` (`NotFoundView`, `ForbiddenView`) trong `App.tsx` (2026-12-31)

### 7.3. Nhóm 3 — Tính năng bổ sung & Hỗ trợ tích hợp
- [x] **Nhập hàng loạt học sinh qua CSV/Excel:** `StudentImportModal.tsx` (tải file mẫu UTF-8 BOM, xem trước lỗi dòng) và API `POST /api/import/students`, `POST /api/import/categories` (2026-12-31)
- [x] **Xuất báo cáo Excel đa sheet `.xlsx` thuần TypeScript:** `services/xlsxBuilder.ts` (không thêm thư viện npm ngoài, dùng `node:zlib` + CRC32) và endpoint `GET /api/reports/export-xlsx` với 4 sheet (2026-12-31)
- [x] **Hồ sơ cá nhân, Lịch sử đăng nhập & Yêu cầu Quên mật khẩu:** `ProfileModal.tsx`, modal Quên mật khẩu trên `LoginPage.tsx` (`POST /api/auth/forgot-password` chống dò tài khoản), bảng `password_reset_requests` và hàng đợi xử lý trong `AdminExtrasPanel.tsx` (2026-12-31)
- [x] **PWA Manifest, Service Worker & Hàng đợi ngoại tuyến:** `manifest.webmanifest`, `sw.js` (bỏ qua `/api/*` & `/uploads/private/*`), `lib/offlineQueue.ts` hỗ trợ ghi tạm mốc giao vận (`DeliveryWorkspace`) & đo nhiệt độ kho (`KitchenWorkspace`) khi mất mạng và hiển thị trạng thái đồng bộ trên `AppShell` (2026-12-31)
- [x] **Cảm biến nhiệt độ IoT (API key SHA-256) & Cấu hình đa kênh thông báo:** bảng `iot_sensors`, `notification_channels`, `notification_deliveries`, endpoint công khai `POST /api/iot/telemetry` (`x-sensor-key`), tự ghi log chuyển tiếp Email/Zalo OA/Webhook khi phát thông báo/thu hồi; quản trị tại `AdminExtrasPanel.tsx` (2026-12-31)
- [x] **Adapter bóc tách chứng từ AI ngoài (`externalAiAdapter.ts`):** tích hợp tùy chọn Gemini API (`GEMINI_API_KEY`, timeout 6s) kèm fallback regex cục bộ xác định, endpoint `POST /api/ai/extract-document` và nút "Tự điền từ ảnh/PDF (AI)" trong `BatchFormModal.tsx` (2026-12-31)

### 7.4. Hệ thống hiệu ứng 3D Glass & Motion (v0.5.1 — GPU-Accelerated)
- [x] **Lớp CSS 3D & chuyển động tại `apps/web/src/index.css`:** nghiêng 3D tương tác (`.fo-tilt-3d`, `.fo-tilt-glare`, `.fo-depth-1/2`), nâng thẻ 3D (`.fo-card-3d-lift`), vào trang/thẻ có độ sâu (`.animate-fo-3d-enter` với `--stagger-i`), lưới sàn phối cảnh 3D (`.fo-grid-floor-3d`), ánh holographic trên thẻ QR (`.fo-qr-holo`), sóng shimmer (`.fo-shimmer`), thanh tiến trình toast, chuông rung & radar pulse (`.animate-fo-ping-soft`), tôn trọng đầy đủ `prefers-reduced-motion: reduce` và `@media print` (2026-12-31)
- [x] **Bộ thành phần `apps/web/src/components/ui/Motion3D.tsx`:** `TiltCard3D` (chỉ nghiêng theo chuột, tắt trên cảm ứng), `AnimatedNumber` (đếm số mượt ease-out-cubic với `tabular-nums`), `HeroSupply3DScene` (khối kính 4 tầng 3D minh họa chuỗi cung ứng từ trang trại đến QR) và `Ambient3DConstellation` (mạng hạt 3D `<canvas>` nhẹ, tự tạm dừng khi ẩn tab) (2026-12-31)
- [x] **Nâng cấp đồng bộ toàn giao diện:** `EmeraldAmbientBackdrop` (lưới sàn 3D + mạng hạt 3D), `AsyncStates` (shimmer skeleton), `ToastProvider` (toast vào 3D + thanh đếm ngược 4.2s), `TrendCharts` (cột mọc staggered + tooltip kính nổi, vùng gradient dưới đường nhiệt độ + nét vẽ SVG động + chấm radar), `NotificationBell`, `AppShell`, `LoginPage` (`HeroSupply3DScene` + `TiltCard3D`), `DashboardPage` (5 thẻ luồng 3D + `AnimatedNumber`), `PublicTracePage` (thẻ QR holographic 3D + timeline staggered), `ParentPortalPage` (thẻ món 3D, zoom ảnh, sao nảy), `WarehousesView`, `ReportsSummaryView`, `MealFinancePage`, `GovernancePage` (2026-12-31)

---

## Phần 8. Nâng cấp FO v1.0.0 — 6 tính năng trọng điểm cấp doanh nghiệp (2026-12-31)

- [x] **1. Trung tâm Giám sát Thời gian thực (SSE) & Bản đồ Chuỗi lạnh Hà Nội (`command-center`):** `services/realtimeEventBus.ts` (`GET /api/events/stream` phân quyền theo `schoolId`/`supplierId`, heartbeat `.unref()`, tự đóng sạch), bảng `vehicle_telemetry_points` + tọa độ GPS `schools`/`suppliers`, `ColdChainMapPanel.tsx` với bản đồ SVG Hà Nội tương tác, **Route Replay** (slider + Play/Pause + đường cong nhiệt độ) và mô phỏng cảnh báo nhiệt độ đẩy trực tiếp qua SSE (2026-12-31)
- [x] **2. Sổ cái Bất biến (SHA-256 Hash Chain + Chữ ký số ECDSA P-256):** bảng `system_keys` (khóa ký ECDSA bền vững trong DB) và `integrity_ledger`, dịch vụ `ledgerCryptoService.ts` tự động niêm phong `traceability_steps`, `kitchen_inspections`, `food_samples`, `batch_recalls`, `food_incidents`; kiểm toán chéo trực tiếp dữ liệu gốc SQLite để phát hiện chính xác dòng bị sửa/xóa trái phép (phân biệt rõ `BATCH_DELETED` hợp pháp qua `audit_logs`); giao diện `IntegrityLedgerPanel.tsx` và huy hiệu xác thực trên trang QR công khai `PublicTracePage.tsx` (2026-12-31)
- [x] **3. Phòng Điều hành Khủng hoảng & Đồ thị Truy vết Đa trường (±72h):** bảng `food_incidents`, `incidentWarRoomRepository.ts`, `IncidentWarRoomPanel.tsx` với đồ thị SVG 5 tầng tương tác (`Ca bệnh → Món ăn → Lô nguyên liệu → NCC → Trường & Lô liên đới ±72h`), nút **Phong tỏa đa trường 1 chạm** (khóa tồn kho FEFO, chuyển mẫu lưu 24h sang `INCIDENT_HELD`, gửi thông báo khẩn cấp, niêm phong sổ cái & SSE), và biểu mẫu in hồ sơ liên ngành (2026-12-31)
- [x] **4. Engine Tối ưu Thực đơn & Cân bằng Dinh dưỡng theo Chuẩn Bộ Y tế (`bi-analytics`):** `nutritionOptimizerService.ts` chuẩn hóa **Mầm non / Tiểu học / THCS**, kiểm toán kcal, P:L:G %, món lặp 2 tuần, xung đột dị ứng học sinh và bộ tối ưu **"Tự động lập thực đơn tuần tối ưu"** ràng buộc ngân sách/suất (từ `supplier_price_contracts`), hỗ trợ áp dụng thẳng vào Lịch tuần (`NutritionOptimizerPanel.tsx`) (2026-12-31)
- [x] **5. BI Analytics, Chấm điểm SLA NCC, Radar Giá & Báo cáo Động:** `biAnalyticsRepository.ts`, `ScorecardPriceRadarPanel.tsx` (hạng A/B/C/D theo giao đủ/từ chối/vi phạm lạnh; Radar cảnh báo giá lệch `≥ +15%` so với hợp đồng & bình quân thành phố), `ForecastReportBuilderPanel.tsx` (dự báo nhu cầu Moving Average + trình chọn cột động & xuất `.xlsx` trực tiếp qua `xlsxBuilder.ts`) (2026-12-31)
- [x] **6. Cổng Mời Chào giá Cạnh tranh (E-Procurement RFQ) & Đánh giá SLA tự động:** bảng `procurement_tenders` & `tender_bids`, `procurementTenderRepository.ts`, `ProcurementPage.tsx`; bảo mật giá kín khi đang mở thầu với vai trò `SUPPLIER`, tự động chấm điểm tổng hợp (**Giá + SLA lịch sử**), trao thầu 1 chạm tự động sinh `supplier_price_contracts` hiệu lực 180 ngày (2026-12-31)

---

## Nhật ký cập nhật kế hoạch
- **2026-12-31 (FO v1.0.0 — Hoàn thiện 6 tính năng trọng điểm cấp doanh nghiệp):** Mở rộng CSDL từ 37 lên **43 bảng** (`schema.sql`, `schema.mysql.sql`, `connection.ts`, `seed.sql` kèm tọa độ Hà Nội, 13 công thức món, dữ liệu GPS có cảnh báo nhiệt độ `batch-002`, đơn lệch giá `DH-2026-1208`, sự cố mẫu `SC-2026-0001` và gói chào giá `CG-2026-0001`). Bổ sung 2 cụm router (`commandCenterRoutes.ts`, `biAndProcurementRoutes.ts`) và 3 trang lazy-loaded (`CommandCenterPage`, `BiAnalyticsPage`, `ProcurementPage`), cùng huy hiệu xác thực Sổ cái trên `PublicTracePage`. Kiểm chứng: `0` lỗi `typecheck`, `0` lỗi `any`, `build` thành công (`3.30s`), `npm test` (**21/21 đạt**) và Playwright đa thiết bị (`1440×900`, `768×1024`, `390×844`: `0` lỗi page, `0` tràn ngang). Không bao gồm Docker/deploy.
- **2026-12-31 (v0.5.1 — Rà soát & sửa lỗi toàn diện):** Sửa 16 lỗi thực tế phát hiện qua audit bảo mật/UX/CSS: (1) IDOR check-before-mutate trên `PATCH/DELETE /api/menus/dishes/:id`, `POST /api/parent-portal/feedback/:id/reply`, `PATCH/DELETE /api/recipes/:id`, `PATCH/DELETE /api/price-contracts/:id` và ràng buộc kho thuộc trường trên `POST /api/iot/sensors`; (2) mở quyền `user:manage` & `school:manage` cho `POST /api/uploads`; (3) sửa định tuyến `alertCenterRepository` cho `SYSTEM_ADMIN` (`RECALL → dashboard`, `RESET_REQUEST → admin-rbac`); (4) kết thúc keyframe `transform: none` & bỏ `preserve-3d` tĩnh trên `.fo-tilt-3d` để không phá `sticky`/`backdrop-filter`/độ nét chữ; (5) in sạch lưới tem QR bằng `body.fo-printing-qr`; (6) bỏ nghiêng 3D trên form nhập liệu `/login` & header `ParentPortal`; (7) đưa `NotificationBell` ra `createPortal(..., document.body)` + đóng khi click ngoài/Esc; (8) sửa rò rỉ state & reset khi mở `BatchFormModal`; (9) giới hạn `Ctrl+K` theo `uxMode`/`allowedSections` & Việt hóa nhãn trạng thái `QuickSearchModal`; (10) sửa mobile sort `BatchTable` & xóa `selectedIds` khi đổi lọc `BatchesPage`; (11) lọc kho theo trường, Việt hóa trạng thái, thêm `ConfirmDialog` & catch lỗi trong `AdminExtrasPanel`; (12) đồng bộ `schoolId`, clamp điểm checklist & cho phép `SCHOOL_ADMIN` đóng khắc phục biên bản trong `GovernancePage`; (13) refresh công nợ sau khi tạo đơn nháp & chặn trống thư viện trong `MealFinancePage`; (14) bổ sung `catch` toast lỗi cho `SchoolAdminWorkspace`, `InspectorWorkspace`, `BatchDetailDrawer`. Đã xác minh lại: `typecheck` (0 lỗi), `build` (`3.36s`), `npm test` (**15/15**), Playwright đa thiết bị (`0` lỗi console, `0` lỗi page, `0` tràn khung).
- **2026-12-31 (v0.5.1):** Hoàn thiện hệ thống hiệu ứng **3D Glass & Cinematic Motion** (không thêm thư viện npm nặng, CSS tăng `~2.2 kB` gzip, JS tăng `~2.2 kB` gzip): `Motion3D.tsx` (`TiltCard3D`, `AnimatedNumber`, `HeroSupply3DScene`, `Ambient3DConstellation`), lưới sàn phối cảnh 3D, thẻ QR holographic, biểu đồ SVG/cột có hoạt ảnh mượt, shimmer skeleton, toast có thanh tiến trình và nâng thẻ 3D khắp các trang lõi. Kiểm chứng `typecheck` (0 lỗi, 0 `any`), `build` (`3.71s`), `npm test` (15/15 đạt) và Playwright đa thiết bị (xác nhận cả hover 3D trên `/login` & `/dashboard`, `0` lỗi console, `0` lỗi page, `0` tràn khung).
- **2026-12-31:** Hoàn thành toàn bộ 11 nhóm tính năng **FO v0.5.0** (CSDL nâng từ 27 lên **37 bảng** SQLite/MySQL; Chuông thông báo chủ động, Thực đơn tuần & Dự trù mua hàng, Chốt suất ăn & Đối soát công nợ tháng, In tem QR hàng loạt & Tiêu đề chuẩn Bộ Y tế, Hồ sơ pháp lý & Biên bản thanh tra, Mobile Card View, `ConfirmDialog`, Lọc/sắp xếp lô nâng cao & `Ctrl+K`, Biểu đồ SVG nhiệt độ & cột tương tác, Favicon SVG & trang 404/403, Import CSV học sinh, Xuất Excel `.xlsx` 4 sheet, Profile & Quên mật khẩu an toàn, PWA & Offline Queue, IoT API-key & Đa kênh thông báo, Adapter AI bóc tách chứng từ). Kiểm chứng `db:reset`/`db:seed`, `typecheck` (0 lỗi, 0 `any`), `build`, `npm test` (**15/15 đạt**) và Playwright đa thiết bị (`0` lỗi console, `0` lỗi page, `0` tràn khung). Không bao gồm Docker/deploy.
- **2026-12-26:** Hoàn thành toàn bộ 3 nhóm nâng cấp v0.4 (CSDL nâng lên 27 bảng SQLite/MySQL; Sổ kiểm thực 3 bước & Lưu mẫu 24h chuẩn QĐ 1246/QĐ-BYT; Luồng thu hồi khẩn cấp 1 chạm; Giao hàng từng phần & đối soát đơn; Hồ sơ học sinh & cảnh báo dị ứng; Biểu đồ Dashboard 7 ngày động; Mã định danh theo năm động; Quét QR bằng camera; Phân trang phía Server; Tách nhỏ Backend `server.ts` & Frontend `OperationsModules.tsx`; Bảo vệ tệp chứng từ `/uploads/private/*`). Đã kiểm chứng `typecheck`, `build`, `npm test` (10/10 đạt) và Playwright đa thiết bị (21/21 đạt `0` lỗi tràn khung, đã sửa lỗi tràn `<select>` bộ lọc nhà cung cấp trên Mobile 390px).
- **2026-12-25:** Khởi tạo tệp kế hoạch phát triển `DEVELOPMENT_PLAN.md` dựa trên phân tích khoảng trống chức năng đối chiếu với JD dự án FO; ghi nhận lịch sử hoàn thành và các hạng mục bảo mật/tài liệu đã gỡ bỏ ở v0.2.
- **2026-12-25:** Hoàn thành Phần 2, 3, 4: CSDL 22 bảng, bảo mật scrypt + thu hồi phiên + rate-limit + RBAC/IDOR, CRUD đầy đủ, luồng khép kín đơn hàng – lô – kho FEFO, QR thật, thực đơn đa ngày đa lô, phản hồi 2 chiều, báo cáo CSV, audit log, URL router, lazy loading, Toast và 3 tính năng AI nghiệp vụ. Thêm Phần 5 kiểm thử tích hợp tự động (6/6 đạt). `npm run typecheck` và `npm run build` không lỗi. Còn mở: biểu đồ Dashboard từ dữ liệu thực, mô hình OCR/thị giác thật, kiểm thử giao diện.
- **2026-12-25:** Việt hóa tự nhiên, bỏ mã kỹ thuật và mở ngoặc thừa tại thanh menu bên trái (`AppShell`), bảng Phân quyền sử dụng (`/admin/rbac`), mục Lịch sử thao tác hệ thống (`/reports`) và cảnh báo AI; tập trung bộ ánh xạ tiếng Việt trong `apps/web/src/config/rbac.ts`.
- **2026-12-25:** Hoàn thiện thiết kế xuống dòng đồng đều thay cho dấu `...` trên `AppShell`, `DialogPrimitives`, `LoginPage`, `BatchTable` (bỏ `TruncatedCell`/tooltip thừa, giảm gói `radix` từ ~92 kB xuống ~55 kB), `DashboardPage`, `OperationsModules`, `SystemAdminWorkspace`, `SchoolAdminWorkspace` và `KitchenWorkspace`; đã tinh chỉnh header mobile 390px, bảng Đơn đặt hàng & Quản lý tài khoản vừa khung 1440px và đồng bộ chiều cao thẻ kho/KPI. Kiểm chứng `typecheck`, `build` và Playwright đa thiết bị đạt `0` lỗi.
