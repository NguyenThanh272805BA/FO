-- ============================================================================
-- FO System — MySQL 8.0 Reference DDL (43 Normalized Tables)
-- File: D:\FO\database\schema.mysql.sql
-- ============================================================================

CREATE DATABASE IF NOT EXISTS fo_food_traceability
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE fo_food_traceability;

CREATE TABLE IF NOT EXISTS roles (
  code VARCHAR(32) PRIMARY KEY,
  label VARCHAR(100) NOT NULL,
  ux_mode ENUM('operational', 'field_mobile', 'parent') NOT NULL,
  default_section VARCHAR(64) NOT NULL,
  goal_hint VARCHAR(255) NOT NULL,
  permissions_json JSON NOT NULL,
  allowed_sections_json JSON NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS schools (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  address VARCHAR(255) NOT NULL,
  district VARCHAR(100) NOT NULL,
  student_count INT NOT NULL DEFAULT 0,
  kitchen_capacity INT NOT NULL DEFAULT 0,
  lat DECIMAL(10,6) NULL DEFAULT 21.028500,
  lng DECIMAL(10,6) NULL DEFAULT 105.854200,
  status ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS suppliers (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(255) NOT NULL,
  tax_code VARCHAR(32) NOT NULL UNIQUE,
  address VARCHAR(255) NOT NULL,
  phone VARCHAR(32) NOT NULL,
  certifications_json JSON NOT NULL,
  certifications_detail_json JSON NOT NULL,
  active_schools INT NOT NULL DEFAULT 0,
  compliance_rate DECIMAL(5,2) NOT NULL DEFAULT 100.00,
  lat DECIMAL(10,6) NULL DEFAULT 21.080000,
  lng DECIMAL(10,6) NULL DEFAULT 105.800000,
  status ENUM('ACTIVE', 'WARNING', 'SUSPENDED') NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  id VARCHAR(64) PRIMARY KEY,
  username VARCHAR(64) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  full_name VARCHAR(150) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(32),
  role_code VARCHAR(32) NOT NULL,
  organization_name VARCHAR(255) NOT NULL,
  school_id VARCHAR(64) NULL,
  supplier_id VARCHAR(64) NULL,
  vehicle_plate VARCHAR(32) NULL,
  child_class_info VARCHAR(150) NULL,
  session_version INT NOT NULL DEFAULT 1,
  status ENUM('ACTIVE', 'LOCKED') NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_users_role FOREIGN KEY (role_code) REFERENCES roles(code),
  CONSTRAINT fk_users_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE SET NULL,
  CONSTRAINT fk_users_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS food_categories (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL UNIQUE,
  storage_temp_min DECIMAL(5,2) NULL,
  storage_temp_max DECIMAL(5,2) NULL,
  min_shelf_life_days INT NOT NULL DEFAULT 1,
  default_unit ENUM('kg', 'lít', 'suất', 'lô') NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS warehouses (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(32) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  school_id VARCHAR(64) NOT NULL,
  storage_type ENUM('COLD', 'DRY', 'SAMPLE_24H') NOT NULL,
  current_temp_c DECIMAL(5,2) NULL,
  humidity_percent DECIMAL(5,2) NULL,
  manager_name VARCHAR(150) NOT NULL,
  last_checked_at DATETIME NOT NULL,
  status ENUM('NORMAL', 'WARNING') NOT NULL DEFAULT 'NORMAL',
  CONSTRAINT fk_warehouses_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_orders (
  id VARCHAR(64) PRIMARY KEY,
  order_code VARCHAR(64) NOT NULL UNIQUE,
  school_id VARCHAR(64) NOT NULL,
  supplier_id VARCHAR(64) NOT NULL,
  delivery_date DATETIME NOT NULL,
  item_count INT NOT NULL,
  total_amount_vnd BIGINT NOT NULL,
  notes TEXT NULL,
  status ENUM('PENDING', 'APPROVED', 'DELIVERING', 'COMPLETED', 'REJECTED') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_orders_school FOREIGN KEY (school_id) REFERENCES schools(id),
  CONSTRAINT fk_orders_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
  id VARCHAR(64) PRIMARY KEY,
  order_id VARCHAR(64) NOT NULL,
  category_id VARCHAR(64) NULL,
  food_name VARCHAR(255) NOT NULL,
  quantity DECIMAL(12,2) NOT NULL,
  unit ENUM('kg', 'lít', 'suất', 'lô') NOT NULL,
  unit_price_vnd BIGINT NOT NULL,
  line_total_vnd BIGINT NOT NULL,
  delivered_quantity DECIMAL(12,2) NOT NULL DEFAULT 0,
  rejected_quantity DECIMAL(12,2) NOT NULL DEFAULT 0,
  discrepancy_note TEXT NULL,
  CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES purchase_orders(id) ON DELETE CASCADE,
  CONSTRAINT fk_order_items_cat FOREIGN KEY (category_id) REFERENCES food_categories(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS food_batches (
  id VARCHAR(64) PRIMARY KEY,
  batch_code VARCHAR(64) NOT NULL UNIQUE,
  food_name VARCHAR(255) NOT NULL,
  category_id VARCHAR(64) NOT NULL,
  supplier_id VARCHAR(64) NOT NULL,
  school_id VARCHAR(64) NOT NULL,
  warehouse_id VARCHAR(64) NULL,
  order_id VARCHAR(64) NULL,
  assigned_delivery_user_id VARCHAR(64) NULL,
  origin_location VARCHAR(255) NOT NULL,
  quantity DECIMAL(12,2) NOT NULL,
  remaining_quantity DECIMAL(12,2) NOT NULL DEFAULT 0,
  accepted_quantity DECIMAL(12,2) NULL,
  rejected_quantity DECIMAL(12,2) NOT NULL DEFAULT 0,
  rejection_reason TEXT NULL,
  unit ENUM('kg', 'lít', 'suất', 'lô') NOT NULL,
  total_value_vnd BIGINT NOT NULL,
  temperature_c DECIMAL(5,2) NULL,
  received_date DATETIME NOT NULL,
  expiry_date DATETIME NOT NULL,
  status ENUM('VALID', 'IN_TRANSIT', 'REVIEW_NEEDED', 'ANOMALY') NOT NULL,
  is_recalled TINYINT(1) NOT NULL DEFAULT 0,
  recall_reason TEXT NULL,
  certificate_number VARCHAR(100) NOT NULL,
  attachment_url VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_batches_category FOREIGN KEY (category_id) REFERENCES food_categories(id),
  CONSTRAINT fk_batches_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
  CONSTRAINT fk_batches_school FOREIGN KEY (school_id) REFERENCES schools(id),
  CONSTRAINT fk_batches_warehouse FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE SET NULL,
  CONSTRAINT fk_batches_order FOREIGN KEY (order_id) REFERENCES purchase_orders(id) ON DELETE SET NULL,
  CONSTRAINT fk_batches_driver FOREIGN KEY (assigned_delivery_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS ai_verifications (
  id VARCHAR(64) PRIMARY KEY,
  batch_id VARCHAR(64) NOT NULL UNIQUE,
  ai_status ENUM('VERIFIED', 'ANALYZING', 'WARNING', 'REJECTED') NOT NULL,
  confidence TINYINT UNSIGNED NOT NULL,
  summary TEXT NOT NULL,
  mismatch_label VARCHAR(255) NULL,
  expected_value VARCHAR(255) NULL,
  detected_value VARCHAR(255) NULL,
  inspector_note TEXT NULL,
  reviewed_by_user_id VARCHAR(64) NULL,
  reviewed_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_ai_batch FOREIGN KEY (batch_id) REFERENCES food_batches(id) ON DELETE CASCADE,
  CONSTRAINT fk_ai_reviewer FOREIGN KEY (reviewed_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS traceability_steps (
  id VARCHAR(64) PRIMARY KEY,
  batch_id VARCHAR(64) NOT NULL,
  step_order INT NOT NULL,
  stage_name VARCHAR(200) NOT NULL,
  actor_name VARCHAR(150) NOT NULL,
  actor_role VARCHAR(100) NOT NULL,
  event_time DATETIME NOT NULL,
  location VARCHAR(255) NOT NULL,
  notes TEXT NOT NULL,
  document_code VARCHAR(100) NULL,
  attachment_url VARCHAR(255) NULL,
  status ENUM('COMPLETED', 'IN_PROGRESS', 'ALERT') NOT NULL,
  CONSTRAINT fk_trace_batch FOREIGN KEY (batch_id) REFERENCES food_batches(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS warehouse_check_logs (
  id VARCHAR(64) PRIMARY KEY,
  warehouse_id VARCHAR(64) NOT NULL,
  temperature_c DECIMAL(5,2) NOT NULL,
  humidity_percent DECIMAL(5,2) NOT NULL,
  status ENUM('NORMAL', 'WARNING') NOT NULL,
  checked_by VARCHAR(150) NOT NULL,
  notes TEXT NULL,
  checked_at DATETIME NOT NULL,
  CONSTRAINT fk_wh_logs_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inventory_movements (
  id VARCHAR(64) PRIMARY KEY,
  warehouse_id VARCHAR(64) NOT NULL,
  batch_id VARCHAR(64) NOT NULL,
  movement_type ENUM('IN', 'OUT_COOKING', 'ADJUST') NOT NULL,
  quantity DECIMAL(12,2) NOT NULL,
  unit ENUM('kg', 'lít', 'suất', 'lô') NOT NULL,
  actor_name VARCHAR(150) NOT NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL,
  CONSTRAINT fk_inv_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE,
  CONSTRAINT fk_inv_batch FOREIGN KEY (batch_id) REFERENCES food_batches(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS daily_menus (
  id VARCHAR(64) PRIMARY KEY,
  menu_date DATETIME NOT NULL,
  school_id VARCHAR(64) NOT NULL,
  grade_group VARCHAR(120) NOT NULL,
  total_servings INT NOT NULL,
  kitchen_supervisor VARCHAR(150) NOT NULL,
  sample_saved_at DATETIME NOT NULL,
  dispatch_time VARCHAR(16) NOT NULL DEFAULT '11:15',
  sample_cabinet_temp_c DECIMAL(5,2) NULL DEFAULT 3.80,
  meal_photo_url VARCHAR(255) NULL,
  ai_meal_review_json JSON NULL,
  status ENUM('DRAFT', 'PUBLISHED') NOT NULL DEFAULT 'PUBLISHED',
  CONSTRAINT fk_menus_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS meal_dishes (
  id VARCHAR(64) PRIMARY KEY,
  menu_id VARCHAR(64) NOT NULL,
  name VARCHAR(255) NOT NULL,
  meal_period ENUM('Bữa trưa', 'Bữa phụ chiều') NOT NULL,
  calories INT NOT NULL,
  protein_g INT NOT NULL DEFAULT 0,
  carbs_g INT NOT NULL DEFAULT 0,
  fat_g INT NOT NULL DEFAULT 0,
  image_url VARCHAR(255) NOT NULL,
  description TEXT NOT NULL,
  CONSTRAINT fk_dishes_menu FOREIGN KEY (menu_id) REFERENCES daily_menus(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS dish_ingredients (
  id VARCHAR(64) PRIMARY KEY,
  dish_id VARCHAR(64) NOT NULL,
  batch_id VARCHAR(64) NULL,
  name VARCHAR(150) NOT NULL,
  origin_farm VARCHAR(255) NOT NULL,
  batch_code VARCHAR(64) NOT NULL,
  verified_standard VARCHAR(150) NOT NULL,
  CONSTRAINT fk_ingredients_dish FOREIGN KEY (dish_id) REFERENCES meal_dishes(id) ON DELETE CASCADE,
  CONSTRAINT fk_ingredients_batch FOREIGN KEY (batch_id) REFERENCES food_batches(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS parent_notifications (
  id VARCHAR(64) PRIMARY KEY,
  school_id VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  message TEXT NOT NULL,
  severity ENUM('INFO', 'GOOD', 'ALERT') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_noti_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notification_reads (
  notification_id VARCHAR(64) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  read_at DATETIME NOT NULL,
  PRIMARY KEY (notification_id, user_id),
  CONSTRAINT fk_nread_noti FOREIGN KEY (notification_id) REFERENCES parent_notifications(id) ON DELETE CASCADE,
  CONSTRAINT fk_nread_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS parent_feedbacks (
  id VARCHAR(64) PRIMARY KEY,
  menu_id VARCHAR(64) NOT NULL,
  parent_user_id VARCHAR(64) NULL,
  parent_name VARCHAR(150) NOT NULL,
  rating TINYINT UNSIGNED NOT NULL,
  comment TEXT NOT NULL,
  reply_text TEXT NULL,
  replied_by VARCHAR(150) NULL,
  replied_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_feedback_menu FOREIGN KEY (menu_id) REFERENCES daily_menus(id) ON DELETE CASCADE,
  CONSTRAINT fk_feedback_user FOREIGN KEY (parent_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS daily_supply_metrics (
  metric_date DATE PRIMARY KEY,
  day_label VARCHAR(20) NOT NULL,
  valid_count INT NOT NULL DEFAULT 0,
  in_transit_count INT NOT NULL DEFAULT 0,
  alert_count INT NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sequence_counters (
  counter_key VARCHAR(64) PRIMARY KEY,
  current_value BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
  id VARCHAR(64) PRIMARY KEY,
  actor_user_id VARCHAR(64) NULL,
  actor_name VARCHAR(150) NOT NULL,
  actor_role VARCHAR(64) NOT NULL,
  action VARCHAR(100) NOT NULL,
  entity_type VARCHAR(64) NOT NULL,
  entity_id VARCHAR(64) NULL,
  school_id VARCHAR(64) NULL,
  details_json JSON NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS kitchen_inspections (
  id VARCHAR(64) PRIMARY KEY,
  school_id VARCHAR(64) NOT NULL,
  menu_id VARCHAR(64) NULL,
  inspection_date DATE NOT NULL,
  step_number TINYINT NOT NULL,
  batch_id VARCHAR(64) NULL,
  dish_name VARCHAR(255) NULL,
  check_time VARCHAR(20) NOT NULL,
  sensory_result ENUM('PASS', 'FAIL') NOT NULL,
  temp_c DECIMAL(5,2) NULL,
  hygiene_status ENUM('PASS', 'FAIL') NOT NULL DEFAULT 'PASS',
  notes TEXT NOT NULL,
  inspector_name VARCHAR(150) NOT NULL,
  approver_name VARCHAR(150) NULL,
  attachment_url VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_insp_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  CONSTRAINT fk_insp_menu FOREIGN KEY (menu_id) REFERENCES daily_menus(id) ON DELETE SET NULL,
  CONSTRAINT fk_insp_batch FOREIGN KEY (batch_id) REFERENCES food_batches(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS food_samples (
  id VARCHAR(64) PRIMARY KEY,
  school_id VARCHAR(64) NOT NULL,
  menu_id VARCHAR(64) NULL,
  sample_date DATE NOT NULL,
  dish_name VARCHAR(255) NOT NULL,
  meal_period ENUM('Bữa trưa', 'Bữa phụ chiều') NOT NULL,
  weight_grams DECIMAL(8,2) NOT NULL,
  seal_code VARCHAR(64) NOT NULL,
  cabinet_temp_c DECIMAL(5,2) NULL,
  sealed_at DATETIME NOT NULL,
  sealed_by VARCHAR(150) NOT NULL,
  destroy_due_at DATETIME NOT NULL,
  destroyed_at DATETIME NULL,
  destroyed_by VARCHAR(150) NULL,
  status ENUM('SEALED', 'DESTROYED', 'INCIDENT_HELD') NOT NULL DEFAULT 'SEALED',
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_samples_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  CONSTRAINT fk_samples_menu FOREIGN KEY (menu_id) REFERENCES daily_menus(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS batch_recalls (
  id VARCHAR(64) PRIMARY KEY,
  recall_code VARCHAR(64) NOT NULL UNIQUE,
  batch_id VARCHAR(64) NOT NULL,
  batch_code VARCHAR(64) NOT NULL,
  severity ENUM('HIGH', 'CRITICAL') NOT NULL,
  reason TEXT NOT NULL,
  affected_schools_json JSON NOT NULL,
  affected_menus_json JSON NOT NULL,
  affected_classes_json JSON NOT NULL,
  locked_quantity DECIMAL(12,2) NOT NULL DEFAULT 0,
  status ENUM('ACTIVE', 'RESOLVED') NOT NULL DEFAULT 'ACTIVE',
  initiated_by_user_id VARCHAR(64) NULL,
  initiated_by_name VARCHAR(150) NOT NULL,
  resolution_note TEXT NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_recalls_batch FOREIGN KEY (batch_id) REFERENCES food_batches(id) ON DELETE CASCADE,
  CONSTRAINT fk_recalls_user FOREIGN KEY (initiated_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS students (
  id VARCHAR(64) PRIMARY KEY,
  student_code VARCHAR(64) NOT NULL UNIQUE,
  full_name VARCHAR(150) NOT NULL,
  school_id VARCHAR(64) NOT NULL,
  class_name VARCHAR(40) NOT NULL,
  grade_group VARCHAR(100) NOT NULL,
  parent_user_id VARCHAR(64) NULL,
  allergens_json JSON NOT NULL,
  dietary_notes TEXT NULL,
  status ENUM('ACTIVE', 'INACTIVE') NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_students_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  CONSTRAINT fk_students_parent FOREIGN KEY (parent_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS uploaded_files (
  stored_name VARCHAR(120) PRIMARY KEY,
  original_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  size_bytes BIGINT NOT NULL,
  visibility ENUM('PUBLIC', 'PRIVATE') NOT NULL DEFAULT 'PRIVATE',
  category VARCHAR(64) NOT NULL DEFAULT 'DOCUMENT',
  uploaded_by_user_id VARCHAR(64) NULL,
  school_id VARCHAR(64) NULL,
  supplier_id VARCHAR(64) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_files_user FOREIGN KEY (uploaded_by_user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_files_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE SET NULL,
  CONSTRAINT fk_files_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS recipes (
  id VARCHAR(64) PRIMARY KEY,
  code VARCHAR(64) NOT NULL UNIQUE,
  school_id VARCHAR(64) NULL,
  name VARCHAR(255) NOT NULL,
  meal_period ENUM('Bữa trưa', 'Bữa phụ chiều') NOT NULL,
  calories INT NOT NULL,
  protein_g INT NOT NULL DEFAULT 0,
  carbs_g INT NOT NULL DEFAULT 0,
  fat_g INT NOT NULL DEFAULT 0,
  allergen_tags_json JSON NOT NULL,
  ingredients_per_100_json JSON NOT NULL,
  description TEXT NOT NULL,
  image_url VARCHAR(255) NOT NULL DEFAULT '/images/meal-main.jpg',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_recipes_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS meal_attendance (
  id VARCHAR(64) PRIMARY KEY,
  school_id VARCHAR(64) NOT NULL,
  attendance_date DATE NOT NULL,
  grade_group VARCHAR(120) NOT NULL,
  enrolled_count INT NOT NULL,
  absent_count INT NOT NULL DEFAULT 0,
  confirmed_servings INT NOT NULL,
  unit_meal_budget_vnd BIGINT NOT NULL DEFAULT 35000,
  recorded_by VARCHAR(150) NOT NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_attendance_school_date_grade (school_id, attendance_date, grade_group),
  CONSTRAINT fk_attendance_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS supplier_price_contracts (
  id VARCHAR(64) PRIMARY KEY,
  supplier_id VARCHAR(64) NOT NULL,
  school_id VARCHAR(64) NULL,
  category_id VARCHAR(64) NULL,
  item_name VARCHAR(255) NOT NULL,
  unit ENUM('kg', 'lít', 'suất', 'lô') NOT NULL,
  contract_price_vnd BIGINT NOT NULL,
  effective_from DATE NOT NULL,
  effective_to DATE NOT NULL,
  status ENUM('ACTIVE', 'EXPIRED') NOT NULL DEFAULT 'ACTIVE',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_price_sup FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE,
  CONSTRAINT fk_price_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  CONSTRAINT fk_price_cat FOREIGN KEY (category_id) REFERENCES food_categories(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS compliance_documents (
  id VARCHAR(64) PRIMARY KEY,
  school_id VARCHAR(64) NULL,
  supplier_id VARCHAR(64) NULL,
  doc_type ENUM('ATTP_CERT', 'CONTRACT', 'STAFF_HEALTH', 'STAFF_TRAINING') NOT NULL,
  title VARCHAR(255) NOT NULL,
  holder_name VARCHAR(150) NULL,
  doc_number VARCHAR(100) NOT NULL,
  issued_date DATE NOT NULL,
  expiry_date DATE NOT NULL,
  attachment_url VARCHAR(255) NULL,
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_comp_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  CONSTRAINT fk_comp_sup FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS inspection_audits (
  id VARCHAR(64) PRIMARY KEY,
  audit_code VARCHAR(64) NOT NULL UNIQUE,
  school_id VARCHAR(64) NOT NULL,
  audit_type ENUM('PERIODIC', 'SURPRISE') NOT NULL,
  audit_date DATE NOT NULL,
  inspector_user_id VARCHAR(64) NOT NULL,
  inspector_name VARCHAR(150) NOT NULL,
  checklist_json JSON NOT NULL,
  total_score INT NOT NULL DEFAULT 0,
  max_score INT NOT NULL DEFAULT 100,
  conclusion ENUM('PASS', 'CONDITIONAL', 'FAIL') NOT NULL,
  corrective_deadline DATE NULL,
  corrective_status ENUM('NONE', 'OPEN', 'RESOLVED') NOT NULL DEFAULT 'NONE',
  corrective_note TEXT NULL,
  attachment_url VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ia_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  CONSTRAINT fk_ia_user FOREIGN KEY (inspector_user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS password_reset_requests (
  id VARCHAR(64) PRIMARY KEY,
  user_id VARCHAR(64) NULL,
  identifier_submitted VARCHAR(150) NOT NULL,
  reason TEXT NULL,
  status ENUM('PENDING', 'COMPLETED', 'REJECTED') NOT NULL DEFAULT 'PENDING',
  handled_by_user_id VARCHAR(64) NULL,
  handled_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_prr_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE SET NULL,
  CONSTRAINT fk_prr_handler FOREIGN KEY (handled_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS iot_sensors (
  id VARCHAR(64) PRIMARY KEY,
  sensor_code VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  school_id VARCHAR(64) NOT NULL,
  warehouse_id VARCHAR(64) NOT NULL,
  api_key_hash VARCHAR(128) NOT NULL,
  key_prefix VARCHAR(24) NOT NULL,
  status ENUM('ACTIVE', 'REVOKED') NOT NULL DEFAULT 'ACTIVE',
  last_reading_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_iot_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  CONSTRAINT fk_iot_wh FOREIGN KEY (warehouse_id) REFERENCES warehouses(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notification_channels (
  id VARCHAR(64) PRIMARY KEY,
  school_id VARCHAR(64) NOT NULL,
  channel_type ENUM('EMAIL', 'ZALO_OA', 'WEBHOOK') NOT NULL,
  endpoint_or_address VARCHAR(255) NOT NULL,
  enabled TINYINT(1) NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uk_channel_school_type (school_id, channel_type),
  CONSTRAINT fk_nc_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS notification_deliveries (
  id VARCHAR(64) PRIMARY KEY,
  school_id VARCHAR(64) NOT NULL,
  channel_type ENUM('EMAIL', 'ZALO_OA', 'WEBHOOK') NOT NULL,
  recipient_summary VARCHAR(255) NOT NULL,
  title VARCHAR(255) NOT NULL,
  status ENUM('SIMULATED', 'SENT', 'FAILED') NOT NULL,
  detail TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_nd_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_alert_reads (
  alert_key VARCHAR(160) NOT NULL,
  user_id VARCHAR(64) NOT NULL,
  read_at DATETIME NOT NULL,
  PRIMARY KEY (alert_key, user_id),
  CONSTRAINT fk_uar_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS vehicle_telemetry_points (
  id VARCHAR(64) PRIMARY KEY,
  batch_id VARCHAR(64) NOT NULL,
  vehicle_plate VARCHAR(32) NOT NULL,
  driver_name VARCHAR(150) NOT NULL,
  lat DECIMAL(10,6) NOT NULL,
  lng DECIMAL(10,6) NOT NULL,
  speed_kmh DECIMAL(6,2) NOT NULL DEFAULT 0,
  temperature_c DECIMAL(5,2) NOT NULL,
  status ENUM('NORMAL', 'WARNING') NOT NULL DEFAULT 'NORMAL',
  location_label VARCHAR(255) NOT NULL,
  recorded_at DATETIME NOT NULL,
  INDEX idx_vtp_batch_time (batch_id, recorded_at),
  CONSTRAINT fk_vtp_batch FOREIGN KEY (batch_id) REFERENCES food_batches(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS system_keys (
  key_id VARCHAR(64) PRIMARY KEY,
  algorithm VARCHAR(64) NOT NULL,
  public_key_pem TEXT NOT NULL,
  private_key_pem TEXT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS integrity_ledger (
  seq_no BIGINT AUTO_INCREMENT PRIMARY KEY,
  id VARCHAR(64) NOT NULL UNIQUE,
  record_type ENUM('TRACEABILITY_STEP', 'KITCHEN_INSPECTION', 'FOOD_SAMPLE', 'BATCH_RECALL', 'INCIDENT_LOCKDOWN') NOT NULL,
  record_id VARCHAR(64) NOT NULL,
  school_id VARCHAR(64) NULL,
  batch_id VARCHAR(64) NULL,
  batch_code VARCHAR(64) NULL,
  payload_snapshot_json JSON NOT NULL,
  payload_hash CHAR(64) NOT NULL,
  prev_hash VARCHAR(64) NOT NULL,
  entry_hash CHAR(64) NOT NULL,
  signature_b64 TEXT NOT NULL,
  key_id VARCHAR(64) NOT NULL,
  actor_name VARCHAR(150) NOT NULL,
  created_at DATETIME NOT NULL,
  INDEX idx_ledger_batch (batch_id, seq_no),
  INDEX idx_ledger_school (school_id, seq_no),
  INDEX idx_ledger_record (record_type, record_id),
  CONSTRAINT fk_ledger_key FOREIGN KEY (key_id) REFERENCES system_keys(key_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS food_incidents (
  id VARCHAR(64) PRIMARY KEY,
  incident_code VARCHAR(32) NOT NULL UNIQUE,
  school_id VARCHAR(64) NOT NULL,
  meal_date DATE NOT NULL,
  affected_classes_json JSON NOT NULL,
  affected_count INT NOT NULL DEFAULT 0,
  symptoms TEXT NOT NULL,
  severity ENUM('MEDIUM', 'HIGH', 'CRITICAL') NOT NULL,
  status ENUM('INVESTIGATING', 'CONTAINED', 'RESOLVED') NOT NULL DEFAULT 'INVESTIGATING',
  suspected_batch_ids_json JSON NOT NULL,
  lockdown_applied TINYINT(1) NOT NULL DEFAULT 0,
  lockdown_summary_json JSON NULL,
  reported_by_user_id VARCHAR(64) NULL,
  reported_by_name VARCHAR(150) NOT NULL,
  resolution_note TEXT NULL,
  resolved_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_incidents_school (school_id, created_at),
  CONSTRAINT fk_inc_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  CONSTRAINT fk_inc_user FOREIGN KEY (reported_by_user_id) REFERENCES users(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS procurement_tenders (
  id VARCHAR(64) PRIMARY KEY,
  tender_code VARCHAR(32) NOT NULL UNIQUE,
  school_id VARCHAR(64) NOT NULL,
  title VARCHAR(255) NOT NULL,
  period_label VARCHAR(120) NOT NULL,
  deadline_date DATE NOT NULL,
  items_json JSON NOT NULL,
  price_weight INT NOT NULL DEFAULT 60,
  sla_weight INT NOT NULL DEFAULT 40,
  status ENUM('OPEN', 'CLOSED', 'AWARDED') NOT NULL DEFAULT 'OPEN',
  awarded_bid_id VARCHAR(64) NULL,
  awarded_supplier_id VARCHAR(64) NULL,
  created_by_name VARCHAR(150) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_tenders_school_status (school_id, status),
  CONSTRAINT fk_tnd_school FOREIGN KEY (school_id) REFERENCES schools(id) ON DELETE CASCADE,
  CONSTRAINT fk_tnd_supplier FOREIGN KEY (awarded_supplier_id) REFERENCES suppliers(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tender_bids (
  id VARCHAR(64) PRIMARY KEY,
  tender_id VARCHAR(64) NOT NULL,
  supplier_id VARCHAR(64) NOT NULL,
  bid_items_json JSON NOT NULL,
  total_bid_vnd BIGINT NOT NULL DEFAULT 0,
  sla_score DECIMAL(5,2) NOT NULL DEFAULT 0,
  price_score DECIMAL(5,2) NOT NULL DEFAULT 0,
  composite_score DECIMAL(5,2) NOT NULL DEFAULT 0,
  certifications_snapshot_json JSON NOT NULL,
  notes TEXT NULL,
  status ENUM('SUBMITTED', 'SHORTLISTED', 'AWARDED', 'REJECTED') NOT NULL DEFAULT 'SUBMITTED',
  submitted_by_name VARCHAR(150) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uk_bid_tender_supplier (tender_id, supplier_id),
  INDEX idx_tender_bids_tender (tender_id, composite_score),
  CONSTRAINT fk_bid_tender FOREIGN KEY (tender_id) REFERENCES procurement_tenders(id) ON DELETE CASCADE,
  CONSTRAINT fk_bid_supplier FOREIGN KEY (supplier_id) REFERENCES suppliers(id) ON DELETE CASCADE
) ENGINE=InnoDB;
