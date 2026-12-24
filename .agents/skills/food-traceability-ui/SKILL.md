---
name: food-traceability-ui
description: Design and build clean, consistent, secure, production-ready frontend interfaces (including login/auth screens, dashboards, tables, and parent portals) for the School Food Supply Chain Management, Monitoring & Traceability System using ReactJS/NextJS, TypeScript, Tailwind CSS, and shadcn/ui or Ant Design. Prevents generic "AI slop" UI, enforces login craft and frontend auth security hygiene, role-based UX, Vietnamese data resilience, strict typing, and accessibility.
---

# School Food Traceability & Management — Frontend UI/UX Skill

Use this skill whenever generating, editing, or reviewing frontend pages, dashboards, tables, forms, modals, charts, or parent-facing views for the **School Food Management, Monitoring & Traceability System**.

## 1. Tech Stack & Architecture Constraints

- **Languages:** Strict **TypeScript** (`strict: true`) + semantic HTML5 + CSS3. Never use `any`; define explicit `interface`/`type` for API responses, table rows, form payloads, and user roles.
- **Framework:** **ReactJS** (Vite/SPA for internal admin portals) or **Next.js App Router** (if public parent lookup / SEO pages are included).
- **Styling:** **Tailwind CSS** using design tokens (avoid arbitrary magic pixel values when a standard scale step works).
- **Component Libraries:** Prefer **shadcn/ui (Radix + Tailwind)** or **Ant Design** for complex data primitives (`Table`, `Form`, `Select`, `DatePicker`, `Modal`, `Drawer`, `Tabs`, `Toast`). Do **not** hand-code accessible dropdowns, date pickers, or paginated data tables from scratch.
- **Icons:** Use `lucide-react` (or `@ant-design/icons` if the project uses Ant Design) with consistent stroke width and sizing (`16px` inline, `20px` toolbar/nav). **Never use emojis as UI icons.**

## 2. Two-Tier Density & Role-Based UX

This system serves distinct user groups. Match the layout density and tone to the active role:

| Mode | Target Roles | Density & Layout | Primary Components |
| :--- | :--- | :--- | :--- |
| **Operational / Admin** | Cơ quan quản lý, Ban giám hiệu, Nhà cung cấp, Nhân viên kho/bếp, Đơn vị giám sát | **Medium–High density.** Fixed left sidebar + top bar with role badge & school/period filter. Compact tables with sticky headers, search, status tabs, and quick actions. | Data Tables, KPI Stat Cards, Multi-step Forms, Approval Drawers, Audit Timelines, Charts |
| **Parent / Public** | Phụ huynh học sinh | **Low–Medium density (Mobile-first).** Generous whitespace, larger readable text (`15px–16px` body), card-based daily menus with clear meal photos, ingredient origin chips, and simple feedback/rating flow. | Daily Menu Cards, Meal Photo Gallery, Traceability Timeline, Notification List, Rating Form |

## 3. Design System & Anti-AI-Slop Rules

### Visual Identity — Light iOS Frosted Glass over Animated Emerald Backdrop
- **Unified Animated Emerald Backdrop:** Full-bleed lively emerald/teal/mint aurora backdrop (`<EmeraldAmbientBackdrop />`) with subtle meal photography, drifting luminous depth orbs, dot grid texture, and animated SVG supply-chain traceability paths (respecting `prefers-reduced-motion`).
- **Light iOS Frosted Surfaces + Black Text (Everywhere):** Login sheet, brand card, sidebar, top bar, mobile bottom tab bar, content sheets, modals, and drawers all use **translucent light frosted glass** (`bg-white/[0.72–0.84]`, `backdrop-blur-xl/2xl`, crisp white inner top highlight) paired with **high-contrast black/dark-slate text (`#0F172A` / `text-slate-950`)** so the animated emerald wallpaper gently glows through while every label, table cell, and number remains razor sharp (`>= 4.5:1`).
- **Tactile Press & Transition Animations:** Interactive buttons, links, switches, and nav items apply smooth spring-scale press feedback (`active:scale-[0.955]`), subtle click ripple (`.fo-press-fx`), section transitions (`.animate-fo-page-enter`), and modal/drawer open/close transitions.
- **Multi-Device Responsive First:** Support phone (`375px–430px` with `min-h-dvh`, safe-area insets, `16px` input text to prevent iOS auto-zoom, and floating frosted bottom tab bar), tablet (`768px–1024px`), laptop (`1280px–1440px`), and widescreen (`1536px+` ergonomic max-width container).
- **Primary Brand Color:** Fresh Emerald (`#15803D` / `#16A34A` / `#22C55E` subtle highlight gradient) for active navigation pills, primary CTAs, and focus states.
- **Semantic Status Colors (always pair color + text label + icon, soft pill shape):**
  - **Hợp lệ / Đã tiếp nhận / Đạt chuẩn:** Green (`#15803D` text on `#DCFCE7` tint)
  - **Đang vận chuyển / Đang xử lý / Chờ duyệt:** Blue (`#1D4ED8` text on `#DBEAFE` tint)
  - **Cần rà soát / Sắp hết hạn / Cảnh báo AI:** Amber (`#B45309` text on `#FEF3C7` tint)
  - **Bất thường / Từ chối / Sai lệch chứng từ:** Red (`#B91C1C` text on `#FEE2E2` tint)
- **Typography:** Soft, rounded, Vietnamese-friendly sans-serif **`Plus Jakarta Sans`** (fallback `-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Be Vietnam Pro', sans-serif`) with `font-semibold` headings (`tracking-[-0.02em]`) and `tabular-nums` for all quantities, weights, prices, batch codes, and KPI figures.

### Strictly Forbidden ("AI Slop" Blocklist)
- **NO** default purple-to-blue gradients, neon cyberpunk glows, or illegible ultra-sheer glass behind dense multi-column data tables.
- **NO** wrapping every icon inside identical pastel circular badges.
- **NO** using emojis (✅, ⚠️, 📦, 🍎) in place of real SVG icons or status badges.
- **NO** filler marketing copy (*"Unlock the power of..."*, *"Smart seamless experience"*). Write concise, real Vietnamese domain labels.
- **NO** fake flat-grid layouts where every card is the exact same size with identical padding—establish clear visual hierarchy (primary summary → actionable alerts → detailed table).
- **NO** cluttered login pages with dark banner headers, wall-of-cards role pickers, or exposed credentials/hints anywhere in the UI.
- **NO** marketing fluff inside auth screens (avoid feature-card spam or fake metrics on `/login`).

## 4. Domain-Specific UI Patterns

### A. Data Tables (Lô hàng, Đơn hàng, Kho hàng, Trường học, Nhà cung cấp)
- Always include **Search**, **Status Filter**, **Date/School Filter**, and **Pagination** in a unified toolbar above the table.
- Support **Vietnamese long text gracefully without unnecessary ellipsis (`...`):** prefer multi-line balanced wrapping (`break-words`, `leading-snug`, `text-balance`), generous `min-w`/`max-w` on table columns with `align-top` row alignment, equal-height card grids (`flex flex-col h-full justify-between`), and horizontal scroll (`overflow-x-auto`) on narrow screens. Reserve `whitespace-nowrap` strictly for compact fixed tokens (codes, dates, quantities, currency, status badges, short action buttons, and mobile bottom tab labels).
- Format dates consistently as `DD/MM/YYYY` (and `DD/MM/YYYY HH:mm` for logs/deliveries).
- Format quantities with units (`kg`, `g`, `lít`, `suất`, `lô`) and currency as `VND` (`1.250.000 ₫`).
- Action columns stay pinned/right-aligned with clear labels or icon buttons + tooltips (`Xem chi tiết`, `Sửa`, `Kiểm tra chứng từ`).

### B. Forms & Modals (Nhập kho, Tạo đơn, Lên thực đơn, Phản hồi)
- Group related fields logically (use multi-column grids only on desktop; single column on mobile).
- Clearly mark required fields (`*`) and display **inline Vietnamese validation errors** directly under the field.
- Always confirm destructive or irreversible actions (`Xóa lô hàng`, `Từ chối giao nhận`, `Khóa tài khoản`) with a confirmation modal stating the exact item name/code.
- Include explicit primary (`Lưu`, `Xác nhận tiếp nhận`) and secondary (`Hủy`) buttons; disable submit + show spinner while submitting to prevent duplicate API calls.

### C. Traceability & AI Monitoring States
- Represent supply chain flow (**Trang trại/Nhà cung cấp → Kiểm định → Vận chuyển → Bếp ăn trường → Bữa ăn học sinh**) as a crisp vertical or horizontal **Timeline / Stepper** showing timestamp, responsible person/role, and attached documents/photos.
- For **AI document verification & anomaly alerts**, clearly indicate AI confidence/status (`Hợp lệ`, `Đang phân tích`, `Cảnh báo bất thường`) and provide a clear human action (`Xác nhận đúng`, `Yêu cầu kiểm tra lại`). Never hide errors behind a color dot alone.

### D. Authentication & Login Screen (`/login`)
Treat the login page as a high-trust public gateway for schools, regulators, suppliers, and parents—not an internal admin dump.
- **Layout & Composition:**
  - Use `<EmeraldAmbientBackdrop />` as the unified full-bleed animated emerald canvas (`min-h-screen relative overflow-hidden bg-[#0F241C]`). **Avoid harsh vertical 50/50 splits** separating a dark wall from a white slab.
  - **iOS Light Frosted Glass Login Sheet:** On desktop (`lg:`), place the brand identity (logo mark + system name + concise headline + at most 3 trust highlights) inside a luminous light frosted panel beside the login card (`.fo-glass-light`, `rounded-[32px]`, crisp black text `text-slate-950`, `max-w-[430px]`). On mobile (`375px–767px`), keep the same animated emerald backdrop with a compact frosted brand header above the login sheet and `16px` input text to prevent iOS Safari auto-zoom.
- **Form Craft & Ergonomics:**
  - Only essential fields: **Tên đăng nhập hoặc Email** and **Mật khẩu** (soft `rounded-[16px]` translucent wells with `UserRound` / `Lock` icons), plus an iOS-style **switch toggle (`role="switch"`)** for `Ghi nhớ đăng nhập`.
  - Include a **show/hide password toggle** (`Eye` / `EyeOff` from `lucide-react` with `aria-label="Hiện mật khẩu"` / `"Ẩn mật khẩu"`).
  - Use **neutral, realistic placeholders** (`ten.dang.nhap@donvi.vn`, `Nhập mật khẩu`) — **never** put real usernames, real passwords, or `(VD: Fo@2026)` inside placeholders or helper text.
  - Proper input height (`h-12`), clear emerald focus glow, full-width primary button (`rounded-[16px]`, emerald gradient with subtle top highlight) with loading spinner and disabled state during submission.
  - Display authentication failures in a single calm frosted `role="alert"` banner above the form using safe, generic Vietnamese copy (*"Tên đăng nhập hoặc mật khẩu không chính xác."*)—never reveal whether the account exists or leak backend stack traces.
  - Support `Enter` key submission, `autoComplete="username"` and `autoComplete="current-password"`, and inline validation beneath empty/invalid fields.

## 5. Frontend Security & Authentication Hygiene (Mandatory)

Never sacrifice security for demo convenience in frontend code or UI components.
- **Strictly NO credentials in the FE:** Never hardcode, display, hint at, or fetch real/demo usernames, emails, passwords, or `demoPasswordHint` values in JSX, TypeScript constants, placeholders, tooltips, modals, comments, or client-side bundles.
- **Strictly NO account-enumeration / demo-login UI:**
  - Never render a list of user accounts or "Chọn nhanh 1 trong 8 đối tượng" cards on the login screen.
  - Never build a "Đổi nhanh tài khoản" (role switcher) modal in `AppShell` that auto-logs in or switches roles without real re-authentication.
  - Never call unauthenticated endpoints that expose user lists or password hints (e.g., `/api/auth/demo-accounts`).
- **Proper session handling:** Never treat raw `userId`, `username`, or `role` stored in `localStorage` or sent via client-editable headers (e.g., `x-user-id`) as proof of authentication. Rely on server-issued **`HttpOnly; SameSite` session cookies** (or short-lived signed tokens handled securely) and validate permissions on every backend route.
- **Where test/seed accounts belong:** Keep seeded development accounts strictly in backend/database documentation (`database/README.md`, `seed.sql` comments) or CLI setup docs—never inside `apps/web/`.
- **Error message safety:** Never expose SQL errors, internal paths, token contents, or account existence details in login/auth error UI.

## 6. Mandatory Async UI States

Every data-driven page, table, or widget **must** implement all 4 states:
1. **Loading:** Skeleton loaders matching the layout shape (or table loading spinner in Ant Design).
2. **Success:** Crisp, properly aligned data with clear visual hierarchy.
3. **Empty:** Friendly icon, short Vietnamese explanation (*"Chưa có lô hàng nào trong khoảng thời gian này"*), and a primary next action button if the user has permission (*"+ Tạo lô hàng mới"*).
4. **Error:** Clear error message with a **Thử lại** (Retry) button. Never leave a blank screen or silent console failure.

## 7. TypeScript & Code Quality Guidelines

- Co-locate or organize shared types cleanly under `src/types/` (e.g., `role.ts`, `batch.ts`, `order.ts`, `menu.ts`, `api.ts`).
- Separate API fetching logic (`src/services/` or `src/api/`) from UI components.
- Use reusable status badge mappings (`Record<BatchStatus, { label: string; color: string; icon: LucideIcon }>`) instead of repeating `if/else` or `switch` blocks across pages.
- Keep components focused and modular; split large pages into `Toolbar`, `Table`, `FormModal`, and `DetailDrawer`.
- Respect **RBAC (Role-Based Access Control)**: hide or disable actions a role is not permitted to execute (and never rely solely on UI hiding for security).

## 8. Pre-Completion Verification Checklist

Before finishing any UI task, verify every item:
- [ ] **No `any` types** and all API/form props are strictly typed in TypeScript.
- [ ] **No AI slop:** neutral light canvas, emerald/sage accent, no purple gradients, no emojis as icons.
- [ ] **Login UI quality:** light iOS frosted glass over animated emerald backdrop with crisp black text, `<= 430px` login sheet, iOS switch toggle, password show/hide toggle, no banner clutter or card soup.
- [ ] **Auth & security hygiene:** zero hardcoded/displayed usernames, passwords, `demoPasswordHint`, account-picker cards, quick-switch bypass modals, or `x-user-id` auth assumptions in FE code.
- [ ] **Contrast & Readability:** text/background contrast meets WCAG AA (`>= 4.5:1`), numbers use `tabular-nums`.
- [ ] **All 4 states handled:** Loading, Success, Empty, and Error.
- [ ] **Vietnamese text tested:** long supplier/school/ingredient names do not break table layout or button widths.
- [ ] **Responsive check:** works cleanly on desktop (`1280px+`) for admin screens and mobile (`375px–430px`) for login/parent/delivery screens.
- [ ] **Plan & tracker updated:** every newly developed, modified, or removed feature is recorded in `DEVELOPMENT_PLAN.md` (`- [ ]` / `- [x]` / `~~strikethrough~~` for removed features).
- [ ] **Accessibility:** interactive buttons have visible focus rings, form inputs have labels, and icon-only buttons include `aria-label`/tooltips.
