# FO — Hệ thống Quản lý, Giám sát & Truy xuất Nguồn gốc Thực phẩm Trường học

Nền tảng quản lý chuỗi cung ứng thực phẩm bán trú khép kín từ nhà cung cấp, vận chuyển lạnh, kiểm thực 3 bước tại bếp ăn cho tới thực đơn hằng ngày và tra cứu nguồn gốc công khai bằng mã QR cho phụ huynh.

---

## Tính năng chính

- **Phân quyền 8 nhóm người dùng:** Quản trị hệ thống, Cơ quan quản lý, Đơn vị giám sát, Ban giám hiệu, Nhân viên bếp ăn, Nhà cung cấp, Nhân viên giao hàng và Phụ huynh học sinh.
- **Chuỗi cung ứng & truy xuất khép kín 5 chặng:** Đặt hàng nhiều mặt hàng → Xuất lô gắn mã QR chuẩn ISO/IEC 18004 → Kiểm định & đối soát chứng từ → Vận chuyển lạnh → Kiểm thực 3 bước, nhập kho & xuất nấu ưu tiên hạn gần trước.
- **Trang tra cứu QR công khai:** Quét mã xem trực tiếp hành trình lô hàng tại `/trace/:batchCode` không cần đăng nhập.
- **Thực đơn đa ngày & tương tác phụ huynh:** Gắn nhiều lô nguyên liệu cho từng món, đăng ảnh khay ăn, giờ chia suất, nhiệt độ tủ lưu mẫu 24h, đánh dấu đã đọc thông báo và trao đổi phản hồi hai chiều.
- **Báo cáo & cảnh báo thông minh:** Lọc báo cáo theo kỳ, xuất tệp Excel/CSV UTF-8, in/lưu PDF, phân tích bất thường chuỗi cung ứng, chấm điểm rủi ro nhà cung cấp và lịch sử thao tác hệ thống.
- **Bảo mật phía máy chủ:** Mật khẩu băm Salted `scrypt`, phiên đăng nhập cookie `HttpOnly` ký HMAC-SHA256 kèm cơ chế thu hồi phiên (`session_version`), giới hạn đăng nhập sai (`429`), phân quyền RBAC & cô lập phạm vi dữ liệu chống IDOR, kiểm tra magic bytes khi tải tệp.
- **Giao diện đồng bộ đa thiết bị:** Phong cách kính mờ sáng trên nền xanh ngọc động, font `Plus Jakarta Sans`, tiếng Việt tự nhiên, hiển thị xuống dòng đồng đều trên Desktop, Tablet và Mobile.

---

## Cấu trúc thư mục

```text
FO/
├── apps/web/                   # React 19 + Vite + Strict TS + Tailwind CSS (cổng 5173)
├── services/backend-api/       # Express 5 + Strict TS + node:sqlite (cổng 4000)
│   ├── src/                    # Auth, DB migration, repositories, services, server
│   ├── tests/                  # Kiểm thử tích hợp tự động (node:test)
│   └── .env.example            # Mẫu cấu hình biến môi trường backend
├── database/
│   ├── schema.sql              # Lược đồ 22 bảng chuẩn hóa (SQLite 3)
│   ├── schema.mysql.sql        # Lược đồ DDL tương thích MySQL 8.0
│   └── seed.sql                # Dữ liệu mẫu phục vụ phát triển cục bộ
├── docs/
│   ├── ARCHITECTURE.md         # Tài liệu kỹ thuật tổng hợp
│   └── Tai_Lieu_Thiet_Ke_He_Thong_FO.docx
├── scripts/dev.mjs             # Script khởi chạy song song Backend + Frontend
├── .agents/skills/             # Quy chuẩn giao diện & kế hoạch phát triển sống
└── package.json                # Cấu hình npm workspaces
```

---

## Yêu cầu môi trường

- **Node.js** `>= 22` (có sẵn `node:sqlite`)
- **npm** `>= 10`

---

## Hướng dẫn cài đặt & chạy cục bộ

1. **Cài đặt thư viện**
   ```bash
   npm install
   ```

2. **Cấu hình biến môi trường Backend (tùy chọn khi chạy dev)**
   Sao chép `services/backend-api/.env.example` thành `services/backend-api/.env` và cập nhật `SESSION_SECRET` bằng chuỗi ngẫu nhiên tối thiểu 32 ký tự:
   ```env
   PORT=4000
   DB_PATH=../../database/fo.sqlite
   CORS_ORIGIN=http://localhost:5173
   SESSION_SECRET=<chuoi-ngau-nhien-toi-thieu-32-ky-tu>
   ```

3. **Khởi tạo cơ sở dữ liệu & nạp dữ liệu mẫu dev**
   ```bash
   npm run db:init
   npm run db:seed
   ```
   > Danh sách tài khoản kiểm thử nội bộ chỉ nằm trong `database/seed.sql` (tách biệt hoàn toàn khỏi mã nguồn giao diện).

4. **Chạy đồng thời Backend API & Web Frontend**
   ```bash
   npm run dev
   ```
   - Giao diện Web: `http://localhost:5173`
   - Backend API: `http://localhost:4000` (Vite tự động proxy `/api` và `/uploads`)

---

## Các lệnh quản trị & kiểm thử

| Lệnh | Chức năng |
| :--- | :--- |
| `npm run dev` | Chạy song song Backend API (`4000`) và Web Frontend (`5173`) |
| `npm run dev:api` | Chỉ chạy Backend API |
| `npm run dev:web` | Chỉ chạy Web Frontend |
| `npm run db:init` | Khởi tạo `database/fo.sqlite` theo `schema.sql` |
| `npm run db:seed` | Nạp dữ liệu mẫu từ `database/seed.sql` |
| `npm run db:reset` | Đặt lại cơ sở dữ liệu trắng để kiểm thử |
| `npm run typecheck` | Kiểm tra Strict TypeScript toàn monorepo |
| `npm run build` | Kiểm tra kiểu và build production cả Backend & Frontend |
| `npm test` | Chạy bộ kiểm thử tích hợp API & bảo mật trên DB tạm độc lập |

---

## Bảo mật & tệp được ẩn qua `.gitignore`

Các tệp không đưa lên kho mã nguồn: `node_modules/`, `dist/`, `build/`, `.env` / `.env.*` (giữ `.env.example`), `database/*.sqlite*`, `database/uploads/`, `*.log`, `.vscode/` (giữ `tasks.json`), tệp tạm Office và tài liệu tham chiếu nội bộ.

---

## Tài liệu dự án

- Tài liệu kỹ thuật tổng hợp: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md)
- Tài liệu thiết kế, kiểm thử & ảnh demo (Word): [docs/Tai_Lieu_Thiet_Ke_He_Thong_FO.docx](docs/Tai_Lieu_Thiet_Ke_He_Thong_FO.docx)
- Kế hoạch phát triển sống: [.agents/skills/food-traceability-ui/DEVELOPMENT_PLAN.md](.agents/skills/food-traceability-ui/DEVELOPMENT_PLAN.md)
