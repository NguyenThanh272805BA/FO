import crypto from 'node:crypto';
import { openDatabase } from '../db/connection.js';
import {
  analyzeMealTrayAndMenu,
  runDocumentOcrVerification,
  type AiMealReviewDto,
} from '../services/aiEngine.js';
import { studentRepository } from './studentRepository.js';
import { platformExtrasRepository } from './platformExtrasRepository.js';
import { ledgerCryptoService } from '../services/ledgerCryptoService.js';
import { publishRealtimeEvent } from '../services/realtimeEventBus.js';

export type UxMode = 'operational' | 'field_mobile' | 'parent';

export interface RoleDefinitionDto {
  code: string;
  label: string;
  uxMode: UxMode;
  defaultSection: string;
  goalHint: string;
  permissions: string[];
  allowedSections: string[];
}

export interface AuthenticatedUserDto {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: string;
  roleLabel: string;
  uxMode: UxMode;
  defaultSection: string;
  goalHint: string;
  organization: string;
  schoolId: string | null;
  schoolName: string | null;
  supplierId: string | null;
  supplierName: string | null;
  vehiclePlate: string | null;
  childClassInfo: string | null;
  status: 'ACTIVE' | 'LOCKED';
  permissions: string[];
  allowedSections: string[];
}

export interface UserAccountRowDto {
  id: string;
  username: string;
  fullName: string;
  email: string;
  phone: string | null;
  role: string;
  roleLabel: string;
  organization: string;
  schoolId: string | null;
  supplierId: string | null;
  vehiclePlate: string | null;
  childClassInfo: string | null;
  status: 'ACTIVE' | 'LOCKED';
  createdAt: string;
}

export interface SupplierCertDetailDto {
  name: string;
  code: string;
  expiryDate: string;
}

export interface SchoolDto {
  id: string;
  code: string;
  name: string;
  address: string;
  district: string;
  studentCount: number;
  kitchenCapacity: number;
  status: 'ACTIVE' | 'INACTIVE';
}

export interface SupplierDto {
  id: string;
  code: string;
  name: string;
  taxCode: string;
  address: string;
  phone: string;
  certifications: string[];
  certificationsDetail: SupplierCertDetailDto[];
  activeSchools: number;
  complianceRate: number;
  status: 'ACTIVE' | 'WARNING' | 'SUSPENDED';
}

export interface FoodCategoryDto {
  id: string;
  code: string;
  name: string;
  storageTempMin: number | null;
  storageTempMax: number | null;
  minShelfLifeDays: number;
  defaultUnit: 'kg' | 'lít' | 'suất' | 'lô';
}

export interface TraceabilityStepDto {
  id: string;
  stageName: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
  location: string;
  notes: string;
  documentCode?: string;
  attachmentUrl?: string;
  status: 'COMPLETED' | 'IN_PROGRESS' | 'ALERT';
}

export interface FoodBatchDto {
  id: string;
  batchCode: string;
  foodName: string;
  categoryId: string;
  category: string;
  storageTempMin: number | null;
  storageTempMax: number | null;
  supplierId: string;
  supplierName: string;
  originLocation: string;
  schoolId: string;
  schoolName: string;
  warehouseId: string | null;
  orderId: string | null;
  assignedDeliveryUserId: string | null;
  quantity: number;
  remainingQuantity: number;
  acceptedQuantity?: number | null;
  rejectedQuantity?: number;
  rejectionReason?: string | null;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  totalValueVnd: number;
  temperatureC?: number;
  receivedDate: string;
  expiryDate: string;
  status: 'VALID' | 'IN_TRANSIT' | 'REVIEW_NEEDED' | 'ANOMALY';
  isRecalled?: boolean;
  recallReason?: string | null;
  aiStatus: 'VERIFIED' | 'ANALYZING' | 'WARNING' | 'REJECTED';
  aiConfidence: number;
  aiSummary: string;
  inspectorNote?: string;
  aiMismatchDetail?: {
    documentLabel: string;
    expectedValue: string;
    detectedValue: string;
  };
  certificateNumber: string;
  attachmentUrl?: string;
  traceabilitySteps: TraceabilityStepDto[];
}

export interface CreateBatchInput {
  foodName: string;
  categoryId: string;
  supplierId: string;
  schoolId: string;
  orderId?: string | null;
  assignedDeliveryUserId?: string | null;
  originLocation: string;
  quantity: number;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  totalValueVnd: number;
  temperatureC?: number | null;
  expiryDate: string;
  certificateNumber: string;
  attachmentUrl?: string | null;
  ocrText?: string;
}

export interface WarehouseCheckLogDto {
  id: string;
  warehouseId: string;
  temperatureC: number;
  humidityPercent: number;
  status: 'NORMAL' | 'WARNING';
  checkedBy: string;
  notes: string | null;
  checkedAt: string;
}

export interface InventoryMovementDto {
  id: string;
  warehouseId: string;
  warehouseName: string;
  batchId: string;
  batchCode: string;
  foodName: string;
  movementType: 'IN' | 'OUT_COOKING' | 'ADJUST';
  quantity: number;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  actorName: string;
  notes: string | null;
  createdAt: string;
}

export interface WarehouseDto {
  id: string;
  code: string;
  name: string;
  schoolId: string;
  schoolName: string;
  storageType: 'COLD' | 'DRY' | 'SAMPLE_24H';
  currentTempC: number | null;
  humidityPercent: number | null;
  managerName: string;
  lastCheckedAt: string;
  status: 'NORMAL' | 'WARNING';
  batchesInStock: number;
  nearExpiryCount: number;
}

export interface OrderItemDto {
  id: string;
  orderId: string;
  categoryId: string | null;
  foodName: string;
  quantity: number;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  unitPriceVnd: number;
  lineTotalVnd: number;
  deliveredQuantity: number;
  rejectedQuantity: number;
  discrepancyNote: string | null;
}

export interface PurchaseOrderDto {
  id: string;
  orderCode: string;
  schoolId: string;
  schoolName: string;
  supplierId: string;
  supplierName: string;
  deliveryDate: string;
  itemCount: number;
  totalAmountVnd: number;
  acceptedValueVnd: number;
  fulfillmentPercent: number;
  notes: string | null;
  status: 'PENDING' | 'APPROVED' | 'DELIVERING' | 'COMPLETED' | 'REJECTED';
  items: OrderItemDto[];
}

export interface ParentFeedbackDto {
  id: string;
  menuId: string;
  parentUserId: string | null;
  parentName: string;
  rating: number;
  comment: string;
  replyText: string | null;
  repliedBy: string | null;
  repliedAt: string | null;
  createdAt: string;
}

export interface AuditLogDto {
  id: string;
  actorUserId: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  schoolId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}

interface JoinedUserRow {
  id: string;
  username: string;
  password_hash: string;
  full_name: string;
  email: string;
  phone: string | null;
  role_code: string;
  organization_name: string;
  school_id: string | null;
  school_name: string | null;
  supplier_id: string | null;
  supplier_name: string | null;
  vehicle_plate: string | null;
  child_class_info: string | null;
  session_version: number;
  status: 'ACTIVE' | 'LOCKED';
  created_at: string;
  role_label: string;
  ux_mode: UxMode;
  default_section: string;
  goal_hint: string;
  permissions_json: string;
  allowed_sections_json: string;
}

interface BatchJoinedRow {
  id: string;
  batch_code: string;
  food_name: string;
  category_id: string;
  category_name: string;
  storage_temp_min: number | null;
  storage_temp_max: number | null;
  supplier_id: string;
  supplier_name: string;
  origin_location: string;
  school_id: string;
  school_name: string;
  warehouse_id: string | null;
  order_id: string | null;
  assigned_delivery_user_id: string | null;
  quantity: number;
  remaining_quantity: number;
  accepted_quantity: number | null;
  rejected_quantity: number | null;
  rejection_reason: string | null;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  total_value_vnd: number;
  temperature_c: number | null;
  received_date: string;
  expiry_date: string;
  status: 'VALID' | 'IN_TRANSIT' | 'REVIEW_NEEDED' | 'ANOMALY';
  is_recalled: number | null;
  recall_reason: string | null;
  certificate_number: string;
  attachment_url: string | null;
  ai_status: 'VERIFIED' | 'ANALYZING' | 'WARNING' | 'REJECTED' | null;
  ai_confidence: number | null;
  ai_summary: string | null;
  inspector_note: string | null;
  mismatch_label: string | null;
  expected_value: string | null;
  detected_value: string | null;
}

interface TraceRow {
  id: string;
  batch_id: string;
  stage_name: string;
  actor_name: string;
  actor_role: string;
  event_time: string;
  location: string;
  notes: string;
  document_code: string | null;
  attachment_url: string | null;
  status: 'COMPLETED' | 'IN_PROGRESS' | 'ALERT';
}

// ---------------- PASSWORD HASHING (SALTED SCRYPT + LEGACY SHA256 UPGRADE) ----------------
export function hashPassword(plain: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(
  plain: string,
  storedHash: string,
): { matched: boolean; needsUpgrade: boolean } {
  if (storedHash.startsWith('scrypt$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return { matched: false, needsUpgrade: false };
    const [, salt, hexHash] = parts;
    const derived = crypto.scryptSync(plain, salt, 64).toString('hex');
    const a = Buffer.from(derived, 'utf8');
    const b = Buffer.from(hexHash, 'utf8');
    if (a.length !== b.length) return { matched: false, needsUpgrade: false };
    return { matched: crypto.timingSafeEqual(a, b), needsUpgrade: false };
  }

  // Legacy unsalted SHA-256 fallback (auto-upgrades to scrypt upon login)
  const sha = crypto.createHash('sha256').update(plain).digest('hex');
  const a = Buffer.from(sha, 'utf8');
  const b = Buffer.from(storedHash, 'utf8');
  if (a.length !== b.length) return { matched: false, needsUpgrade: false };
  const ok = crypto.timingSafeEqual(a, b);
  return { matched: ok, needsUpgrade: ok };
}

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

function nextSequence(counterKey: 'batch_code' | 'order_code'): number {
  const db = openDatabase();
  db.prepare(
    `INSERT INTO sequence_counters (counter_key, current_value)
     VALUES (?, 1)
     ON CONFLICT(counter_key) DO UPDATE SET current_value = current_value + 1`,
  ).run(counterKey);
  const row = db
    .prepare(`SELECT current_value FROM sequence_counters WHERE counter_key = ?`)
    .get(counterKey) as unknown as { current_value: number };
  return row.current_value;
}

function parseJsonStringArray(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((item): item is string => typeof item === 'string');
    }
    return [];
  } catch {
    return [];
  }
}

function parseCertDetails(
  detailJson: string,
  fallbackNames: string[],
): SupplierCertDetailDto[] {
  try {
    const parsed: unknown = JSON.parse(detailJson);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed
        .filter(
          (item): item is Record<string, unknown> =>
            typeof item === 'object' && item !== null,
        )
        .map((item) => ({
          name: typeof item.name === 'string' ? item.name : 'Chứng nhận ATTP',
          code: typeof item.code === 'string' ? item.code : 'ATTP-VN',
          expiryDate:
            typeof item.expiryDate === 'string' ? item.expiryDate : '2027-12-31',
        }));
    }
  } catch {
    // fallback below
  }
  return fallbackNames.map((name, idx) => ({
    name,
    code: `CERT-${idx + 1}`,
    expiryDate: '2027-12-31',
  }));
}

function mapUserRow(row: JoinedUserRow): AuthenticatedUserDto {
  return {
    id: row.id,
    username: row.username,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    role: row.role_code,
    roleLabel: row.role_label,
    uxMode: row.ux_mode,
    defaultSection: row.default_section,
    goalHint: row.goal_hint,
    organization: row.organization_name,
    schoolId: row.school_id,
    schoolName: row.school_name,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    vehiclePlate: row.vehicle_plate,
    childClassInfo: row.child_class_info,
    status: row.status,
    permissions: parseJsonStringArray(row.permissions_json),
    allowedSections: parseJsonStringArray(row.allowed_sections_json),
  };
}

const ROLE_ORDER_SQL = `CASE r.code
  WHEN 'SYSTEM_ADMIN' THEN 1
  WHEN 'REGULATOR' THEN 2
  WHEN 'INSPECTOR' THEN 3
  WHEN 'SCHOOL_ADMIN' THEN 4
  WHEN 'KITCHEN_STAFF' THEN 5
  WHEN 'SUPPLIER' THEN 6
  WHEN 'DELIVERY_STAFF' THEN 7
  WHEN 'PARENT' THEN 8
  ELSE 99 END`;

const ORDER_TRANSITIONS: Record<
  PurchaseOrderDto['status'],
  ReadonlyArray<PurchaseOrderDto['status']>
> = {
  PENDING: ['APPROVED', 'REJECTED'],
  APPROVED: ['DELIVERING', 'REJECTED'],
  DELIVERING: ['COMPLETED'],
  COMPLETED: [],
  REJECTED: [],
};

function mapBatchRows(rows: BatchJoinedRow[]): FoodBatchDto[] {
  if (rows.length === 0) {
    return [];
  }
  const db = openDatabase();
  const placeholders = rows.map(() => '?').join(', ');
  const batchIds = rows.map((r) => r.id);

  const stepRows = db
    .prepare(
      `SELECT id, batch_id, stage_name, actor_name, actor_role, event_time, location, notes, document_code, attachment_url, status
       FROM traceability_steps
       WHERE batch_id IN (${placeholders})
       ORDER BY step_order ASC, event_time ASC`,
    )
    .all(...batchIds) as unknown as TraceRow[];

  const stepsByBatch = new Map<string, TraceabilityStepDto[]>();
  for (const step of stepRows) {
    const list = stepsByBatch.get(step.batch_id) ?? [];
    list.push({
      id: step.id,
      stageName: step.stage_name,
      actorName: step.actor_name,
      actorRole: step.actor_role,
      timestamp: step.event_time,
      location: step.location,
      notes: step.notes,
      documentCode: step.document_code ?? undefined,
      attachmentUrl: step.attachment_url ?? undefined,
      status: step.status,
    });
    stepsByBatch.set(step.batch_id, list);
  }

  return rows.map((row) => ({
    id: row.id,
    batchCode: row.batch_code,
    foodName: row.food_name,
    categoryId: row.category_id,
    category: row.category_name,
    storageTempMin: row.storage_temp_min,
    storageTempMax: row.storage_temp_max,
    supplierId: row.supplier_id,
    supplierName: row.supplier_name,
    originLocation: row.origin_location,
    schoolId: row.school_id,
    schoolName: row.school_name,
    warehouseId: row.warehouse_id,
    orderId: row.order_id,
    assignedDeliveryUserId: row.assigned_delivery_user_id,
    quantity: row.quantity,
    remainingQuantity: row.remaining_quantity ?? 0,
    acceptedQuantity: row.accepted_quantity ?? null,
    rejectedQuantity: row.rejected_quantity ?? 0,
    rejectionReason: row.rejection_reason ?? null,
    unit: row.unit,
    totalValueVnd: row.total_value_vnd,
    temperatureC: row.temperature_c ?? undefined,
    receivedDate: row.received_date,
    expiryDate: row.expiry_date,
    status: row.status,
    isRecalled: Boolean(row.is_recalled),
    recallReason: row.recall_reason ?? null,
    aiStatus: row.ai_status ?? 'ANALYZING',
    aiConfidence: row.ai_confidence ?? 0,
    aiSummary: row.ai_summary ?? 'Chưa có dữ liệu phân tích AI.',
    inspectorNote: row.inspector_note ?? undefined,
    aiMismatchDetail:
      row.mismatch_label && row.expected_value && row.detected_value
        ? {
            documentLabel: row.mismatch_label,
            expectedValue: row.expected_value,
            detectedValue: row.detected_value,
          }
        : undefined,
    certificateNumber: row.certificate_number,
    attachmentUrl: row.attachment_url ?? undefined,
    traceabilitySteps: stepsByBatch.get(row.id) ?? [],
  }));
}

function evaluateWarehouseTemp(
  storageType: 'COLD' | 'DRY' | 'SAMPLE_24H',
  tempC: number,
  humidityPercent: number,
): boolean {
  if (storageType === 'COLD') {
    return tempC < -4.0 || tempC > 8.0 || humidityPercent > 88;
  }
  if (storageType === 'SAMPLE_24H') {
    return tempC < 0.0 || tempC > 6.0;
  }
  return tempC < 10.0 || tempC > 32.0 || humidityPercent > 75;
}

export const foodSupplyRepository = {
  // ---------------- AUDIT LOGS ----------------
  recordAuditLog(input: {
    actorUserId?: string | null;
    actorName: string;
    actorRole: string;
    action: string;
    entityType: string;
    entityId?: string | null;
    schoolId?: string | null;
    details?: Record<string, unknown>;
  }): void {
    const db = openDatabase();
    db.prepare(
      `INSERT INTO audit_logs (
        id, actor_user_id, actor_name, actor_role, action, entity_type, entity_id, school_id, details_json, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      uid('aud'),
      input.actorUserId ?? null,
      input.actorName,
      input.actorRole,
      input.action,
      input.entityType,
      input.entityId ?? null,
      input.schoolId ?? null,
      JSON.stringify(input.details ?? {}),
      new Date().toISOString(),
    );
  },

  listAuditLogs(filters?: { schoolId?: string; limit?: number }): AuditLogDto[] {
    return this.listAuditLogsPaginated({
      schoolId: filters?.schoolId,
      page: 1,
      pageSize: Math.min(200, Math.max(1, filters?.limit ?? 60)),
    }).items;
  },

  listAuditLogsPaginated(filters?: {
    schoolId?: string;
    action?: string;
    page?: number;
    pageSize?: number;
  }): { items: AuditLogDto[]; total: number; page: number; pageSize: number } {
    const db = openDatabase();
    const page = Math.max(1, filters?.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, filters?.pageSize ?? 20));
    const offset = (page - 1) * pageSize;

    const conds: string[] = [];
    const vals: Array<string | number> = [];
    if (filters?.schoolId && filters.schoolId !== 'ALL') {
      conds.push('school_id = ?');
      vals.push(filters.schoolId);
    }
    if (filters?.action && filters.action !== 'ALL') {
      conds.push('action = ?');
      vals.push(filters.action);
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';

    const countRow = db
      .prepare(`SELECT COUNT(*) AS total FROM audit_logs ${whereSql}`)
      .get(...vals) as unknown as { total: number };

    const rows = db
      .prepare(
        `SELECT id, actor_user_id, actor_name, actor_role, action, entity_type, entity_id, school_id, details_json, created_at
         FROM audit_logs
         ${whereSql}
         ORDER BY created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...vals, pageSize, offset) as unknown as Array<{
      id: string;
      actor_user_id: string | null;
      actor_name: string;
      actor_role: string;
      action: string;
      entity_type: string;
      entity_id: string | null;
      school_id: string | null;
      details_json: string;
      created_at: string;
    }>;

    const items = rows.map((r) => {
      let details: Record<string, unknown> = {};
      try {
        details = JSON.parse(r.details_json) as Record<string, unknown>;
      } catch {
        details = {};
      }
      return {
        id: r.id,
        actorUserId: r.actor_user_id,
        actorName: r.actor_name,
        actorRole: r.actor_role,
        action: r.action,
        entityType: r.entity_type,
        entityId: r.entity_id,
        schoolId: r.school_id,
        details,
        createdAt: r.created_at,
      };
    });

    return { items, total: countRow.total, page, pageSize };
  },

  // ---------------- AUTH & ACCOUNTS ----------------
  authenticate(
    identifier: string,
    plainPassword: string,
  ): { user: AuthenticatedUserDto; sessionVersion: number } {
    const db = openDatabase();
    const trimmed = identifier.trim().toLowerCase();
    const row = db
      .prepare(
        `SELECT u.id, u.username, u.password_hash, u.full_name, u.email, u.phone,
                u.role_code, u.organization_name, u.school_id, u.supplier_id,
                u.vehicle_plate, u.child_class_info, u.session_version, u.status, u.created_at,
                sch.name AS school_name, sup.name AS supplier_name,
                r.label AS role_label, r.ux_mode, r.default_section, r.goal_hint,
                r.permissions_json, r.allowed_sections_json
         FROM users u
         JOIN roles r ON r.code = u.role_code
         LEFT JOIN schools sch ON sch.id = u.school_id
         LEFT JOIN suppliers sup ON sup.id = u.supplier_id
         WHERE LOWER(u.username) = ? OR LOWER(u.email) = ?
         LIMIT 1`,
      )
      .get(trimmed, trimmed) as unknown as JoinedUserRow | undefined;

    if (!row) {
      throw new Error('Tên đăng nhập hoặc mật khẩu không chính xác.');
    }

    const { matched, needsUpgrade } = verifyPassword(plainPassword, row.password_hash);
    if (!matched) {
      throw new Error('Tên đăng nhập hoặc mật khẩu không chính xác.');
    }

    if (row.status === 'LOCKED') {
      throw new Error('Tài khoản đang bị tạm khóa. Vui lòng liên hệ quản trị viên.');
    }

    if (needsUpgrade) {
      const upgraded = hashPassword(plainPassword);
      db.prepare(`UPDATE users SET password_hash = ? WHERE id = ?`).run(
        upgraded,
        row.id,
      );
    }

    return {
      user: mapUserRow(row),
      sessionVersion: row.session_version ?? 1,
    };
  },

  getUserById(
    userId: string,
    requiredSessionVersion?: number,
  ): AuthenticatedUserDto | null {
    const db = openDatabase();
    const row = db
      .prepare(
        `SELECT u.id, u.username, u.password_hash, u.full_name, u.email, u.phone,
                u.role_code, u.organization_name, u.school_id, u.supplier_id,
                u.vehicle_plate, u.child_class_info, u.session_version, u.status, u.created_at,
                sch.name AS school_name, sup.name AS supplier_name,
                r.label AS role_label, r.ux_mode, r.default_section, r.goal_hint,
                r.permissions_json, r.allowed_sections_json
         FROM users u
         JOIN roles r ON r.code = u.role_code
         LEFT JOIN schools sch ON sch.id = u.school_id
         LEFT JOIN suppliers sup ON sup.id = u.supplier_id
         WHERE u.id = ?
         LIMIT 1`,
      )
      .get(userId) as unknown as JoinedUserRow | undefined;

    if (!row || row.status === 'LOCKED') {
      return null;
    }
    if (
      requiredSessionVersion !== undefined &&
      (row.session_version ?? 1) !== requiredSessionVersion
    ) {
      return null;
    }
    return mapUserRow(row);
  },

  changePassword(
    userId: string,
    currentPassword: string,
    newPassword: string,
  ): number {
    const db = openDatabase();
    const row = db
      .prepare(`SELECT password_hash, session_version FROM users WHERE id = ?`)
      .get(userId) as unknown as
      | { password_hash: string; session_version: number }
      | undefined;
    if (!row) {
      throw new Error('Không tìm thấy tài khoản người dùng.');
    }
    const { matched } = verifyPassword(currentPassword, row.password_hash);
    if (!matched) {
      throw new Error('Mật khẩu hiện tại không chính xác.');
    }
    const nextVersion = (row.session_version ?? 1) + 1;
    const nextHash = hashPassword(newPassword);
    db.prepare(
      `UPDATE users SET password_hash = ?, session_version = ? WHERE id = ?`,
    ).run(nextHash, nextVersion, userId);
    return nextVersion;
  },

  resetUserPassword(userId: string, newPassword: string): boolean {
    const db = openDatabase();
    const nextHash = hashPassword(newPassword);
    const res = db
      .prepare(
        `UPDATE users SET password_hash = ?, session_version = session_version + 1 WHERE id = ?`,
      )
      .run(nextHash, userId);
    return Number(res.changes) > 0;
  },

  listRoles(): RoleDefinitionDto[] {
    const db = openDatabase();
    const rows = db
      .prepare(
        `SELECT r.code, r.label, r.ux_mode, r.default_section, r.goal_hint,
                r.permissions_json, r.allowed_sections_json
         FROM roles r
         ORDER BY ${ROLE_ORDER_SQL}`,
      )
      .all() as unknown as Array<{
      code: string;
      label: string;
      ux_mode: UxMode;
      default_section: string;
      goal_hint: string;
      permissions_json: string;
      allowed_sections_json: string;
    }>;

    return rows.map((r) => ({
      code: r.code,
      label: r.label,
      uxMode: r.ux_mode,
      defaultSection: r.default_section,
      goalHint: r.goal_hint,
      permissions: parseJsonStringArray(r.permissions_json),
      allowedSections: parseJsonStringArray(r.allowed_sections_json),
    }));
  },

  listUsers(): UserAccountRowDto[] {
    const db = openDatabase();
    const rows = db
      .prepare(
        `SELECT u.id, u.username, u.full_name, u.email, u.phone, u.role_code,
                r.label AS role_label, u.organization_name, u.school_id, u.supplier_id,
                u.vehicle_plate, u.child_class_info, u.status, u.created_at
         FROM users u
         JOIN roles r ON r.code = u.role_code
         ORDER BY ${ROLE_ORDER_SQL}, u.created_at DESC`,
      )
      .all() as unknown as Array<{
      id: string;
      username: string;
      full_name: string;
      email: string;
      phone: string | null;
      role_code: string;
      role_label: string;
      organization_name: string;
      school_id: string | null;
      supplier_id: string | null;
      vehicle_plate: string | null;
      child_class_info: string | null;
      status: 'ACTIVE' | 'LOCKED';
      created_at: string;
    }>;

    return rows.map((u) => ({
      id: u.id,
      username: u.username,
      fullName: u.full_name,
      email: u.email,
      phone: u.phone,
      role: u.role_code,
      roleLabel: u.role_label,
      organization: u.organization_name,
      schoolId: u.school_id,
      supplierId: u.supplier_id,
      vehiclePlate: u.vehicle_plate,
      childClassInfo: u.child_class_info,
      status: u.status,
      createdAt: u.created_at,
    }));
  },

  listDeliveryDrivers(supplierId?: string | null): Array<{
    id: string;
    fullName: string;
    vehiclePlate: string | null;
    supplierId: string | null;
  }> {
    const db = openDatabase();
    const hasSup = Boolean(supplierId);
    const rows = db
      .prepare(
        `SELECT id, full_name, vehicle_plate, supplier_id
         FROM users
         WHERE role_code = 'DELIVERY_STAFF' AND status = 'ACTIVE'
         ${hasSup ? 'AND (supplier_id = ? OR supplier_id IS NULL)' : ''}
         ORDER BY full_name ASC`,
      )
      .all(...(hasSup ? [supplierId!] : [])) as unknown as Array<{
      id: string;
      full_name: string;
      vehicle_plate: string | null;
      supplier_id: string | null;
    }>;
    return rows.map((r) => ({
      id: r.id,
      fullName: r.full_name,
      vehiclePlate: r.vehicle_plate,
      supplierId: r.supplier_id,
    }));
  },

  createUser(input: {
    username: string;
    password: string;
    fullName: string;
    email: string;
    phone?: string;
    role: string;
    organization: string;
    schoolId?: string | null;
    supplierId?: string | null;
    vehiclePlate?: string | null;
    childClassInfo?: string | null;
  }): UserAccountRowDto {
    const db = openDatabase();
    const id = uid('usr');
    const createdAt = new Date().toISOString();
    const pwHash = hashPassword(input.password);

    db.prepare(
      `INSERT INTO users (
        id, username, password_hash, full_name, email, phone,
        role_code, organization_name, school_id, supplier_id, vehicle_plate, child_class_info,
        session_version, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 'ACTIVE', ?)`,
    ).run(
      id,
      input.username.trim(),
      pwHash,
      input.fullName.trim(),
      input.email.trim(),
      input.phone?.trim() || null,
      input.role,
      input.organization.trim(),
      input.schoolId || null,
      input.supplierId || null,
      input.vehiclePlate?.trim() || null,
      input.childClassInfo?.trim() || null,
      createdAt,
    );

    const created = this.listUsers().find((u) => u.id === id);
    if (!created) {
      throw new Error('Không thể đọc lại tài khoản vừa tạo.');
    }
    return created;
  },

  updateUser(
    userId: string,
    input: {
      fullName: string;
      email: string;
      phone?: string | null;
      role: string;
      organization: string;
      schoolId?: string | null;
      supplierId?: string | null;
      vehiclePlate?: string | null;
      childClassInfo?: string | null;
    },
  ): UserAccountRowDto | null {
    const db = openDatabase();
    const res = db
      .prepare(
        `UPDATE users
         SET full_name = ?, email = ?, phone = ?, role_code = ?, organization_name = ?,
             school_id = ?, supplier_id = ?, vehicle_plate = ?, child_class_info = ?
         WHERE id = ?`,
      )
      .run(
        input.fullName.trim(),
        input.email.trim(),
        input.phone?.trim() || null,
        input.role,
        input.organization.trim(),
        input.schoolId || null,
        input.supplierId || null,
        input.vehiclePlate?.trim() || null,
        input.childClassInfo?.trim() || null,
        userId,
      );
    if (Number(res.changes) === 0) return null;
    return this.listUsers().find((u) => u.id === userId) ?? null;
  },

  updateUserStatus(userId: string, status: 'ACTIVE' | 'LOCKED'): boolean {
    const db = openDatabase();
    const res = db
      .prepare(
        `UPDATE users
         SET status = ?, session_version = CASE WHEN ? = 'LOCKED' THEN session_version + 1 ELSE session_version END
         WHERE id = ?`,
      )
      .run(status, status, userId);
    return Number(res.changes) > 0;
  },

  // ---------------- BOOTSTRAP, CATEGORIES, SCHOOLS, SUPPLIERS ----------------
  listSchools(includeInactive = false): SchoolDto[] {
    const db = openDatabase();
    const rows = db
      .prepare(
        `SELECT id, code, name, address, district, student_count, kitchen_capacity, status
         FROM schools
         ${includeInactive ? '' : "WHERE status = 'ACTIVE'"}
         ORDER BY status ASC, name ASC`,
      )
      .all() as unknown as Array<{
      id: string;
      code: string;
      name: string;
      address: string;
      district: string;
      student_count: number;
      kitchen_capacity: number;
      status: 'ACTIVE' | 'INACTIVE';
    }>;

    return rows.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      address: s.address,
      district: s.district,
      studentCount: s.student_count,
      kitchenCapacity: s.kitchen_capacity,
      status: s.status,
    }));
  },

  getBootstrapData() {
    return {
      roles: this.listRoles(),
      schools: this.listSchools(true),
      suppliers: this.listSuppliers(),
      categories: this.listCategories(),
    };
  },

  listCategories(): FoodCategoryDto[] {
    const db = openDatabase();
    const rows = db
      .prepare(
        `SELECT id, code, name, storage_temp_min, storage_temp_max, min_shelf_life_days, default_unit
         FROM food_categories
         ORDER BY name ASC`,
      )
      .all() as unknown as Array<{
      id: string;
      code: string;
      name: string;
      storage_temp_min: number | null;
      storage_temp_max: number | null;
      min_shelf_life_days: number;
      default_unit: 'kg' | 'lít' | 'suất' | 'lô';
    }>;

    return rows.map((c) => ({
      id: c.id,
      code: c.code,
      name: c.name,
      storageTempMin: c.storage_temp_min,
      storageTempMax: c.storage_temp_max,
      minShelfLifeDays: c.min_shelf_life_days,
      defaultUnit: c.default_unit,
    }));
  },

  createCategory(input: {
    code: string;
    name: string;
    storageTempMin: number | null;
    storageTempMax: number | null;
    minShelfLifeDays: number;
    defaultUnit: 'kg' | 'lít' | 'suất' | 'lô';
  }): FoodCategoryDto {
    const db = openDatabase();
    const id = uid('cat');
    const code = input.code.trim().toUpperCase();
    const name = input.name.trim();
    db.prepare(
      `INSERT INTO food_categories (id, code, name, storage_temp_min, storage_temp_max, min_shelf_life_days, default_unit)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      code,
      name,
      input.storageTempMin,
      input.storageTempMax,
      input.minShelfLifeDays,
      input.defaultUnit,
    );
    return {
      id,
      code,
      name,
      storageTempMin: input.storageTempMin,
      storageTempMax: input.storageTempMax,
      minShelfLifeDays: input.minShelfLifeDays,
      defaultUnit: input.defaultUnit,
    };
  },

  updateCategory(
    categoryId: string,
    input: {
      code: string;
      name: string;
      storageTempMin: number | null;
      storageTempMax: number | null;
      minShelfLifeDays: number;
      defaultUnit: 'kg' | 'lít' | 'suất' | 'lô';
    },
  ): FoodCategoryDto | null {
    const db = openDatabase();
    const code = input.code.trim().toUpperCase();
    const name = input.name.trim();
    const res = db
      .prepare(
        `UPDATE food_categories
         SET code = ?, name = ?, storage_temp_min = ?, storage_temp_max = ?, min_shelf_life_days = ?, default_unit = ?
         WHERE id = ?`,
      )
      .run(
        code,
        name,
        input.storageTempMin,
        input.storageTempMax,
        input.minShelfLifeDays,
        input.defaultUnit,
        categoryId,
      );
    if (Number(res.changes) === 0) return null;
    return {
      id: categoryId,
      code,
      name,
      storageTempMin: input.storageTempMin,
      storageTempMax: input.storageTempMax,
      minShelfLifeDays: input.minShelfLifeDays,
      defaultUnit: input.defaultUnit,
    };
  },

  deleteCategory(categoryId: string): boolean {
    const db = openDatabase();
    const refRow = db
      .prepare(`SELECT COUNT(*) AS cnt FROM food_batches WHERE category_id = ?`)
      .get(categoryId) as unknown as { cnt: number };
    if (refRow.cnt > 0) {
      throw new Error(
        `Không thể xóa danh mục này vì đang có ${refRow.cnt} lô hàng liên kết.`,
      );
    }
    const res = db
      .prepare(`DELETE FROM food_categories WHERE id = ?`)
      .run(categoryId);
    return Number(res.changes) > 0;
  },

  createSchool(input: {
    code: string;
    name: string;
    address: string;
    district: string;
    studentCount: number;
    kitchenCapacity: number;
  }): SchoolDto {
    const db = openDatabase();
    const id = uid('sch');
    const code = input.code.trim().toUpperCase();
    const name = input.name.trim();
    const address = input.address.trim();
    const district = input.district.trim();
    db.prepare(
      `INSERT INTO schools (id, code, name, address, district, student_count, kitchen_capacity, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE')`,
    ).run(
      id,
      code,
      name,
      address,
      district,
      input.studentCount,
      input.kitchenCapacity,
    );
    return {
      id,
      code,
      name,
      address,
      district,
      studentCount: input.studentCount,
      kitchenCapacity: input.kitchenCapacity,
      status: 'ACTIVE',
    };
  },

  updateSchool(
    schoolId: string,
    input: {
      name: string;
      address: string;
      district: string;
      studentCount: number;
      kitchenCapacity: number;
      status: 'ACTIVE' | 'INACTIVE';
    },
  ): SchoolDto | null {
    const db = openDatabase();
    const res = db
      .prepare(
        `UPDATE schools
         SET name = ?, address = ?, district = ?, student_count = ?, kitchen_capacity = ?, status = ?
         WHERE id = ?`,
      )
      .run(
        input.name.trim(),
        input.address.trim(),
        input.district.trim(),
        input.studentCount,
        input.kitchenCapacity,
        input.status,
        schoolId,
      );
    if (Number(res.changes) === 0) return null;
    return this.listSchools(true).find((s) => s.id === schoolId) ?? null;
  },

  listSuppliers(): SupplierDto[] {
    const db = openDatabase();
    const rows = db
      .prepare(
        `SELECT id, code, name, tax_code, address, phone, certifications_json, certifications_detail_json,
                active_schools, compliance_rate, status
         FROM suppliers
         ORDER BY compliance_rate DESC, name ASC`,
      )
      .all() as unknown as Array<{
      id: string;
      code: string;
      name: string;
      tax_code: string;
      address: string;
      phone: string;
      certifications_json: string;
      certifications_detail_json: string;
      active_schools: number;
      compliance_rate: number;
      status: 'ACTIVE' | 'WARNING' | 'SUSPENDED';
    }>;

    return rows.map((r) => {
      const certs = parseJsonStringArray(r.certifications_json);
      return {
        id: r.id,
        code: r.code,
        name: r.name,
        taxCode: r.tax_code,
        address: r.address,
        phone: r.phone,
        certifications: certs,
        certificationsDetail: parseCertDetails(r.certifications_detail_json, certs),
        activeSchools: r.active_schools,
        complianceRate: r.compliance_rate,
        status: r.status,
      };
    });
  },

  createSupplier(input: {
    code: string;
    name: string;
    taxCode: string;
    address: string;
    phone: string;
    certificationsDetail: SupplierCertDetailDto[];
  }): SupplierDto {
    const db = openDatabase();
    const id = uid('sup');
    const certNames = input.certificationsDetail.map((c) => c.name.trim()).filter(Boolean);
    db.prepare(
      `INSERT INTO suppliers (
        id, code, name, tax_code, address, phone, certifications_json, certifications_detail_json,
        active_schools, compliance_rate, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 100.0, 'ACTIVE')`,
    ).run(
      id,
      input.code.trim().toUpperCase(),
      input.name.trim(),
      input.taxCode.trim(),
      input.address.trim(),
      input.phone.trim(),
      JSON.stringify(certNames),
      JSON.stringify(input.certificationsDetail),
    );
    const created = this.listSuppliers().find((s) => s.id === id);
    if (!created) throw new Error('Không thể đọc nhà cung cấp vừa tạo.');
    return created;
  },

  updateSupplier(
    supplierId: string,
    input: {
      name: string;
      taxCode: string;
      address: string;
      phone: string;
      certificationsDetail: SupplierCertDetailDto[];
      status?: 'ACTIVE' | 'WARNING' | 'SUSPENDED';
    },
  ): SupplierDto | null {
    const db = openDatabase();
    const certNames = input.certificationsDetail.map((c) => c.name.trim()).filter(Boolean);
    const res = db
      .prepare(
        `UPDATE suppliers
         SET name = ?, tax_code = ?, address = ?, phone = ?,
             certifications_json = ?, certifications_detail_json = ?,
             status = COALESCE(?, status)
         WHERE id = ?`,
      )
      .run(
        input.name.trim(),
        input.taxCode.trim(),
        input.address.trim(),
        input.phone.trim(),
        JSON.stringify(certNames),
        JSON.stringify(input.certificationsDetail),
        input.status ?? null,
        supplierId,
      );
    if (Number(res.changes) === 0) return null;
    return this.listSuppliers().find((s) => s.id === supplierId) ?? null;
  },

  updateSupplierStatus(
    supplierId: string,
    status: 'ACTIVE' | 'WARNING' | 'SUSPENDED',
  ): boolean {
    const db = openDatabase();
    const res = db
      .prepare(`UPDATE suppliers SET status = ? WHERE id = ?`)
      .run(status, supplierId);
    return Number(res.changes) > 0;
  },

  // ---------------- DASHBOARD ----------------
  getDashboardSummary(schoolId: string | null) {
    const db = openDatabase();
    const hasSchool = Boolean(schoolId && schoolId !== 'ALL');
    const filterSql = hasSchool ? 'WHERE fb.school_id = ?' : '';
    const filterParams = hasSchool ? [schoolId!] : [];

    const batchStats = db
      .prepare(
        `SELECT
           COUNT(*) AS total_batches,
           SUM(CASE WHEN fb.status = 'VALID' THEN 1 ELSE 0 END) AS valid_batches,
           SUM(CASE WHEN fb.status = 'IN_TRANSIT' THEN 1 ELSE 0 END) AS transit_batches,
           SUM(CASE WHEN fb.status IN ('ANOMALY', 'REVIEW_NEEDED') OR av.ai_status IN ('WARNING', 'REJECTED') THEN 1 ELSE 0 END) AS alert_batches,
           AVG(
             CASE
               WHEN fb.temperature_c IS NULL THEN NULL
               WHEN fc.storage_temp_min IS NOT NULL AND fc.storage_temp_max IS NOT NULL
                    AND fb.temperature_c BETWEEN fc.storage_temp_min AND fc.storage_temp_max THEN 100.0
               WHEN fc.storage_temp_min IS NULL AND fb.temperature_c <= 32.0 THEN 100.0
               ELSE 0.0
             END
           ) AS cold_ok_pct
         FROM food_batches fb
         JOIN food_categories fc ON fc.id = fb.category_id
         LEFT JOIN ai_verifications av ON av.batch_id = fb.id
         ${filterSql}`,
      )
      .get(...filterParams) as unknown as {
      total_batches: number;
      valid_batches: number | null;
      transit_batches: number | null;
      alert_batches: number | null;
      cold_ok_pct: number | null;
    };

    const schoolCountRow = db
      .prepare(
        `SELECT COUNT(*) AS cnt, COALESCE(SUM(student_count), 0) AS servings
         FROM schools WHERE status = 'ACTIVE' ${hasSchool ? 'AND id = ?' : ''}`,
      )
      .get(...filterParams) as unknown as { cnt: number; servings: number };

    const totalBatches = batchStats.total_batches ?? 0;
    const validBatches = batchStats.valid_batches ?? 0;
    const transitBatches = batchStats.transit_batches ?? 0;
    const alertBatches = batchStats.alert_batches ?? 0;
    const compliantRate =
      totalBatches === 0 ? 0 : Math.round((validBatches / totalBatches) * 1000) / 10;
    const coldChainCompliantPercent =
      batchStats.cold_ok_pct === null
        ? 100
        : Math.round(batchStats.cold_ok_pct * 10) / 10;

    // 100% live 7-day trend computed directly from food_batches (no static daily_supply_metrics)
    const maxDateRow = db
      .prepare(
        `SELECT MAX(SUBSTR(fb.received_date, 1, 10)) AS max_d
         FROM food_batches fb
         ${filterSql}`,
      )
      .get(...filterParams) as unknown as { max_d: string | null };

    const anchorIso = maxDateRow.max_d ?? new Date().toISOString().slice(0, 10);
    const anchorMs = Date.parse(`${anchorIso}T00:00:00Z`);
    const dayKeys: string[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(anchorMs - offset * 86_400_000);
      dayKeys.push(d.toISOString().slice(0, 10));
    }

    const liveDailyRows = db
      .prepare(
        `SELECT
           SUBSTR(fb.received_date, 1, 10) AS d,
           SUM(CASE WHEN fb.status = 'VALID' THEN 1 ELSE 0 END) AS valid_cnt,
           SUM(CASE WHEN fb.status = 'IN_TRANSIT' THEN 1 ELSE 0 END) AS transit_cnt,
           SUM(CASE WHEN fb.status IN ('ANOMALY', 'REVIEW_NEEDED') THEN 1 ELSE 0 END) AS alert_cnt
         FROM food_batches fb
         WHERE SUBSTR(fb.received_date, 1, 10) >= ?
           ${hasSchool ? 'AND fb.school_id = ?' : ''}
         GROUP BY SUBSTR(fb.received_date, 1, 10)`,
      )
      .all(dayKeys[0], ...filterParams) as unknown as Array<{
      d: string;
      valid_cnt: number;
      transit_cnt: number;
      alert_cnt: number;
    }>;

    const liveByDate = new Map(liveDailyRows.map((r) => [r.d, r]));
    const weeklyTrend = dayKeys.map((dateStr, idx) => {
      const live = liveByDate.get(dateStr);
      const parts = dateStr.split('-');
      const shortDate = `${parts[2]}/${parts[1]}`;
      return {
        dayLabel: idx === dayKeys.length - 1 ? `${shortDate}` : shortDate,
        validCount: live?.valid_cnt ?? 0,
        inTransitCount: live?.transit_cnt ?? 0,
        alertCount: live?.alert_cnt ?? 0,
      };
    });

    const categoryRows = db
      .prepare(
        `SELECT
           fc.name AS category,
           COALESCE(SUM(fb.quantity), 0) AS total_qty,
           fc.default_unit AS unit,
           COUNT(fb.id) AS batch_cnt,
           SUM(CASE WHEN fb.status = 'VALID' THEN 1 ELSE 0 END) AS valid_cnt
         FROM food_categories fc
         LEFT JOIN food_batches fb ON fb.category_id = fc.id ${
           hasSchool ? 'AND fb.school_id = ?' : ''
         }
         GROUP BY fc.id
         ORDER BY batch_cnt DESC, fc.name ASC`,
      )
      .all(...filterParams) as unknown as Array<{
      category: string;
      total_qty: number;
      unit: string;
      batch_cnt: number;
      valid_cnt: number | null;
    }>;

    const categoryBreakdown = categoryRows
      .filter((c) => c.batch_cnt > 0)
      .map((c) => ({
        category: c.category,
        totalKgOrUnits: `${new Intl.NumberFormat('vi-VN').format(c.total_qty)} ${c.unit}`,
        compliancePercent:
          c.batch_cnt === 0 ? 0 : Math.round(((c.valid_cnt ?? 0) / c.batch_cnt) * 100),
      }));

    const pipelineStages = [
      {
        stepNumber: 1,
        title: 'Nhà cung cấp xuất lô',
        metric: `${totalBatches} lô ghi nhận`,
        subtitle: 'Khai báo & gắn mã QR xuất xứ',
        status: 'GOOD' as const,
        targetSection: 'batches' as const,
      },
      {
        stepNumber: 2,
        title: 'AI & Giám sát chứng từ',
        metric: `${alertBatches} cần thanh tra`,
        subtitle: 'Đối soát OCR VietGAP / VSATTP',
        status: alertBatches > 0 ? ('WARN' as const) : ('GOOD' as const),
        targetSection: 'batches' as const,
      },
      {
        stepNumber: 3,
        title: 'Vận chuyển lạnh',
        metric: `${transitBatches} lô đang giao`,
        subtitle: `${coldChainCompliantPercent}% đạt chuẩn nhiệt độ`,
        status: 'ACTIVE' as const,
        targetSection: 'batches' as const,
      },
      {
        stepNumber: 4,
        title: 'Bếp ăn tiếp nhận',
        metric: `${schoolCountRow.cnt} trường`,
        subtitle: 'Kiểm thực 3 bước & tủ mẫu 24h',
        status: 'GOOD' as const,
        targetSection: 'inventory' as const,
      },
      {
        stepNumber: 5,
        title: 'Công khai Phụ huynh',
        metric: `${new Intl.NumberFormat('vi-VN').format(schoolCountRow.servings)} học sinh`,
        subtitle: 'Thực đơn, ảnh & truy xuất lô',
        status: 'GOOD' as const,
        targetSection: 'parent-portal' as const,
      },
    ];

    return {
      totalBatchesToday: totalBatches,
      compliantRate,
      activeSchoolsCount: schoolCountRow.cnt,
      aiAlertsCount: alertBatches,
      dailyServingsCount: schoolCountRow.servings,
      coldChainCompliantPercent,
      weeklyTrend,
      categoryBreakdown,
      pipelineStages,
    };
  },

  // ---------------- BATCHES, AI AUDIT, DELIVERY & KITCHEN ----------------
  listBatches(params: {
    search: string;
    status: string;
    schoolId: string;
    supplierId?: string;
    assignedDeliveryUserId?: string;
    aiAlertOnly?: boolean;
    fromDate?: string;
    toDate?: string;
    expiryFilter?: string;
    sortBy?: string;
    sortDir?: string;
    page: number;
    pageSize: number;
  }) {
    const db = openDatabase();
    const conditions: string[] = [];
    const values: Array<string | number> = [];

    if (params.status && params.status !== 'ALL') {
      conditions.push('fb.status = ?');
      values.push(params.status);
    }

    if (params.schoolId && params.schoolId !== 'ALL') {
      conditions.push('fb.school_id = ?');
      values.push(params.schoolId);
    }

    if (params.supplierId && params.supplierId !== 'ALL') {
      conditions.push('fb.supplier_id = ?');
      values.push(params.supplierId);
    }

    if (params.assignedDeliveryUserId) {
      conditions.push(
        '(fb.assigned_delivery_user_id = ? OR fb.assigned_delivery_user_id IS NULL)',
      );
      values.push(params.assignedDeliveryUserId);
    }

    if (params.aiAlertOnly) {
      conditions.push(
        "(av.ai_status IN ('WARNING', 'REJECTED', 'ANALYZING') OR fb.status IN ('ANOMALY', 'REVIEW_NEEDED'))",
      );
    }

    if (params.fromDate && /^\d{4}-\d{2}-\d{2}$/.test(params.fromDate)) {
      conditions.push('SUBSTR(fb.received_date, 1, 10) >= ?');
      values.push(params.fromDate);
    }

    if (params.toDate && /^\d{4}-\d{2}-\d{2}$/.test(params.toDate)) {
      conditions.push('SUBSTR(fb.received_date, 1, 10) <= ?');
      values.push(params.toDate);
    }

    if (params.expiryFilter === 'EXPIRING_48H') {
      const soonIso = new Date(Date.now() + 48 * 3600_000).toISOString();
      conditions.push('fb.expiry_date <= ?');
      values.push(soonIso);
    } else if (params.expiryFilter === 'EXPIRED') {
      conditions.push('fb.expiry_date < ?');
      values.push(new Date().toISOString());
    }

    const trimmedSearch = params.search.trim();
    if (trimmedSearch.length > 0) {
      conditions.push(
        '(fb.batch_code LIKE ? OR fb.food_name LIKE ? OR sup.name LIKE ? OR sch.name LIKE ?)',
      );
      const pattern = `%${trimmedSearch}%`;
      values.push(pattern, pattern, pattern, pattern);
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

    // Strictly whitelisted ORDER BY columns to prevent SQL injection
    const SORT_MAP: Record<string, string> = {
      received_date: 'fb.received_date',
      expiry_date: 'fb.expiry_date',
      quantity: 'fb.quantity',
      total_value_vnd: 'fb.total_value_vnd',
      batch_code: 'fb.batch_code',
    };
    const sortCol = (params.sortBy && SORT_MAP[params.sortBy]) || 'fb.received_date';
    const sortDir = params.sortDir === 'asc' ? 'ASC' : 'DESC';

    const countRow = db
      .prepare(
        `SELECT COUNT(*) AS total
         FROM food_batches fb
         JOIN suppliers sup ON sup.id = fb.supplier_id
         JOIN schools sch ON sch.id = fb.school_id
         LEFT JOIN ai_verifications av ON av.batch_id = fb.id
         ${whereClause}`,
      )
      .get(...values) as unknown as { total: number };

    const offset = (params.page - 1) * params.pageSize;

    const rows = db
      .prepare(
        `SELECT
           fb.id, fb.batch_code, fb.food_name, fb.category_id, fc.name AS category_name,
           fc.storage_temp_min, fc.storage_temp_max,
           fb.supplier_id, sup.name AS supplier_name, fb.origin_location,
           fb.school_id, sch.name AS school_name, fb.warehouse_id, fb.order_id, fb.assigned_delivery_user_id,
           fb.quantity, fb.remaining_quantity, fb.accepted_quantity, fb.rejected_quantity, fb.rejection_reason, fb.unit,
           fb.total_value_vnd, fb.temperature_c, fb.received_date, fb.expiry_date,
           fb.status, fb.is_recalled, fb.recall_reason, fb.certificate_number, fb.attachment_url,
           av.ai_status, av.confidence AS ai_confidence, av.summary AS ai_summary,
           av.inspector_note, av.mismatch_label, av.expected_value, av.detected_value
         FROM food_batches fb
         JOIN food_categories fc ON fc.id = fb.category_id
         JOIN suppliers sup ON sup.id = fb.supplier_id
         JOIN schools sch ON sch.id = fb.school_id
         LEFT JOIN ai_verifications av ON av.batch_id = fb.id
         ${whereClause}
         ORDER BY ${sortCol} ${sortDir}, fb.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...values, params.pageSize, offset) as unknown as BatchJoinedRow[];

    return {
      items: mapBatchRows(rows),
      total: countRow.total,
      page: params.page,
      pageSize: params.pageSize,
    };
  },

  getBatchById(batchId: string): FoodBatchDto | null {
    const db = openDatabase();
    const row = db
      .prepare(
        `SELECT
           fb.id, fb.batch_code, fb.food_name, fb.category_id, fc.name AS category_name,
           fc.storage_temp_min, fc.storage_temp_max,
           fb.supplier_id, sup.name AS supplier_name, fb.origin_location,
           fb.school_id, sch.name AS school_name, fb.warehouse_id, fb.order_id, fb.assigned_delivery_user_id,
           fb.quantity, fb.remaining_quantity, fb.accepted_quantity, fb.rejected_quantity, fb.rejection_reason, fb.unit,
           fb.total_value_vnd, fb.temperature_c, fb.received_date, fb.expiry_date,
           fb.status, fb.is_recalled, fb.recall_reason, fb.certificate_number, fb.attachment_url,
           av.ai_status, av.confidence AS ai_confidence, av.summary AS ai_summary,
           av.inspector_note, av.mismatch_label, av.expected_value, av.detected_value
         FROM food_batches fb
         JOIN food_categories fc ON fc.id = fb.category_id
         JOIN suppliers sup ON sup.id = fb.supplier_id
         JOIN schools sch ON sch.id = fb.school_id
         LEFT JOIN ai_verifications av ON av.batch_id = fb.id
         WHERE fb.id = ?`,
      )
      .get(batchId) as unknown as BatchJoinedRow | undefined;

    if (!row) return null;
    return mapBatchRows([row])[0] ?? null;
  },

  getBatchByCode(batchCode: string): FoodBatchDto | null {
    const db = openDatabase();
    const row = db
      .prepare(`SELECT id FROM food_batches WHERE UPPER(batch_code) = UPPER(?) LIMIT 1`)
      .get(batchCode.trim()) as unknown as { id: string } | undefined;
    if (!row) return null;
    return this.getBatchById(row.id);
  },

  getPublicTraceByCode(batchCode: string) {
    const batch = this.getBatchByCode(batchCode);
    if (!batch) return null;
    return {
      batchCode: batch.batchCode,
      foodName: batch.foodName,
      category: batch.category,
      supplierName: batch.supplierName,
      originLocation: batch.originLocation,
      schoolName: batch.schoolName,
      quantity: batch.quantity,
      unit: batch.unit,
      temperatureC: batch.temperatureC,
      receivedDate: batch.receivedDate,
      expiryDate: batch.expiryDate,
      status: batch.status,
      isRecalled: Boolean(batch.isRecalled),
      recallReason: batch.recallReason ?? null,
      aiStatus: batch.aiStatus,
      aiConfidence: batch.aiConfidence,
      aiSummary: batch.aiSummary,
      certificateNumber: batch.certificateNumber,
      attachmentUrl:
        batch.attachmentUrl && batch.attachmentUrl.startsWith('/uploads/public/')
          ? batch.attachmentUrl
          : undefined,
      traceabilitySteps: batch.traceabilitySteps.map((s) => ({
        ...s,
        attachmentUrl:
          s.attachmentUrl && s.attachmentUrl.startsWith('/uploads/public/')
            ? s.attachmentUrl
            : undefined,
      })),
      ledgerProof: ledgerCryptoService.getBatchLedgerProof(batch.id),
    };
  },

  createBatch(input: CreateBatchInput): FoodBatchDto {
    const db = openDatabase();
    const nowIso = new Date().toISOString();
    const batchId = uid('batch');
    const seq = nextSequence('batch_code');
    const year = new Date().getFullYear();
    const batchCode = `LO-${year}-${String(seq).padStart(4, '0')}`;

    const supplier = this.listSuppliers().find((s) => s.id === input.supplierId);
    if (!supplier) {
      throw new Error('Nhà cung cấp không tồn tại trong hệ thống.');
    }
    if (supplier.status === 'SUSPENDED') {
      throw new Error('Nhà cung cấp đang bị tạm đình chỉ, không được phép xuất lô mới.');
    }

    const category = this.listCategories().find((c) => c.id === input.categoryId);
    if (!category) {
      throw new Error('Danh mục thực phẩm không tồn tại.');
    }

    // Resolve driver
    const drivers = this.listDeliveryDrivers(input.supplierId);
    const driverId =
      input.assignedDeliveryUserId || drivers[0]?.id || null;

    // Default realistic initial temp based on category if omitted
    const initialTempC =
      input.temperatureC !== undefined && input.temperatureC !== null
        ? input.temperatureC
        : category.storageTempMin !== null && category.storageTempMax !== null
          ? Math.round(((category.storageTempMin + category.storageTempMax) / 2) * 10) / 10
          : 22.0;

    // Expired certs check
    const todayStr = nowIso.slice(0, 10);
    const expiredCertNames = supplier.certificationsDetail
      .filter((c) => c.expiryDate.slice(0, 10) < todayStr)
      .map((c) => c.name);

    const aiEval = runDocumentOcrVerification(
      {
        batchFoodName: input.foodName,
        declaredCertNumber: input.certificateNumber,
        declaredExpiryDate: input.expiryDate,
        receivedDate: nowIso,
        declaredTempC: initialTempC,
        categoryCode: category.code,
        categoryName: category.name,
        storageTempMin: category.storageTempMin,
        storageTempMax: category.storageTempMax,
        minShelfLifeDays: category.minShelfLifeDays,
        supplierStatus: supplier.status,
        expiredCertNames,
        ocrText: input.ocrText,
      },
      'IN_TRANSIT',
    );

    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO food_batches (
          id, batch_code, food_name, category_id, supplier_id, school_id, order_id, assigned_delivery_user_id,
          origin_location, quantity, remaining_quantity, unit, total_value_vnd, temperature_c,
          received_date, expiry_date, status, certificate_number, attachment_url
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        batchId,
        batchCode,
        input.foodName,
        input.categoryId,
        input.supplierId,
        input.schoolId,
        input.orderId || null,
        driverId,
        input.originLocation,
        input.quantity,
        input.unit,
        input.totalValueVnd,
        initialTempC,
        nowIso,
        input.expiryDate,
        aiEval.batchStatus,
        input.certificateNumber,
        input.attachmentUrl || null,
      );

      db.prepare(
        `INSERT INTO ai_verifications (
          id, batch_id, ai_status, confidence, summary, mismatch_label, expected_value, detected_value
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        uid('ai'),
        batchId,
        aiEval.aiStatus,
        aiEval.confidence,
        aiEval.summary,
        aiEval.mismatchLabel,
        aiEval.expectedValue,
        aiEval.detectedValue,
      );

      db.prepare(
        `INSERT INTO traceability_steps (
          id, batch_id, step_order, stage_name, actor_name, actor_role,
          event_time, location, notes, document_code, attachment_url, status
        ) VALUES (?, ?, 1, 'Nhà cung cấp xuất kho & Gắn mã QR', ?, 'Nhà cung cấp', ?, ?, ?, ?, ?, 'COMPLETED')`,
      ).run(
        uid('step'),
        batchId,
        supplier.name,
        nowIso,
        input.originLocation,
        `Đính kèm chứng từ số: ${input.certificateNumber} (Nhiệt độ xuất: ${initialTempC}°C)`,
        input.certificateNumber,
        input.attachmentUrl || null,
      );

      db.prepare(
        `INSERT INTO traceability_steps (
          id, batch_id, step_order, stage_name, actor_name, actor_role,
          event_time, location, notes, document_code, status
        ) VALUES (?, ?, 2, 'AI Đối soát chứng từ & Ngưỡng an toàn', 'FO AI Engine', 'Hệ thống AI', ?, 'Cổng kiểm định điện tử', ?, ?, ?)`,
      ).run(
        uid('step'),
        batchId,
        nowIso,
        aiEval.summary,
        input.certificateNumber,
        aiEval.aiStatus === 'VERIFIED' ? 'COMPLETED' : 'ALERT',
      );

      // Automatically transition linked order from APPROVED -> DELIVERING
      if (input.orderId) {
        db.prepare(
          `UPDATE purchase_orders SET status = 'DELIVERING' WHERE id = ? AND status = 'APPROVED'`,
        ).run(input.orderId);
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const created = this.getBatchById(batchId);
    if (!created) {
      throw new Error('Không thể đọc lại lô hàng vừa tạo.');
    }
    for (const step of created.traceabilitySteps) {
      ledgerCryptoService.safeSealRecord({
        recordType: 'TRACEABILITY_STEP',
        recordId: step.id,
        schoolId: created.schoolId,
        batchId: created.id,
        batchCode: created.batchCode,
        actorName: step.actorName,
        createdAt: step.timestamp,
      });
    }
    publishRealtimeEvent({
      type: created.aiStatus === 'WARNING' ? 'TEMP_ALERT' : 'DELIVERY_CHECKPOINT',
      severity: created.aiStatus === 'WARNING' ? 'WARNING' : 'INFO',
      title: `Xuất kho lô mới ${created.batchCode}`,
      message: `${created.foodName} — ${created.supplierName} (${created.temperatureC ?? 'N/A'}°C).`,
      schoolId: created.schoolId,
      supplierId: created.supplierId,
      batchId: created.id,
      batchCode: created.batchCode,
      temperatureC: created.temperatureC ?? null,
    });
    return created;
  },

  updateBatch(
    batchId: string,
    input: {
      foodName?: string;
      originLocation?: string;
      quantity?: number;
      totalValueVnd?: number;
      expiryDate?: string;
      certificateNumber?: string;
      attachmentUrl?: string | null;
      assignedDeliveryUserId?: string | null;
    },
  ): FoodBatchDto | null {
    const db = openDatabase();
    const existing = this.getBatchById(batchId);
    if (!existing) return null;
    if (existing.status === 'VALID') {
      throw new Error('Lô hàng đã nhập kho bếp đạt chuẩn, không được phép chỉnh sửa thông tin gốc.');
    }

    const nextFoodName = input.foodName?.trim() || existing.foodName;
    const nextOrigin = input.originLocation?.trim() || existing.originLocation;
    const nextQty = input.quantity ?? existing.quantity;
    const nextVal = input.totalValueVnd ?? existing.totalValueVnd;
    const nextExpiry = input.expiryDate ?? existing.expiryDate;
    const nextCert = input.certificateNumber?.trim() || existing.certificateNumber;
    const nextAttach =
      input.attachmentUrl !== undefined
        ? input.attachmentUrl
        : existing.attachmentUrl ?? null;
    const nextDriver =
      input.assignedDeliveryUserId !== undefined
        ? input.assignedDeliveryUserId
        : existing.assignedDeliveryUserId;

    db.prepare(
      `UPDATE food_batches
       SET food_name = ?, origin_location = ?, quantity = ?, total_value_vnd = ?,
           expiry_date = ?, certificate_number = ?, attachment_url = ?, assigned_delivery_user_id = ?
       WHERE id = ?`,
    ).run(
      nextFoodName,
      nextOrigin,
      nextQty,
      nextVal,
      nextExpiry,
      nextCert,
      nextAttach,
      nextDriver,
      batchId,
    );

    return this.runBatchOcrCheck(batchId, {});
  },

  runBatchOcrCheck(
    batchId: string,
    ocrPayload: {
      ocrText?: string;
      extractedCertNumber?: string;
      extractedHarvestDate?: string;
      extractedExpiryDate?: string;
      attachmentUrl?: string;
    },
  ): FoodBatchDto | null {
    const db = openDatabase();
    const existing = this.getBatchById(batchId);
    if (!existing) return null;

    const supplier = this.listSuppliers().find((s) => s.id === existing.supplierId);
    const category = this.listCategories().find((c) => c.id === existing.categoryId);
    if (!supplier || !category) return existing;

    const todayStr = new Date().toISOString().slice(0, 10);
    const expiredCertNames = supplier.certificationsDetail
      .filter((c) => c.expiryDate.slice(0, 10) < todayStr)
      .map((c) => c.name);

    const evalRes = runDocumentOcrVerification(
      {
        batchFoodName: existing.foodName,
        declaredCertNumber: existing.certificateNumber,
        declaredExpiryDate: existing.expiryDate,
        receivedDate: existing.receivedDate,
        declaredTempC: existing.temperatureC ?? null,
        categoryCode: category.code,
        categoryName: category.name,
        storageTempMin: category.storageTempMin,
        storageTempMax: category.storageTempMax,
        minShelfLifeDays: category.minShelfLifeDays,
        supplierStatus: supplier.status,
        expiredCertNames,
        ocrText: ocrPayload.ocrText,
        extractedCertNumber: ocrPayload.extractedCertNumber,
        extractedHarvestDate: ocrPayload.extractedHarvestDate,
        extractedExpiryDate: ocrPayload.extractedExpiryDate,
      },
      existing.status,
    );

    const nowIso = new Date().toISOString();
    if (ocrPayload.attachmentUrl) {
      db.prepare(`UPDATE food_batches SET attachment_url = ? WHERE id = ?`).run(
        ocrPayload.attachmentUrl,
        batchId,
      );
    }

    db.prepare(`UPDATE food_batches SET status = ? WHERE id = ?`).run(
      evalRes.batchStatus,
      batchId,
    );
    db.prepare(
      `UPDATE ai_verifications
       SET ai_status = ?, confidence = ?, summary = ?, mismatch_label = ?, expected_value = ?, detected_value = ?, updated_at = ?
       WHERE batch_id = ?`,
    ).run(
      evalRes.aiStatus,
      evalRes.confidence,
      evalRes.summary,
      evalRes.mismatchLabel,
      evalRes.expectedValue,
      evalRes.detectedValue,
      nowIso,
      batchId,
    );

    return this.getBatchById(batchId);
  },

  updateBatchAiDecision(
    batchId: string,
    decision: 'CONFIRM_VALID' | 'REQUEST_RECHECK',
    actorName: string,
    actorUserId: string | null,
    inspectorNote?: string,
  ): FoodBatchDto | null {
    const db = openDatabase();
    const existing = this.getBatchById(batchId);
    if (!existing) {
      return null;
    }

    const nowIso = new Date().toISOString();
    const nextBatchStatus =
      decision === 'CONFIRM_VALID'
        ? existing.warehouseId
          ? 'VALID'
          : 'IN_TRANSIT'
        : 'ANOMALY';
    const nextAiStatus = decision === 'CONFIRM_VALID' ? 'VERIFIED' : 'REJECTED';
    const noteText =
      inspectorNote?.trim() ||
      (decision === 'CONFIRM_VALID'
        ? 'Đối chiếu chứng từ gốc trùng khớp hoàn toàn.'
        : 'Tạm dừng sử dụng lô hàng, yêu cầu nhà cung cấp giải trình bổ sung.');
    const nextSummary =
      decision === 'CONFIRM_VALID'
        ? `Đã xác minh hợp lệ bởi ${actorName}: ${noteText}`
        : `Đình chỉ / Yêu cầu kiểm tra lại bởi ${actorName}: ${noteText}`;

    const stepOrderRow = db
      .prepare(
        `SELECT COALESCE(MAX(step_order), 0) AS max_order FROM traceability_steps WHERE batch_id = ?`,
      )
      .get(batchId) as unknown as { max_order: number };

    db.exec('BEGIN');
    try {
      db.prepare(`UPDATE food_batches SET status = ? WHERE id = ?`).run(
        nextBatchStatus,
        batchId,
      );

      db.prepare(
        `UPDATE ai_verifications
         SET ai_status = ?, summary = ?, inspector_note = ?, reviewed_by_user_id = ?, reviewed_at = ?, updated_at = ?
         WHERE batch_id = ?`,
      ).run(nextAiStatus, nextSummary, noteText, actorUserId, nowIso, nowIso, batchId);

      db.prepare(
        `INSERT INTO traceability_steps (
          id, batch_id, step_order, stage_name, actor_name, actor_role,
          event_time, location, notes, document_code, status
        ) VALUES (?, ?, ?, ?, ?, 'Đơn vị giám sát', ?, ?, ?, ?, ?)`,
      ).run(
        uid('step'),
        batchId,
        stepOrderRow.max_order + 1,
        decision === 'CONFIRM_VALID'
          ? 'Thanh tra xác nhận chứng từ đạt chuẩn'
          : 'Biên bản đình chỉ / yêu cầu kiểm tra lại chứng từ',
        actorName,
        nowIso,
        existing.schoolName,
        noteText,
        existing.certificateNumber,
        decision === 'CONFIRM_VALID' ? 'COMPLETED' : 'ALERT',
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return this.getBatchById(batchId);
  },

  addDeliveryCheckpoint(
    batchId: string,
    input: {
      actorName: string;
      vehiclePlate: string;
      location: string;
      temperatureC: number;
      notes: string;
      arrivedAtSchool: boolean;
      attachmentUrl?: string | null;
    },
  ): FoodBatchDto | null {
    const db = openDatabase();
    const existing = this.getBatchById(batchId);
    if (!existing) return null;

    if (existing.status === 'ANOMALY' || existing.aiStatus === 'REJECTED') {
      throw new Error('Lô hàng đang bị đình chỉ, không thể tiếp tục bàn giao vận chuyển.');
    }

    const nowIso = new Date().toISOString();
    const stepOrderRow = db
      .prepare(
        `SELECT COALESCE(MAX(step_order), 0) AS max_order FROM traceability_steps WHERE batch_id = ?`,
      )
      .get(batchId) as unknown as { max_order: number };

    const outOfCategoryTemp =
      existing.storageTempMin !== null &&
      existing.storageTempMax !== null &&
      (input.temperatureC < existing.storageTempMin ||
        input.temperatureC > existing.storageTempMax);

    const nextBatchStatus = outOfCategoryTemp ? 'REVIEW_NEEDED' : existing.status;

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE food_batches SET temperature_c = ?, status = ? WHERE id = ?`,
      ).run(input.temperatureC, nextBatchStatus, batchId);

      if (outOfCategoryTemp) {
        db.prepare(
          `UPDATE ai_verifications
           SET ai_status = 'WARNING',
               summary = ?,
               mismatch_label = ?,
               expected_value = ?,
               detected_value = ?,
               updated_at = ?
           WHERE batch_id = ?`,
        ).run(
          `Cảnh báo chuỗi lạnh: Nhiệt độ xe vận chuyển (${input.temperatureC}°C) vượt ngoài ngưỡng chuẩn ${existing.storageTempMin}°C–${existing.storageTempMax}°C của nhóm ${existing.category}.`,
          `Nhiệt độ vận chuyển (${existing.category})`,
          `${existing.storageTempMin}°C đến ${existing.storageTempMax}°C`,
          `${input.temperatureC}°C`,
          nowIso,
          batchId,
        );
      }

      db.prepare(
        `INSERT INTO traceability_steps (
          id, batch_id, step_order, stage_name, actor_name, actor_role,
          event_time, location, notes, attachment_url, status
        ) VALUES (?, ?, ?, ?, ?, 'Nhân viên giao hàng', ?, ?, ?, ?, ?)`,
      ).run(
        uid('step'),
        batchId,
        stepOrderRow.max_order + 1,
        input.arrivedAtSchool
          ? 'Đã vận chuyển tới cổng bếp trường học'
          : 'Cập nhật chặng vận chuyển chuỗi lạnh',
        input.actorName,
        nowIso,
        `${input.location} • Xe ${input.vehiclePlate} (${input.temperatureC}°C)`,
        input.notes,
        input.attachmentUrl || null,
        outOfCategoryTemp
          ? 'ALERT'
          : input.arrivedAtSchool
            ? 'COMPLETED'
            : 'IN_PROGRESS',
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const supCoord = db
      .prepare(`SELECT lat, lng FROM suppliers WHERE id = ?`)
      .get(existing.supplierId) as unknown as { lat: number | null; lng: number | null } | undefined;
    const schCoord = db
      .prepare(`SELECT lat, lng FROM schools WHERE id = ?`)
      .get(existing.schoolId) as unknown as { lat: number | null; lng: number | null } | undefined;
    const ratio = input.arrivedAtSchool ? 1 : 0.65;
    const lat =
      (supCoord?.lat ?? 21.12) + ((schCoord?.lat ?? 21.04) - (supCoord?.lat ?? 21.12)) * ratio;
    const lng =
      (supCoord?.lng ?? 105.78) + ((schCoord?.lng ?? 105.81) - (supCoord?.lng ?? 105.78)) * ratio;

    db.prepare(
      `INSERT INTO vehicle_telemetry_points (
        id, batch_id, vehicle_plate, driver_name, lat, lng, speed_kmh, temperature_c,
        status, location_label, recorded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      uid('vtp'),
      batchId,
      input.vehiclePlate,
      input.actorName,
      Number(lat.toFixed(6)),
      Number(lng.toFixed(6)),
      input.arrivedAtSchool ? 0 : 35,
      input.temperatureC,
      outOfCategoryTemp ? 'WARNING' : 'NORMAL',
      input.location,
      nowIso,
    );

    const refreshed = this.getBatchById(batchId);
    const latestStep = refreshed?.traceabilitySteps[refreshed.traceabilitySteps.length - 1];
    if (latestStep) {
      ledgerCryptoService.safeSealRecord({
        recordType: 'TRACEABILITY_STEP',
        recordId: latestStep.id,
        schoolId: existing.schoolId,
        batchId: existing.id,
        batchCode: existing.batchCode,
        actorName: input.actorName,
        createdAt: nowIso,
      });
    }

    publishRealtimeEvent({
      type: outOfCategoryTemp ? 'TEMP_ALERT' : 'DELIVERY_CHECKPOINT',
      severity: outOfCategoryTemp ? 'CRITICAL' : 'INFO',
      title: outOfCategoryTemp
        ? `Cảnh báo nhiệt độ xe lạnh (${existing.batchCode})`
        : `Cập nhật hành trình ${existing.batchCode}`,
      message: `${input.location} • Xe ${input.vehiclePlate} (${input.temperatureC}°C)`,
      schoolId: existing.schoolId,
      supplierId: existing.supplierId,
      batchId: existing.id,
      batchCode: existing.batchCode,
      temperatureC: input.temperatureC,
      lat,
      lng,
    });

    return refreshed;
  },

  receiveBatchAtKitchen(
    batchId: string,
    input: {
      actorName: string;
      warehouseId: string | null;
      measuredTempC: number;
      accepted: boolean;
      acceptedQuantity?: number | null;
      rejectedQuantity?: number | null;
      rejectionReason?: string | null;
      isPartialDelivery?: boolean;
      notes: string;
      attachmentUrl?: string | null;
    },
  ): FoodBatchDto | null {
    const db = openDatabase();
    const existing = this.getBatchById(batchId);
    if (!existing) return null;

    if (
      input.accepted &&
      (existing.isRecalled || existing.status === 'ANOMALY' || existing.aiStatus === 'REJECTED')
    ) {
      throw new Error(
        'Lô hàng đang bị thu hồi hoặc phát hiện bất thường nghiêm trọng, bếp ăn không được phép tiếp nhận.',
      );
    }

    const outOfTemp =
      input.accepted &&
      existing.storageTempMin !== null &&
      existing.storageTempMax !== null &&
      (input.measuredTempC < existing.storageTempMin ||
        input.measuredTempC > existing.storageTempMax);

    const actualAcceptedQty = !input.accepted
      ? 0
      : input.acceptedQuantity !== undefined &&
          input.acceptedQuantity !== null &&
          input.acceptedQuantity >= 0 &&
          input.acceptedQuantity <= existing.quantity
        ? Math.round(input.acceptedQuantity * 100) / 100
        : existing.quantity;

    const actualRejectedQty = !input.accepted
      ? existing.quantity
      : input.rejectedQuantity !== undefined &&
          input.rejectedQuantity !== null &&
          input.rejectedQuantity >= 0
        ? Math.round(input.rejectedQuantity * 100) / 100
        : Math.max(0, Math.round((existing.quantity - actualAcceptedQty) * 100) / 100);

    const rejectionReason =
      actualRejectedQty > 0
        ? input.rejectionReason?.trim() || input.notes
        : null;

    const nowIso = new Date().toISOString();
    const nextStatus = !input.accepted
      ? 'ANOMALY'
      : outOfTemp
        ? 'REVIEW_NEEDED'
        : 'VALID';
    const nextRemaining = input.accepted && !outOfTemp ? actualAcceptedQty : 0;

    const stepOrderRow = db
      .prepare(
        `SELECT COALESCE(MAX(step_order), 0) AS max_order FROM traceability_steps WHERE batch_id = ?`,
      )
      .get(batchId) as unknown as { max_order: number };

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE food_batches
         SET status = ?, warehouse_id = COALESCE(?, warehouse_id), temperature_c = ?,
             received_date = ?, remaining_quantity = ?,
             accepted_quantity = ?, rejected_quantity = ?, rejection_reason = ?
         WHERE id = ?`,
      ).run(
        nextStatus,
        input.warehouseId,
        input.measuredTempC,
        nowIso,
        nextRemaining,
        actualAcceptedQty,
        actualRejectedQty,
        rejectionReason,
        batchId,
      );

      if (input.accepted && !outOfTemp) {
        db.prepare(
          `UPDATE ai_verifications SET ai_status = 'VERIFIED', updated_at = ? WHERE batch_id = ? AND ai_status = 'ANALYZING'`,
        ).run(nowIso, batchId);

        if (input.warehouseId && actualAcceptedQty > 0) {
          db.prepare(
            `INSERT INTO inventory_movements (
              id, warehouse_id, batch_id, movement_type, quantity, unit, actor_name, notes, created_at
            ) VALUES (?, ?, ?, 'IN', ?, ?, ?, ?, ?)`,
          ).run(
            uid('inv'),
            input.warehouseId,
            batchId,
            actualAcceptedQty,
            existing.unit,
            input.actorName,
            actualRejectedQty > 0
              ? `${input.notes} (Thực nhận ${actualAcceptedQty}/${existing.quantity} ${existing.unit}; trả lại ${actualRejectedQty} ${existing.unit}: ${rejectionReason})`
              : input.notes,
            nowIso,
          );
        }
      } else if (outOfTemp) {
        db.prepare(
          `UPDATE ai_verifications
           SET ai_status = 'WARNING',
               summary = ?,
               mismatch_label = ?,
               expected_value = ?,
               detected_value = ?,
               updated_at = ?
           WHERE batch_id = ?`,
        ).run(
          `Nhiệt độ đo thực tế tại bếp (${input.measuredTempC}°C) vượt ngoài ngưỡng bảo quản chuẩn ${existing.storageTempMin}°C–${existing.storageTempMax}°C của nhóm ${existing.category}. Cần giám sát xác nhận.`,
          `Nhiệt độ tiếp nhận bếp (${existing.category})`,
          `${existing.storageTempMin}°C đến ${existing.storageTempMax}°C`,
          `${input.measuredTempC}°C`,
          nowIso,
          batchId,
        );
      } else {
        db.prepare(
          `UPDATE ai_verifications SET ai_status = 'REJECTED', summary = ?, updated_at = ? WHERE batch_id = ?`,
        ).run(`Bếp ăn từ chối tiếp nhận lô hàng: ${input.notes}`, nowIso, batchId);
      }

      const qtyNote =
        input.accepted && actualRejectedQty > 0
          ? ` — Thực nhận ${actualAcceptedQty} ${existing.unit}, trả lại ${actualRejectedQty} ${existing.unit} (${rejectionReason}).`
          : '';

      db.prepare(
        `INSERT INTO traceability_steps (
          id, batch_id, step_order, stage_name, actor_name, actor_role,
          event_time, location, notes, attachment_url, status
        ) VALUES (?, ?, ?, ?, ?, 'Nhân viên bếp ăn', ?, ?, ?, ?, ?)`,
      ).run(
        uid('step'),
        batchId,
        stepOrderRow.max_order + 1,
        !input.accepted
          ? 'Bếp ăn từ chối tiếp nhận lô thực phẩm'
          : outOfTemp
            ? 'Tiếp nhận tạm giữ — cảnh báo nhiệt độ vượt chuẩn danh mục'
            : actualRejectedQty > 0
              ? 'Bếp ăn tiếp nhận một phần & ghi nhận chênh lệch giao hàng'
              : 'Bếp ăn tiếp nhận, kiểm thực 3 bước & lưu mẫu 24h',
        input.actorName,
        nowIso,
        `Bếp ăn ${existing.schoolName} (Đo thực tế: ${input.measuredTempC}°C)`,
        `${input.notes}${qtyNote}`,
        input.attachmentUrl || null,
        nextStatus === 'VALID' ? 'COMPLETED' : 'ALERT',
      );

      // Update order_items delivery reconciliation when linked to a purchase order
      if (existing.orderId) {
        const matchedItem = db
          .prepare(
            `SELECT id, delivered_quantity, rejected_quantity
             FROM order_items
             WHERE order_id = ? AND (LOWER(food_name) = LOWER(?) OR category_id = ?)
             ORDER BY CASE WHEN LOWER(food_name) = LOWER(?) THEN 0 ELSE 1 END, id ASC
             LIMIT 1`,
          )
          .get(
            existing.orderId,
            existing.foodName,
            existing.categoryId,
            existing.foodName,
          ) as unknown as
          | { id: string; delivered_quantity: number; rejected_quantity: number }
          | undefined;

        if (matchedItem) {
          db.prepare(
            `UPDATE order_items
             SET delivered_quantity = delivered_quantity + ?,
                 rejected_quantity = rejected_quantity + ?,
                 discrepancy_note = COALESCE(?, discrepancy_note)
             WHERE id = ?`,
          ).run(
            nextStatus === 'VALID' ? actualAcceptedQty : 0,
            actualRejectedQty,
            rejectionReason,
            matchedItem.id,
          );
        }

        // Auto-complete linked purchase order only if accepted cleanly and not marked partial delivery
        if (nextStatus === 'VALID' && !input.isPartialDelivery) {
          const unreceivedRow = db
            .prepare(
              `SELECT COUNT(*) AS cnt FROM food_batches WHERE order_id = ? AND status != 'VALID'`,
            )
            .get(existing.orderId) as unknown as { cnt: number };
          if (unreceivedRow.cnt === 0) {
            db.prepare(
              `UPDATE purchase_orders SET status = 'COMPLETED' WHERE id = ? AND status IN ('APPROVED', 'DELIVERING')`,
            ).run(existing.orderId);
          }
        }
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const refreshed = this.getBatchById(batchId);
    const latestStep = refreshed?.traceabilitySteps[refreshed.traceabilitySteps.length - 1];
    if (latestStep) {
      ledgerCryptoService.safeSealRecord({
        recordType: 'TRACEABILITY_STEP',
        recordId: latestStep.id,
        schoolId: existing.schoolId,
        batchId: existing.id,
        batchCode: existing.batchCode,
        actorName: input.actorName,
        createdAt: nowIso,
      });
    }
    publishRealtimeEvent({
      type: outOfTemp || !input.accepted ? 'TEMP_ALERT' : 'DELIVERY_CHECKPOINT',
      severity: !input.accepted ? 'CRITICAL' : outOfTemp ? 'WARNING' : 'INFO',
      title: !input.accepted
        ? `Bếp từ chối tiếp nhận ${existing.batchCode}`
        : outOfTemp
          ? `Cảnh báo nhiệt độ khi nhận ${existing.batchCode}`
          : `Bếp đã tiếp nhận ${existing.batchCode}`,
      message: `${existing.schoolName} đo thực tế ${input.measuredTempC}°C.`,
      schoolId: existing.schoolId,
      supplierId: existing.supplierId,
      batchId: existing.id,
      batchCode: existing.batchCode,
      temperatureC: input.measuredTempC,
    });

    return refreshed;
  },

  deleteBatch(batchId: string): boolean {
    const db = openDatabase();
    const res = db.prepare(`DELETE FROM food_batches WHERE id = ?`).run(batchId);
    return Number(res.changes) > 0;
  },

  // ---------------- ORDERS & ORDER ITEMS ----------------
  getOrderById(orderId: string): PurchaseOrderDto | null {
    return this.listOrders().find((o) => o.id === orderId) ?? null;
  },

  listOrders(filters?: { schoolId?: string; supplierId?: string }): PurchaseOrderDto[] {
    return this.listOrdersPaginated({
      schoolId: filters?.schoolId,
      supplierId: filters?.supplierId,
      page: 1,
      pageSize: 200,
    }).items;
  },

  listOrdersPaginated(filters?: {
    schoolId?: string;
    supplierId?: string;
    status?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }): { items: PurchaseOrderDto[]; total: number; page: number; pageSize: number } {
    const db = openDatabase();
    const conds: string[] = [];
    const vals: Array<string | number> = [];

    if (filters?.schoolId && filters.schoolId !== 'ALL') {
      conds.push('po.school_id = ?');
      vals.push(filters.schoolId);
    }
    if (filters?.supplierId && filters.supplierId !== 'ALL') {
      conds.push('po.supplier_id = ?');
      vals.push(filters.supplierId);
    }
    if (filters?.status && filters.status !== 'ALL') {
      conds.push('po.status = ?');
      vals.push(filters.status);
    }
    if (filters?.search && filters.search.trim()) {
      conds.push('(po.order_code LIKE ? OR sch.name LIKE ? OR sup.name LIKE ?)');
      const pat = `%${filters.search.trim()}%`;
      vals.push(pat, pat, pat);
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const page = Math.max(1, filters?.page ?? 1);
    const pageSize = Math.min(200, Math.max(1, filters?.pageSize ?? 10));
    const offset = (page - 1) * pageSize;

    const countRow = db
      .prepare(
        `SELECT COUNT(*) AS total
         FROM purchase_orders po
         JOIN schools sch ON sch.id = po.school_id
         JOIN suppliers sup ON sup.id = po.supplier_id
         ${whereSql}`,
      )
      .get(...vals) as unknown as { total: number };

    const rows = db
      .prepare(
        `SELECT po.id, po.order_code, po.school_id, sch.name AS school_name,
                po.supplier_id, sup.name AS supplier_name,
                po.delivery_date, po.item_count, po.total_amount_vnd, po.notes, po.status
         FROM purchase_orders po
         JOIN schools sch ON sch.id = po.school_id
         JOIN suppliers sup ON sup.id = po.supplier_id
         ${whereSql}
         ORDER BY po.delivery_date DESC, po.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...vals, pageSize, offset) as unknown as Array<{
      id: string;
      order_code: string;
      school_id: string;
      school_name: string;
      supplier_id: string;
      supplier_name: string;
      delivery_date: string;
      item_count: number;
      total_amount_vnd: number;
      notes: string | null;
      status: PurchaseOrderDto['status'];
    }>;

    if (rows.length === 0) {
      return { items: [], total: countRow.total, page, pageSize };
    }

    const orderIds = rows.map((r) => r.id);
    const placeholders = orderIds.map(() => '?').join(', ');
    const itemRows = db
      .prepare(
        `SELECT id, order_id, category_id, food_name, quantity, unit, unit_price_vnd, line_total_vnd,
                delivered_quantity, rejected_quantity, discrepancy_note
         FROM order_items
         WHERE order_id IN (${placeholders})
         ORDER BY id ASC`,
      )
      .all(...orderIds) as unknown as Array<{
      id: string;
      order_id: string;
      category_id: string | null;
      food_name: string;
      quantity: number;
      unit: 'kg' | 'lít' | 'suất' | 'lô';
      unit_price_vnd: number;
      line_total_vnd: number;
      delivered_quantity: number | null;
      rejected_quantity: number | null;
      discrepancy_note: string | null;
    }>;

    const itemsByOrder = new Map<string, OrderItemDto[]>();
    for (const item of itemRows) {
      const list = itemsByOrder.get(item.order_id) ?? [];
      list.push({
        id: item.id,
        orderId: item.order_id,
        categoryId: item.category_id,
        foodName: item.food_name,
        quantity: item.quantity,
        unit: item.unit,
        unitPriceVnd: item.unit_price_vnd,
        lineTotalVnd: item.line_total_vnd,
        deliveredQuantity: item.delivered_quantity ?? 0,
        rejectedQuantity: item.rejected_quantity ?? 0,
        discrepancyNote: item.discrepancy_note ?? null,
      });
      itemsByOrder.set(item.order_id, list);
    }

    const items = rows.map((r) => {
      const orderItems = itemsByOrder.get(r.id) ?? [];
      const totalOrderedQty = orderItems.reduce((s, it) => s + it.quantity, 0);
      const totalDeliveredQty = orderItems.reduce((s, it) => s + it.deliveredQuantity, 0);
      const acceptedValueVnd =
        orderItems.length > 0
          ? orderItems.reduce(
              (s, it) => s + Math.round(it.deliveredQuantity * it.unitPriceVnd),
              0,
            )
          : r.status === 'COMPLETED'
            ? r.total_amount_vnd
            : 0;
      const fulfillmentPercent =
        totalOrderedQty > 0
          ? Math.min(100, Math.round((totalDeliveredQty / totalOrderedQty) * 100))
          : r.status === 'COMPLETED'
            ? 100
            : 0;

      return {
        id: r.id,
        orderCode: r.order_code,
        schoolId: r.school_id,
        schoolName: r.school_name,
        supplierId: r.supplier_id,
        supplierName: r.supplier_name,
        deliveryDate: r.delivery_date,
        itemCount: r.item_count,
        totalAmountVnd: r.total_amount_vnd,
        acceptedValueVnd,
        fulfillmentPercent,
        notes: r.notes,
        status: r.status,
        items: orderItems,
      };
    });

    return { items, total: countRow.total, page, pageSize };
  },

  createOrder(input: {
    schoolId: string;
    supplierId: string;
    deliveryDate: string;
    itemCount?: number;
    totalAmountVnd?: number;
    notes: string;
    items?: ReadonlyArray<{
      categoryId?: string | null;
      foodName: string;
      quantity: number;
      unit: 'kg' | 'lít' | 'suất' | 'lô';
      unitPriceVnd: number;
    }>;
  }): PurchaseOrderDto {
    const db = openDatabase();
    const id = uid('ord');
    const seq = nextSequence('order_code');
    const year = new Date().getFullYear();
    const orderCode = `DH-${year}-${String(seq).padStart(4, '0')}`;

    const cleanItems = (input.items ?? []).filter(
      (i) => i.foodName.trim().length > 0 && i.quantity > 0 && i.unitPriceVnd >= 0,
    );

    const computedCount =
      cleanItems.length > 0 ? cleanItems.length : Math.max(1, input.itemCount ?? 1);
    const computedTotal =
      cleanItems.length > 0
        ? cleanItems.reduce((sum, i) => sum + Math.round(i.quantity * i.unitPriceVnd), 0)
        : Math.max(0, input.totalAmountVnd ?? 0);

    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO purchase_orders (id, order_code, school_id, supplier_id, delivery_date, item_count, total_amount_vnd, notes, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING')`,
      ).run(
        id,
        orderCode,
        input.schoolId,
        input.supplierId,
        input.deliveryDate,
        computedCount,
        computedTotal,
        input.notes.trim(),
      );

      for (const item of cleanItems) {
        const lineTotal = Math.round(item.quantity * item.unitPriceVnd);
        db.prepare(
          `INSERT INTO order_items (id, order_id, category_id, food_name, quantity, unit, unit_price_vnd, line_total_vnd)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        ).run(
          uid('oi'),
          id,
          item.categoryId || null,
          item.foodName.trim(),
          item.quantity,
          item.unit,
          item.unitPriceVnd,
          lineTotal,
        );
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const created = this.getOrderById(id);
    if (!created) throw new Error('Không thể đọc đơn hàng vừa tạo.');
    return created;
  },

  updateOrderStatus(
    orderId: string,
    nextStatus: PurchaseOrderDto['status'],
  ): PurchaseOrderDto {
    const db = openDatabase();
    const existing = this.getOrderById(orderId);
    if (!existing) {
      throw new Error('NOT_FOUND: Không tìm thấy đơn hàng.');
    }

    const allowedNext = ORDER_TRANSITIONS[existing.status];
    if (!allowedNext.includes(nextStatus)) {
      throw new Error(
        `INVALID_TRANSITION: Không thể chuyển trạng thái đơn hàng từ ${existing.status} sang ${nextStatus}.`,
      );
    }

    db.prepare(`UPDATE purchase_orders SET status = ? WHERE id = ?`).run(
      nextStatus,
      orderId,
    );

    const updated = this.getOrderById(orderId);
    if (!updated) throw new Error('Không thể đọc đơn hàng sau cập nhật.');
    return updated;
  },

  // ---------------- WAREHOUSES, CHECK LOGS & INVENTORY FEFO ----------------
  getWarehouseById(warehouseId: string): WarehouseDto | null {
    return this.listWarehouses().find((w) => w.id === warehouseId) ?? null;
  },

  listWarehouses(schoolId?: string): WarehouseDto[] {
    const db = openDatabase();
    const hasSchool = Boolean(schoolId && schoolId !== 'ALL');
    const whereSql = hasSchool ? 'WHERE w.school_id = ?' : '';
    const vals = hasSchool ? [schoolId!] : [];
    const nearIso = new Date(Date.now() + 48 * 60 * 60 * 1000).toISOString();

    const rows = db
      .prepare(
        `SELECT w.id, w.code, w.name, w.school_id, sch.name AS school_name, w.storage_type,
                w.current_temp_c, w.humidity_percent, w.manager_name, w.last_checked_at, w.status,
                (SELECT COUNT(*) FROM food_batches fb WHERE fb.warehouse_id = w.id AND fb.remaining_quantity > 0) AS stock_cnt,
                (SELECT COUNT(*) FROM food_batches fb WHERE fb.warehouse_id = w.id AND fb.remaining_quantity > 0 AND fb.expiry_date <= ?) AS near_exp_cnt
         FROM warehouses w
         JOIN schools sch ON sch.id = w.school_id
         ${whereSql}
         ORDER BY w.status DESC, w.code ASC`,
      )
      .all(nearIso, ...vals) as unknown as Array<{
      id: string;
      code: string;
      name: string;
      school_id: string;
      school_name: string;
      storage_type: 'COLD' | 'DRY' | 'SAMPLE_24H';
      current_temp_c: number | null;
      humidity_percent: number | null;
      manager_name: string;
      last_checked_at: string;
      status: 'NORMAL' | 'WARNING';
      stock_cnt: number;
      near_exp_cnt: number;
    }>;

    return rows.map((w) => ({
      id: w.id,
      code: w.code,
      name: w.name,
      schoolId: w.school_id,
      schoolName: w.school_name,
      storageType: w.storage_type,
      currentTempC: w.current_temp_c,
      humidityPercent: w.humidity_percent,
      managerName: w.manager_name,
      lastCheckedAt: w.last_checked_at,
      status: w.status,
      batchesInStock: w.stock_cnt ?? 0,
      nearExpiryCount: w.near_exp_cnt ?? 0,
    }));
  },

  createWarehouse(input: {
    code: string;
    name: string;
    schoolId: string;
    storageType: 'COLD' | 'DRY' | 'SAMPLE_24H';
    currentTempC: number;
    humidityPercent: number;
    managerName: string;
  }): WarehouseDto {
    const db = openDatabase();
    const id = uid('wh');
    const nowIso = new Date().toISOString();
    const isWarning = evaluateWarehouseTemp(
      input.storageType,
      input.currentTempC,
      input.humidityPercent,
    );
    const status = isWarning ? 'WARNING' : 'NORMAL';

    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO warehouses (
          id, code, name, school_id, storage_type, current_temp_c, humidity_percent, manager_name, last_checked_at, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        id,
        input.code.trim().toUpperCase(),
        input.name.trim(),
        input.schoolId,
        input.storageType,
        input.currentTempC,
        input.humidityPercent,
        input.managerName.trim(),
        nowIso,
        status,
      );

      db.prepare(
        `INSERT INTO warehouse_check_logs (
          id, warehouse_id, temperature_c, humidity_percent, status, checked_by, notes, checked_at
        ) VALUES (?, ?, ?, ?, ?, ?, 'Khởi tạo thông số điểm kho mới.', ?)`,
      ).run(
        uid('whl'),
        id,
        input.currentTempC,
        input.humidityPercent,
        status,
        input.managerName.trim(),
        nowIso,
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    const created = this.getWarehouseById(id);
    if (!created) throw new Error('Không thể đọc kho vừa tạo.');
    return created;
  },

  updateWarehouse(
    warehouseId: string,
    input: { name: string; storageType: 'COLD' | 'DRY' | 'SAMPLE_24H'; managerName: string },
  ): WarehouseDto | null {
    const db = openDatabase();
    const res = db
      .prepare(
        `UPDATE warehouses SET name = ?, storage_type = ?, manager_name = ? WHERE id = ?`,
      )
      .run(input.name.trim(), input.storageType, input.managerName.trim(), warehouseId);
    if (Number(res.changes) === 0) return null;
    return this.getWarehouseById(warehouseId);
  },

  updateWarehouseCheck(
    warehouseId: string,
    input: {
      currentTempC: number;
      humidityPercent: number;
      managerName: string;
      notes?: string;
    },
  ): WarehouseDto | null {
    const db = openDatabase();
    const row = db
      .prepare(`SELECT storage_type FROM warehouses WHERE id = ?`)
      .get(warehouseId) as unknown as
      | { storage_type: 'COLD' | 'DRY' | 'SAMPLE_24H' }
      | undefined;
    if (!row) return null;

    const isWarning = evaluateWarehouseTemp(
      row.storage_type,
      input.currentTempC,
      input.humidityPercent,
    );
    const status = isWarning ? 'WARNING' : 'NORMAL';
    const nowIso = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE warehouses
         SET current_temp_c = ?, humidity_percent = ?, manager_name = ?, last_checked_at = ?, status = ?
         WHERE id = ?`,
      ).run(
        input.currentTempC,
        input.humidityPercent,
        input.managerName,
        nowIso,
        status,
        warehouseId,
      );

      db.prepare(
        `INSERT INTO warehouse_check_logs (
          id, warehouse_id, temperature_c, humidity_percent, status, checked_by, notes, checked_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        uid('whl'),
        warehouseId,
        input.currentTempC,
        input.humidityPercent,
        status,
        input.managerName,
        input.notes?.trim() || null,
        nowIso,
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    if (status === 'WARNING') {
      const whInfo = this.getWarehouseById(warehouseId);
      publishRealtimeEvent({
        type: 'TEMP_ALERT',
        severity: 'CRITICAL',
        title: `Cảnh báo nhiệt độ kho ${whInfo?.name ?? warehouseId}`,
        message: `Đo được ${input.currentTempC}°C / ${input.humidityPercent}% bởi ${input.managerName}.`,
        schoolId: whInfo?.schoolId ?? null,
        temperatureC: input.currentTempC,
      });
    }

    return this.getWarehouseById(warehouseId);
  },

  listWarehouseCheckLogs(warehouseId: string, limit = 30): WarehouseCheckLogDto[] {
    const db = openDatabase();
    const rows = db
      .prepare(
        `SELECT id, warehouse_id, temperature_c, humidity_percent, status, checked_by, notes, checked_at
         FROM warehouse_check_logs
         WHERE warehouse_id = ?
         ORDER BY checked_at DESC
         LIMIT ?`,
      )
      .all(warehouseId, limit) as unknown as Array<{
      id: string;
      warehouse_id: string;
      temperature_c: number;
      humidity_percent: number;
      status: 'NORMAL' | 'WARNING';
      checked_by: string;
      notes: string | null;
      checked_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      warehouseId: r.warehouse_id,
      temperatureC: r.temperature_c,
      humidityPercent: r.humidity_percent,
      status: r.status,
      checkedBy: r.checked_by,
      notes: r.notes,
      checkedAt: r.checked_at,
    }));
  },

  listInventoryStockFefo(filters?: { schoolId?: string; warehouseId?: string }) {
    const db = openDatabase();
    const conds = ['fb.remaining_quantity > 0'];
    const vals: string[] = [];
    if (filters?.schoolId && filters.schoolId !== 'ALL') {
      conds.push('fb.school_id = ?');
      vals.push(filters.schoolId);
    }
    if (filters?.warehouseId) {
      conds.push('fb.warehouse_id = ?');
      vals.push(filters.warehouseId);
    }
    const rows = db
      .prepare(
        `SELECT fb.id, fb.batch_code, fb.food_name, fc.name AS category_name,
                fb.warehouse_id, COALESCE(w.name, 'Chưa xếp kho') AS warehouse_name,
                fb.school_id, sch.name AS school_name,
                fb.quantity, fb.remaining_quantity, fb.unit, fb.expiry_date, fb.status
         FROM food_batches fb
         JOIN food_categories fc ON fc.id = fb.category_id
         JOIN schools sch ON sch.id = fb.school_id
         LEFT JOIN warehouses w ON w.id = fb.warehouse_id
         WHERE ${conds.join(' AND ')}
         ORDER BY fb.expiry_date ASC`,
      )
      .all(...vals) as unknown as Array<{
      id: string;
      batch_code: string;
      food_name: string;
      category_name: string;
      warehouse_id: string | null;
      warehouse_name: string;
      school_id: string;
      school_name: string;
      quantity: number;
      remaining_quantity: number;
      unit: 'kg' | 'lít' | 'suất' | 'lô';
      expiry_date: string;
      status: string;
    }>;

    const nowMs = Date.now();
    return rows.map((r) => {
      const hoursLeft = Math.floor((Date.parse(r.expiry_date) - nowMs) / (1000 * 60 * 60));
      return {
        batchId: r.id,
        batchCode: r.batch_code,
        foodName: r.food_name,
        categoryName: r.category_name,
        warehouseId: r.warehouse_id,
        warehouseName: r.warehouse_name,
        schoolId: r.school_id,
        schoolName: r.school_name,
        initialQuantity: r.quantity,
        remainingQuantity: r.remaining_quantity,
        unit: r.unit,
        expiryDate: r.expiry_date,
        hoursUntilExpiry: hoursLeft,
        nearExpiry: hoursLeft <= 48,
      };
    });
  },

  issueInventoryForCooking(input: {
    batchId: string;
    quantity: number;
    actorName: string;
    notes?: string;
  }) {
    const db = openDatabase();
    const row = db
      .prepare(
        `SELECT id, warehouse_id, remaining_quantity, unit, status, is_recalled, school_id FROM food_batches WHERE id = ?`,
      )
      .get(input.batchId) as unknown as
      | {
          id: string;
          warehouse_id: string | null;
          remaining_quantity: number;
          unit: 'kg' | 'lít' | 'suất' | 'lô';
          status: string;
          is_recalled: number | null;
          school_id: string;
        }
      | undefined;
    if (!row) throw new Error('Không tìm thấy lô hàng trong kho.');
    if (row.is_recalled) {
      throw new Error('Lô thực phẩm này đang trong lệnh thu hồi khẩn cấp, tuyệt đối không được xuất nấu.');
    }
    if (row.status !== 'VALID') {
      throw new Error('Chỉ được xuất nấu các lô thực phẩm ở trạng thái hợp lệ (VALID).');
    }
    if (!row.warehouse_id) {
      throw new Error('Lô hàng chưa được gán kho bảo quản.');
    }
    if (input.quantity <= 0 || input.quantity > row.remaining_quantity) {
      throw new Error(
        `Số lượng xuất (${input.quantity} ${row.unit}) vượt quá tồn kho khả dụng (${row.remaining_quantity} ${row.unit}).`,
      );
    }

    const nextRem = Math.round((row.remaining_quantity - input.quantity) * 100) / 100;
    const nowIso = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(`UPDATE food_batches SET remaining_quantity = ? WHERE id = ?`).run(
        nextRem,
        row.id,
      );
      db.prepare(
        `INSERT INTO inventory_movements (
          id, warehouse_id, batch_id, movement_type, quantity, unit, actor_name, notes, created_at
        ) VALUES (?, ?, ?, 'OUT_COOKING', ?, ?, ?, ?, ?)`,
      ).run(
        uid('inv'),
        row.warehouse_id,
        row.id,
        input.quantity,
        row.unit,
        input.actorName,
        input.notes?.trim() || 'Xuất kho chế biến bữa ăn bán trú.',
        nowIso,
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    return {
      batchId: row.id,
      remainingQuantity: nextRem,
      unit: row.unit,
    };
  },

  listInventoryMovements(schoolId?: string, limit = 40): InventoryMovementDto[] {
    return this.listInventoryMovementsPaginated({
      schoolId,
      page: 1,
      pageSize: limit,
    }).items;
  },

  listInventoryMovementsPaginated(filters?: {
    schoolId?: string;
    warehouseId?: string;
    page?: number;
    pageSize?: number;
  }): { items: InventoryMovementDto[]; total: number; page: number; pageSize: number } {
    const db = openDatabase();
    const conds: string[] = [];
    const vals: Array<string | number> = [];
    if (filters?.schoolId && filters.schoolId !== 'ALL') {
      conds.push('w.school_id = ?');
      vals.push(filters.schoolId);
    }
    if (filters?.warehouseId && filters.warehouseId !== 'ALL') {
      conds.push('im.warehouse_id = ?');
      vals.push(filters.warehouseId);
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const page = Math.max(1, filters?.page ?? 1);
    const pageSize = Math.min(100, Math.max(1, filters?.pageSize ?? 15));
    const offset = (page - 1) * pageSize;

    const countRow = db
      .prepare(
        `SELECT COUNT(*) AS total
         FROM inventory_movements im
         JOIN warehouses w ON w.id = im.warehouse_id
         ${whereSql}`,
      )
      .get(...vals) as unknown as { total: number };

    const rows = db
      .prepare(
        `SELECT im.id, im.warehouse_id, w.name AS warehouse_name, im.batch_id, fb.batch_code, fb.food_name,
                im.movement_type, im.quantity, im.unit, im.actor_name, im.notes, im.created_at
         FROM inventory_movements im
         JOIN warehouses w ON w.id = im.warehouse_id
         JOIN food_batches fb ON fb.id = im.batch_id
         ${whereSql}
         ORDER BY im.created_at DESC
         LIMIT ? OFFSET ?`,
      )
      .all(...vals, pageSize, offset) as unknown as Array<{
      id: string;
      warehouse_id: string;
      warehouse_name: string;
      batch_id: string;
      batch_code: string;
      food_name: string;
      movement_type: 'IN' | 'OUT_COOKING' | 'ADJUST';
      quantity: number;
      unit: 'kg' | 'lít' | 'suất' | 'lô';
      actor_name: string;
      notes: string | null;
      created_at: string;
    }>;

    const items = rows.map((r) => ({
      id: r.id,
      warehouseId: r.warehouse_id,
      warehouseName: r.warehouse_name,
      batchId: r.batch_id,
      batchCode: r.batch_code,
      foodName: r.food_name,
      movementType: r.movement_type,
      quantity: r.quantity,
      unit: r.unit,
      actorName: r.actor_name,
      notes: r.notes,
      createdAt: r.created_at,
    }));

    return { items, total: countRow.total, page, pageSize };
  },

  // ---------------- MENUS, NOTIFICATIONS & PARENT PORTAL ----------------
  recomputeMenuAiReview(menuId: string): AiMealReviewDto | null {
    const db = openDatabase();
    const menuRow = db
      .prepare(
        `SELECT id, meal_photo_url, sample_cabinet_temp_c FROM daily_menus WHERE id = ?`,
      )
      .get(menuId) as unknown as
      | {
          id: string;
          meal_photo_url: string | null;
          sample_cabinet_temp_c: number | null;
        }
      | undefined;
    if (!menuRow) return null;

    const dishRows = db
      .prepare(
        `SELECT md.id, md.name, md.meal_period, md.calories, md.protein_g, md.carbs_g, md.fat_g,
                COUNT(di.id) AS total_ing,
                SUM(CASE WHEN fb.status = 'VALID' THEN 1 ELSE 0 END) AS valid_ing
         FROM meal_dishes md
         LEFT JOIN dish_ingredients di ON di.dish_id = md.id
         LEFT JOIN food_batches fb ON fb.id = di.batch_id
         WHERE md.menu_id = ?
         GROUP BY md.id`,
      )
      .all(menuId) as unknown as Array<{
      id: string;
      name: string;
      meal_period: string;
      calories: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
      total_ing: number;
      valid_ing: number | null;
    }>;

    const review = analyzeMealTrayAndMenu({
      hasCustomMealPhoto: Boolean(
        menuRow.meal_photo_url && menuRow.meal_photo_url.startsWith('/uploads/'),
      ),
      sampleCabinetTempC: menuRow.sample_cabinet_temp_c,
      dishes: dishRows.map((d) => ({
        name: d.name,
        mealPeriod: d.meal_period,
        calories: d.calories,
        proteinG: d.protein_g,
        carbsG: d.carbs_g,
        fatG: d.fat_g,
        linkedValidBatchCount: d.valid_ing ?? 0,
        totalIngredientCount: d.total_ing ?? 0,
      })),
    });

    db.prepare(`UPDATE daily_menus SET ai_meal_review_json = ? WHERE id = ?`).run(
      JSON.stringify(review),
      menuId,
    );
    return review;
  },

  upsertDailyMenu(input: {
    schoolId: string;
    menuDate: string;
    gradeGroup: string;
    totalServings: number;
    kitchenSupervisor: string;
    dispatchTime?: string;
    sampleCabinetTempC?: number | null;
    mealPhotoUrl?: string | null;
    status?: 'DRAFT' | 'PUBLISHED';
  }) {
    const db = openDatabase();
    const datePrefix = input.menuDate.slice(0, 10);
    const nowIso = new Date().toISOString();

    const existing = db
      .prepare(
        `SELECT id FROM daily_menus WHERE school_id = ? AND SUBSTR(menu_date, 1, 10) = ? LIMIT 1`,
      )
      .get(input.schoolId, datePrefix) as unknown as { id: string } | undefined;

    let menuId: string;
    if (existing) {
      menuId = existing.id;
      db.prepare(
        `UPDATE daily_menus
         SET grade_group = ?, total_servings = ?, kitchen_supervisor = ?,
             dispatch_time = COALESCE(?, dispatch_time),
             sample_cabinet_temp_c = COALESCE(?, sample_cabinet_temp_c),
             meal_photo_url = COALESCE(?, meal_photo_url),
             status = COALESCE(?, status),
             sample_saved_at = ?
         WHERE id = ?`,
      ).run(
        input.gradeGroup.trim(),
        input.totalServings,
        input.kitchenSupervisor.trim(),
        input.dispatchTime ?? null,
        input.sampleCabinetTempC ?? null,
        input.mealPhotoUrl ?? null,
        input.status ?? null,
        nowIso,
        menuId,
      );
    } else {
      menuId = uid('menu');
      db.prepare(
        `INSERT INTO daily_menus (
          id, menu_date, school_id, grade_group, total_servings, kitchen_supervisor,
          sample_saved_at, dispatch_time, sample_cabinet_temp_c, meal_photo_url, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        menuId,
        `${datePrefix}T11:30:00`,
        input.schoolId,
        input.gradeGroup.trim(),
        input.totalServings,
        input.kitchenSupervisor.trim(),
        nowIso,
        input.dispatchTime ?? '11:15',
        input.sampleCabinetTempC ?? 3.8,
        input.mealPhotoUrl ?? '/images/meal-main.jpg',
        input.status ?? 'DRAFT',
      );
    }

    this.recomputeMenuAiReview(menuId);
    return this.getParentPortalData({
      schoolId: input.schoolId,
      menuDate: datePrefix,
      includeDrafts: true,
    });
  },

  updateMenuStatus(
    menuId: string,
    status: 'DRAFT' | 'PUBLISHED',
  ): { id: string; schoolId: string; status: 'DRAFT' | 'PUBLISHED' } | null {
    const db = openDatabase();
    const row = db
      .prepare(`SELECT id, school_id FROM daily_menus WHERE id = ?`)
      .get(menuId) as unknown as { id: string; school_id: string } | undefined;
    if (!row) return null;
    db.prepare(`UPDATE daily_menus SET status = ? WHERE id = ?`).run(status, menuId);
    this.recomputeMenuAiReview(menuId);
    return { id: menuId, schoolId: row.school_id, status };
  },

  addDishToSchoolMenu(input: {
    schoolId: string;
    menuDate?: string;
    kitchenSupervisor: string;
    name: string;
    mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    description: string;
    imageUrl?: string | null;
    batchId?: string;
    batchIds?: readonly string[];
  }) {
    const db = openDatabase();
    const nowIso = new Date().toISOString();
    const targetDate = input.menuDate ? input.menuDate.slice(0, 10) : null;

    let menuRow = (targetDate
      ? db
          .prepare(
            `SELECT id, menu_date FROM daily_menus WHERE school_id = ? AND SUBSTR(menu_date, 1, 10) = ? LIMIT 1`,
          )
          .get(input.schoolId, targetDate)
      : db
          .prepare(
            `SELECT id, menu_date FROM daily_menus WHERE school_id = ? ORDER BY menu_date DESC LIMIT 1`,
          )
          .get(input.schoolId)) as unknown as
      | { id: string; menu_date: string }
      | undefined;

    if (!menuRow) {
      const newMenuId = uid('menu');
      const mDate = targetDate ? `${targetDate}T11:30:00` : nowIso;
      db.prepare(
        `INSERT INTO daily_menus (
          id, menu_date, school_id, grade_group, total_servings, kitchen_supervisor,
          sample_saved_at, dispatch_time, sample_cabinet_temp_c, status
        ) VALUES (?, ?, ?, 'Khối Bán trú', 1200, ?, ?, '11:15', 3.8, 'DRAFT')`,
      ).run(newMenuId, mDate, input.schoolId, input.kitchenSupervisor, nowIso);
      menuRow = { id: newMenuId, menu_date: mDate };
    }

    const batchIdList = [
      ...new Set(
        [...(input.batchIds ?? []), ...(input.batchId ? [input.batchId] : [])].filter(
          Boolean,
        ),
      ),
    ];

    const dishId = uid('dish');
    const imageUrl =
      input.imageUrl?.trim() ||
      (input.mealPeriod === 'Bữa phụ chiều'
        ? '/images/meal-snack.jpg'
        : '/images/meal-main.jpg');

    db.exec('BEGIN');
    try {
      db.prepare(
        `INSERT INTO meal_dishes (id, menu_id, name, meal_period, calories, protein_g, carbs_g, fat_g, image_url, description)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        dishId,
        menuRow.id,
        input.name.trim(),
        input.mealPeriod,
        input.calories,
        input.proteinG,
        input.carbsG,
        input.fatG,
        imageUrl,
        input.description.trim(),
      );

      for (const bId of batchIdList) {
        const batch = this.getBatchById(bId);
        if (batch) {
          db.prepare(
            `INSERT INTO dish_ingredients (id, dish_id, batch_id, name, origin_farm, batch_code, verified_standard)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          ).run(
            uid('ing'),
            dishId,
            batch.id,
            batch.foodName,
            batch.originLocation,
            batch.batchCode,
            `Chứng từ ${batch.certificateNumber}`,
          );
        }
      }

      db.prepare(`UPDATE daily_menus SET sample_saved_at = ? WHERE id = ?`).run(
        nowIso,
        menuRow.id,
      );

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    this.recomputeMenuAiReview(menuRow.id);
    return this.getParentPortalData({
      schoolId: input.schoolId,
      menuDate: menuRow.menu_date.slice(0, 10),
      includeDrafts: true,
    });
  },

  updateDish(
    dishId: string,
    input: {
      name: string;
      mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
      calories: number;
      proteinG: number;
      carbsG: number;
      fatG: number;
      description: string;
      imageUrl?: string | null;
      batchIds?: readonly string[];
    },
  ): { menuId: string; schoolId: string } | null {
    const db = openDatabase();
    const row = db
      .prepare(
        `SELECT md.id, md.menu_id, md.image_url, dm.school_id
         FROM meal_dishes md
         JOIN daily_menus dm ON dm.id = md.menu_id
         WHERE md.id = ?`,
      )
      .get(dishId) as unknown as
      | { id: string; menu_id: string; image_url: string; school_id: string }
      | undefined;
    if (!row) return null;

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE meal_dishes
         SET name = ?, meal_period = ?, calories = ?, protein_g = ?, carbs_g = ?, fat_g = ?,
             image_url = ?, description = ?
         WHERE id = ?`,
      ).run(
        input.name.trim(),
        input.mealPeriod,
        input.calories,
        input.proteinG,
        input.carbsG,
        input.fatG,
        input.imageUrl?.trim() || row.image_url,
        input.description.trim(),
        dishId,
      );

      if (input.batchIds && input.batchIds.length > 0) {
        db.prepare(`DELETE FROM dish_ingredients WHERE dish_id = ?`).run(dishId);
        for (const bId of [...new Set(input.batchIds)]) {
          const batch = this.getBatchById(bId);
          if (batch) {
            db.prepare(
              `INSERT INTO dish_ingredients (id, dish_id, batch_id, name, origin_farm, batch_code, verified_standard)
               VALUES (?, ?, ?, ?, ?, ?, ?)`,
            ).run(
              uid('ing'),
              dishId,
              batch.id,
              batch.foodName,
              batch.originLocation,
              batch.batchCode,
              `Chứng từ ${batch.certificateNumber}`,
            );
          }
        }
      }
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    this.recomputeMenuAiReview(row.menu_id);
    return { menuId: row.menu_id, schoolId: row.school_id };
  },

  deleteDish(dishId: string): { menuId: string; schoolId: string } | null {
    const db = openDatabase();
    const row = db
      .prepare(
        `SELECT md.menu_id, dm.school_id
         FROM meal_dishes md
         JOIN daily_menus dm ON dm.id = md.menu_id
         WHERE md.id = ?`,
      )
      .get(dishId) as unknown as { menu_id: string; school_id: string } | undefined;
    if (!row) return null;
    db.prepare(`DELETE FROM meal_dishes WHERE id = ?`).run(dishId);
    this.recomputeMenuAiReview(row.menu_id);
    return { menuId: row.menu_id, schoolId: row.school_id };
  },

  createParentNotification(input: {
    schoolId: string;
    title: string;
    message: string;
    severity: 'INFO' | 'GOOD' | 'ALERT';
  }) {
    const db = openDatabase();
    const id = uid('noti');
    const createdAt = new Date().toISOString();
    db.prepare(
      `INSERT INTO parent_notifications (id, school_id, title, message, severity, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
    ).run(id, input.schoolId, input.title.trim(), input.message.trim(), input.severity, createdAt);

    platformExtrasRepository.dispatchChannelNotifications(
      input.schoolId,
      input.title.trim(),
      input.message.trim(),
    );

    return { id, ...input, createdAt };
  },

  markNotificationRead(notificationId: string, userId: string): void {
    const db = openDatabase();
    db.prepare(
      `INSERT OR IGNORE INTO notification_reads (notification_id, user_id, read_at)
       VALUES (?, ?, ?)`,
    ).run(notificationId, userId, new Date().toISOString());
  },

  getParentPortalData(options?: {
    schoolId?: string;
    menuDate?: string;
    userId?: string;
    includeDrafts?: boolean;
  }) {
    const db = openDatabase();
    const schoolId = options?.schoolId;
    const hasSchool = Boolean(schoolId && schoolId !== 'ALL');
    const includeDrafts = Boolean(options?.includeDrafts);
    const statusCond = includeDrafts ? '' : "AND dm.status = 'PUBLISHED'";

    const dateRows = db
      .prepare(
        `SELECT DISTINCT SUBSTR(dm.menu_date, 1, 10) AS menu_day
         FROM daily_menus dm
         WHERE 1=1 ${hasSchool ? 'AND dm.school_id = ?' : ''} ${statusCond}
         ORDER BY menu_day DESC
         LIMIT 30`,
      )
      .all(...(hasSchool ? [schoolId!] : [])) as unknown as Array<{ menu_day: string }>;
    const availableDates = dateRows.map((r) => r.menu_day);

    const targetDate = options?.menuDate?.slice(0, 10);
    const menuConds = ['1=1'];
    const menuVals: string[] = [];
    if (hasSchool) {
      menuConds.push('dm.school_id = ?');
      menuVals.push(schoolId!);
    }
    if (targetDate) {
      menuConds.push('SUBSTR(dm.menu_date, 1, 10) = ?');
      menuVals.push(targetDate);
    }
    if (!includeDrafts) {
      menuConds.push("dm.status = 'PUBLISHED'");
    }

    const menuRow = db
      .prepare(
        `SELECT dm.id, dm.menu_date, dm.school_id, sch.name AS school_name,
                dm.grade_group, dm.total_servings, dm.kitchen_supervisor, dm.sample_saved_at,
                dm.dispatch_time, dm.sample_cabinet_temp_c, dm.meal_photo_url, dm.ai_meal_review_json, dm.status
         FROM daily_menus dm
         JOIN schools sch ON sch.id = dm.school_id
         WHERE ${menuConds.join(' AND ')}
         ORDER BY dm.menu_date DESC LIMIT 1`,
      )
      .get(...menuVals) as unknown as
      | {
          id: string;
          menu_date: string;
          school_id: string;
          school_name: string;
          grade_group: string;
          total_servings: number;
          kitchen_supervisor: string;
          sample_saved_at: string;
          dispatch_time: string | null;
          sample_cabinet_temp_c: number | null;
          meal_photo_url: string | null;
          ai_meal_review_json: string | null;
          status: 'DRAFT' | 'PUBLISHED';
        }
      | undefined;

    if (!menuRow) {
      const children = options?.userId
        ? studentRepository.listStudents({
            parentUserId: options.userId,
            pageSize: 20,
          }).items
        : [];
      return {
        availableDates,
        menu: null,
        notifications: [],
        feedbacks: [],
        children,
        allergyAlerts: [],
      };
    }

    const dishRows = db
      .prepare(
        `SELECT id, name, meal_period, calories, protein_g, carbs_g, fat_g, image_url, description
         FROM meal_dishes
         WHERE menu_id = ?
         ORDER BY id ASC`,
      )
      .all(menuRow.id) as unknown as Array<{
      id: string;
      name: string;
      meal_period: 'Bữa trưa' | 'Bữa phụ chiều';
      calories: number;
      protein_g: number;
      carbs_g: number;
      fat_g: number;
      image_url: string;
      description: string;
    }>;

    const dishIds = dishRows.map((d) => d.id);
    const ingredientMap = new Map<
      string,
      Array<{
        id: string;
        batchId: string | null;
        name: string;
        originFarm: string;
        batchCode: string;
        verifiedStandard: string;
      }>
    >();

    if (dishIds.length > 0) {
      const placeholders = dishIds.map(() => '?').join(', ');
      const ingRows = db
        .prepare(
          `SELECT id, dish_id, batch_id, name, origin_farm, batch_code, verified_standard
           FROM dish_ingredients
           WHERE dish_id IN (${placeholders})`,
        )
        .all(...dishIds) as unknown as Array<{
        id: string;
        dish_id: string;
        batch_id: string | null;
        name: string;
        origin_farm: string;
        batch_code: string;
        verified_standard: string;
      }>;

      for (const ing of ingRows) {
        const list = ingredientMap.get(ing.dish_id) ?? [];
        list.push({
          id: ing.id,
          batchId: ing.batch_id,
          name: ing.name,
          originFarm: ing.origin_farm,
          batchCode: ing.batch_code,
          verifiedStandard: ing.verified_standard,
        });
        ingredientMap.set(ing.dish_id, list);
      }
    }

    const readIds = new Set<string>();
    if (options?.userId) {
      const rRows = db
        .prepare(`SELECT notification_id FROM notification_reads WHERE user_id = ?`)
        .all(options.userId) as unknown as Array<{ notification_id: string }>;
      for (const r of rRows) readIds.add(r.notification_id);
    }

    const notifications = (
      db
        .prepare(
          `SELECT id, school_id, title, message, severity, created_at
           FROM parent_notifications
           WHERE school_id = ?
           ORDER BY created_at DESC`,
        )
        .all(menuRow.school_id) as unknown as Array<{
        id: string;
        school_id: string;
        title: string;
        message: string;
        severity: 'INFO' | 'GOOD' | 'ALERT';
        created_at: string;
      }>
    ).map((n) => ({
      id: n.id,
      schoolId: n.school_id,
      title: n.title,
      message: n.message,
      severity: n.severity,
      createdAt: n.created_at,
      isRead: readIds.has(n.id),
    }));

    const feedbacks: ParentFeedbackDto[] = (
      db
        .prepare(
          `SELECT id, menu_id, parent_user_id, parent_name, rating, comment, reply_text, replied_by, replied_at, created_at
           FROM parent_feedbacks
           WHERE menu_id = ?
           ORDER BY created_at DESC`,
        )
        .all(menuRow.id) as unknown as Array<{
        id: string;
        menu_id: string;
        parent_user_id: string | null;
        parent_name: string;
        rating: number;
        comment: string;
        reply_text: string | null;
        replied_by: string | null;
        replied_at: string | null;
        created_at: string;
      }>
    ).map((f) => ({
      id: f.id,
      menuId: f.menu_id,
      parentUserId: f.parent_user_id,
      parentName: f.parent_name,
      rating: f.rating,
      comment: f.comment,
      replyText: f.reply_text,
      repliedBy: f.replied_by,
      repliedAt: f.replied_at,
      createdAt: f.created_at,
    }));

    let aiMealReview: AiMealReviewDto | null = null;
    if (menuRow.ai_meal_review_json) {
      try {
        aiMealReview = JSON.parse(menuRow.ai_meal_review_json) as AiMealReviewDto;
      } catch {
        aiMealReview = null;
      }
    }
    if (!aiMealReview) {
      aiMealReview = this.recomputeMenuAiReview(menuRow.id);
    }

    const children = options?.userId
      ? studentRepository.listStudents({
          parentUserId: options.userId,
          pageSize: 20,
        }).items
      : [];
    const allergyAlerts = studentRepository.evaluateMenuAllergyAlerts(menuRow.id, {
      schoolId: menuRow.school_id,
      parentUserId: children.length > 0 ? options?.userId : undefined,
    });

    return {
      availableDates,
      menu: {
        id: menuRow.id,
        date: menuRow.menu_date,
        schoolId: menuRow.school_id,
        schoolName: menuRow.school_name,
        gradeGroup: menuRow.grade_group,
        totalServings: menuRow.total_servings,
        kitchenSupervisor: menuRow.kitchen_supervisor,
        sampleSavedAt: menuRow.sample_saved_at,
        dispatchTime: menuRow.dispatch_time ?? '11:15',
        sampleCabinetTempC: menuRow.sample_cabinet_temp_c ?? 3.8,
        mealPhotoUrl: menuRow.meal_photo_url ?? '/images/meal-main.jpg',
        aiMealReview,
        status: menuRow.status,
        dishes: dishRows.map((d) => ({
          id: d.id,
          name: d.name,
          mealPeriod: d.meal_period,
          calories: d.calories,
          imageUrl: d.image_url,
          nutrition: {
            proteinG: d.protein_g,
            carbsG: d.carbs_g,
            fatG: d.fat_g,
          },
          description: d.description,
          ingredients: ingredientMap.get(d.id) ?? [],
        })),
      },
      notifications,
      feedbacks,
      children,
      allergyAlerts,
    };
  },

  getMenuSchoolId(menuId: string): string | null {
    const db = openDatabase();
    const row = db
      .prepare(`SELECT school_id FROM daily_menus WHERE id = ?`)
      .get(menuId) as unknown as { school_id: string } | undefined;
    return row?.school_id ?? null;
  },

  getDishSchoolId(dishId: string): string | null {
    const db = openDatabase();
    const row = db
      .prepare(
        `SELECT dm.school_id
         FROM meal_dishes md
         JOIN daily_menus dm ON dm.id = md.menu_id
         WHERE md.id = ?`,
      )
      .get(dishId) as unknown as { school_id: string } | undefined;
    return row?.school_id ?? null;
  },

  getFeedbackSchoolId(feedbackId: string): string | null {
    const db = openDatabase();
    const row = db
      .prepare(
        `SELECT dm.school_id
         FROM parent_feedbacks pf
         JOIN daily_menus dm ON dm.id = pf.menu_id
         WHERE pf.id = ?`,
      )
      .get(feedbackId) as unknown as { school_id: string } | undefined;
    return row?.school_id ?? null;
  },

  createParentFeedback(input: {
    menuId: string;
    parentUserId: string;
    parentName: string;
    rating: number;
    comment: string;
  }): ParentFeedbackDto {
    const db = openDatabase();
    const id = uid('fb');
    const createdAt = new Date().toISOString();
    db.prepare(
      `INSERT INTO parent_feedbacks (id, menu_id, parent_user_id, parent_name, rating, comment, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, input.menuId, input.parentUserId, input.parentName, input.rating, input.comment, createdAt);

    return {
      id,
      menuId: input.menuId,
      parentUserId: input.parentUserId,
      parentName: input.parentName,
      rating: input.rating,
      comment: input.comment,
      replyText: null,
      repliedBy: null,
      repliedAt: null,
      createdAt,
    };
  },

  replyToParentFeedback(
    feedbackId: string,
    replyText: string,
    repliedBy: string,
  ): { feedback: ParentFeedbackDto; schoolId: string } | null {
    const db = openDatabase();
    const row = db
      .prepare(
        `SELECT pf.id, pf.menu_id, pf.parent_user_id, pf.parent_name, pf.rating, pf.comment, pf.created_at, dm.school_id
         FROM parent_feedbacks pf
         JOIN daily_menus dm ON dm.id = pf.menu_id
         WHERE pf.id = ?`,
      )
      .get(feedbackId) as unknown as
      | {
          id: string;
          menu_id: string;
          parent_user_id: string | null;
          parent_name: string;
          rating: number;
          comment: string;
          created_at: string;
          school_id: string;
        }
      | undefined;
    if (!row) return null;

    const repliedAt = new Date().toISOString();
    db.prepare(
      `UPDATE parent_feedbacks SET reply_text = ?, replied_by = ?, replied_at = ? WHERE id = ?`,
    ).run(replyText.trim(), repliedBy, repliedAt, feedbackId);

    return {
      schoolId: row.school_id,
      feedback: {
        id: row.id,
        menuId: row.menu_id,
        parentUserId: row.parent_user_id,
        parentName: row.parent_name,
        rating: row.rating,
        comment: row.comment,
        replyText: replyText.trim(),
        repliedBy,
        repliedAt,
        createdAt: row.created_at,
      },
    };
  },
};
