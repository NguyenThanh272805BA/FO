-- ============================================================================
-- FO System — School Food Management, Monitoring & Traceability Database
-- Engine: SQLite 3 (Native Node.js node:sqlite compatible)
-- Normalized 22-Table Schema Supporting 8 User Roles, RBAC, Inventory, Audit & AI
-- File: D:\FO\database\schema.sql
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. Vai trò & phân quyền RBAC (8 đối tượng)
CREATE TABLE IF NOT EXISTS roles (
  code TEXT PRIMARY KEY,
  label TEXT NOT NULL,
  ux_mode TEXT NOT NULL CHECK (ux_mode IN ('operational', 'field_mobile', 'parent')),
  default_section TEXT NOT NULL,
  goal_hint TEXT NOT NULL,
  permissions_json TEXT NOT NULL,
  allowed_sections_json TEXT NOT NULL
);

-- 2. Trường học
CREATE TABLE IF NOT EXISTS schools (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  address TEXT NOT NULL,
  district TEXT NOT NULL,
  student_count INTEGER NOT NULL DEFAULT 0 CHECK (student_count >= 0),
  kitchen_capacity INTEGER NOT NULL DEFAULT 0 CHECK (kitchen_capacity >= 0),
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 3. Nhà cung cấp
CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  tax_code TEXT NOT NULL UNIQUE,
  address TEXT NOT NULL,
  phone TEXT NOT NULL,
  certifications_json TEXT NOT NULL DEFAULT '[]',
  certifications_detail_json TEXT NOT NULL DEFAULT '[]',
  active_schools INTEGER NOT NULL DEFAULT 0,
  compliance_rate REAL NOT NULL DEFAULT 100.0,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'WARNING', 'SUSPENDED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 4. Tài khoản người dùng (8 đối tượng — mật khẩu băm scrypt có salt riêng)
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  role_code TEXT NOT NULL REFERENCES roles(code) ON UPDATE CASCADE,
  organization_name TEXT NOT NULL,
  school_id TEXT REFERENCES schools(id) ON DELETE SET NULL,
  supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
  vehicle_plate TEXT,
  child_class_info TEXT,
  session_version INTEGER NOT NULL DEFAULT 1,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'LOCKED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 5. Danh mục thực phẩm chuẩn
CREATE TABLE IF NOT EXISTS food_categories (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  storage_temp_min REAL,
  storage_temp_max REAL,
  min_shelf_life_days INTEGER NOT NULL DEFAULT 1 CHECK (min_shelf_life_days >= 1),
  default_unit TEXT NOT NULL CHECK (default_unit IN ('kg', 'lít', 'suất', 'lô'))
);

-- 6. Kho hàng & điểm lưu mẫu tại trường học
CREATE TABLE IF NOT EXISTS warehouses (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  storage_type TEXT NOT NULL CHECK (storage_type IN ('COLD', 'DRY', 'SAMPLE_24H')),
  current_temp_c REAL,
  humidity_percent REAL,
  manager_name TEXT NOT NULL,
  last_checked_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'NORMAL' CHECK (status IN ('NORMAL', 'WARNING'))
);

-- 7. Đơn hàng cung ứng
CREATE TABLE IF NOT EXISTS purchase_orders (
  id TEXT PRIMARY KEY,
  order_code TEXT NOT NULL UNIQUE,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE RESTRICT,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  delivery_date TEXT NOT NULL,
  item_count INTEGER NOT NULL CHECK (item_count > 0),
  total_amount_vnd INTEGER NOT NULL CHECK (total_amount_vnd >= 0),
  notes TEXT,
  status TEXT NOT NULL CHECK (status IN ('PENDING', 'APPROVED', 'DELIVERING', 'COMPLETED', 'REJECTED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 8. Chi tiết mặt hàng trong đơn đặt hàng
CREATE TABLE IF NOT EXISTS order_items (
  id TEXT PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES purchase_orders(id) ON DELETE CASCADE,
  category_id TEXT REFERENCES food_categories(id) ON DELETE SET NULL,
  food_name TEXT NOT NULL,
  quantity REAL NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL CHECK (unit IN ('kg', 'lít', 'suất', 'lô')),
  unit_price_vnd INTEGER NOT NULL CHECK (unit_price_vnd >= 0),
  line_total_vnd INTEGER NOT NULL CHECK (line_total_vnd >= 0)
);

-- 9. Lô hàng thực phẩm
CREATE TABLE IF NOT EXISTS food_batches (
  id TEXT PRIMARY KEY,
  batch_code TEXT NOT NULL UNIQUE,
  food_name TEXT NOT NULL,
  category_id TEXT NOT NULL REFERENCES food_categories(id) ON DELETE RESTRICT,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE RESTRICT,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE RESTRICT,
  warehouse_id TEXT REFERENCES warehouses(id) ON DELETE SET NULL,
  order_id TEXT REFERENCES purchase_orders(id) ON DELETE SET NULL,
  assigned_delivery_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  origin_location TEXT NOT NULL,
  quantity REAL NOT NULL CHECK (quantity > 0),
  remaining_quantity REAL NOT NULL DEFAULT 0 CHECK (remaining_quantity >= 0),
  unit TEXT NOT NULL CHECK (unit IN ('kg', 'lít', 'suất', 'lô')),
  total_value_vnd INTEGER NOT NULL CHECK (total_value_vnd >= 0),
  temperature_c REAL,
  received_date TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('VALID', 'IN_TRANSIT', 'REVIEW_NEEDED', 'ANOMALY')),
  certificate_number TEXT NOT NULL,
  attachment_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 10. Kết quả kiểm tra chứng từ & cảnh báo bất thường AI
CREATE TABLE IF NOT EXISTS ai_verifications (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL UNIQUE REFERENCES food_batches(id) ON DELETE CASCADE,
  ai_status TEXT NOT NULL CHECK (ai_status IN ('VERIFIED', 'ANALYZING', 'WARNING', 'REJECTED')),
  confidence INTEGER NOT NULL CHECK (confidence BETWEEN 0 AND 100),
  summary TEXT NOT NULL,
  mismatch_label TEXT,
  expected_value TEXT,
  detected_value TEXT,
  inspector_note TEXT,
  reviewed_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 11. Nhật ký vận chuyển, giao nhận & truy xuất nguồn gốc
CREATE TABLE IF NOT EXISTS traceability_steps (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES food_batches(id) ON DELETE CASCADE,
  step_order INTEGER NOT NULL,
  stage_name TEXT NOT NULL,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  event_time TEXT NOT NULL,
  location TEXT NOT NULL,
  notes TEXT NOT NULL,
  document_code TEXT,
  attachment_url TEXT,
  status TEXT NOT NULL CHECK (status IN ('COMPLETED', 'IN_PROGRESS', 'ALERT'))
);

-- 12. Lịch sử đo nhiệt độ & độ ẩm kho theo thời gian
CREATE TABLE IF NOT EXISTS warehouse_check_logs (
  id TEXT PRIMARY KEY,
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  temperature_c REAL NOT NULL,
  humidity_percent REAL NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('NORMAL', 'WARNING')),
  checked_by TEXT NOT NULL,
  notes TEXT,
  checked_at TEXT NOT NULL
);

-- 13. Biến động tồn kho nhập / xuất nấu ăn thực tế
CREATE TABLE IF NOT EXISTS inventory_movements (
  id TEXT PRIMARY KEY,
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  batch_id TEXT NOT NULL REFERENCES food_batches(id) ON DELETE CASCADE,
  movement_type TEXT NOT NULL CHECK (movement_type IN ('IN', 'OUT_COOKING', 'ADJUST')),
  quantity REAL NOT NULL CHECK (quantity > 0),
  unit TEXT NOT NULL CHECK (unit IN ('kg', 'lít', 'suất', 'lô')),
  actor_name TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL
);

-- 14. Thực đơn hằng ngày
CREATE TABLE IF NOT EXISTS daily_menus (
  id TEXT PRIMARY KEY,
  menu_date TEXT NOT NULL,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  grade_group TEXT NOT NULL,
  total_servings INTEGER NOT NULL CHECK (total_servings > 0),
  kitchen_supervisor TEXT NOT NULL,
  sample_saved_at TEXT NOT NULL,
  dispatch_time TEXT NOT NULL DEFAULT '11:15',
  sample_cabinet_temp_c REAL DEFAULT 3.8,
  meal_photo_url TEXT,
  ai_meal_review_json TEXT,
  status TEXT NOT NULL DEFAULT 'PUBLISHED' CHECK (status IN ('DRAFT', 'PUBLISHED'))
);

-- 15. Món ăn trong thực đơn
CREATE TABLE IF NOT EXISTS meal_dishes (
  id TEXT PRIMARY KEY,
  menu_id TEXT NOT NULL REFERENCES daily_menus(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  meal_period TEXT NOT NULL CHECK (meal_period IN ('Bữa trưa', 'Bữa phụ chiều')),
  calories INTEGER NOT NULL CHECK (calories >= 0),
  protein_g INTEGER NOT NULL DEFAULT 0,
  carbs_g INTEGER NOT NULL DEFAULT 0,
  fat_g INTEGER NOT NULL DEFAULT 0,
  image_url TEXT NOT NULL,
  description TEXT NOT NULL
);

-- 16. Nguyên liệu món ăn & liên kết mã lô truy xuất
CREATE TABLE IF NOT EXISTS dish_ingredients (
  id TEXT PRIMARY KEY,
  dish_id TEXT NOT NULL REFERENCES meal_dishes(id) ON DELETE CASCADE,
  batch_id TEXT REFERENCES food_batches(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  origin_farm TEXT NOT NULL,
  batch_code TEXT NOT NULL,
  verified_standard TEXT NOT NULL
);

-- 17. Thông báo bếp ăn gửi phụ huynh
CREATE TABLE IF NOT EXISTS parent_notifications (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('INFO', 'GOOD', 'ALERT')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 18. Đánh dấu đã đọc thông báo của phụ huynh
CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id TEXT NOT NULL REFERENCES parent_notifications(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at TEXT NOT NULL,
  PRIMARY KEY (notification_id, user_id)
);

-- 19. Phản hồi & đánh giá bữa ăn của phụ huynh (kèm trả lời 2 chiều từ trường/bếp)
CREATE TABLE IF NOT EXISTS parent_feedbacks (
  id TEXT PRIMARY KEY,
  menu_id TEXT NOT NULL REFERENCES daily_menus(id) ON DELETE CASCADE,
  parent_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  parent_name TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL,
  reply_text TEXT,
  replied_by TEXT,
  replied_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 20. Thống kê tổng hợp theo ngày
CREATE TABLE IF NOT EXISTS daily_supply_metrics (
  metric_date TEXT PRIMARY KEY,
  day_label TEXT NOT NULL,
  valid_count INTEGER NOT NULL DEFAULT 0,
  in_transit_count INTEGER NOT NULL DEFAULT 0,
  alert_count INTEGER NOT NULL DEFAULT 0
);

-- 21. Bộ đếm mã định danh đơn điệu (tránh trùng mã khi xóa bản ghi)
CREATE TABLE IF NOT EXISTS sequence_counters (
  counter_key TEXT PRIMARY KEY,
  current_value INTEGER NOT NULL DEFAULT 0
);

-- 22. Nhật ký kiểm toán hệ thống (Audit Logs)
CREATE TABLE IF NOT EXISTS audit_logs (
  id TEXT PRIMARY KEY,
  actor_user_id TEXT,
  actor_name TEXT NOT NULL,
  actor_role TEXT NOT NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  school_id TEXT,
  details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role_code);
CREATE INDEX IF NOT EXISTS idx_batches_school ON food_batches(school_id);
CREATE INDEX IF NOT EXISTS idx_batches_supplier ON food_batches(supplier_id);
CREATE INDEX IF NOT EXISTS idx_batches_delivery ON food_batches(assigned_delivery_user_id);
CREATE INDEX IF NOT EXISTS idx_batches_status ON food_batches(status);
CREATE INDEX IF NOT EXISTS idx_batches_expiry ON food_batches(expiry_date);
CREATE INDEX IF NOT EXISTS idx_traceability_batch ON traceability_steps(batch_id, step_order);
CREATE INDEX IF NOT EXISTS idx_orders_school ON purchase_orders(school_id);
CREATE INDEX IF NOT EXISTS idx_orders_supplier ON purchase_orders(supplier_id);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_wh_logs_wh ON warehouse_check_logs(warehouse_id, checked_at DESC);
CREATE INDEX IF NOT EXISTS idx_inv_movements_wh ON inventory_movements(warehouse_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_menus_school_date ON daily_menus(school_id, menu_date DESC);
CREATE INDEX IF NOT EXISTS idx_audit_created ON audit_logs(created_at DESC);
