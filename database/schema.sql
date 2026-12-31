-- ============================================================================
-- FO System — School Food Management, Monitoring & Traceability Database
-- Engine: SQLite 3 (Native Node.js node:sqlite compatible)
-- Normalized 43-Table Schema Supporting 8 User Roles, RBAC, Meal Planner, Finance, Governance, IoT, Channels, SSE Telemetry, Integrity Ledger, War-Room, E-Procurement & Audit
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
  lat REAL DEFAULT 21.0285,
  lng REAL DEFAULT 105.8542,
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
  lat REAL DEFAULT 21.0800,
  lng REAL DEFAULT 105.8000,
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
  line_total_vnd INTEGER NOT NULL CHECK (line_total_vnd >= 0),
  delivered_quantity REAL NOT NULL DEFAULT 0 CHECK (delivered_quantity >= 0),
  rejected_quantity REAL NOT NULL DEFAULT 0 CHECK (rejected_quantity >= 0),
  discrepancy_note TEXT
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
  accepted_quantity REAL,
  rejected_quantity REAL NOT NULL DEFAULT 0 CHECK (rejected_quantity >= 0),
  rejection_reason TEXT,
  unit TEXT NOT NULL CHECK (unit IN ('kg', 'lít', 'suất', 'lô')),
  total_value_vnd INTEGER NOT NULL CHECK (total_value_vnd >= 0),
  temperature_c REAL,
  received_date TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('VALID', 'IN_TRANSIT', 'REVIEW_NEEDED', 'ANOMALY')),
  is_recalled INTEGER NOT NULL DEFAULT 0 CHECK (is_recalled IN (0, 1)),
  recall_reason TEXT,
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

-- 23. Sổ Kiểm thực 3 bước theo Quyết định 1246/QĐ-BYT
CREATE TABLE IF NOT EXISTS kitchen_inspections (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  menu_id TEXT REFERENCES daily_menus(id) ON DELETE SET NULL,
  inspection_date TEXT NOT NULL,
  step_number INTEGER NOT NULL CHECK (step_number IN (1, 2, 3)),
  batch_id TEXT REFERENCES food_batches(id) ON DELETE SET NULL,
  dish_name TEXT,
  check_time TEXT NOT NULL,
  sensory_result TEXT NOT NULL CHECK (sensory_result IN ('PASS', 'FAIL')),
  temp_c REAL,
  hygiene_status TEXT NOT NULL DEFAULT 'PASS' CHECK (hygiene_status IN ('PASS', 'FAIL')),
  notes TEXT NOT NULL,
  inspector_name TEXT NOT NULL,
  approver_name TEXT,
  attachment_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 24. Sổ Lưu mẫu thức ăn 24 giờ theo từng món (QĐ 1246/QĐ-BYT)
CREATE TABLE IF NOT EXISTS food_samples (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  menu_id TEXT REFERENCES daily_menus(id) ON DELETE SET NULL,
  sample_date TEXT NOT NULL,
  dish_name TEXT NOT NULL,
  meal_period TEXT NOT NULL CHECK (meal_period IN ('Bữa trưa', 'Bữa phụ chiều')),
  weight_grams REAL NOT NULL CHECK (weight_grams > 0),
  seal_code TEXT NOT NULL,
  cabinet_temp_c REAL,
  sealed_at TEXT NOT NULL,
  sealed_by TEXT NOT NULL,
  destroy_due_at TEXT NOT NULL,
  destroyed_at TEXT,
  destroyed_by TEXT,
  status TEXT NOT NULL DEFAULT 'SEALED' CHECK (status IN ('SEALED', 'DESTROYED', 'INCIDENT_HELD')),
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 25. Lệnh thu hồi khẩn cấp & Truy vết sự cố lô hàng
CREATE TABLE IF NOT EXISTS batch_recalls (
  id TEXT PRIMARY KEY,
  recall_code TEXT NOT NULL UNIQUE,
  batch_id TEXT NOT NULL REFERENCES food_batches(id) ON DELETE CASCADE,
  batch_code TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('HIGH', 'CRITICAL')),
  reason TEXT NOT NULL,
  affected_schools_json TEXT NOT NULL DEFAULT '[]',
  affected_menus_json TEXT NOT NULL DEFAULT '[]',
  affected_classes_json TEXT NOT NULL DEFAULT '[]',
  locked_quantity REAL NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'RESOLVED')),
  initiated_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  initiated_by_name TEXT NOT NULL,
  resolution_note TEXT,
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 26. Hồ sơ học sinh & dị ứng thực phẩm
CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  student_code TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  class_name TEXT NOT NULL,
  grade_group TEXT NOT NULL,
  parent_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  allergens_json TEXT NOT NULL DEFAULT '[]',
  dietary_notes TEXT,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'INACTIVE')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 27. Quản lý tệp tải lên & phân tách quyền truy cập (PUBLIC vs PRIVATE)
CREATE TABLE IF NOT EXISTS uploaded_files (
  stored_name TEXT PRIMARY KEY,
  original_name TEXT NOT NULL,
  mime_type TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  visibility TEXT NOT NULL DEFAULT 'PRIVATE' CHECK (visibility IN ('PUBLIC', 'PRIVATE')),
  category TEXT NOT NULL DEFAULT 'DOCUMENT',
  uploaded_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  school_id TEXT REFERENCES schools(id) ON DELETE SET NULL,
  supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 28. Thư viện món ăn chuẩn & định lượng nguyên liệu / 100 suất
CREATE TABLE IF NOT EXISTS recipes (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL UNIQUE,
  school_id TEXT REFERENCES schools(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  meal_period TEXT NOT NULL CHECK (meal_period IN ('Bữa trưa', 'Bữa phụ chiều')),
  calories INTEGER NOT NULL CHECK (calories >= 0),
  protein_g INTEGER NOT NULL DEFAULT 0,
  carbs_g INTEGER NOT NULL DEFAULT 0,
  fat_g INTEGER NOT NULL DEFAULT 0,
  allergen_tags_json TEXT NOT NULL DEFAULT '[]',
  ingredients_per_100_json TEXT NOT NULL DEFAULT '[]',
  description TEXT NOT NULL,
  image_url TEXT NOT NULL DEFAULT '/images/meal-main.jpg',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 29. Chốt suất ăn bán trú hằng ngày (sĩ số - học sinh nghỉ phép)
CREATE TABLE IF NOT EXISTS meal_attendance (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  attendance_date TEXT NOT NULL,
  grade_group TEXT NOT NULL,
  enrolled_count INTEGER NOT NULL CHECK (enrolled_count >= 0),
  absent_count INTEGER NOT NULL DEFAULT 0 CHECK (absent_count >= 0),
  confirmed_servings INTEGER NOT NULL CHECK (confirmed_servings >= 0),
  unit_meal_budget_vnd INTEGER NOT NULL DEFAULT 35000 CHECK (unit_meal_budget_vnd >= 0),
  recorded_by TEXT NOT NULL,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (school_id, attendance_date, grade_group)
);

-- 30. Bảng giá hợp đồng theo Nhà cung cấp
CREATE TABLE IF NOT EXISTS supplier_price_contracts (
  id TEXT PRIMARY KEY,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  school_id TEXT REFERENCES schools(id) ON DELETE CASCADE,
  category_id TEXT REFERENCES food_categories(id) ON DELETE SET NULL,
  item_name TEXT NOT NULL,
  unit TEXT NOT NULL CHECK (unit IN ('kg', 'lít', 'suất', 'lô')),
  contract_price_vnd INTEGER NOT NULL CHECK (contract_price_vnd >= 0),
  effective_from TEXT NOT NULL,
  effective_to TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'EXPIRED')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 31. Hồ sơ pháp lý bếp ăn & Khám sức khỏe / tập huấn nhân viên
CREATE TABLE IF NOT EXISTS compliance_documents (
  id TEXT PRIMARY KEY,
  school_id TEXT REFERENCES schools(id) ON DELETE CASCADE,
  supplier_id TEXT REFERENCES suppliers(id) ON DELETE CASCADE,
  doc_type TEXT NOT NULL CHECK (doc_type IN ('ATTP_CERT', 'CONTRACT', 'STAFF_HEALTH', 'STAFF_TRAINING')),
  title TEXT NOT NULL,
  holder_name TEXT,
  doc_number TEXT NOT NULL,
  issued_date TEXT NOT NULL,
  expiry_date TEXT NOT NULL,
  attachment_url TEXT,
  notes TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 32. Sổ biên bản thanh tra định kỳ & đột xuất
CREATE TABLE IF NOT EXISTS inspection_audits (
  id TEXT PRIMARY KEY,
  audit_code TEXT NOT NULL UNIQUE,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  audit_type TEXT NOT NULL CHECK (audit_type IN ('PERIODIC', 'SURPRISE')),
  audit_date TEXT NOT NULL,
  inspector_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  inspector_name TEXT NOT NULL,
  checklist_json TEXT NOT NULL DEFAULT '[]',
  total_score INTEGER NOT NULL DEFAULT 0,
  max_score INTEGER NOT NULL DEFAULT 100,
  conclusion TEXT NOT NULL CHECK (conclusion IN ('PASS', 'CONDITIONAL', 'FAIL')),
  corrective_deadline TEXT,
  corrective_status TEXT NOT NULL DEFAULT 'NONE' CHECK (corrective_status IN ('NONE', 'OPEN', 'RESOLVED')),
  corrective_note TEXT,
  attachment_url TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 33. Yêu cầu đặt lại mật khẩu (không tiết lộ tài khoản tồn tại)
CREATE TABLE IF NOT EXISTS password_reset_requests (
  id TEXT PRIMARY KEY,
  user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  identifier_submitted TEXT NOT NULL,
  reason TEXT,
  status TEXT NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'COMPLETED', 'REJECTED')),
  handled_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  handled_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 34. Thiết bị cảm biến nhiệt độ IoT (xác thực qua khóa API băm SHA-256)
CREATE TABLE IF NOT EXISTS iot_sensors (
  id TEXT PRIMARY KEY,
  sensor_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  warehouse_id TEXT NOT NULL REFERENCES warehouses(id) ON DELETE CASCADE,
  api_key_hash TEXT NOT NULL,
  key_prefix TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'REVOKED')),
  last_reading_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 35. Cấu hình kênh thông báo ngoài (Email / Zalo OA / Webhook)
CREATE TABLE IF NOT EXISTS notification_channels (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  channel_type TEXT NOT NULL CHECK (channel_type IN ('EMAIL', 'ZALO_OA', 'WEBHOOK')),
  endpoint_or_address TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 0 CHECK (enabled IN (0, 1)),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (school_id, channel_type)
);

-- 36. Lịch sử gửi thông báo kênh ngoài
CREATE TABLE IF NOT EXISTS notification_deliveries (
  id TEXT PRIMARY KEY,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  channel_type TEXT NOT NULL CHECK (channel_type IN ('EMAIL', 'ZALO_OA', 'WEBHOOK')),
  recipient_summary TEXT NOT NULL,
  title TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('SIMULATED', 'SENT', 'FAILED')),
  detail TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 37. Đánh dấu đã đọc cảnh báo chủ động trên Header theo từng người dùng
CREATE TABLE IF NOT EXISTS user_alert_reads (
  alert_key TEXT NOT NULL,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  read_at TEXT NOT NULL,
  PRIMARY KEY (alert_key, user_id)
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
CREATE INDEX IF NOT EXISTS idx_inspections_school_date ON kitchen_inspections(school_id, inspection_date DESC);
CREATE INDEX IF NOT EXISTS idx_samples_school_date ON food_samples(school_id, sample_date DESC);
CREATE INDEX IF NOT EXISTS idx_recalls_batch ON batch_recalls(batch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_students_school ON students(school_id, class_name);
CREATE INDEX IF NOT EXISTS idx_students_parent ON students(parent_user_id);
CREATE INDEX IF NOT EXISTS idx_attendance_school_date ON meal_attendance(school_id, attendance_date DESC);
CREATE INDEX IF NOT EXISTS idx_price_contracts_sup ON supplier_price_contracts(supplier_id, status);
CREATE INDEX IF NOT EXISTS idx_compliance_docs_expiry ON compliance_documents(expiry_date);
CREATE INDEX IF NOT EXISTS idx_inspection_audits_school ON inspection_audits(school_id, audit_date DESC);
CREATE INDEX IF NOT EXISTS idx_reset_req_status ON password_reset_requests(status, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_iot_sensors_wh ON iot_sensors(warehouse_id);
CREATE INDEX IF NOT EXISTS idx_noti_deliveries_school ON notification_deliveries(school_id, created_at DESC);

-- 38. Tọa độ & nhiệt độ hành trình xe lạnh (Live Map & Route Replay)
CREATE TABLE IF NOT EXISTS vehicle_telemetry_points (
  id TEXT PRIMARY KEY,
  batch_id TEXT NOT NULL REFERENCES food_batches(id) ON DELETE CASCADE,
  vehicle_plate TEXT NOT NULL,
  driver_name TEXT NOT NULL,
  lat REAL NOT NULL,
  lng REAL NOT NULL,
  speed_kmh REAL NOT NULL DEFAULT 0,
  temperature_c REAL NOT NULL,
  status TEXT NOT NULL DEFAULT 'NORMAL' CHECK (status IN ('NORMAL', 'WARNING')),
  location_label TEXT NOT NULL,
  recorded_at TEXT NOT NULL
);

-- 39. Khóa chữ ký số ECDSA hệ thống (lưu bền vững qua các lần khởi động lại)
CREATE TABLE IF NOT EXISTS system_keys (
  key_id TEXT PRIMARY KEY,
  algorithm TEXT NOT NULL,
  public_key_pem TEXT NOT NULL,
  private_key_pem TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 40. Sổ cái bất biến chống sửa xóa (SHA-256 Hash Chain + ECDSA P-256)
CREATE TABLE IF NOT EXISTS integrity_ledger (
  seq_no INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  record_type TEXT NOT NULL CHECK (record_type IN ('TRACEABILITY_STEP', 'KITCHEN_INSPECTION', 'FOOD_SAMPLE', 'BATCH_RECALL', 'INCIDENT_LOCKDOWN')),
  record_id TEXT NOT NULL,
  school_id TEXT,
  batch_id TEXT,
  batch_code TEXT,
  payload_snapshot_json TEXT NOT NULL,
  payload_hash TEXT NOT NULL,
  prev_hash TEXT NOT NULL,
  entry_hash TEXT NOT NULL,
  signature_b64 TEXT NOT NULL,
  key_id TEXT NOT NULL REFERENCES system_keys(key_id),
  actor_name TEXT NOT NULL,
  created_at TEXT NOT NULL
);

-- 41. Sự cố nghi ngờ ngộ độc & Phòng Điều hành Khủng hoảng đa trường
CREATE TABLE IF NOT EXISTS food_incidents (
  id TEXT PRIMARY KEY,
  incident_code TEXT NOT NULL UNIQUE,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  meal_date TEXT NOT NULL,
  affected_classes_json TEXT NOT NULL DEFAULT '[]',
  affected_count INTEGER NOT NULL DEFAULT 0 CHECK (affected_count >= 0),
  symptoms TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('MEDIUM', 'HIGH', 'CRITICAL')),
  status TEXT NOT NULL DEFAULT 'INVESTIGATING' CHECK (status IN ('INVESTIGATING', 'CONTAINED', 'RESOLVED')),
  suspected_batch_ids_json TEXT NOT NULL DEFAULT '[]',
  lockdown_applied INTEGER NOT NULL DEFAULT 0 CHECK (lockdown_applied IN (0, 1)),
  lockdown_summary_json TEXT,
  reported_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  reported_by_name TEXT NOT NULL,
  resolution_note TEXT,
  resolved_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 42. Hồ sơ mời chào giá cạnh tranh NCC (E-Procurement RFQ)
CREATE TABLE IF NOT EXISTS procurement_tenders (
  id TEXT PRIMARY KEY,
  tender_code TEXT NOT NULL UNIQUE,
  school_id TEXT NOT NULL REFERENCES schools(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  period_label TEXT NOT NULL,
  deadline_date TEXT NOT NULL,
  items_json TEXT NOT NULL DEFAULT '[]',
  price_weight INTEGER NOT NULL DEFAULT 60 CHECK (price_weight BETWEEN 0 AND 100),
  sla_weight INTEGER NOT NULL DEFAULT 40 CHECK (sla_weight BETWEEN 0 AND 100),
  status TEXT NOT NULL DEFAULT 'OPEN' CHECK (status IN ('OPEN', 'CLOSED', 'AWARDED')),
  awarded_bid_id TEXT,
  awarded_supplier_id TEXT REFERENCES suppliers(id) ON DELETE SET NULL,
  created_by_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

-- 43. Báo giá dự thầu & chấm điểm tự động (Giá + SLA)
CREATE TABLE IF NOT EXISTS tender_bids (
  id TEXT PRIMARY KEY,
  tender_id TEXT NOT NULL REFERENCES procurement_tenders(id) ON DELETE CASCADE,
  supplier_id TEXT NOT NULL REFERENCES suppliers(id) ON DELETE CASCADE,
  bid_items_json TEXT NOT NULL DEFAULT '[]',
  total_bid_vnd INTEGER NOT NULL DEFAULT 0 CHECK (total_bid_vnd >= 0),
  sla_score REAL NOT NULL DEFAULT 0,
  price_score REAL NOT NULL DEFAULT 0,
  composite_score REAL NOT NULL DEFAULT 0,
  certifications_snapshot_json TEXT NOT NULL DEFAULT '[]',
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'SUBMITTED' CHECK (status IN ('SUBMITTED', 'SHORTLISTED', 'AWARDED', 'REJECTED')),
  submitted_by_name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (tender_id, supplier_id)
);

CREATE INDEX IF NOT EXISTS idx_vtp_batch_time ON vehicle_telemetry_points(batch_id, recorded_at ASC);
CREATE INDEX IF NOT EXISTS idx_ledger_batch ON integrity_ledger(batch_id, seq_no ASC);
CREATE INDEX IF NOT EXISTS idx_ledger_school ON integrity_ledger(school_id, seq_no DESC);
CREATE INDEX IF NOT EXISTS idx_ledger_record ON integrity_ledger(record_type, record_id);
CREATE INDEX IF NOT EXISTS idx_incidents_school ON food_incidents(school_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tenders_school_status ON procurement_tenders(school_id, status);
CREATE INDEX IF NOT EXISTS idx_tender_bids_tender ON tender_bids(tender_id, composite_score DESC);
