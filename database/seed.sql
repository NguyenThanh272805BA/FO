-- ============================================================================
-- FO System — Seed Data for 8 Distinct Roles & Normalized 43-Table Database
-- Passwords hashed with unique per-account salted scrypt (dev default: Fo@2026)
-- File: D:\FO\database\seed.sql
-- ============================================================================

PRAGMA foreign_keys = ON;

-- 1. 8 Nhóm đối tượng (Roles) với giao diện & quyền hạn RBAC
INSERT OR REPLACE INTO roles (code, label, ux_mode, default_section, goal_hint, permissions_json, allowed_sections_json) VALUES
  ('SYSTEM_ADMIN', 'Quản trị hệ thống', 'operational', 'admin-users', 'Quản lý tài khoản 8 nhóm đối tượng, phân quyền RBAC, danh mục chuẩn & nhật ký kiểm toán', '["user:manage","category:manage","batch:delete","audit:read"]', '["admin-users","admin-categories","admin-rbac","governance","command-center","bi-analytics","procurement","dashboard","reports"]'),
  ('REGULATOR', 'Cơ quan quản lý', 'operational', 'dashboard', 'Giám sát an toàn thực phẩm toàn địa bàn, quản lý trường học, nhà cung cấp & xuất báo cáo liên ngành', '["supplier:manage","school:manage","batch:verify_ai","batch:delete","report:export","audit:read"]', '["dashboard","command-center","bi-analytics","procurement","batches","suppliers","orders","inventory","meal-finance","governance","reports","parent-portal"]'),
  ('INSPECTOR', 'Đơn vị giám sát', 'operational', 'inspector-audit', 'Thanh tra chuyên trách, đối soát chứng từ AI bất thường, đánh giá tuân thủ & xuất báo cáo', '["batch:verify_ai","supplier:manage","report:export","audit:read"]', '["inspector-audit","command-center","bi-analytics","batches","suppliers","inventory","governance","reports"]'),
  ('SCHOOL_ADMIN', 'Ban giám hiệu', 'operational', 'school-overview', 'Điều hành bán trú tại trường: phê duyệt đơn hàng, công bố thực đơn, phản hồi phụ huynh & báo cáo trường', '["order:create","order:approve","menu:publish","notification:create","feedback:reply","report:export"]', '["school-overview","command-center","bi-analytics","procurement","orders","batches","inventory","meal-finance","governance","menus","reports","parent-portal"]'),
  ('KITCHEN_STAFF', 'Nhân viên bếp ăn', 'operational', 'kitchen-ops', 'Tiếp nhận thực phẩm đầu vào, kiểm thực 3 bước, quản lý kho/tủ lưu mẫu 24h, lên thực đơn & phản hồi món ăn', '["batch:receive","warehouse:check","menu:edit","feedback:reply"]', '["kitchen-ops","command-center","bi-analytics","inventory","meal-finance","menus","batches"]'),
  ('SUPPLIER', 'Nhà cung cấp', 'operational', 'supplier-portal', 'Xử lý đơn đặt hàng từ trường học, xuất kho lô thực phẩm & đính kèm chứng từ VietGAP/VSATTP', '["batch:create","order:dispatch"]', '["supplier-portal","procurement","batches","orders"]'),
  ('DELIVERY_STAFF', 'Nhân viên giao hàng', 'field_mobile', 'delivery-routes', 'Cập nhật hành trình vận chuyển lạnh, ghi nhiệt độ thùng bảo ôn & bàn giao tại bếp trường', '["delivery:update"]', '["delivery-routes"]'),
  ('PARENT', 'Phụ huynh học sinh', 'parent', 'parent-portal', 'Theo dõi thực đơn theo ngày, ảnh bữa ăn, truy xuất nguồn gốc nguyên liệu & đánh giá bữa ăn', '["feedback:submit"]', '["parent-portal"]');

-- 2. Trường học (kèm tọa độ GPS khu vực Hà Nội)
INSERT OR REPLACE INTO schools (id, code, name, address, district, student_count, kitchen_capacity, lat, lng, status) VALUES
  ('sch-01', 'TH-DD-01', 'Trường Tiểu học Thực nghiệm Đông Đô', 'Số 18 Hoàng Quốc Việt', 'Cầu Giấy', 1240, 1400, 21.0468, 105.7926, 'ACTIVE'),
  ('sch-02', 'THCS-CVA-02', 'Trường THCS Chu Văn An - Cơ sở Bán trú Quận Tây Hồ', 'Số 17 Thụy Khuê', 'Tây Hồ', 1560, 1700, 21.0445, 105.8331, 'ACTIVE'),
  ('sch-03', 'MN-HS-03', 'Trường Mầm non Hoa Sen - Khu đô thị Bắc Từ Liêm', 'KĐT Ngoại Giao Đoàn', 'Bắc Từ Liêm', 620, 750, 21.0642, 105.7945, 'ACTIVE'),
  ('sch-04', 'TH-NT-04', 'Trường Tiểu học Nguyễn Trãi - Quận Thanh Xuân', 'Số 126 Khương Trung', 'Thanh Xuân', 1380, 1500, 20.9964, 105.8165, 'ACTIVE');

-- 3. Nhà cung cấp (kèm hạn chứng chỉ chi tiết & tọa độ GPS)
INSERT OR REPLACE INTO suppliers (id, code, name, tax_code, address, phone, certifications_json, certifications_detail_json, active_schools, compliance_rate, lat, lng, status) VALUES
  ('sup-01', 'NCC-DQ-01', 'Công ty TNHH Thực phẩm Sạch Đồng Quê Miền Bắc', '0108923411', 'KCN Quang Minh, Mê Linh, Hà Nội', '02438812233', '["VietGAP","ISO 22000","VSATTP"]', '[{"name":"VietGAP","code":"VG-MB-2026-01","expiryDate":"2027-08-15"},{"name":"ISO 22000","code":"ISO-22K-8812","expiryDate":"2027-11-30"},{"name":"VSATTP","code":"ATTP-HN-331","expiryDate":"2027-06-30"}]', 14, 98.6, 21.1765, 105.7740, 'ACTIVE'),
  ('sup-02', 'NCC-TX-02', 'Hợp tác xã Nông nghiệp Hữu cơ Thanh Xuân - Cụm sản xuất số 2', '0107739120', 'Xã Thanh Xuân, Sóc Sơn, Hà Nội', '02435991102', '["VietGAP","Hữu cơ PGS"]', '[{"name":"VietGAP","code":"VG-SS-2025-19","expiryDate":"2027-01-05"},{"name":"Hữu cơ PGS","code":"PGS-VN-220","expiryDate":"2027-05-20"}]', 9, 91.2, 21.2180, 105.8160, 'WARNING'),
  ('sup-03', 'NCC-AB-03', 'Công ty Cổ phần Thủy hải sản An Bình', '0109123884', 'Đường Phạm Văn Đồng, Bắc Từ Liêm, Hà Nội', '02437550918', '["HACCP","VSATTP"]', '[{"name":"HACCP","code":"HACCP-TS-902","expiryDate":"2027-09-10"},{"name":"VSATTP","code":"ATTP-HN-715","expiryDate":"2027-07-15"}]', 11, 96.4, 21.0725, 105.7830, 'ACTIVE'),
  ('sup-04', 'NCC-LT-04', 'Tổng công ty Lương thực Đồng bằng Sông Cửu Long', '0301122990', 'Chi nhánh Hà Nội, Hoàng Mai', '02436440011', '["ISO 22000","Công bố chất lượng"]', '[{"name":"ISO 22000","code":"ISO-LT-4401","expiryDate":"2028-01-20"},{"name":"Công bố chất lượng","code":"CBCL-ST25-8821","expiryDate":"2027-12-31"}]', 18, 99.4, 20.9742, 105.8535, 'ACTIVE'),
  ('sup-05', 'NCC-SHD-05', 'Nhà phân phối Sữa Học đường Việt Nam', '0106655442', 'KCN Thạch Thất, Hà Nội', '02433998877', '["ISO 22000","VSATTP"]', '[{"name":"ISO 22000","code":"ISO-SHD-102","expiryDate":"2027-03-15"},{"name":"VSATTP","code":"VSATTP-SHD-550","expiryDate":"2026-12-31"}]', 22, 94.5, 21.0245, 105.6120, 'WARNING');

-- 4. Tài khoản người dùng (băm scrypt kèm salt riêng cho từng tài khoản)
INSERT OR REPLACE INTO users (
  id, username, password_hash, full_name, email, phone,
  role_code, organization_name, school_id, supplier_id, vehicle_plate, child_class_info, session_version, status
) VALUES
  ('usr-admin', 'admin', 'scrypt$709fc62da8233c8f83a25abc21af0d21$f502b9eb2fe6653d973237dd601852883ee3ccbd53308c56e64f580281128659aa143cacd6e3be21578da9000c61d89f00e0bcef982b73d3f0521724c7fc59ac', 'KS. Đỗ Hoàng Nam', 'admin@fo.gov.vn', '0912000001', 'SYSTEM_ADMIN', 'Trung tâm Hạ tầng Số & An toàn Hệ thống FO', NULL, NULL, NULL, NULL, 1, 'ACTIVE'),
  ('usr-regulator', 'quanly', 'scrypt$6711e172aa32c0e23fe838cc2d1cc6c3$18e264ae5ff15374cc87aa318550f81415ceca8af232dc7733028f9c8f88a5b6e4191ba486d6dd7891c4211fb528c28d1d639efe5d9bd761f8d64bc5b05404be', 'ThS. Nguyễn Minh Quang', 'quang.nm@atvstp.gov.vn', '0912000111', 'REGULATOR', 'Chi cục An toàn Vệ sinh Thực phẩm Thành phố', NULL, NULL, NULL, NULL, 1, 'ACTIVE'),
  ('usr-inspector', 'giamsat', 'scrypt$768e4eafb420e1959e220dad0042b1a5$7edcf096f613119e46dbaedaf572be6c50b129fcd0651eea44502f4bb1d389ad06318ac5d0d85e180187c8d1ceaed71ec01f232d5726f2c5ad2a5118e258a10f', 'KS. Hoàng Đức Mạnh', 'manh.hd@giamsat.gov.vn', '0912000555', 'INSPECTOR', 'Đoàn Giám sát Liên ngành Y tế - Giáo dục', NULL, NULL, NULL, NULL, 1, 'ACTIVE'),
  ('usr-school', 'bgh_dongdo', 'scrypt$27fbeea2fe5b08b328e99c36f91025f1$9fa76b96e9293f71a3e361e486f505d909c86e8fbf9ff5b7f0ee3ec328a6b6c9be9c568a14d5355778f334e47fb6661b1e1cc41badf62afb4647b0a8e30e29b1', 'Cô Phạm Thu Hương', 'huong.pt@dongdo.edu.vn', '0912000222', 'SCHOOL_ADMIN', 'Ban Giám hiệu — Trường Tiểu học Thực nghiệm Đông Đô', 'sch-01', NULL, NULL, NULL, 1, 'ACTIVE'),
  ('usr-kitchen', 'bep_dongdo', 'scrypt$ec19cf734c8f9399e285e2613baf1ab4$a076fcc3cd19ef6bfba9295f537b52994b43991a0e373c4a0ae87a16c62d95e53e18b3ea682cd0a7fcd34d993938c0a2bf201d1aa793f11dbcaf952c2132fdda', 'Chị Lê Thị Lan', 'lan.lt@dongdo.edu.vn', '0912000444', 'KITCHEN_STAFF', 'Bếp trưởng Bán trú — Trường Tiểu học Thực nghiệm Đông Đô', 'sch-01', NULL, NULL, NULL, 1, 'ACTIVE'),
  ('usr-supplier', 'ncc_dongque', 'scrypt$8319d9e68c45ceec5266baa7befdc149$b9d5b1ad9063e7b129909a08a97011a270be86ae7164372df24a79ea159d082dcd243050cb50b222507b536afbcaeec3f141d3152f8f0832fd10b23d58c9ea16', 'Ông Trần Văn Hùng', 'hung.tv@dongquefood.vn', '0912000333', 'SUPPLIER', 'Công ty TNHH Thực phẩm Sạch Đồng Quê Miền Bắc', NULL, 'sup-01', NULL, NULL, 1, 'ACTIVE'),
  ('usr-delivery', 'giaohang_01', 'scrypt$154ee5b9566b47d99fa7fe8e2bd51ca9$95ae8a1146e7c03eb0c5d2c4683a67e36b56e9500ba53fc44abbbdf150630cd45e4d7dda1fb6a91bba0138d210b69fcdf8526ab1d1e576284078ae4c85f36893', 'Anh Nguyễn Văn Tài', 'tai.nv@vanchuyenlanh.vn', '0912000777', 'DELIVERY_STAFF', 'Đội Vận chuyển Chuỗi lạnh Học đường', NULL, 'sup-01', '29C-884.12', NULL, 1, 'ACTIVE'),
  ('usr-parent', 'ph_giabao', 'scrypt$6eec565e98a942969d7b2ba03ae024e0$98e91c613f43a17823110773b6ef1c8cfe22c0bed3dadad1663ccf8e573217cf25c980ad9eabe6a80c65ae153381bf7a982c97b46c65e1e7bed2021593a17745', 'Chị Nguyễn Thảo Vy', 'vy.nt@phuhuynh.vn', '0912000666', 'PARENT', 'Phụ huynh Trường Tiểu học Thực nghiệm Đông Đô', 'sch-01', NULL, NULL, 'Phụ huynh em Trần Gia Bảo — Lớp 4A2', 1, 'ACTIVE');

-- 5. Danh mục thực phẩm chuẩn
INSERT OR IGNORE INTO food_categories (id, code, name, storage_temp_min, storage_temp_max, min_shelf_life_days, default_unit) VALUES
  ('cat-meat', 'CAT-THIT', 'Thịt tươi sống', 0.0, 4.0, 2, 'kg'),
  ('cat-veg', 'CAT-RAU', 'Rau củ quả', 4.0, 10.0, 2, 'kg'),
  ('cat-seafood', 'CAT-TS', 'Thủy hải sản', -2.0, 3.0, 2, 'kg'),
  ('cat-grain', 'CAT-LT', 'Lương thực khô', 15.0, 28.0, 60, 'kg'),
  ('cat-dairy', 'CAT-SUA', 'Sữa & Chế phẩm', 2.0, 6.0, 15, 'suất');

-- 6. Kho hàng & Tủ lưu mẫu
INSERT OR IGNORE INTO warehouses (id, code, name, school_id, storage_type, current_temp_c, humidity_percent, manager_name, last_checked_at, status) VALUES
  ('wh-01', 'KHO-DD-LANH', 'Kho lạnh thực phẩm tươi — TH Đông Đô', 'sch-01', 'COLD', 3.1, 68.0, 'Chị Lê Thị Lan', '2026-12-24T06:20:00', 'NORMAL'),
  ('wh-02', 'KHO-DD-KHO', 'Kho lương thực khô — TH Đông Đô', 'sch-01', 'DRY', 22.5, 55.0, 'Chị Lê Thị Lan', '2026-12-24T06:30:00', 'NORMAL'),
  ('wh-03', 'KHO-DD-MAU', 'Tủ lưu mẫu thực phẩm 24h — TH Đông Đô', 'sch-01', 'SAMPLE_24H', 3.8, 60.0, 'Chị Lê Thị Lan', '2026-12-24T10:45:00', 'NORMAL'),
  ('wh-04', 'KHO-CVA-LANH', 'Kho mát rau củ — THCS Chu Văn An', 'sch-02', 'COLD', 11.4, 78.0, 'Anh Vũ Đức Minh', '2026-12-24T06:45:00', 'WARNING');

-- 7. Lịch sử kiểm tra nhiệt độ kho
INSERT OR IGNORE INTO warehouse_check_logs (id, warehouse_id, temperature_c, humidity_percent, status, checked_by, notes, checked_at) VALUES
  ('whl-01', 'wh-01', 2.9, 66.0, 'NORMAL', 'Chị Lê Thị Lan', 'Đầu ca sáng, hệ thống lạnh ổn định.', '2026-12-23T06:15:00'),
  ('whl-02', 'wh-01', 3.1, 68.0, 'NORMAL', 'Chị Lê Thị Lan', 'Sau khi nhập lô thịt VietGAP LO-2026-0891.', '2026-12-24T06:20:00'),
  ('whl-03', 'wh-03', 3.8, 60.0, 'NORMAL', 'Chị Lê Thị Lan', 'Lưu mẫu bữa trưa 24/12 đủ niêm phong.', '2026-12-24T10:45:00'),
  ('whl-04', 'wh-04', 11.4, 78.0, 'WARNING', 'Anh Vũ Đức Minh', 'Cảnh báo nhiệt độ kho mát tăng cao khi mở cửa nhập hàng.', '2026-12-24T06:45:00');

-- 8. Đơn hàng cung ứng
INSERT OR IGNORE INTO purchase_orders (id, order_code, school_id, supplier_id, delivery_date, item_count, total_amount_vnd, notes, status) VALUES
  ('ord-01', 'DH-2026-1204', 'sch-01', 'sup-01', '2026-12-24T06:00:00', 2, 34500000, 'Thực phẩm tươi bữa trưa khối 1-5', 'COMPLETED'),
  ('ord-02', 'DH-2026-1205', 'sch-01', 'sup-03', '2026-12-25T06:00:00', 2, 19400000, 'Đặt cá hồi phi lê và tôm nõn cho thực đơn thứ Sáu', 'PENDING'),
  ('ord-03', 'DH-2026-1206', 'sch-03', 'sup-01', '2026-12-24T07:30:00', 2, 16800000, 'Thịt lợn sinh học & xương ống hầm canh', 'APPROVED'),
  ('ord-04', 'DH-2026-1207', 'sch-02', 'sup-02', '2026-12-24T06:30:00', 2, 12900000, 'Rau củ hữu cơ theo tuần', 'DELIVERING');

-- 9. Chi tiết mặt hàng trong đơn hàng
INSERT OR IGNORE INTO order_items (id, order_id, category_id, food_name, quantity, unit, unit_price_vnd, line_total_vnd) VALUES
  ('oi-01', 'ord-01', 'cat-meat', 'Thịt thăn lợn sinh học đạt chuẩn VietGAP', 145, 'kg', 150000, 21750000),
  ('oi-02', 'ord-01', 'cat-meat', 'Xương ống heo sạch hầm canh', 102, 'kg', 125000, 12750000),
  ('oi-03', 'ord-02', 'cat-seafood', 'Cá hồi phi lê tươi Na Uy', 40, 'kg', 380000, 15200000),
  ('oi-04', 'ord-02', 'cat-seafood', 'Tôm sú nõn bóc vỏ', 20, 'kg', 210000, 4200000),
  ('oi-05', 'ord-03', 'cat-meat', 'Sườn non lợn sạch đóng khay lạnh', 65, 'kg', 170000, 11050000),
  ('oi-06', 'ord-03', 'cat-meat', 'Thịt nạc vai xay', 46, 'kg', 125000, 5750000),
  ('oi-07', 'ord-04', 'cat-veg', 'Rau cải ngọt hữu cơ đóng túi', 82, 'kg', 35000, 2870000),
  ('oi-08', 'ord-04', 'cat-veg', 'Bí đỏ hồ lô & Cà rốt Đà Lạt VietGAP', 250, 'kg', 40120, 10030000);

-- 10. Lô hàng thực phẩm (có remaining_quantity phục vụ theo dõi tồn kho FEFO)
INSERT OR IGNORE INTO food_batches (
  id, batch_code, food_name, category_id, supplier_id, school_id, warehouse_id, order_id, assigned_delivery_user_id,
  origin_location, quantity, remaining_quantity, unit, total_value_vnd, temperature_c, received_date, expiry_date, status, certificate_number
) VALUES
  ('batch-001', 'LO-2026-0891', 'Thịt thăn lợn sinh học đạt chuẩn VietGAP', 'cat-meat', 'sup-01', 'sch-01', 'wh-01', 'ord-01', 'usr-delivery', 'Trang trại An Phú, Đông Anh, Hà Nội', 145, 25, 'kg', 21750000, 3.1, '2026-12-24T06:15:00', '2026-12-26T18:00:00', 'VALID', 'KD-TY-2026-99142'),
  ('batch-002', 'LO-2026-0892', 'Rau cải ngọt hữu cơ đóng túi', 'cat-veg', 'sup-02', 'sch-02', 'wh-04', 'ord-04', 'usr-delivery', 'Vùng trồng Sóc Sơn, Hà Nội', 82, 0, 'kg', 2870000, 11.4, '2026-12-24T06:40:00', '2026-12-25T20:00:00', 'ANOMALY', 'VG-HN-2026-4410'),
  ('batch-003', 'LO-2026-0893', 'Cá hồi phi lê tươi nhập khẩu Na Uy (Cắt khúc trường học)', 'cat-seafood', 'sup-03', 'sch-01', NULL, NULL, 'usr-delivery', 'Kho lạnh KCN Quang Minh, Mê Linh', 48, 0, 'kg', 18240000, 1.8, '2026-12-24T07:05:00', '2026-12-25T17:00:00', 'IN_TRANSIT', 'HQ-TS-2026-1102'),
  ('batch-004', 'LO-2026-0894', 'Gạo ST25 thơm dẻo đóng bao 25kg', 'cat-grain', 'sup-04', 'sch-01', 'wh-02', NULL, 'usr-delivery', 'Vùng nguyên liệu Sóc Trăng', 300, 180, 'kg', 9600000, 22.5, '2026-12-23T14:20:00', '2027-06-23T00:00:00', 'VALID', 'CBCL-ST25-8821'),
  ('batch-005', 'LO-2026-0895', 'Sữa tươi tiệt trùng không đường hộp 180ml', 'cat-dairy', 'sup-05', 'sch-04', NULL, NULL, 'usr-delivery', 'Nhà máy Sữa Ba Vì, Hà Nội', 1200, 1200, 'suất', 9840000, 5.2, '2026-12-24T06:00:00', '2026-12-30T00:00:00', 'REVIEW_NEEDED', 'VSATTP-SHD-550'),
  ('batch-006', 'LO-2026-0896', 'Sườn non lợn sạch đóng khay lạnh', 'cat-meat', 'sup-01', 'sch-03', NULL, 'ord-03', 'usr-delivery', 'Trang trại An Phú, Đông Anh, Hà Nội', 65, 0, 'kg', 11050000, 2.6, '2026-12-24T07:20:00', '2026-12-26T18:00:00', 'IN_TRANSIT', 'KD-TY-2026-99155');

-- 11. Biến động nhập / xuất kho
INSERT OR IGNORE INTO inventory_movements (id, warehouse_id, batch_id, movement_type, quantity, unit, actor_name, notes, created_at) VALUES
  ('inv-01', 'wh-02', 'batch-004', 'IN', 300, 'kg', 'Chị Lê Thị Lan', 'Nhập kho 12 bao gạo ST25.', '2026-12-23T14:25:00'),
  ('inv-02', 'wh-02', 'batch-004', 'OUT_COOKING', 120, 'kg', 'Chị Lê Thị Lan', 'Xuất nấu cơm bữa trưa ngày 23-24/12.', '2026-12-24T07:30:00'),
  ('inv-03', 'wh-01', 'batch-001', 'IN', 145, 'kg', 'Chị Lê Thị Lan', 'Nhập kho lạnh sau kiểm thực 3 bước.', '2026-12-24T06:20:00'),
  ('inv-04', 'wh-01', 'batch-001', 'OUT_COOKING', 120, 'kg', 'Chị Lê Thị Lan', 'Xuất bếp chế biến bữa trưa 1.240 suất.', '2026-12-24T08:00:00');

-- 12. Kết quả kiểm tra chứng từ AI
INSERT OR IGNORE INTO ai_verifications (
  id, batch_id, ai_status, confidence, summary, mismatch_label, expected_value, detected_value
) VALUES
  ('ai-001', 'batch-001', 'VERIFIED', 98, 'Chứng từ kiểm dịch thú y và hóa đơn điện tử khớp 100% với thông tin lô hàng.', NULL, NULL, NULL),
  ('ai-002', 'batch-002', 'WARNING', 64, 'AI phát hiện ngày thu hoạch trên ảnh tem bao bì (21/12) lệch với phiếu xuất kho (24/12) và nhiệt độ kho 11.4°C vượt ngưỡng tối đa 10°C.', 'Ngày thu hoạch & Nhiệt độ bảo quản', '24/12/2026 • 4°C–10°C', '21/12/2026 • 11.4°C'),
  ('ai-003', 'batch-003', 'ANALYZING', 87, 'Đang đối chiếu mã lô nhập khẩu hải quan và chứng nhận VSATTP.', NULL, NULL, NULL),
  ('ai-004', 'batch-004', 'VERIFIED', 99, 'Hồ sơ công bố chất lượng và hóa đơn VAT hợp lệ.', NULL, NULL, NULL),
  ('ai-005', 'batch-005', 'WARNING', 76, 'Hạn sử dụng còn 6 ngày (ngắn hơn ngưỡng chuẩn 15 ngày đối với sữa học đường).', 'Ngưỡng hạn sử dụng tối thiểu', '≥ 15 ngày kể từ ngày nhập', 'Còn 6 ngày (HSD 30/12/2026)'),
  ('ai-006', 'batch-006', 'VERIFIED', 96, 'Phiếu kiểm dịch thú y KD-TY-2026-99155 hợp lệ, đang trên xe lạnh 29C-884.12.', NULL, NULL, NULL);

-- 13. Nhật ký truy xuất chuỗi cung ứng
INSERT OR IGNORE INTO traceability_steps (
  id, batch_id, step_order, stage_name, actor_name, actor_role, event_time, location, notes, document_code, status
) VALUES
  ('step-1', 'batch-001', 1, 'Trang trại / Nhà cung cấp xuất lô', 'Ông Trần Văn Hùng', 'Nhà cung cấp', '2026-12-24T04:10:00', 'Trang trại An Phú, Đông Anh, Hà Nội', 'Đóng gói thùng bảo ôn 2°C, niêm phong tem QR truy xuất.', 'PXK-2412-01', 'COMPLETED'),
  ('step-2', 'batch-001', 2, 'Kiểm định & Đối soát chứng từ AI', 'FO AI Engine', 'Hệ thống AI', '2026-12-24T04:35:00', 'Cổng kiểm định điện tử', 'OCR xác thực dấu đỏ kiểm dịch số KD-TY-2026-99142 hợp lệ.', 'KD-TY-2026-99142', 'COMPLETED'),
  ('step-3', 'batch-001', 3, 'Vận chuyển lạnh đến trường', 'Anh Nguyễn Văn Tài', 'Nhân viên giao hàng', '2026-12-24T05:50:00', 'Xe lạnh 29C-884.12 (Nhiệt độ: 3.1°C)', 'Vận chuyển đúng tuyến, không mở niêm phong giữa đường.', NULL, 'COMPLETED'),
  ('step-4', 'batch-001', 4, 'Tiếp nhận tại Bếp ăn trường', 'Chị Lê Thị Lan', 'Nhân viên bếp ăn', '2026-12-24T06:15:00', 'Bếp ăn Trường Tiểu học Thực nghiệm Đông Đô', 'Kiểm tra cảm quan đạt yêu cầu, đã lưu mẫu thực phẩm 24h.', NULL, 'COMPLETED'),
  ('step-21', 'batch-002', 1, 'Thu hoạch & Đóng gói', 'HTX Thanh Xuân', 'Nhà cung cấp', '2026-12-24T04:00:00', 'Vùng trồng Sóc Sơn, Hà Nội', 'Tải lên phiếu xuất kho và ảnh chụp bao bì.', 'VG-HN-2026-4410', 'COMPLETED'),
  ('step-22', 'batch-002', 2, 'Cảnh báo AI kiểm tra chứng từ', 'FO AI Document Guard', 'Hệ thống AI', '2026-12-24T05:12:00', 'Hệ thống giám sát tự động', 'Phát hiện sai lệch ngày trên tem nhãn. Cần đơn vị giám sát đối chiếu thực tế.', NULL, 'ALERT'),
  ('step-31', 'batch-003', 1, 'Xuất kho bảo quản lạnh', 'Thủy sản An Bình', 'Nhà cung cấp', '2026-12-24T05:30:00', 'Kho lạnh KCN Quang Minh', 'Nhiệt độ xuất kho 1.8°C.', 'HQ-TS-2026-1102', 'COMPLETED'),
  ('step-32', 'batch-003', 2, 'Đang vận chuyển đến bếp ăn', 'Anh Nguyễn Văn Tài', 'Nhân viên giao hàng', '2026-12-24T07:05:00', 'Xe lạnh 29C-884.12 — Đường Hoàng Quốc Việt', 'Đang trên đường giao đến Bếp ăn Trường TH Thực nghiệm Đông Đô.', NULL, 'IN_PROGRESS'),
  ('step-41', 'batch-004', 1, 'Nhập kho khô trường học', 'Chị Lê Thị Lan', 'Nhân viên bếp ăn', '2026-12-23T14:20:00', 'Kho lương thực khô - Trường TH Thực nghiệm Đông Đô', 'Bao bì nguyên vẹn, độ ẩm đạt chuẩn.', 'CBCL-ST25-8821', 'COMPLETED'),
  ('step-51', 'batch-005', 1, 'Tiếp nhận tạm giữ chờ giám sát duyệt', 'Đoàn giám sát', 'Đơn vị giám sát', '2026-12-24T06:00:00', 'Trường Tiểu học Nguyễn Trãi', 'Yêu cầu kiểm tra hạn sử dụng lô sữa học đường.', 'VSATTP-SHD-550', 'ALERT'),
  ('step-61', 'batch-006', 1, 'Xuất kho nhà cung cấp Đồng Quê', 'Ông Trần Văn Hùng', 'Nhà cung cấp', '2026-12-24T06:30:00', 'Trang trại An Phú, Đông Anh', 'Bàn giao 65kg sườn non cho xe lạnh 29C-884.12.', 'KD-TY-2026-99155', 'COMPLETED'),
  ('step-62', 'batch-006', 2, 'Đang vận chuyển lạnh', 'Anh Nguyễn Văn Tài', 'Nhân viên giao hàng', '2026-12-24T07:20:00', 'Xe lạnh 29C-884.12 — Cầu Nhật Tân (2.6°C)', 'Đang vận chuyển tới Trường Mầm non Hoa Sen.', NULL, 'IN_PROGRESS');

-- 14. Thực đơn hằng ngày (nhiều ngày để phụ huynh tra cứu lịch thực đơn)
INSERT OR IGNORE INTO daily_menus (id, menu_date, school_id, grade_group, total_servings, kitchen_supervisor, sample_saved_at, dispatch_time, sample_cabinet_temp_c, meal_photo_url, status) VALUES
  ('menu-2026-12-24', '2026-12-24T11:30:00', 'sch-01', 'Khối 1 – 5 (Bán trú)', 1240, 'Chị Lê Thị Lan (Bếp trưởng)', '2026-12-24T10:45:00', '11:15', 3.8, '/images/meal-main.jpg', 'PUBLISHED'),
  ('menu-2026-12-23', '2026-12-23T11:30:00', 'sch-01', 'Khối 1 – 5 (Bán trú)', 1235, 'Chị Lê Thị Lan (Bếp trưởng)', '2026-12-23T10:40:00', '11:10', 3.6, '/images/meal-soup.jpg', 'PUBLISHED');

-- 15. Món ăn
INSERT OR IGNORE INTO meal_dishes (id, menu_id, name, meal_period, calories, protein_g, carbs_g, fat_g, image_url, description) VALUES
  ('dish-1', 'menu-2026-12-24', 'Thịt thăn lợn rim mắm nhĩ & Cơm gạo ST25', 'Bữa trưa', 540, 28, 66, 14, '/images/meal-main.jpg', 'Thịt thăn mềm thái vừa miếng, ít dầu mỡ, dùng kèm cơm dẻo nấu từ gạo ST25.'),
  ('dish-2', 'menu-2026-12-24', 'Canh bí đỏ hầm xương & Đậu phụ non sốt cà chua', 'Bữa trưa', 210, 12, 24, 7, '/images/meal-soup.jpg', 'Bổ sung vitamin A, canxi thực vật và chất xơ dễ tiêu hóa cho học sinh tiểu học.'),
  ('dish-3', 'menu-2026-12-24', 'Sữa chua nếp cẩm ít đường & Chuối tiêu hồng', 'Bữa phụ chiều', 185, 7, 31, 4, '/images/meal-snack.jpg', 'Bữa phụ chiều lúc 15:00 giúp bổ sung năng lượng và lợi khuẩn sau giờ nghỉ trưa.'),
  ('dish-4', 'menu-2026-12-23', 'Gà hấp lá chanh & Cơm trắng gạo ST25', 'Bữa trưa', 520, 29, 64, 12, '/images/meal-main.jpg', 'Thịt gà ta hấp mềm giữ vị ngọt tự nhiên, thực đơn ngày 23/12.');

-- 16. Nguyên liệu món ăn
INSERT OR IGNORE INTO dish_ingredients (id, dish_id, batch_id, name, origin_farm, batch_code, verified_standard) VALUES
  ('ing-1', 'dish-1', 'batch-001', 'Thịt thăn lợn sinh học', 'Trang trại An Phú, Đông Anh', 'LO-2026-0891', 'VietGAP • Kiểm dịch thú y'),
  ('ing-2', 'dish-1', 'batch-004', 'Gạo ST25', 'Tổng công ty Lương thực ĐBSCL', 'LO-2026-0894', 'Công bố chất lượng'),
  ('ing-3', 'dish-2', 'batch-001', 'Xương & Thịt lợn sạch hầm canh', 'Trang trại An Phú, Đông Anh', 'LO-2026-0891', 'VietGAP'),
  ('ing-4', 'dish-3', 'batch-005', 'Sữa tươi học đường', 'Nhà máy Sữa Ba Vì', 'LO-2026-0895', 'ISO 22000'),
  ('ing-5', 'dish-4', 'batch-004', 'Gạo ST25 thơm dẻo', 'Tổng công ty Lương thực ĐBSCL', 'LO-2026-0894', 'Công bố chất lượng');

-- 17. Thông báo phụ huynh
INSERT OR IGNORE INTO parent_notifications (id, school_id, title, message, severity, created_at) VALUES
  ('noti-1', 'sch-01', 'Đã hoàn tất kiểm thực 3 bước & lưu mẫu bữa trưa 24/12', 'Bếp ăn trường đã hoàn tất kiểm tra nguyên liệu đầu vào lúc 06:15 và lưu mẫu 24h theo quy định.', 'GOOD', '2026-12-24T10:50:00'),
  ('noti-2', 'sch-01', 'Cập nhật thực đơn tuần cuối tháng 12', 'Nhà trường đã bổ sung cá hồi Na Uy vào thực đơn thứ Sáu theo góp ý của Ban đại diện cha mẹ học sinh.', 'INFO', '2026-12-23T16:15:00');

-- 18. Phản hồi phụ huynh (có phản hồi 2 chiều từ BGH)
INSERT OR IGNORE INTO parent_feedbacks (id, menu_id, parent_user_id, parent_name, rating, comment, reply_text, replied_by, replied_at, created_at) VALUES
  ('fb-1', 'menu-2026-12-24', 'usr-parent', 'Chị Nguyễn Thảo Vy', 5, 'Rất yên tâm khi xem được mã lô thịt VietGAP và giờ lưu mẫu 24h trực tiếp trên hệ thống.', 'Nhà trường cảm ơn sự đồng hành của phụ huynh, bếp ăn sẽ tiếp tục duy trì công khai mẫu lưu mỗi ngày.', 'Cô Phạm Thu Hương (Ban giám hiệu)', '2026-12-24T13:00:00', '2026-12-24T12:15:00');

-- 19. Thống kê lịch sử
INSERT OR IGNORE INTO daily_supply_metrics (metric_date, day_label, valid_count, in_transit_count, alert_count) VALUES
  ('2026-12-18', 'T2', 38, 2, 1),
  ('2026-12-19', 'T3', 41, 1, 0),
  ('2026-12-20', 'T4', 36, 3, 2),
  ('2026-12-21', 'T5', 44, 2, 1),
  ('2026-12-22', 'T6', 42, 1, 0),
  ('2026-12-23', 'T7', 18, 0, 0);

-- 20. Bộ đếm mã tự động đơn điệu
INSERT OR REPLACE INTO sequence_counters (counter_key, current_value) VALUES
  ('batch_code', 896),
  ('order_code', 1208);

-- 21. Nhật ký kiểm toán khởi tạo
INSERT OR IGNORE INTO audit_logs (id, actor_user_id, actor_name, actor_role, action, entity_type, entity_id, school_id, details_json, created_at) VALUES
  ('aud-01', 'usr-kitchen', 'Chị Lê Thị Lan', 'KITCHEN_STAFF', 'BATCH_RECEIVED', 'food_batches', 'batch-001', 'sch-01', '{"batchCode":"LO-2026-0891","measuredTempC":3.1,"accepted":true}', '2026-12-24T06:15:00'),
  ('aud-02', 'usr-school', 'Cô Phạm Thu Hương', 'SCHOOL_ADMIN', 'MENU_PUBLISHED', 'daily_menus', 'menu-2026-12-24', 'sch-01', '{"servings":1240,"gradeGroup":"Khối 1 – 5 (Bán trú)"}', '2026-12-24T10:50:00');

-- 22. Sổ Kiểm thực 3 bước theo Quyết định 1246/QĐ-BYT (mẫu ngày 24/12/2026)
INSERT OR IGNORE INTO kitchen_inspections (
  id, school_id, menu_id, inspection_date, step_number, batch_id, dish_name, check_time,
  sensory_result, temp_c, hygiene_status, notes, inspector_name, approver_name
) VALUES
  ('insp-01', 'sch-01', 'menu-2026-12-24', '2026-12-24', 1, 'batch-001', 'Thịt thăn lợn sinh học VietGAP', '06:15', 'PASS', 3.1, 'PASS', 'Thịt hồng tươi, độ đàn hồi tốt, không mùi lạ, đủ phiếu kiểm dịch KD-TY-2026-99142.', 'Chị Lê Thị Lan', 'Cô Phạm Thu Hương'),
  ('insp-02', 'sch-01', 'menu-2026-12-24', '2026-12-24', 2, NULL, 'Thịt thăn lợn rim mắm nhĩ & Canh bí đỏ hầm xương', '09:30', 'PASS', 92.0, 'PASS', 'Khu sơ chế tách biệt sống - chín, nhiệt độ tâm món đạt > 75°C, nhân viên đủ mũ khẩu trang găng tay.', 'Chị Lê Thị Lan', 'Cô Phạm Thu Hương'),
  ('insp-03', 'sch-01', 'menu-2026-12-24', '2026-12-24', 3, NULL, 'Toàn bộ thực đơn bữa trưa khối 1–5', '10:55', 'PASS', 68.5, 'PASS', 'Món ăn chín đều, mùi vị phù hợp học sinh tiểu học, dụng cụ chia suất inox đã tiệt trùng.', 'Chị Lê Thị Lan', 'Cô Phạm Thu Hương');

-- 23. Sổ Lưu mẫu thức ăn 24 giờ theo từng món
INSERT OR IGNORE INTO food_samples (
  id, school_id, menu_id, sample_date, dish_name, meal_period, weight_grams,
  seal_code, cabinet_temp_c, sealed_at, sealed_by, destroy_due_at, status, notes
) VALUES
  ('smp-01', 'sch-01', 'menu-2026-12-24', '2026-12-24', 'Thịt thăn lợn rim mắm nhĩ & Cơm gạo ST25', 'Bữa trưa', 150, 'LM-2412-01', 3.8, '2026-12-24T10:45:00', 'Chị Lê Thị Lan', '2026-12-25T10:45:00', 'SEALED', 'Hộp inox tiệt trùng, niêm phong giấy có chữ ký Bếp trưởng và Y tế học đường.'),
  ('smp-02', 'sch-01', 'menu-2026-12-24', '2026-12-24', 'Canh bí đỏ hầm xương & Đậu phụ non sốt cà chua', 'Bữa trưa', 200, 'LM-2412-02', 3.8, '2026-12-24T10:48:00', 'Chị Lê Thị Lan', '2026-12-25T10:48:00', 'SEALED', 'Mẫu canh dạng lỏng ≥ 150ml theo QĐ 1246/QĐ-BYT.'),
  ('smp-03', 'sch-01', 'menu-2026-12-24', '2026-12-24', 'Sữa chua nếp cẩm ít đường & Chuối tiêu hồng', 'Bữa phụ chiều', 120, 'LM-2412-03', 3.7, '2026-12-24T14:30:00', 'Chị Lê Thị Lan', '2026-12-25T14:30:00', 'SEALED', 'Lưu mẫu trước giờ ăn phụ chiều 15:00.');

-- 24. Hồ sơ học sinh & dị ứng thực phẩm
INSERT OR IGNORE INTO students (
  id, student_code, full_name, school_id, class_name, grade_group, parent_user_id, allergens_json, dietary_notes, status
) VALUES
  ('stu-01', 'HS-DD-0402', 'Trần Gia Bảo', 'sch-01', '4A2', 'Khối 1 – 5 (Bán trú)', 'usr-parent', '["Hải sản","Đậu phộng"]', 'Không dùng tôm, cua, cá biển hoặc sốt có đậu phộng; thay thế bằng thịt thăn/trứng.', 'ACTIVE'),
  ('stu-02', 'HS-DD-0105', 'Trần Minh Châu', 'sch-01', '1A5', 'Khối 1 – 5 (Bán trú)', 'usr-parent', '["Sữa bò"]', 'Dị ứng nhẹ sữa bò tươi, ưu tiên sữa hạt hoặc trái cây vào bữa phụ chiều.', 'ACTIVE'),
  ('stu-03', 'HS-DD-0301', 'Nguyễn Hải Đăng', 'sch-01', '3A1', 'Khối 1 – 5 (Bán trú)', NULL, '["Trứng gà"]', 'Cần tách món trứng vào bữa sáng/trưa.', 'ACTIVE'),
  ('stu-04', 'HS-CVA-0602', 'Lê Phương Anh', 'sch-02', '6A2', 'Khối 6 – 9 (Bán trú)', NULL, '["Hải sản"]', 'Không dùng cá hồi và tôm sú.', 'ACTIVE');

-- Cập nhật số lượng đã giao mẫu cho đơn đã hoàn thành
UPDATE order_items SET delivered_quantity = quantity WHERE order_id = 'ord-01';

-- 25. Thư viện món ăn chuẩn & định lượng nguyên liệu trên 100 suất
INSERT OR IGNORE INTO recipes (
  id, code, school_id, name, meal_period, calories, protein_g, carbs_g, fat_g,
  allergen_tags_json, ingredients_per_100_json, description, image_url
) VALUES
  ('rcp-01', 'MA-001', NULL, 'Thịt thăn lợn rim mắm nhĩ & Cơm gạo ST25', 'Bữa trưa', 540, 28, 66, 14, '[]', '[{"itemName":"Thịt thăn lợn sinh học đạt chuẩn VietGAP","quantityPer100":11.5,"unit":"kg","categoryId":"cat-meat"},{"itemName":"Gạo ST25 thơm dẻo","quantityPer100":9.5,"unit":"kg","categoryId":"cat-grain"}]', 'Món chính giàu đạm nạc, ít dầu mỡ, phù hợp học sinh tiểu học và THCS.', '/images/meal-main.jpg'),
  ('rcp-02', 'MA-002', NULL, 'Cá hồi phi lê áp chảo sốt cam & Cơm ST25', 'Bữa trưa', 515, 29, 58, 15, '["Hải sản"]', '[{"itemName":"Cá hồi phi lê tươi Na Uy","quantityPer100":9.0,"unit":"kg","categoryId":"cat-seafood"},{"itemName":"Gạo ST25 thơm dẻo","quantityPer100":9.0,"unit":"kg","categoryId":"cat-grain"}]', 'Giàu Omega-3 hỗ trợ thị lực và trí não cho học sinh bán trú.', '/images/meal-main.jpg'),
  ('rcp-03', 'MA-003', NULL, 'Canh bí đỏ hầm xương & Đậu phụ non sốt cà chua', 'Bữa trưa', 210, 12, 24, 7, '["Đậu nành"]', '[{"itemName":"Xương ống heo sạch hầm canh","quantityPer100":7.5,"unit":"kg","categoryId":"cat-meat"},{"itemName":"Bí đỏ hồ lô VietGAP","quantityPer100":6.0,"unit":"kg","categoryId":"cat-veg"}]', 'Bổ sung vitamin A, canxi thực vật và chất xơ dễ tiêu hóa.', '/images/meal-soup.jpg'),
  ('rcp-04', 'MA-004', NULL, 'Gà hấp lá chanh & Cải ngọt luộc hữu cơ', 'Bữa trưa', 490, 30, 52, 11, '[]', '[{"itemName":"Thịt gà ta sạch","quantityPer100":12.0,"unit":"kg","categoryId":"cat-meat"},{"itemName":"Rau cải ngọt hữu cơ","quantityPer100":8.0,"unit":"kg","categoryId":"cat-veg"}]', 'Giữ vị ngọt tự nhiên, cân bằng rau xanh giàu vitamin.', '/images/meal-main.jpg'),
  ('rcp-05', 'MA-005', NULL, 'Sữa chua nếp cẩm ít đường & Chuối tiêu hồng', 'Bữa phụ chiều', 185, 7, 31, 4, '["Sữa bò"]', '[{"itemName":"Sữa tươi học đường","quantityPer100":100,"unit":"suất","categoryId":"cat-dairy"}]', 'Bữa phụ chiều lúc 15:00 giúp bổ sung năng lượng và lợi khuẩn.', '/images/meal-snack.jpg');

-- 26. Chốt suất ăn bán trú hằng ngày
INSERT OR IGNORE INTO meal_attendance (
  id, school_id, attendance_date, grade_group, enrolled_count, absent_count, confirmed_servings, unit_meal_budget_vnd, recorded_by, notes
) VALUES
  ('att-01', 'sch-01', '2026-12-24', 'Khối 1 – 5 (Bán trú)', 1240, 28, 1212, 35000, 'Cô Phạm Thu Hương', 'Đã trừ 28 học sinh nghỉ phép báo trước 08:00.'),
  ('att-02', 'sch-01', '2026-12-23', 'Khối 1 – 5 (Bán trú)', 1240, 15, 1225, 35000, 'Cô Phạm Thu Hương', 'Quân số ăn trưa ổn định.');

-- 27. Bảng giá hợp đồng theo Nhà cung cấp
INSERT OR IGNORE INTO supplier_price_contracts (
  id, supplier_id, school_id, category_id, item_name, unit, contract_price_vnd, effective_from, effective_to, status
) VALUES
  ('spc-01', 'sup-01', 'sch-01', 'cat-meat', 'Thịt thăn lợn sinh học đạt chuẩn VietGAP', 'kg', 148000, '2026-09-01', '2027-05-31', 'ACTIVE'),
  ('spc-02', 'sup-01', 'sch-01', 'cat-meat', 'Xương ống heo sạch hầm canh', 'kg', 122000, '2026-09-01', '2027-05-31', 'ACTIVE'),
  ('spc-03', 'sup-02', NULL, 'cat-veg', 'Rau cải ngọt hữu cơ', 'kg', 34000, '2026-09-01', '2027-05-31', 'ACTIVE'),
  ('spc-04', 'sup-03', 'sch-01', 'cat-seafood', 'Cá hồi phi lê tươi Na Uy', 'kg', 375000, '2026-09-01', '2027-05-31', 'ACTIVE'),
  ('spc-05', 'sup-04', NULL, 'cat-grain', 'Gạo ST25 thơm dẻo', 'kg', 32000, '2026-09-01', '2027-08-31', 'ACTIVE');

-- 28. Hồ sơ pháp lý bếp ăn & Khám sức khỏe / tập huấn nhân viên
INSERT OR IGNORE INTO compliance_documents (
  id, school_id, supplier_id, doc_type, title, holder_name, doc_number, issued_date, expiry_date, notes
) VALUES
  ('doc-01', 'sch-01', NULL, 'ATTP_CERT', 'Giấy chứng nhận cơ sở đủ điều kiện ATTP Bếp Đông Đô', 'Trường TH Thực nghiệm Đông Đô', 'ATTP-CG-2025-118', '2025-02-01', '2028-02-01', 'Cấp bởi Chi cục ATVSTP Thành phố.'),
  ('doc-02', 'sch-01', 'sup-01', 'CONTRACT', 'Hợp đồng nguyên tắc cung ứng thực phẩm sạch năm học 2026–2027', 'Công ty TNHH Thực phẩm Sạch Đồng Quê', 'HD-DD-DQ-2026', '2026-08-25', '2027-05-31', 'Cam kết truy xuất QR 100% lô hàng.'),
  ('doc-03', 'sch-01', NULL, 'STAFF_HEALTH', 'Giấy khám sức khỏe định kỳ Bếp trưởng', 'Chị Lê Thị Lan', 'KSK-BV-2026-0412', '2026-01-20', '2027-01-20', 'Sắp đến hạn khám lại định kỳ 12 tháng.'),
  ('doc-04', 'sch-01', NULL, 'STAFF_TRAINING', 'Chứng nhận tập huấn kiến thức VSATTP tổ bếp', 'Tổ bếp bán trú Đông Đô (8 người)', 'TH-ATTP-2026-88', '2026-08-10', '2027-08-10', '100% nhân viên trực tiếp chế biến đạt yêu cầu.');

-- 29. Sổ biên bản thanh tra định kỳ & đột xuất
INSERT OR IGNORE INTO inspection_audits (
  id, audit_code, school_id, audit_type, audit_date, inspector_user_id, inspector_name,
  checklist_json, total_score, max_score, conclusion, corrective_deadline, corrective_status, corrective_note
) VALUES
  ('ia-01', 'TT-2026-0001', 'sch-01', 'PERIODIC', '2026-12-20', 'usr-inspector', 'KS. Hoàng Đức Mạnh', '[{"criterion":"Vệ sinh khu sơ chế sống–chín","score":25,"maxScore":25,"note":"Tách biệt đúng quy định"},{"criterion":"Nhiệt độ kho lạnh & tủ lưu mẫu 24h","score":25,"maxScore":25,"note":"Đạt 3.1°C – 3.8°C"},{"criterion":"Hồ sơ kiểm thực 3 bước & truy xuất QR","score":24,"maxScore":25,"note":"Đầy đủ chữ ký xác nhận"},{"criterion":"Trang bị bảo hộ & hồ sơ sức khỏe tổ bếp","score":22,"maxScore":25,"note":"Lưu ý lịch khám lại T1/2027"}]', 96, 100, 'PASS', NULL, 'NONE', NULL),
  ('ia-02', 'TT-2026-0002', 'sch-02', 'SURPRISE', '2026-12-24', 'usr-inspector', 'KS. Hoàng Đức Mạnh', '[{"criterion":"Vệ sinh khu sơ chế sống–chín","score":22,"maxScore":25,"note":"Ổn định"},{"criterion":"Nhiệt độ kho lạnh & tủ lưu mẫu 24h","score":10,"maxScore":25,"note":"Kho mát rau củ đo 11.4°C vượt chuẩn"},{"criterion":"Hồ sơ kiểm thực 3 bước & truy xuất QR","score":20,"maxScore":25,"note":"Cần bổ sung tem lô rau cải"},{"criterion":"Trang bị bảo hộ & hồ sơ sức khỏe tổ bếp","score":22,"maxScore":25,"note":"Đạt"}]', 74, 100, 'CONDITIONAL', '2027-01-05', 'OPEN', 'Yêu cầu bảo trì gioăng cửa kho mát KHO-CVA-LANH và gửi ảnh xác nhận nhiệt độ ≤ 8°C.');

-- 30. Cảm biến IoT mẫu & Kênh thông báo ngoài
INSERT OR IGNORE INTO iot_sensors (
  id, sensor_code, name, school_id, warehouse_id, api_key_hash, key_prefix, status, last_reading_at
) VALUES
  ('iot-01', 'SENS-DD-COLD01', 'Cảm biến nhiệt kho lạnh chính TH Đông Đô', 'sch-01', 'wh-01', 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', 'fo_demo_01', 'ACTIVE', '2026-12-24T06:20:00');

INSERT OR IGNORE INTO notification_channels (id, school_id, channel_type, endpoint_or_address, enabled) VALUES
  ('nch-01', 'sch-01', 'EMAIL', 'bgh.bantru@dongdo.edu.vn', 1),
  ('nch-02', 'sch-01', 'ZALO_OA', 'zalo-oa://dongdo-school-food', 0);

INSERT OR REPLACE INTO sequence_counters (counter_key, current_value) VALUES
  ('audit_code', 2),
  ('incident_code', 1),
  ('tender_code', 1);

-- 31. FO v1.0.0: Đơn hàng phát sinh chênh lệch giá để Price Anomaly Radar nhận diện tức thì
INSERT OR IGNORE INTO purchase_orders (id, order_code, school_id, supplier_id, delivery_date, item_count, total_amount_vnd, notes, status) VALUES
  ('ord-05', 'DH-2026-1208', 'sch-04', 'sup-02', '2026-12-24T08:00:00', 2, 13440000, 'Đơn đặt bổ sung đột xuất cuối tuần (giá mua lẻ tăng cao)', 'APPROVED');

INSERT OR IGNORE INTO order_items (id, order_id, category_id, food_name, quantity, unit, unit_price_vnd, line_total_vnd) VALUES
  ('oi-09', 'ord-05', 'cat-veg', 'Rau cải ngọt hữu cơ', 120, 'kg', 42000, 5040000),
  ('oi-10', 'ord-05', 'cat-meat', 'Thịt thăn lợn sinh học đạt chuẩn VietGAP', 48, 'kg', 175000, 8400000);

-- 32. FO v1.0.0: Thư viện thực đơn mở rộng (tổng 13 món phục vụ Bộ Tối ưu Dinh dưỡng Bộ Y tế)
INSERT OR IGNORE INTO recipes (
  id, code, school_id, name, meal_period, calories, protein_g, carbs_g, fat_g,
  allergen_tags_json, ingredients_per_100_json, description, image_url
) VALUES
  ('rcp-06', 'MA-006', NULL, 'Thịt bò xào súp lơ xanh & Cơm gạo ST25', 'Bữa trưa', 525, 31, 59, 13, '[]', '[{"itemName":"Thịt thăn bò sạch","quantityPer100":9.5,"unit":"kg","categoryId":"cat-meat"},{"itemName":"Gạo ST25 thơm dẻo","quantityPer100":9.0,"unit":"kg","categoryId":"cat-grain"},{"itemName":"Súp lơ xanh VietGAP","quantityPer100":6.5,"unit":"kg","categoryId":"cat-veg"}]', 'Giàu sắt và vitamin C hỗ trợ tăng trưởng chiều cao và sức đề kháng.', '/images/meal-main.jpg'),
  ('rcp-07', 'MA-007', NULL, 'Sườn non hầm khoai tây cà rốt & Cơm ST25', 'Bữa trưa', 555, 26, 62, 18, '[]', '[{"itemName":"Sườn non lợn sạch đóng khay lạnh","quantityPer100":11.0,"unit":"kg","categoryId":"cat-meat"},{"itemName":"Gạo ST25 thơm dẻo","quantityPer100":9.2,"unit":"kg","categoryId":"cat-grain"},{"itemName":"Cà rốt Đà Lạt VietGAP","quantityPer100":5.5,"unit":"kg","categoryId":"cat-veg"}]', 'Món mềm đậm vị, dễ ăn với học sinh mầm non và tiểu học.', '/images/meal-main.jpg'),
  ('rcp-08', 'MA-008', NULL, 'Tôm sú rim thịt băm & Cơm gạo ST25', 'Bữa trưa', 505, 30, 56, 13, '["Hải sản"]', '[{"itemName":"Tôm sú nõn bóc vỏ","quantityPer100":8.0,"unit":"kg","categoryId":"cat-seafood"},{"itemName":"Thịt thăn lợn sinh học đạt chuẩn VietGAP","quantityPer100":5.0,"unit":"kg","categoryId":"cat-meat"},{"itemName":"Gạo ST25 thơm dẻo","quantityPer100":9.0,"unit":"kg","categoryId":"cat-grain"}]', 'Nguồn canxi và đạm sinh học cao cho lứa tuổi học đường.', '/images/meal-main.jpg'),
  ('rcp-09', 'MA-009', NULL, 'Canh mồng tơi thịt băm & Cà chua trứng hấp', 'Bữa trưa', 195, 13, 18, 7, '["Trứng gà"]', '[{"itemName":"Rau cải ngọt hữu cơ","quantityPer100":6.5,"unit":"kg","categoryId":"cat-veg"},{"itemName":"Thịt nạc vai xay","quantityPer100":4.5,"unit":"kg","categoryId":"cat-meat"}]', 'Món canh thanh mát giàu chất xơ hòa tan dễ tiêu hóa.', '/images/meal-soup.jpg'),
  ('rcp-10', 'MA-010', NULL, 'Canh chua cá lóc & Đậu bắp tươi', 'Bữa trưa', 180, 14, 16, 5, '["Hải sản"]', '[{"itemName":"Cá lóc phi lê sạch","quantityPer100":7.0,"unit":"kg","categoryId":"cat-seafood"},{"itemName":"Cà chua hữu cơ","quantityPer100":4.0,"unit":"kg","categoryId":"cat-veg"}]', 'Vị chua dịu nhẹ, kích thích vị giác cho bữa trưa học sinh.', '/images/meal-soup.jpg'),
  ('rcp-11', 'MA-011', NULL, 'Canh rau ngót thịt nạc băm & Bí xanh luộc', 'Bữa trưa', 165, 12, 15, 5, '[]', '[{"itemName":"Rau ngót sạch VietGAP","quantityPer100":6.0,"unit":"kg","categoryId":"cat-veg"},{"itemName":"Thịt nạc vai xay","quantityPer100":4.0,"unit":"kg","categoryId":"cat-meat"}]', 'Không chứa chất gây dị ứng phổ biến, thích hợp mọi lứa tuổi.', '/images/meal-soup.jpg'),
  ('rcp-12', 'MA-012', NULL, 'Chè hạt sen long nhãn ít đường & Thanh long ruột đỏ', 'Bữa phụ chiều', 175, 5, 34, 2, '[]', '[{"itemName":"Hạt sen khô Huế","quantityPer100":3.5,"unit":"kg","categoryId":"cat-grain"},{"itemName":"Thanh long ruột đỏ VietGAP","quantityPer100":10.0,"unit":"kg","categoryId":"cat-veg"}]', 'Bữa phụ chiều an thần, mát lành, không chứa sữa bò hay hải sản.', '/images/meal-snack.jpg'),
  ('rcp-13', 'MA-013', NULL, 'Bánh mì nguyên cám phết bơ mè & Táo giòn', 'Bữa phụ chiều', 210, 7, 33, 6, '[]', '[{"itemName":"Bánh mì nguyên cám","quantityPer100":100,"unit":"suất","categoryId":"cat-grain"},{"itemName":"Táo tươi nhập khẩu","quantityPer100":9.0,"unit":"kg","categoryId":"cat-veg"}]', 'Cung cấp năng lượng bền bỉ cho giờ học buổi chiều.', '/images/meal-snack.jpg');

-- 33. FO v1.0.0: Hành trình GPS & nhiệt độ xe lạnh (Bản đồ Chuỗi lạnh & Route Replay)
INSERT OR IGNORE INTO vehicle_telemetry_points (id, batch_id, vehicle_plate, driver_name, lat, lng, speed_kmh, temperature_c, status, location_label, recorded_at) VALUES
  ('vtp-01', 'batch-001', '29C-884.12', 'Anh Nguyễn Văn Tài', 21.1765, 105.7740, 28, 2.5, 'NORMAL', 'Trang trại An Phú, Đông Anh', '2026-12-24T04:10:00'),
  ('vtp-02', 'batch-001', '29C-884.12', 'Anh Nguyễn Văn Tài', 21.1320, 105.7920, 48, 2.7, 'NORMAL', 'Đường Võ Nguyên Giáp', '2026-12-24T04:45:00'),
  ('vtp-03', 'batch-001', '29C-884.12', 'Anh Nguyễn Văn Tài', 21.0950, 105.8180, 42, 2.9, 'NORMAL', 'Cầu Nhật Tân', '2026-12-24T05:15:00'),
  ('vtp-04', 'batch-001', '29C-884.12', 'Anh Nguyễn Văn Tài', 21.0645, 105.8020, 31, 3.0, 'NORMAL', 'Đường Võ Chí Công', '2026-12-24T05:45:00'),
  ('vtp-05', 'batch-001', '29C-884.12', 'Anh Nguyễn Văn Tài', 21.0468, 105.7926, 0, 3.1, 'NORMAL', 'Cổng bếp TH Thực nghiệm Đông Đô', '2026-12-24T06:15:00'),

  ('vtp-11', 'batch-002', '29H-412.68', 'Anh Trần Minh Đức', 21.2180, 105.8160, 24, 6.2, 'NORMAL', 'HTX Hữu cơ Thanh Xuân, Sóc Sơn', '2026-12-24T04:05:00'),
  ('vtp-12', 'batch-002', '29H-412.68', 'Anh Trần Minh Đức', 21.1680, 105.8120, 44, 7.8, 'NORMAL', 'Cao tốc Nội Bài – Nhật Tân', '2026-12-24T04:55:00'),
  ('vtp-13', 'batch-002', '29H-412.68', 'Anh Trần Minh Đức', 21.1060, 105.8220, 18, 10.6, 'WARNING', 'Tắc đường đầu cầu Nhật Tân (mở cửa kiểm tra)', '2026-12-24T05:35:00'),
  ('vtp-14', 'batch-002', '29H-412.68', 'Anh Trần Minh Đức', 21.0680, 105.8280, 22, 11.2, 'WARNING', 'Đường Âu Cơ, Tây Hồ', '2026-12-24T06:10:00'),
  ('vtp-15', 'batch-002', '29H-412.68', 'Anh Trần Minh Đức', 21.0445, 105.8331, 0, 11.4, 'WARNING', 'Kho mát THCS Chu Văn An', '2026-12-24T06:40:00'),

  ('vtp-21', 'batch-003', '29C-884.12', 'Anh Nguyễn Văn Tài', 21.0725, 105.7830, 20, 1.8, 'NORMAL', 'Kho lạnh Thủy sản An Bình', '2026-12-24T05:30:00'),
  ('vtp-22', 'batch-003', '29C-884.12', 'Anh Nguyễn Văn Tài', 21.0620, 105.7875, 36, 1.9, 'NORMAL', 'Ngã tư Phạm Văn Đồng – Xuân Đỉnh', '2026-12-24T06:20:00'),
  ('vtp-23', 'batch-003', '29C-884.12', 'Anh Nguyễn Văn Tài', 21.0510, 105.7890, 28, 1.8, 'NORMAL', 'Đang tiến vào đường Hoàng Quốc Việt', '2026-12-24T07:05:00'),

  ('vtp-31', 'batch-006', '29C-884.12', 'Anh Nguyễn Văn Tài', 21.1765, 105.7740, 25, 2.3, 'NORMAL', 'Trang trại An Phú, Đông Anh', '2026-12-24T06:30:00'),
  ('vtp-32', 'batch-006', '29C-884.12', 'Anh Nguyễn Văn Tài', 21.1040, 105.8140, 46, 2.5, 'NORMAL', 'Cầu Nhật Tân hướng Nam', '2026-12-24T06:58:00'),
  ('vtp-33', 'batch-006', '29C-884.12', 'Anh Nguyễn Văn Tài', 21.0715, 105.8010, 34, 2.6, 'NORMAL', 'Đang tới KĐT Ngoại Giao Đoàn', '2026-12-24T07:20:00');

-- 34. FO v1.0.0: 1 sự cố mẫu tại Phòng Điều hành Khủng hoảng để minh họa Đồ thị Truy vết Đa trường 72h
INSERT OR IGNORE INTO food_incidents (
  id, incident_code, school_id, meal_date, affected_classes_json, affected_count, symptoms,
  severity, status, suspected_batch_ids_json, lockdown_applied, reported_by_user_id, reported_by_name, created_at
) VALUES (
  'inc-01', 'SC-2026-0001', 'sch-01', '2026-12-24', '["4A2","3A1"]', 5,
  'Đau bụng nhẹ và buồn nôn thoáng qua sau bữa trưa 2 giờ — đang kiểm tra truy vết chéo các trường cùng đợt nhập.',
  'HIGH', 'INVESTIGATING', '["batch-001"]', 0, 'usr-school', 'Cô Phạm Thu Hương', '2026-12-24T13:45:00'
);

-- 35. FO v1.0.0: Hồ sơ mời chào giá cạnh tranh NCC (E-Procurement RFQ) & 2 hồ sơ dự thầu
INSERT OR IGNORE INTO procurement_tenders (
  id, tender_code, school_id, title, period_label, deadline_date, items_json,
  price_weight, sla_weight, status, created_by_name, created_at
) VALUES (
  'tnd-01', 'CG-2026-0001', 'sch-01', 'Mời chào giá thực phẩm tươi sống Quý I/2027 — Bếp TH Đông Đô',
  'Quý I/2027 (01/01 – 31/03/2027)', '2027-01-10',
  '[{"itemName":"Thịt thăn lợn sinh học đạt chuẩn VietGAP","categoryId":"cat-meat","unit":"kg","estimatedQty":1200,"ceilingPriceVnd":155000},{"itemName":"Xương ống heo sạch hầm canh","categoryId":"cat-meat","unit":"kg","estimatedQty":800,"ceilingPriceVnd":128000},{"itemName":"Rau cải ngọt hữu cơ","categoryId":"cat-veg","unit":"kg","estimatedQty":900,"ceilingPriceVnd":38000}]',
  60, 40, 'OPEN', 'Cô Phạm Thu Hương', '2026-12-20T09:00:00'
);

INSERT OR IGNORE INTO tender_bids (
  id, tender_id, supplier_id, bid_items_json, total_bid_vnd, sla_score, price_score, composite_score,
  certifications_snapshot_json, notes, status, submitted_by_name, created_at
) VALUES (
  'bid-01', 'tnd-01', 'sup-01',
  '[{"itemName":"Thịt thăn lợn sinh học đạt chuẩn VietGAP","unit":"kg","estimatedQty":1200,"unitPriceVnd":145000,"lineTotalVnd":174000000},{"itemName":"Xương ống heo sạch hầm canh","unit":"kg","estimatedQty":800,"unitPriceVnd":120000,"lineTotalVnd":96000000},{"itemName":"Rau cải ngọt hữu cơ","unit":"kg","estimatedQty":900,"unitPriceVnd":35000,"lineTotalVnd":31500000}]',
  301500000, 96.5, 97.5, 97.1,
  '["VietGAP","ISO 22000","VSATTP"]', 'Cam kết xe bảo ôn 2°C–4°C và đối soát tem QR 100% đơn giao.', 'SUBMITTED', 'Ông Trần Văn Hùng', '2026-12-22T10:15:00'
), (
  'bid-02', 'tnd-01', 'sup-02',
  '[{"itemName":"Thịt thăn lợn sinh học đạt chuẩn VietGAP","unit":"kg","estimatedQty":1200,"unitPriceVnd":142000,"lineTotalVnd":170400000},{"itemName":"Xương ống heo sạch hầm canh","unit":"kg","estimatedQty":800,"unitPriceVnd":119000,"lineTotalVnd":95200000},{"itemName":"Rau cải ngọt hữu cơ","unit":"kg","estimatedQty":900,"unitPriceVnd":31500,"lineTotalVnd":28350000}]',
  293950000, 72.0, 100.0, 88.8,
  '["VietGAP","Hữu cơ PGS"]', 'Ưu đãi chiết khấu 3% khi chốt đơn hàng tuần cố định trước thứ Năm.', 'SUBMITTED', 'Đại diện HTX Thanh Xuân', '2026-12-23T15:30:00'
);
