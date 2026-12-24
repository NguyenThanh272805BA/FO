# GEMINI.md — Dự án FO (Hệ thống Quản lý, Giám sát & Truy xuất Nguồn gốc Thực phẩm Trường học)

## Tổng quan kiến trúc (Modular Monorepo + SQLite DB)
```text
D:\FO
├── .agents/skills/food-traceability-ui/SKILL.md   # Skill UI/UX & bảo mật FE chính thức
├── apps/web/                                      # React + Vite + Strict TS + Tailwind CSS (port 5173, proxy /api -> 4000)
├── services/backend-api/                          # Express + Strict TS + node:sqlite (port 4000)
├── database/
│   ├── fo.sqlite                                  # File DB SQLite kết nối trực tiếp Backend API
│   ├── schema.sql                                 # Lược đồ 16 bảng chuẩn hóa (SQLite 3)
│   ├── schema.mysql.sql                           # Lược đồ DDL tương thích MySQL 8.0
│   └── seed.sql                                   # Dữ liệu mẫu dev/test (chỉ dùng phía DB)
├── docs/ARCHITECTURE.md                           # Tài liệu tổng hợp duy nhất của dự án
└── scripts/dev.mjs                                # Script khởi chạy đồng thời API + Web
```

## Quy tắc bắt buộc cho Agent trong Antigravity IDE
1. Luôn tuân thủ skill `.agents/skills/food-traceability-ui/SKILL.md` khi thiết kế hoặc chỉnh sửa giao diện (Light iOS frosted glass, chữ đen rõ nét, nền động `EmeraldAmbientBackdrop`, `Plus Jakarta Sans`, animation bấm, responsive đa thiết bị).
2. **Strict TypeScript**: `strict: true`, tuyệt đối không dùng `any`.
3. **Không hardcode dữ liệu / tài khoản ở FE**: Mọi dữ liệu phải đi qua `apps/web/src/services/foodSupplyService.ts` → REST API `/api/*` → `D:\FO\database\fo.sqlite`. Xác thực dùng cookie `HttpOnly` (`fo_session`), tuyệt đối không gửi `x-user-id` hay lộ mật khẩu/gợi ý tài khoản trên UI.
4. **Cập nhật kế hoạch phát triển sống (`DEVELOPMENT_PLAN.md`)**: Mỗi khi phát triển tính năng mới, chỉnh sửa hoặc gỡ bỏ tính năng, bắt buộc cập nhật [DEVELOPMENT_PLAN.md](.agents/skills/food-traceability-ui/DEVELOPMENT_PLAN.md) — dùng `- [ ]` cho mục chưa làm, đánh dấu `- [x]` khi hoàn thành, và dùng gạch ngang `~~...~~` kèm ngày/lý do nếu tính năng bị xóa hoặc hủy.
5. **Không tạo thêm README rời rạc**: Mọi cập nhật kiến trúc, API, DB hoặc hướng dẫn chạy gom về `docs/ARCHITECTURE.md` (và đồng bộ vào tài liệu Word khi cần).
6. **Lệnh chạy tại gốc `D:\FO`**:
   - Chạy đồng thời Backend + Frontend: `npm run dev`
   - Quản trị DB: `npm run db:init`, `npm run db:seed`, `npm run db:reset`
   - Kiểm tra kiểu & build toàn Monorepo: `npm run typecheck`, `npm run build`
