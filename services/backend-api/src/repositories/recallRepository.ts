import crypto from 'node:crypto';
import { openDatabase } from '../db/connection.js';
import { ledgerCryptoService } from '../services/ledgerCryptoService.js';
import { publishRealtimeEvent } from '../services/realtimeEventBus.js';
import { platformExtrasRepository } from './platformExtrasRepository.js';

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

function nextRecallSequence(): number {
  const db = openDatabase();
  db.prepare(
    `INSERT INTO sequence_counters (counter_key, current_value)
     VALUES ('recall_code', 1)
     ON CONFLICT(counter_key) DO UPDATE SET current_value = current_value + 1`,
  ).run();
  const row = db
    .prepare(`SELECT current_value FROM sequence_counters WHERE counter_key = 'recall_code'`)
    .get() as unknown as { current_value: number };
  return row.current_value;
}

export interface AffectedMenuImpactDto {
  menuId: string;
  menuDate: string;
  schoolId: string;
  schoolName: string;
  gradeGroup: string;
  totalServings: number;
  dishNames: string[];
}

export interface BatchImpactReportDto {
  batchId: string;
  batchCode: string;
  foodName: string;
  supplierName: string;
  schoolId: string;
  schoolName: string;
  warehouseId: string | null;
  warehouseName: string | null;
  status: string;
  isRecalled: boolean;
  recallReason: string | null;
  remainingQuantity: number;
  unit: string;
  affectedSchools: Array<{ schoolId: string; schoolName: string }>;
  affectedMenus: AffectedMenuImpactDto[];
  affectedClasses: string[];
  estimatedAffectedServings: number;
}

export interface BatchRecallRecordDto {
  id: string;
  recallCode: string;
  batchId: string;
  batchCode: string;
  foodName: string;
  supplierName: string;
  schoolId: string;
  schoolName: string;
  severity: 'HIGH' | 'CRITICAL';
  reason: string;
  affectedSchools: Array<{ schoolId: string; schoolName: string }>;
  affectedMenus: AffectedMenuImpactDto[];
  affectedClasses: string[];
  lockedQuantity: number;
  unit: string;
  status: 'ACTIVE' | 'RESOLVED';
  initiatedByName: string;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

function safeParseJson<T>(raw: string, fallback: T): T {
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export const recallRepository = {
  getBatchImpactByCodeOrId(codeOrId: string): BatchImpactReportDto | null {
    const db = openDatabase();
    const batch = db
      .prepare(
        `SELECT fb.id, fb.batch_code, fb.food_name, fb.school_id, sch.name AS school_name,
                sup.name AS supplier_name, fb.warehouse_id, w.name AS warehouse_name,
                fb.status, fb.is_recalled, fb.recall_reason, fb.remaining_quantity, fb.unit
         FROM food_batches fb
         JOIN schools sch ON sch.id = fb.school_id
         JOIN suppliers sup ON sup.id = fb.supplier_id
         LEFT JOIN warehouses w ON w.id = fb.warehouse_id
         WHERE fb.id = ? OR UPPER(fb.batch_code) = UPPER(?)
         LIMIT 1`,
      )
      .get(codeOrId.trim(), codeOrId.trim()) as unknown as
      | {
          id: string;
          batch_code: string;
          food_name: string;
          school_id: string;
          school_name: string;
          supplier_name: string;
          warehouse_id: string | null;
          warehouse_name: string | null;
          status: string;
          is_recalled: number;
          recall_reason: string | null;
          remaining_quantity: number;
          unit: string;
        }
      | undefined;

    if (!batch) return null;

    // Trace forward: dish_ingredients -> meal_dishes -> daily_menus -> schools
    const menuRows = db
      .prepare(
        `SELECT DISTINCT dm.id AS menu_id, dm.menu_date, dm.school_id, sch.name AS school_name,
                dm.grade_group, dm.total_servings, md.name AS dish_name
         FROM dish_ingredients di
         JOIN meal_dishes md ON md.id = di.dish_id
         JOIN daily_menus dm ON dm.id = md.menu_id
         JOIN schools sch ON sch.id = dm.school_id
         WHERE di.batch_id = ? OR UPPER(di.batch_code) = UPPER(?)
         ORDER BY dm.menu_date DESC`,
      )
      .all(batch.id, batch.batch_code) as unknown as Array<{
      menu_id: string;
      menu_date: string;
      school_id: string;
      school_name: string;
      grade_group: string;
      total_servings: number;
      dish_name: string;
    }>;

    const menuMap = new Map<string, AffectedMenuImpactDto>();
    const schoolMap = new Map<string, string>();
    schoolMap.set(batch.school_id, batch.school_name);

    for (const r of menuRows) {
      schoolMap.set(r.school_id, r.school_name);
      const existing = menuMap.get(r.menu_id);
      if (existing) {
        if (!existing.dishNames.includes(r.dish_name)) {
          existing.dishNames.push(r.dish_name);
        }
      } else {
        menuMap.set(r.menu_id, {
          menuId: r.menu_id,
          menuDate: r.menu_date,
          schoolId: r.school_id,
          schoolName: r.school_name,
          gradeGroup: r.grade_group,
          totalServings: r.total_servings,
          dishNames: [r.dish_name],
        });
      }
    }

    const affectedSchools = [...schoolMap.entries()].map(([schoolId, schoolName]) => ({
      schoolId,
      schoolName,
    }));
    const affectedMenus = [...menuMap.values()];

    // Trace affected classes from students table in affected schools
    const schoolIds = affectedSchools.map((s) => s.schoolId);
    const placeholders = schoolIds.map(() => '?').join(', ');
    const classRows = db
      .prepare(
        `SELECT DISTINCT class_name FROM students
         WHERE school_id IN (${placeholders}) AND status = 'ACTIVE'
         ORDER BY class_name ASC`,
      )
      .all(...schoolIds) as unknown as Array<{ class_name: string }>;

    const affectedClasses = classRows.map((c) => c.class_name);
    const estimatedAffectedServings = affectedMenus.reduce(
      (sum, m) => sum + m.totalServings,
      0,
    );

    return {
      batchId: batch.id,
      batchCode: batch.batch_code,
      foodName: batch.food_name,
      supplierName: batch.supplier_name,
      schoolId: batch.school_id,
      schoolName: batch.school_name,
      warehouseId: batch.warehouse_id,
      warehouseName: batch.warehouse_name,
      status: batch.status,
      isRecalled: Boolean(batch.is_recalled),
      recallReason: batch.recall_reason,
      remainingQuantity: batch.remaining_quantity,
      unit: batch.unit,
      affectedSchools,
      affectedMenus,
      affectedClasses,
      estimatedAffectedServings,
    };
  },

  initiateRecall(input: {
    batchIdOrCode: string;
    severity: 'HIGH' | 'CRITICAL';
    reason: string;
    notifyParents: boolean;
    actorUserId: string;
    actorName: string;
    actorRole: string;
  }): BatchRecallRecordDto {
    const db = openDatabase();
    const impact = this.getBatchImpactByCodeOrId(input.batchIdOrCode);
    if (!impact) {
      throw new Error('Không tìm thấy lô hàng cần thu hồi.');
    }

    const nowIso = new Date().toISOString();
    const year = new Date().getFullYear();
    const recallCode = `TH-${year}-${String(nextRecallSequence()).padStart(4, '0')}`;
    const recallId = uid('rcl');
    const lockedQty = impact.remainingQuantity;

    const stepOrderRow = db
      .prepare(
        `SELECT COALESCE(MAX(step_order), 0) AS max_order FROM traceability_steps WHERE batch_id = ?`,
      )
      .get(impact.batchId) as unknown as { max_order: number };

    db.exec('BEGIN');
    try {
      // 1. Lock batch & zero out available FEFO stock
      db.prepare(
        `UPDATE food_batches
         SET status = 'ANOMALY', is_recalled = 1, recall_reason = ?, remaining_quantity = 0
         WHERE id = ?`,
      ).run(input.reason, impact.batchId);

      // 2. Update AI verification status to REJECTED
      db.prepare(
        `UPDATE ai_verifications
         SET ai_status = 'REJECTED',
             summary = ?,
             inspector_note = ?,
             updated_at = ?
         WHERE batch_id = ?`,
      ).run(
        `LỆNH THU HỒI KHẨN CẤP (${recallCode}): ${input.reason}`,
        input.reason,
        nowIso,
        impact.batchId,
      );

      // 3. Log inventory lock adjustment if stock remained in warehouse
      if (lockedQty > 0 && impact.warehouseId) {
        db.prepare(
          `INSERT INTO inventory_movements (
            id, warehouse_id, batch_id, movement_type, quantity, unit, actor_name, notes, created_at
          ) VALUES (?, ?, ?, 'ADJUST', ?, ?, ?, ?, ?)`,
        ).run(
          uid('inv'),
          impact.warehouseId,
          impact.batchId,
          lockedQty,
          impact.unit,
          input.actorName,
          `Khóa tồn kho do lệnh thu hồi khẩn cấp ${recallCode}: ${input.reason}`,
          nowIso,
        );
      }

      // 4. Add ALERT traceability step
      db.prepare(
        `INSERT INTO traceability_steps (
          id, batch_id, step_order, stage_name, actor_name, actor_role,
          event_time, location, notes, document_code, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ALERT')`,
      ).run(
        uid('step'),
        impact.batchId,
        stepOrderRow.max_order + 1,
        `Kích hoạt lệnh thu hồi khẩn cấp (${recallCode})`,
        input.actorName,
        input.actorRole,
        nowIso,
        impact.schoolName,
        `Lý do: ${input.reason}. Đã khóa ${lockedQty} ${impact.unit} tồn kho và đình chỉ chế biến.`,
        recallCode,
      );

      // 5. Save batch_recalls record
      db.prepare(
        `INSERT INTO batch_recalls (
          id, recall_code, batch_id, batch_code, severity, reason,
          affected_schools_json, affected_menus_json, affected_classes_json,
          locked_quantity, status, initiated_by_user_id, initiated_by_name, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)`,
      ).run(
        recallId,
        recallCode,
        impact.batchId,
        impact.batchCode,
        input.severity,
        input.reason,
        JSON.stringify(impact.affectedSchools),
        JSON.stringify(impact.affectedMenus),
        JSON.stringify(impact.affectedClasses),
        lockedQty,
        input.actorUserId,
        input.actorName,
        nowIso,
      );

      // 6. Auto-dispatch ALERT notification to all affected schools
      if (input.notifyParents) {
        for (const sch of impact.affectedSchools) {
          db.prepare(
            `INSERT INTO parent_notifications (id, school_id, title, message, severity, created_at)
             VALUES (?, ?, ?, ?, 'ALERT', ?)`,
          ).run(
            uid('noti'),
            sch.schoolId,
            `Cảnh báo thu hồi lô thực phẩm ${impact.batchCode}`,
            `Nhà trường và cơ quan chức năng đã kích hoạt lệnh thu hồi ${recallCode} đối với lô "${impact.foodName}" (${impact.batchCode}). Lý do: ${input.reason}. Toàn bộ nguyên liệu còn tồn đã được niêm phong và ngưng sử dụng.`,
            nowIso,
          );
        }
      }

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    if (input.notifyParents) {
      for (const sch of impact.affectedSchools) {
        platformExtrasRepository.dispatchChannelNotifications(
          sch.schoolId,
          `Cảnh báo thu hồi lô thực phẩm ${impact.batchCode}`,
          `Lệnh thu hồi ${recallCode}: ${input.reason}`,
        );
      }
    }

    const created = this.listRecalls().find((r) => r.id === recallId);
    if (!created) throw new Error('Không thể đọc lệnh thu hồi vừa tạo.');

    ledgerCryptoService.safeSealRecord({
      recordType: 'BATCH_RECALL',
      recordId: created.id,
      schoolId: created.schoolId,
      batchId: created.batchId,
      batchCode: created.batchCode,
      actorName: input.actorName,
      createdAt: nowIso,
    });
    publishRealtimeEvent({
      type: 'RECALL_ALERT',
      severity: 'CRITICAL',
      title: `Thu hồi khẩn cấp ${created.recallCode} (${created.batchCode})`,
      message: `${created.foodName} — Lý do: ${created.reason}. Đã khóa ${lockedQty} ${created.unit}.`,
      schoolId: created.schoolId,
      batchId: created.batchId,
      batchCode: created.batchCode,
    });

    return created;
  },

  listRecalls(filters?: { schoolId?: string; status?: 'ACTIVE' | 'RESOLVED' }): BatchRecallRecordDto[] {
    const db = openDatabase();
    const conds: string[] = [];
    const vals: string[] = [];
    if (filters?.schoolId && filters.schoolId !== 'ALL') {
      conds.push('fb.school_id = ?');
      vals.push(filters.schoolId);
    }
    if (filters?.status) {
      conds.push('br.status = ?');
      vals.push(filters.status);
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';

    const rows = db
      .prepare(
        `SELECT br.id, br.recall_code, br.batch_id, br.batch_code, fb.food_name,
                sup.name AS supplier_name, fb.school_id, sch.name AS school_name,
                br.severity, br.reason, br.affected_schools_json, br.affected_menus_json,
                br.affected_classes_json, br.locked_quantity, fb.unit, br.status,
                br.initiated_by_name, br.resolution_note, br.resolved_at, br.created_at
         FROM batch_recalls br
         JOIN food_batches fb ON fb.id = br.batch_id
         JOIN suppliers sup ON sup.id = fb.supplier_id
         JOIN schools sch ON sch.id = fb.school_id
         ${whereSql}
         ORDER BY br.created_at DESC`,
      )
      .all(...vals) as unknown as Array<{
      id: string;
      recall_code: string;
      batch_id: string;
      batch_code: string;
      food_name: string;
      supplier_name: string;
      school_id: string;
      school_name: string;
      severity: 'HIGH' | 'CRITICAL';
      reason: string;
      affected_schools_json: string;
      affected_menus_json: string;
      affected_classes_json: string;
      locked_quantity: number;
      unit: string;
      status: 'ACTIVE' | 'RESOLVED';
      initiated_by_name: string;
      resolution_note: string | null;
      resolved_at: string | null;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      recallCode: r.recall_code,
      batchId: r.batch_id,
      batchCode: r.batch_code,
      foodName: r.food_name,
      supplierName: r.supplier_name,
      schoolId: r.school_id,
      schoolName: r.school_name,
      severity: r.severity,
      reason: r.reason,
      affectedSchools: safeParseJson(r.affected_schools_json, []),
      affectedMenus: safeParseJson(r.affected_menus_json, []),
      affectedClasses: safeParseJson(r.affected_classes_json, []),
      lockedQuantity: r.locked_quantity,
      unit: r.unit,
      status: r.status,
      initiatedByName: r.initiated_by_name,
      resolutionNote: r.resolution_note,
      resolvedAt: r.resolved_at,
      createdAt: r.created_at,
    }));
  },

  resolveRecall(id: string, resolutionNote: string): BatchRecallRecordDto | null {
    const db = openDatabase();
    const nowIso = new Date().toISOString();
    const res = db
      .prepare(
        `UPDATE batch_recalls
         SET status = 'RESOLVED', resolution_note = ?, resolved_at = ?
         WHERE id = ?`,
      )
      .run(resolutionNote, nowIso, id);
    if (Number(res.changes) === 0) return null;
    return this.listRecalls().find((r) => r.id === id) ?? null;
  },
};
