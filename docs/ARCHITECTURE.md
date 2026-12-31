# Tài liệu Dự án FO — Hệ thống Quản lý, Giám sát & Truy xuất Nguồn gốc Thực phẩm Trường học

Tài liệu tổng hợp duy nhất của dự án (kiến trúc modular **v1.0.0**, 8 vai trò RBAC, bảo mật xác thực & phân tách tệp tải lên, cơ sở dữ liệu **43 bảng**, Backend REST API + SSE + ECDSA Ledger, PWA/Offline queue, giao diện Frontend đa thiết bị, lệnh vận hành và lộ trình mở rộng).

---

## 1. Tổng quan Kiến trúc (Modular Monorepo + SQLite)

```text
D:\FO
├── .agents/skills/food-traceability-ui/SKILL.md   # Quy chuẩn UI/UX & bảo mật FE cho Agent
├── apps/
│   └── web/                                       # React 19 + Vite + Strict TS + Tailwind CSS (port 5173)
├── services/
│   └── backend-api/                               # Express 5 + Strict TS + node:sqlite (port 4000)
├── database/
│   ├── fo.sqlite                                  # Cơ sở dữ liệu SQLite thực tế (kết nối trực tiếp API)
│   ├── schema.sql                                 # DDL chuẩn hóa 43 bảng (SQLite 3)
│   ├── uploads/                                   # Phân tách public/ (ảnh món ăn) & private/ (chứng từ nội bộ)
│   ├── schema.mysql.sql                           # DDL tương thích MySQL 8.0
│   └── seed.sql                                   # Dữ liệu khởi tạo dev/test (tách khỏi Frontend)
├── docs/
│   └── ARCHITECTURE.md                            # Tài liệu tổng hợp toàn dự án (file này)
├── scripts/
│   └── dev.mjs                                    # Script chạy song song Backend API + Web Frontend
└── GEMINI.md                                      # Quy tắc bắt buộc cho AI Agent trong workspace
```

### Nguyên tắc tổ chức
- **Frontend (`apps/web`)**: Feature-Based (`src/features/`), tách biệt hoàn toàn UI với tầng gọi API (`src/services/foodSupplyService.ts` → `src/services/apiClient.ts` → proxy `/api` → `http://localhost:4000`).
- **Strict TypeScript**: `strict: true`, không dùng `any`.
- **Không hardcode dữ liệu/tài khoản ở FE**: Mọi dữ liệu nghiệp vụ và xác thực đi qua REST API & SQLite DB.

---

## 2. Xác thực & Bảo mật Phiên (Auth & RBAC)

- **Cơ chế phiên:** Cookie **`fo_session`** ký bằng HMAC-SHA256 (`services/backend-api/src/auth/session.ts`), gắn cờ `HttpOnly; SameSite=Lax; Path=/` (và `Secure` khi `NODE_ENV=production`).
- **Thời hạn phiên:** `12 giờ` mặc định, `7 ngày` khi bật **Ghi nhớ đăng nhập**.
- **Bảo mật bắt buộc:**
  - Không lưu `userId` hoặc mật khẩu trong `localStorage`, không dùng header `x-user-id` làm bằng chứng đăng nhập.
  - Không còn endpoint `/api/auth/demo-accounts` và không hiển thị tài khoản/mật khẩu/`demoPasswordHint` trên giao diện đăng nhập.
  - Mật khẩu băm `scrypt` có salt riêng từng tài khoản (định dạng `scrypt$salt$hash`), so sánh bằng `crypto.timingSafeEqual`; hash SHA-256 cũ được tự nâng cấp khi đăng nhập. Trả thông báo lỗi chung khi sai thông tin để tránh dò tài khoản.
  - Cookie chứa `session_version`; đổi mật khẩu, đặt lại mật khẩu hoặc khóa tài khoản sẽ tăng phiên bản và vô hiệu hóa ngay các cookie cũ.
  - Giới hạn đăng nhập sai theo cửa sổ trượt (trả `429`), giới hạn JSON 8 MB và security headers (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`).
  - Mọi route ghi kiểm tra `hasPermission` và phạm vi dữ liệu theo `schoolId` / `supplierId` của người dùng để chống IDOR.
  - Mọi route `/api/*` (trừ `/api/health`, `/api/public/trace/:code`, `/api/auth/login`, `/api/auth/logout`, `/api/auth/me`) đều được bảo vệ bởi middleware `requireAuth`.
  - Biến môi trường backend (xem `services/backend-api/.env.example`): `PORT`, `DB_PATH`, `CORS_ORIGIN`, `SESSION_SECRET` (khuyến nghị chuỗi ngẫu nhiên ≥ 32 ký tự để không mất phiên khi restart).

---

## 3. 8 Nhóm Đối tượng & Chế độ Giao diện

| Vai trò (`code`) | Tên hiển thị | Chế độ UX | Màn mặc định | Quyền chính |
| :--- | :--- | :--- | :--- | :--- |
| `SYSTEM_ADMIN` | Quản trị hệ thống | `operational` | `admin-users` | `user:manage`, `category:manage`, `batch:delete` |
| `REGULATOR` | Cơ quan quản lý | `operational` | `dashboard` | `supplier:manage`, `school:manage`, `batch:verify_ai`, `batch:delete` |
| `INSPECTOR` | Đơn vị giám sát | `operational` | `inspector-audit` | `batch:verify_ai`, `supplier:manage` |
| `SCHOOL_ADMIN` | Ban giám hiệu | `operational` | `school-overview` | `order:create`, `order:approve`, `menu:publish`, `notification:create` |
| `KITCHEN_STAFF` | Nhân viên bếp ăn | `operational` | `kitchen-ops` | `batch:receive`, `warehouse:check`, `menu:edit` |
| `SUPPLIER` | Nhà cung cấp | `operational` | `supplier-portal` | `batch:create`, `order:dispatch` |
| `DELIVERY_STAFF` | Nhân viên giao hàng | `field_mobile` | `delivery-routes` | `delivery:update` |
| `PARENT` | Phụ huynh học sinh | `parent` | `parent-portal` | `feedback:submit` |

### Hệ thống giao diện (`apps/web`)
- **Nền động xanh ngọc & không gian 3D dùng chung:** `EmeraldAmbientBackdrop.tsx` (aurora gradient + ảnh Ken Burns mờ dịu + đường SVG truy xuất nguồn gốc + lưới sàn phối cảnh 3D `.fo-grid-floor-3d` + mạng hạt 3D `<canvas>` `Ambient3DConstellation`, tự tạm dừng khi ẩn tab và hỗ trợ `prefers-reduced-motion`).
- **Hệ thống 3D Glass & Motion (`src/components/ui/Motion3D.tsx`):** `TiltCard3D` (nghiêng 3D theo con trỏ chuột kèm ánh phản quang kính `.fo-tilt-glare`, không ảnh hưởng tràn khung mobile), `AnimatedNumber` (đếm số `tabular-nums`), `HeroSupply3DScene` (khối kính 4 tầng chuỗi cung ứng trên `/login`), thẻ QR holographic `.fo-qr-holo` trên `/trace/:code`, shimmer skeleton, toast vào 3D kèm thanh tiến trình, và biểu đồ cột/nhiệt độ SVG có hoạt ảnh mượt.
- **Kính mờ sáng iOS + chữ đen rõ nét:** Dùng `.fo-glass-light`, `.fo-glass-chrome`, `.fo-content-sheet` trên toàn bộ Login, Sidebar, Header, Mobile Bottom Tab Bar, Modal và vùng nội dung.
- **Typography:** `Plus Jakarta Sans` (hỗ trợ đầy đủ tiếng Việt) + `tabular-nums` cho số liệu.
- **Tương tác & đa thiết bị:** Hiệu ứng nhấn lò xo (`.fo-press-fx`), chuyển cảnh trang/modal/drawer, `min-h-dvh`, `safe-area-inset-bottom`, font input `16px` trên mobile tránh tự zoom iOS Safari, và thanh tab đáy cho màn hình `< lg`.

---

## 4. Cơ sở dữ liệu (43 bảng chuẩn hóa)

Tệp thực tế: `D:\FO\database\fo.sqlite` (lược đồ `schema.sql`, bản MySQL 8.0 `schema.mysql.sql`, dữ liệu mẫu dev/test `seed.sql`).

1. **Phân quyền & Tổ chức:** `roles`, `schools`, `suppliers`, `users`
2. **Danh mục & Kho:** `food_categories`, `warehouses`
3. **Chuỗi cung ứng, Đối soát & Thu hồi:** `purchase_orders`, `order_items` (có `delivered_quantity`, `rejected_quantity`, `discrepancy_note`), `food_batches` (có `accepted_quantity`, `rejected_quantity`, `is_recalled`, `recall_reason`), `ai_verifications`, `traceability_steps`, `batch_recalls`
4. **Kho, Tồn kho FEFO & Tuân thủ Bộ Y tế:** `warehouse_check_logs`, `inventory_movements`, `kitchen_inspections` (Sổ kiểm thực 3 bước QĐ 1246/QĐ-BYT), `food_samples` (Sổ lưu mẫu 24h theo món)
5. **Bữa ăn, Học sinh & Cổng Phụ huynh:** `daily_menus`, `meal_dishes`, `dish_ingredients`, `students` (hồ sơ học sinh & dị ứng thực phẩm), `parent_notifications`, `notification_reads`, `parent_feedbacks`
6. **Thực đơn tuần, Suất ăn & Tài chính (v0.5.0):** `recipes` (thư viện món chuẩn kèm định mức/100 suất), `meal_attendance` (chốt suất ăn hằng ngày), `supplier_price_contracts` (bảng giá hợp đồng theo NCC/hiệu lực)
7. **Quản trị, Pháp lý, IoT & Thông báo đa kênh (v0.5.0):** `compliance_documents` (ATTP/hợp đồng/khám sức khỏe/tập huấn), `inspection_audits` (biên bản thanh tra `TT-YYYY-xxxx`), `password_reset_requests` (hàng đợi quên mật khẩu), `iot_sensors` (khóa API băm SHA-256), `notification_channels` & `notification_deliveries` (Email/Zalo OA/Webhook), `user_alert_reads` (trạng thái đọc chuông thông báo)
8. **Hệ thống, Tệp & Kiểm toán:** `uploaded_files` (`PUBLIC`/`PRIVATE`), `daily_supply_metrics` (giữ tương thích ngược; Dashboard đã tính động trực tiếp từ `food_batches`), `sequence_counters` (mã định danh theo năm động `LO-YYYY-xxxx`, `DH-YYYY-xxxx`, `TH-YYYY-xxxx`, `TT-YYYY-xxxx`, `SC-YYYY-xxxx`, `CG-YYYY-xxxx`), `audit_logs`
9. **FO v1.0.0 — Chuỗi lạnh Live, Sổ cái ECDSA, Khủng hoảng & E-Procurement:** `vehicle_telemetry_points` (tọa độ GPS & nhiệt độ hành trình xe lạnh), `system_keys` (khóa ký số ECDSA P-256 bền vững), `integrity_ledger` (chuỗi băm SHA-256 + chữ ký số), `food_incidents` (sự cố & phong tỏa đa trường), `procurement_tenders` & `tender_bids` (mời chào giá & chấm điểm SLA tự động). Cột `lat`, `lng` được bổ sung trên `schools` và `suppliers`.

Migration tự động (`runMigrations` trong `src/db/connection.ts`) bổ sung cột/bảng mới cho DB cũ mà không mất dữ liệu.

> Tài khoản test cho môi trường dev được ghi chú nội bộ trong `database/seed.sql` (tách hoàn toàn khỏi frontend).

---

## 5. Backend REST API (`services/backend-api`)

Kết nối trực tiếp `D:\FO\database\fo.sqlite` qua `node:sqlite`. Kiến trúc được tổ chức theo module: `middleware/authMiddleware.ts`, 9 nhóm router (`publicAndAuthRoutes.ts`, `adminRoutes.ts`, `supplyChainRoutes.ts`, `kitchenWarehouseRoutes.ts`, `menuPortalReportRoutes.ts`, `mealPlanFinanceRoutes.ts`, `governanceAndExtrasRoutes.ts`, `commandCenterRoutes.ts`, `biAndProcurementRoutes.ts` kèm `publicPlatformExtrasRoutes`), các dịch vụ chuyên biệt (`services/xlsxBuilder.ts`, `services/externalAiAdapter.ts`, `services/realtimeEventBus.ts`, `services/ledgerCryptoService.ts`, `services/nutritionOptimizerService.ts`) và các repository (`foodSupplyRepository.ts`, `kitchenComplianceRepository.ts`, `recallRepository.ts`, `studentRepository.ts`, `reportAndAiRepository.ts`, `alertCenterRepository.ts`, `mealPlanAndFinanceRepository.ts`, `complianceAuditRepository.ts`, `platformExtrasRepository.ts`, `incidentWarRoomRepository.ts`, `biAnalyticsRepository.ts`, `procurementTenderRepository.ts`).

### Auth, Tệp tải lên & Quản trị
- `GET /api/health` — Kiểm tra trạng thái server & đường dẫn file DB
- `POST /api/auth/login` — Đăng nhập, cấp cookie `fo_session` (`HttpOnly`)
- `POST /api/auth/logout` — Xóa cookie `fo_session`
- `GET /api/auth/me` — Lấy thông tin user từ cookie phiên hợp lệ
- `POST /api/auth/change-password` — Đổi mật khẩu, thu hồi phiên cũ
- `GET /api/users`, `POST /api/users`, `PATCH /api/users/:id`, `PATCH /api/users/:id/status`, `POST /api/users/:id/reset-password` — Quản trị tài khoản *(yêu cầu `user:manage`)*
- `GET /api/users/drivers` — Danh sách tài xế để phân công lô hàng
- `POST /api/uploads` — Tải tệp base64 (JPG/PNG/WEBP/PDF ≤ 5 MB, kiểm tra magic bytes), hỗ trợ `visibility: 'PUBLIC' | 'PRIVATE'`; ảnh món ăn phục vụ công khai tại `/uploads/public/*`, còn chứng từ/hóa đơn nội bộ tại `/uploads/private/*` bắt buộc đăng nhập, chặn vai trò `PARENT` (`403`) và cô lập phạm vi trường/NCC
- `GET /api/public/trace/:code` — Tra cứu truy xuất công khai qua mã QR (hiển thị cả cảnh báo thu hồi khẩn cấp nếu có, không lộ tệp chứng từ `PRIVATE`)

### Danh mục & Tổng quan
- `GET /api/bootstrap` — Vai trò RBAC, trường học, nhà cung cấp, nhóm thực phẩm
- `GET /api/categories`, `POST /api/categories`, `PATCH /api/categories/:id`, `DELETE /api/categories/:id` *(yêu cầu `category:manage`)*
- `POST /api/schools`, `PATCH /api/schools/:id` *(yêu cầu `school:manage`)*
- `GET /api/dashboard?schoolId=...` — Tổng hợp KPI, biểu đồ 7 ngày, tỷ lệ tuân thủ & luồng 5 chặng

### Chuỗi cung ứng, Kho, Bếp & Cổng Phụ huynh
- `GET /api/batches`, `GET /api/batches/by-code/:code`, `POST /api/batches`, `PATCH /api/batches/:id`, `DELETE /api/batches/:id` *(yêu cầu `batch:delete`)*
- `POST /api/batches/:id/ocr-check` — Đối soát chứng từ OCR
- `PATCH /api/batches/:id/ai-decision` — Xác nhận / yêu cầu kiểm tra lại cảnh báo AI
- `POST /api/batches/:id/delivery-log` — Ghi nhật ký vận chuyển lạnh
- `POST /api/batches/:id/kitchen-receive` — Tiếp nhận & kiểm thực tại bếp ăn (hỗ trợ giao hàng từng phần, `acceptedQuantity`, `rejectedQuantity`, `rejectionReason`)
- `GET /api/recalls/impact/:codeOrId`, `GET /api/recalls`, `POST /api/recalls`, `PATCH /api/recalls/:id/resolve` — Truy vết tác động 1 chạm & Lệnh thu hồi khẩn cấp (khóa tồn kho FEFO, chặn xuất nấu, phát cảnh báo tới trường/phụ huynh)
- `GET /api/orders` (hỗ trợ `?paginated=true&page=&pageSize=`), `POST /api/orders` (kèm `items`), `PATCH /api/orders/:id/status` — Đơn hàng theo State Machine & đối soát thực nhận
- `GET /api/suppliers`, `POST /api/suppliers`, `PATCH /api/suppliers/:id`, `PATCH /api/suppliers/:id/status` *(yêu cầu `supplier:manage`)*
- `GET /api/warehouses`, `POST /api/warehouses`, `PATCH /api/warehouses/:id`, `PATCH /api/warehouses/:id/check`, `GET /api/warehouses/:id/logs` — Kho & lịch sử đo
- `GET /api/inventory/stock`, `GET /api/inventory/movements` *(phân trang)*, `POST /api/inventory/issue` — Tồn kho FEFO và xuất nấu
- `GET /api/kitchen-compliance/inspections`, `POST /api/kitchen-compliance/inspections`, `DELETE /api/kitchen-compliance/inspections/:id` — Sổ Kiểm thực 3 bước (QĐ 1246/QĐ-BYT)
- `GET /api/kitchen-compliance/samples`, `POST /api/kitchen-compliance/samples`, `PATCH /api/kitchen-compliance/samples/:id/status` — Sổ Lưu mẫu thức ăn 24h theo món
- `GET /api/students` *(phân trang)*, `POST /api/students`, `PATCH /api/students/:id`, `PATCH /api/students/:id/allergens`, `DELETE /api/students/:id` — Hồ sơ học sinh & dị ứng thực phẩm
- `POST /api/menus`, `PATCH /api/menus/:id/status`, `POST /api/menus/dishes`, `PATCH /api/menus/dishes/:id`, `DELETE /api/menus/dishes/:id` — Thực đơn theo ngày, món ăn đa lô
- `POST /api/notifications`, `POST /api/notifications/:id/read` — Thông báo và trạng thái đã đọc
- `GET /api/parent-portal?menuDate=...`, `POST /api/parent-portal/feedback`, `POST /api/parent-portal/feedback/:id/reply` — Cổng phụ huynh (kèm hồ sơ con em, cảnh báo dị ứng tự động) và phản hồi 2 chiều

### Báo cáo, AI, Tuân thủ, Tài chính, IoT & Tiện ích (v0.5.0)
- `GET /api/reports/summary`, `GET /api/reports/export` (CSV UTF-8), `GET /api/reports/export-xlsx` (Excel `.xlsx` 4 sheet thuần TS) *(yêu cầu `report:export`)*
- `GET /api/ai/anomalies` — Cảnh báo bất thường chuỗi cung ứng và điểm rủi ro nhà cung cấp
- `POST /api/ai/extract-document` — Adapter bóc tách chứng từ (Gemini API nếu có `GEMINI_API_KEY`, fallback regex cục bộ xác định)
- `GET /api/audit-logs` *(hỗ trợ `?paginated=true&page=&pageSize=`, yêu cầu `audit:read`)* — Nhật ký kiểm toán
- `GET /api/alerts/center`, `POST /api/alerts/read`, `POST /api/alerts/read-all` — Trung tâm thông báo chủ động trên Header
- `GET /api/search/quick?q=...` — Tìm kiếm nhanh toàn cục (`Ctrl+K` / `Cmd+K`)
- `GET /api/profile`, `PATCH /api/profile`, `GET /api/profile/login-history` — Hồ sơ cá nhân & lịch sử đăng nhập
- `POST /api/auth/forgot-password` *(công khai, chống dò tài khoản)*, `GET /api/admin/password-requests`, `PATCH /api/admin/password-requests/:id` — Hàng đợi xử lý quên mật khẩu
- `GET/POST/PATCH/DELETE /api/recipes`, `GET /api/menus/week`, `POST /api/menus/week/add-recipe`, `POST /api/menus/week/clone`, `POST /api/menus/week/publish`, `GET /api/menus/week/procurement` — Thư viện món chuẩn, thực đơn tuần T2–T6 & dự trù mua hàng
- `GET/POST /api/attendance`, `GET/POST/PATCH/DELETE /api/price-contracts`, `GET /api/finance/reconciliation` — Chốt suất ăn, bảng giá hợp đồng & đối soát công nợ tháng
- `GET/POST/PATCH/DELETE /api/compliance-docs`, `GET/POST /api/inspection-audits`, `PATCH /api/inspection-audits/:id/corrective` — Hồ sơ pháp lý & biên bản thanh tra định kỳ/đột xuất
- `POST /api/import/students`, `POST /api/import/categories` — Nhập hàng loạt từ CSV/Excel
- `GET/POST /api/iot/sensors`, `PATCH /api/iot/sensors/:id/revoke`, `POST /api/iot/telemetry` *(xác thực header `x-sensor-key` băm SHA-256)* — Cảm biến nhiệt độ kho lạnh IoT
- `GET/PUT /api/channels`, `GET /api/channels/deliveries` — Cấu hình & lịch sử chuyển tiếp kênh Email/Zalo OA/Webhook

### FO v1.0.0 — Live Command Center, Sổ cái ECDSA, War-Room, Dinh dưỡng BYT, BI & E-Procurement
- `GET /api/events/stream`, `GET /api/events/recent` — Luồng Server-Sent Events (SSE) đẩy cảnh báo nhiệt độ, hành trình giao hàng, thu hồi & phong tỏa theo quyền tenant
- `GET /api/command-center/map`, `GET /api/command-center/routes/:batchId/replay`, `POST /api/command-center/telemetry` — Bản đồ chuỗi lạnh Hà Nội, phát lại tuyến xe & tiếp nhận tọa độ GPS/nhiệt độ
- `GET /api/ledger/entries`, `GET /api/ledger/verify` — Sổ cái mật mã SHA-256 + ECDSA P-256, phát hiện sửa/xóa trái phép trực tiếp trong SQLite (`GET /api/public/trace/:code` trả kèm `ledgerProof`)
- `GET/POST /api/incidents`, `GET /api/incidents/:id/trace-graph`, `POST /api/incidents/:id/lockdown`, `PATCH /api/incidents/:id/resolve` — Phòng Điều hành Khủng hoảng, đồ thị truy vết 5 tầng (±72h) & phong tỏa đa trường 1 chạm
- `GET /api/nutrition/standards`, `GET /api/nutrition/audit-week`, `POST /api/nutrition/optimize-week` — Kiểm toán & tối ưu thực đơn tuần theo chuẩn năng lượng/P:L:G Bộ Y tế (Mầm non / Tiểu học / THCS)
- `GET /api/bi/scorecard`, `GET /api/bi/price-radar`, `GET /api/bi/forecast`, `GET /api/bi/report-schemas`, `POST /api/bi/custom-report`, `POST /api/bi/custom-report/export-xlsx` — Chấm điểm SLA NCC, Radar bất thường giá, dự báo nhu cầu & báo cáo tùy biến `.xlsx`
- `GET/POST /api/procurement/tenders`, `POST /api/procurement/tenders/:id/bids`, `POST /api/procurement/tenders/:id/award`, `PATCH /api/procurement/tenders/:id/close` — Cổng mời chào giá cạnh tranh, chấm điểm Giá+SLA tự động & trao thầu tự sinh `supplier_price_contracts`

### PWA, Offline Queue & Giao diện đa thiết bị (`apps/web`)
- `public/favicon.svg`, `public/manifest.webmanifest`, `public/sw.js` (bỏ qua cache cho `/api/*` và `/uploads/private/*`, chỉ đăng ký khi chạy production).
- `src/lib/offlineQueue.ts` lưu tạm thao tác `delivery_checkpoint` và `warehouse_check` vào `localStorage` (`fo_offline_queue_v1`) khi mất mạng và tự động đồng bộ khi có mạng lại.
- Mobile Card Views (`md:hidden`) trên `BatchTable`, `OrdersView`, `KitchenCompliancePanels`, `StudentAllergyPanel`; hộp thoại `ConfirmDialog`; `BatchQrPrintModal` & `OfficialPrintHeader`; biểu đồ SVG `TrendCharts`; trang thân thiện `NotFoundView` (404) & `ForbiddenView` (403).

---

## 6. Lệnh quản trị & phát triển (chạy tại `D:\FO`)

| Lệnh | Mô tả |
| :--- | :--- |
| `npm run dev` | Chạy đồng thời Backend API (`4000`) và Web Frontend (`5173`) |
| `npm run dev:api` | Chỉ chạy Backend API |
| `npm run dev:web` | Chỉ chạy Web Frontend |
| `npm run db:init` | Khởi tạo `fo.sqlite` với đủ 43 bảng từ `schema.sql` |
| `npm run db:seed` | Nạp dữ liệu mẫu từ `seed.sql` |
| `npm run db:reset` | Reset database trắng (kiểm thử trạng thái Empty) |
| `npm run typecheck` | Kiểm tra Strict TypeScript toàn monorepo |
| `npm run build` | Kiểm tra & build production Backend + Frontend |
| `npm test` | Chạy **21/21** bộ kiểm thử tích hợp API & bảo mật trên DB tạm (`services/backend-api/tests`) |

---

## 7. Luồng truy xuất & Lộ trình mở rộng

```text
[Trang trại / Nhà cung cấp]
        │  (Tạo lô hàng + Chứng từ VietGAP / VSATTP)
        ▼
[AI Document Verification] ──► Cảnh báo bất thường nếu sai lệch hóa đơn/hạn sử dụng
        │
        ▼
[Vận chuyển & Giao nhận] ──► Theo dõi nhiệt độ, thời gian, chữ ký bàn giao
        │
        ▼
[Kho & Bếp ăn trường học] ──► Kiểm tra tiếp nhận → Lưu mẫu 24h → Chế biến thực đơn
        │
        ▼
[Bữa ăn học sinh & Cổng Phụ huynh] ──► Xem thực đơn, nguồn gốc nguyên liệu, ảnh bữa ăn, đánh giá
```

### Các phân hệ dự kiến (đã dọn thư mục trống, sẽ tạo lại khi triển khai)
- **`services/ai-engine`:** FastAPI cho OCR chứng từ, kiểm tra nhãn mác và nhận diện hình ảnh khay ăn.
- **`apps/mobile`:** Ứng dụng di động chuyên biệt cho giao nhận & phụ huynh.
- **`packages/shared-types`:** Gom DTO dùng chung khi có ≥ 2 app tiêu thụ chung type TypeScript.
- **`infra`:** Docker Compose, Nginx reverse proxy, CI/CD & giám sát hệ thống (và chuyển DDL từ SQLite sang MySQL 8.0 bằng `database/schema.mysql.sql`).
