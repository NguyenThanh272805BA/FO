export type UserRole =
  | 'SYSTEM_ADMIN'
  | 'REGULATOR'
  | 'INSPECTOR'
  | 'SCHOOL_ADMIN'
  | 'KITCHEN_STAFF'
  | 'SUPPLIER'
  | 'DELIVERY_STAFF'
  | 'PARENT';

export type UxDensityMode = 'operational' | 'field_mobile' | 'parent';

export type NavSectionId =
  | 'admin-users'
  | 'admin-categories'
  | 'admin-rbac'
  | 'dashboard'
  | 'command-center'
  | 'bi-analytics'
  | 'procurement'
  | 'inspector-audit'
  | 'school-overview'
  | 'kitchen-ops'
  | 'supplier-portal'
  | 'delivery-routes'
  | 'batches'
  | 'orders'
  | 'inventory'
  | 'meal-finance'
  | 'governance'
  | 'menus'
  | 'suppliers'
  | 'reports'
  | 'parent-portal';

export type PermissionKey =
  | 'user:manage'
  | 'category:manage'
  | 'supplier:manage'
  | 'school:manage'
  | 'batch:create'
  | 'batch:verify_ai'
  | 'batch:receive'
  | 'batch:delete'
  | 'order:create'
  | 'order:approve'
  | 'order:dispatch'
  | 'warehouse:check'
  | 'menu:edit'
  | 'menu:publish'
  | 'notification:create'
  | 'delivery:update'
  | 'feedback:submit'
  | 'feedback:reply'
  | 'report:export'
  | 'audit:read';

export interface RoleDefinition {
  code: UserRole;
  label: string;
  uxMode: UxDensityMode;
  defaultSection: NavSectionId;
  goalHint: string;
  permissions: readonly PermissionKey[];
  allowedSections: readonly NavSectionId[];
}

export interface AuthenticatedUser {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  roleLabel: string;
  uxMode: UxDensityMode;
  defaultSection: NavSectionId;
  goalHint: string;
  organization: string;
  schoolId: string | null;
  schoolName: string | null;
  supplierId: string | null;
  supplierName: string | null;
  vehiclePlate: string | null;
  childClassInfo: string | null;
  status: 'ACTIVE' | 'LOCKED';
  permissions: readonly PermissionKey[];
  allowedSections: readonly NavSectionId[];
}

export interface UserAccountRow {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: UserRole;
  roleLabel: string;
  organization: string;
  schoolId: string | null;
  supplierId: string | null;
  vehiclePlate?: string | null;
  childClassInfo?: string | null;
  status: 'ACTIVE' | 'LOCKED';
  createdAt: string;
}

export interface DeliveryDriverOption {
  id: string;
  fullName: string;
  vehiclePlate: string | null;
  supplierId: string | null;
}
