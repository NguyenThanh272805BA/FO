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

- [x] Bộ kiểm thử tích hợp `services/backend-api/tests/api.integration.test.ts` (`node:test`, DB tạm riêng, không ảnh hưởng `fo.sqlite`), chạy bằng `npm test` — **10/10 nhóm đạt** (2026-12-26):
  - [x] Nhóm 1–6: Truy xuất QR công khai, quét sạch thông tin nhạy cảm FE, xác thực scrypt + thu hồi phiên + rate-limit `429`, RBAC/IDOR, luồng khép kín đơn–lô–giao–bếp–FEFO, ngưỡng nhiệt độ/OCR, thực đơn đa lô & báo cáo CSV
  - [x] Nhóm 7: Sổ Kiểm thực 3 bước & Sổ Lưu mẫu 24h (QĐ 1246/QĐ-BYT) + RBAC
  - [x] Nhóm 8: Truy vết tác động 1 chạm, Lệnh thu hồi khẩn cấp, khóa tồn kho FEFO & banner thu hồi trên QR công khai
  - [x] Nhóm 9: Giao hàng từng phần, đối soát chênh lệch đơn hàng, phân trang server-side & biểu đồ Dashboard 7 ngày động
  - [x] Nhóm 10: Hồ sơ học sinh, cảnh báo dị ứng tự động, chống IDOR cập nhật dị ứng & phân tách quyền tệp `/uploads/private/*` vs `/uploads/public/*`
- [x] Kiểm chứng giao diện đa thiết bị bằng Playwright Chromium không đầu trên Desktop (`1440×900`), Tablet (`768×1024`) và Mobile (`390×844`) — 21/21 màn hình đạt `0` lỗi tràn ngang và `0` lỗi runtime (2026-12-26)
- [ ] Bổ sung bộ kiểm thử giao diện tự động tích hợp vào script `npm test` (Vitest + Testing Library / Playwright CI)

---

## Nhật ký cập nhật kế hoạch
- **2026-12-26:** Hoàn thành toàn bộ 3 nhóm nâng cấp v0.4 (CSDL nâng lên 27 bảng SQLite/MySQL; Sổ kiểm thực 3 bước & Lưu mẫu 24h chuẩn QĐ 1246/QĐ-BYT; Luồng thu hồi khẩn cấp 1 chạm; Giao hàng từng phần & đối soát đơn; Hồ sơ học sinh & cảnh báo dị ứng; Biểu đồ Dashboard 7 ngày động; Mã định danh theo năm động; Quét QR bằng camera; Phân trang phía Server; Tách nhỏ Backend `server.ts` & Frontend `OperationsModules.tsx`; Bảo vệ tệp chứng từ `/uploads/private/*`). Đã kiểm chứng `typecheck`, `build`, `npm test` (10/10 đạt) và Playwright đa thiết bị (21/21 đạt `0` lỗi tràn khung, đã sửa lỗi tràn `<select>` bộ lọc nhà cung cấp trên Mobile 390px).
- **2026-12-25:** Khởi tạo tệp kế hoạch phát triển `DEVELOPMENT_PLAN.md` dựa trên phân tích khoảng trống chức năng đối chiếu với JD dự án FO; ghi nhận lịch sử hoàn thành và các hạng mục bảo mật/tài liệu đã gỡ bỏ ở v0.2.
- **2026-12-25:** Hoàn thành Phần 2, 3, 4: CSDL 22 bảng, bảo mật scrypt + thu hồi phiên + rate-limit + RBAC/IDOR, CRUD đầy đủ, luồng khép kín đơn hàng – lô – kho FEFO, QR thật, thực đơn đa ngày đa lô, phản hồi 2 chiều, báo cáo CSV, audit log, URL router, lazy loading, Toast và 3 tính năng AI nghiệp vụ. Thêm Phần 5 kiểm thử tích hợp tự động (6/6 đạt). `npm run typecheck` và `npm run build` không lỗi. Còn mở: biểu đồ Dashboard từ dữ liệu thực, mô hình OCR/thị giác thật, kiểm thử giao diện.
- **2026-12-25:** Việt hóa tự nhiên, bỏ mã kỹ thuật và mở ngoặc thừa tại thanh menu bên trái (`AppShell`), bảng Phân quyền sử dụng (`/admin/rbac`), mục Lịch sử thao tác hệ thống (`/reports`) và cảnh báo AI; tập trung bộ ánh xạ tiếng Việt trong `apps/web/src/config/rbac.ts`.
- **2026-12-25:** Hoàn thiện thiết kế xuống dòng đồng đều thay cho dấu `...` trên `AppShell`, `DialogPrimitives`, `LoginPage`, `BatchTable` (bỏ `TruncatedCell`/tooltip thừa, giảm gói `radix` từ ~92 kB xuống ~55 kB), `DashboardPage`, `OperationsModules`, `SystemAdminWorkspace`, `SchoolAdminWorkspace` và `KitchenWorkspace`; đã tinh chỉnh header mobile 390px, bảng Đơn đặt hàng & Quản lý tài khoản vừa khung 1440px và đồng bộ chiều cao thẻ kho/KPI. Kiểm chứng `typecheck`, `build` và Playwright đa thiết bị đạt `0` lỗi.
