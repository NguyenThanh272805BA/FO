import type { SupplyAnomalyAlert } from '@/types/api';
import type {
  AuthenticatedUser,
  PermissionKey,
  UserRole,
  UxDensityMode,
} from '@/types/role';

export function hasPermission(
  user: AuthenticatedUser,
  permission: PermissionKey,
): boolean {
  return user.permissions.includes(permission);
}

export const PERMISSION_LABELS: Record<PermissionKey, string> = {
  'user:manage': 'Quản lý tài khoản',
  'category:manage': 'Quản lý danh mục thực phẩm',
  'supplier:manage': 'Quản lý nhà cung cấp',
  'school:manage': 'Quản lý trường học',
  'batch:create': 'Tạo lô hàng mới',
  'batch:verify_ai': 'Kiểm tra & duyệt chứng từ',
  'batch:receive': 'Tiếp nhận hàng tại bếp',
  'batch:delete': 'Xóa lô hàng',
  'order:create': 'Tạo đơn đặt hàng',
  'order:approve': 'Duyệt đơn đặt hàng',
  'order:dispatch': 'Xuất kho giao hàng',
  'warehouse:check': 'Kiểm tra kho & tủ lưu mẫu',
  'menu:edit': 'Chỉnh sửa thực đơn',
  'menu:publish': 'Công bố thực đơn',
  'notification:create': 'Gửi thông báo phụ huynh',
  'delivery:update': 'Cập nhật giao nhận',
  'feedback:submit': 'Gửi góp ý bữa ăn',
  'feedback:reply': 'Trả lời góp ý phụ huynh',
  'report:export': 'Xuất báo cáo',
  'audit:read': 'Xem lịch sử thao tác',
};

export const UX_MODE_LABELS: Record<UxDensityMode, string> = {
  operational: 'Giao diện quản lý',
  field_mobile: 'Giao diện giao hàng',
  parent: 'Giao diện phụ huynh',
};

export const ROLE_LABELS: Record<UserRole, string> = {
  SYSTEM_ADMIN: 'Quản trị hệ thống',
  REGULATOR: 'Cơ quan quản lý',
  INSPECTOR: 'Đơn vị giám sát',
  SCHOOL_ADMIN: 'Ban giám hiệu',
  KITCHEN_STAFF: 'Nhân viên bếp ăn',
  SUPPLIER: 'Nhà cung cấp',
  DELIVERY_STAFF: 'Nhân viên giao hàng',
  PARENT: 'Phụ huynh học sinh',
};

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  AUTH_LOGIN: 'Đăng nhập hệ thống',
  AUTH_LOGOUT: 'Đăng xuất hệ thống',
  USER_PASSWORD_CHANGED: 'Đổi mật khẩu',
  USER_PASSWORD_RESET: 'Đặt lại mật khẩu',
  USER_CREATED: 'Tạo tài khoản mới',
  USER_UPDATED: 'Cập nhật tài khoản',
  USER_LOCKED: 'Khóa tài khoản',
  USER_UNLOCKED: 'Mở khóa tài khoản',
  CATEGORY_CREATED: 'Thêm danh mục thực phẩm',
  CATEGORY_UPDATED: 'Cập nhật danh mục thực phẩm',
  CATEGORY_DELETED: 'Xóa danh mục thực phẩm',
  SCHOOL_CREATED: 'Thêm trường học mới',
  SCHOOL_UPDATED: 'Cập nhật thông tin trường',
  SUPPLIER_CREATED: 'Thêm nhà cung cấp mới',
  SUPPLIER_UPDATED: 'Cập nhật nhà cung cấp',
  SUPPLIER_STATUS_CHANGED: 'Đổi trạng thái nhà cung cấp',
  BATCH_CREATED: 'Tạo lô hàng mới',
  BATCH_UPDATED: 'Cập nhật thông tin lô hàng',
  BATCH_DELETED: 'Xóa lô hàng',
  BATCH_RECEIVED: 'Bếp tiếp nhận lô hàng',
  BATCH_KITCHEN_ACCEPTED: 'Bếp đồng ý nhận lô hàng',
  BATCH_KITCHEN_REJECTED: 'Bếp từ chối lô hàng',
  BATCH_AI_REVIEWED: 'Duyệt kiểm tra chứng từ',
  BATCH_RECALLED: 'Kích hoạt lệnh thu hồi khẩn cấp',
  RECALL_RESOLVED: 'Đóng sự cố thu hồi',
  KITCHEN_INSPECTION_RECORDED: 'Ghi sổ kiểm thực 3 bước',
  FOOD_SAMPLE_SEALED: 'Niêm phong mẫu lưu 24 giờ',
  FOOD_SAMPLE_DESTROYED: 'Xác nhận hủy mẫu sau 24 giờ',
  FOOD_SAMPLE_HELD: 'Niêm phong giữ mẫu sự cố',
  STUDENT_CREATED: 'Thêm hồ sơ học sinh',
  STUDENT_ALLERGENS_UPDATED: 'Cập nhật dị ứng thực phẩm học sinh',
  ORDER_CREATED: 'Tạo đơn đặt hàng',
  ORDER_STATUS_CHANGED: 'Cập nhật trạng thái đơn hàng',
  MENU_PUBLISHED: 'Công bố thực đơn',
  MENU_DRAFTED: 'Chuyển thực đơn về nháp',
  REPORT_EXPORTED: 'Xuất báo cáo',
  INCIDENT_REPORTED: 'Báo cáo sự cố an toàn thực phẩm',
  INCIDENT_LOCKDOWN_EXECUTED: 'Phong tỏa đa trường khẩn cấp',
  NUTRITION_WEEK_OPTIMIZED: 'Tối ưu thực đơn tuần theo chuẩn BYT',
  TENDER_CREATED: 'Mở gói mời chào giá NCC',
  TENDER_AWARDED: 'Trao thầu & đồng bộ bảng giá hợp đồng',
};

export const ENTITY_TYPE_LABELS: Record<string, string> = {
  users: 'Tài khoản người dùng',
  roles: 'Nhóm phân quyền',
  schools: 'Trường học',
  suppliers: 'Nhà cung cấp',
  food_categories: 'Danh mục thực phẩm',
  warehouses: 'Kho hàng & tủ mẫu',
  purchase_orders: 'Đơn đặt hàng',
  food_batches: 'Lô thực phẩm',
  daily_menus: 'Thực đơn hằng ngày',
  meal_dishes: 'Món ăn',
  parent_notifications: 'Thông báo phụ huynh',
  parent_feedbacks: 'Góp ý phụ huynh',
  kitchen_inspections: 'Sổ kiểm thực 3 bước',
  food_samples: 'Sổ lưu mẫu 24 giờ',
  batch_recalls: 'Lệnh thu hồi khẩn cấp',
  students: 'Hồ sơ học sinh',
  reports: 'Báo cáo tổng hợp',
  food_incidents: 'Sự cố an toàn thực phẩm',
  procurement_tenders: 'Gói mời chào giá NCC',
  integrity_ledger: 'Sổ cái mật mã bất biến',
};

export const ANOMALY_CATEGORY_LABELS: Record<SupplyAnomalyAlert['category'], string> = {
  COLD_CHAIN: 'Nhiệt độ bảo quản',
  SHELF_LIFE: 'Hạn sử dụng',
  SUPPLIER_RISK: 'Nhà cung cấp',
  PRICE_OUTLIER: 'Giá cả bất thường',
  DOCUMENT_AI: 'Chứng từ kiểm định',
};

export function getPermissionLabel(key: PermissionKey): string {
  return PERMISSION_LABELS[key];
}

export function getUxModeLabel(mode: UxDensityMode): string {
  return UX_MODE_LABELS[mode];
}

export function getRoleLabel(roleCode: string): string {
  return (ROLE_LABELS as Record<string, string>)[roleCode] ?? roleCode;
}

export function getAuditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action;
}

export function getEntityTypeLabel(entityType: string): string {
  return ENTITY_TYPE_LABELS[entityType] ?? entityType;
}

export function getAnomalyCategoryLabel(
  category: SupplyAnomalyAlert['category'],
): string {
  return ANOMALY_CATEGORY_LABELS[category];
}
