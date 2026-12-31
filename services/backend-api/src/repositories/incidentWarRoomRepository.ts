import crypto from 'node:crypto';
import { openDatabase } from '../db/connection.js';
import { ledgerCryptoService } from '../services/ledgerCryptoService.js';
import { publishRealtimeEvent } from '../services/realtimeEventBus.js';
import { platformExtrasRepository } from './platformExtrasRepository.js';

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

function safeParseJson<T>(raw: string | null | undefined, fallback: T): T {
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function nextIncidentSequence(): number {
  const db = openDatabase();
  db.prepare(
    `INSERT INTO sequence_counters (counter_key, current_value)
     VALUES ('incident_code', 1)
     ON CONFLICT(counter_key) DO UPDATE SET current_value = current_value + 1`,
  ).run();
  const row = db
    .prepare(`SELECT current_value FROM sequence_counters WHERE counter_key = 'incident_code'`)
    .get() as unknown as { current_value: number };
  return row.current_value;
}

export interface IncidentLockdownSummary {
  lockedBatchIds: string[];
  lockedBatchCodes: string[];
  lockedSchools: string[];
  heldSampleIds: string[];
  heldSampleCodes: string[];
  totalLockedQuantity: number;
  executedAt: string;
  executedBy: string;
}

export interface FoodIncidentDto {
  id: string;
  incidentCode: string;
  schoolId: string;
  schoolName: string;
  mealDate: string;
  affectedClasses: string[];
  affectedCount: number;
  symptoms: string;
  severity: 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'INVESTIGATING' | 'CONTAINED' | 'RESOLVED';
  suspectedBatchIds: string[];
  lockdownApplied: boolean;
  lockdownSummary: IncidentLockdownSummary | null;
  reportedByName: string;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export type TraceGraphNodeType =
  | 'INCIDENT'
  | 'DISH'
  | 'BATCH'
  | 'SUPPLIER'
  | 'SIBLING_SCHOOL'
  | 'SIBLING_BATCH';

export interface TraceGraphNode {
  id: string;
  type: TraceGraphNodeType;
  layer: 0 | 1 | 2 | 3 | 4;
  label: string;
  sublabel: string;
  status: 'NORMAL' | 'WARNING' | 'CRITICAL' | 'LOCKED';
  meta: Record<string, string | number | boolean | null>;
}

export interface TraceGraphEdge {
  from: string;
  to: string;
  label: string;
  critical: boolean;
}

export interface IncidentTraceGraphDto {
  incident: FoodIncidentDto;
  nodes: TraceGraphNode[];
  edges: TraceGraphEdge[];
  impactSummary: {
    dishCount: number;
    batchCount: number;
    supplierCount: number;
    siblingSchoolCount: number;
    siblingBatchCount: number;
    totalAffectedServingsEstimate: number;
    heldSampleCount: number;
  };
  candidateLockdownBatchIds: string[];
  candidateSampleIds: string[];
}

interface RawIncidentRow {
  id: string;
  incident_code: string;
  school_id: string;
  school_name: string;
  meal_date: string;
  affected_classes_json: string;
  affected_count: number;
  symptoms: string;
  severity: 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'INVESTIGATING' | 'CONTAINED' | 'RESOLVED';
  suspected_batch_ids_json: string;
  lockdown_applied: number;
  lockdown_summary_json: string | null;
  reported_by_name: string;
  resolution_note: string | null;
  resolved_at: string | null;
  created_at: string;
}

function mapIncident(r: RawIncidentRow): FoodIncidentDto {
  return {
    id: r.id,
    incidentCode: r.incident_code,
    schoolId: r.school_id,
    schoolName: r.school_name,
    mealDate: r.meal_date,
    affectedClasses: safeParseJson<string[]>(r.affected_classes_json, []),
    affectedCount: r.affected_count,
    symptoms: r.symptoms,
    severity: r.severity,
    status: r.status,
    suspectedBatchIds: safeParseJson<string[]>(r.suspected_batch_ids_json, []),
    lockdownApplied: Boolean(r.lockdown_applied),
    lockdownSummary: safeParseJson<IncidentLockdownSummary | null>(
      r.lockdown_summary_json,
      null,
    ),
    reportedByName: r.reported_by_name,
    resolutionNote: r.resolution_note,
    resolvedAt: r.resolved_at,
    createdAt: r.created_at,
  };
}

export const incidentWarRoomRepository = {
  listIncidents(filters?: {
    schoolId?: string;
    status?: string;
  }): FoodIncidentDto[] {
    const db = openDatabase();
    const conds: string[] = [];
    const vals: string[] = [];
    if (filters?.schoolId && filters.schoolId !== 'ALL') {
      conds.push('fi.school_id = ?');
      vals.push(filters.schoolId);
    }
    if (filters?.status && filters.status !== 'ALL') {
      conds.push('fi.status = ?');
      vals.push(filters.status);
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT fi.id, fi.incident_code, fi.school_id, sch.name AS school_name,
                fi.meal_date, fi.affected_classes_json, fi.affected_count, fi.symptoms,
                fi.severity, fi.status, fi.suspected_batch_ids_json, fi.lockdown_applied,
                fi.lockdown_summary_json, fi.reported_by_name, fi.resolution_note,
                fi.resolved_at, fi.created_at
         FROM food_incidents fi
         JOIN schools sch ON sch.id = fi.school_id
         ${whereSql}
         ORDER BY fi.created_at DESC`,
      )
      .all(...vals) as unknown as RawIncidentRow[];

    return rows.map(mapIncident);
  },

  getIncidentById(id: string): FoodIncidentDto | null {
    const db = openDatabase();
    const row = db
      .prepare(
        `SELECT fi.id, fi.incident_code, fi.school_id, sch.name AS school_name,
                fi.meal_date, fi.affected_classes_json, fi.affected_count, fi.symptoms,
                fi.severity, fi.status, fi.suspected_batch_ids_json, fi.lockdown_applied,
                fi.lockdown_summary_json, fi.reported_by_name, fi.resolution_note,
                fi.resolved_at, fi.created_at
         FROM food_incidents fi
         JOIN schools sch ON sch.id = fi.school_id
         WHERE fi.id = ? OR UPPER(fi.incident_code) = UPPER(?)
         LIMIT 1`,
      )
      .get(id, id) as unknown as RawIncidentRow | undefined;
    return row ? mapIncident(row) : null;
  },

  createIncident(input: {
    schoolId: string;
    mealDate: string;
    affectedClasses: string[];
    affectedCount: number;
    symptoms: string;
    severity: 'MEDIUM' | 'HIGH' | 'CRITICAL';
    suspectedBatchIds: string[];
    reportedByUserId: string;
    reportedByName: string;
  }): FoodIncidentDto {
    const db = openDatabase();
    const id = uid('inc');
    const year = new Date().getFullYear();
    const code = `SC-${year}-${String(nextIncidentSequence()).padStart(4, '0')}`;
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO food_incidents (
        id, incident_code, school_id, meal_date, affected_classes_json, affected_count,
        symptoms, severity, status, suspected_batch_ids_json, lockdown_applied,
        reported_by_user_id, reported_by_name, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'INVESTIGATING', ?, 0, ?, ?, ?)`,
    ).run(
      id,
      code,
      input.schoolId,
      input.mealDate.slice(0, 10),
      JSON.stringify(input.affectedClasses),
      Math.max(0, Math.round(input.affectedCount)),
      input.symptoms.trim(),
      input.severity,
      JSON.stringify(input.suspectedBatchIds),
      input.reportedByUserId,
      input.reportedByName,
      nowIso,
    );

    const created = this.getIncidentById(id);
    if (!created) throw new Error('Không thể đọc sự cố vừa ghi nhận.');

    publishRealtimeEvent({
      type: 'INCIDENT_LOCKDOWN',
      severity: input.severity === 'CRITICAL' ? 'CRITICAL' : 'WARNING',
      title: `Báo cáo sự cố ${code}`,
      message: `${created.schoolName}: ${input.affectedCount} học sinh có dấu hiệu nghi ngờ (${input.symptoms.slice(0, 90)}).`,
      schoolId: input.schoolId,
    });

    return created;
  },

  buildIncidentTraceGraph(incidentId: string): IncidentTraceGraphDto | null {
    const db = openDatabase();
    const incident = this.getIncidentById(incidentId);
    if (!incident) return null;

    const nodes: TraceGraphNode[] = [];
    const edges: TraceGraphEdge[] = [];
    const seenNodes = new Set<string>();
    const addNode = (n: TraceGraphNode) => {
      if (seenNodes.has(n.id)) return;
      seenNodes.add(n.id);
      nodes.push(n);
    };

    const incNodeId = `inc:${incident.id}`;
    addNode({
      id: incNodeId,
      type: 'INCIDENT',
      layer: 0,
      label: incident.incidentCode,
      sublabel: `${incident.affectedCount} ca • Lớp ${incident.affectedClasses.join(', ') || 'Đang xác minh'}`,
      status: incident.lockdownApplied ? 'LOCKED' : 'CRITICAL',
      meta: {
        schoolName: incident.schoolName,
        mealDate: incident.mealDate,
        severity: incident.severity,
        symptoms: incident.symptoms,
      },
    });

    // Layer 1: Dishes from meal_date (or fallback latest menu of that school)
    let menuRow = db
      .prepare(
        `SELECT id, menu_date, total_servings FROM daily_menus
         WHERE school_id = ? AND SUBSTR(menu_date, 1, 10) = ?
         ORDER BY menu_date DESC LIMIT 1`,
      )
      .get(incident.schoolId, incident.mealDate.slice(0, 10)) as unknown as
      | { id: string; menu_date: string; total_servings: number }
      | undefined;
    if (!menuRow) {
      menuRow = db
        .prepare(
          `SELECT id, menu_date, total_servings FROM daily_menus
           WHERE school_id = ? ORDER BY menu_date DESC LIMIT 1`,
        )
        .get(incident.schoolId) as unknown as
        | { id: string; menu_date: string; total_servings: number }
        | undefined;
    }

    const primaryBatchIds = new Set<string>(incident.suspectedBatchIds);
    let dishCount = 0;
    let totalServingsEstimate = menuRow?.total_servings ?? 0;

    if (menuRow) {
      const dishes = db
        .prepare(
          `SELECT id, name, meal_period, calories FROM meal_dishes WHERE menu_id = ?`,
        )
        .all(menuRow.id) as unknown as Array<{
        id: string;
        name: string;
        meal_period: string;
        calories: number;
      }>;

      for (const d of dishes) {
        const dNodeId = `dish:${d.id}`;
        dishCount += 1;
        addNode({
          id: dNodeId,
          type: 'DISH',
          layer: 1,
          label: d.name,
          sublabel: `${d.meal_period} • ${d.calories} kcal`,
          status: 'WARNING',
          meta: { mealPeriod: d.meal_period, menuDate: menuRow.menu_date.slice(0, 10) },
        });
        edges.push({ from: incNodeId, to: dNodeId, label: 'Bữa ăn nghi ngờ', critical: false });

        const ings = db
          .prepare(
            `SELECT batch_id, batch_code, name FROM dish_ingredients WHERE dish_id = ? AND batch_id IS NOT NULL`,
          )
          .all(d.id) as unknown as Array<{ batch_id: string; batch_code: string; name: string }>;
        for (const ing of ings) {
          primaryBatchIds.add(ing.batch_id);
          edges.push({
            from: dNodeId,
            to: `batch:${ing.batch_id}`,
            label: ing.name,
            critical: incident.suspectedBatchIds.includes(ing.batch_id),
          });
        }
      }
    }

    // Fallback: link incident directly to suspected batches if no dish edge existed
    for (const sbid of incident.suspectedBatchIds) {
      if (!edges.some((e) => e.to === `batch:${sbid}`)) {
        edges.push({
          from: incNodeId,
          to: `batch:${sbid}`,
          label: 'Lô nghi vấn trực tiếp',
          critical: true,
        });
      }
    }

    // Layer 2 & 3: Batches + Suppliers
    const mealMs = Date.parse(`${incident.mealDate.slice(0, 10)}T00:00:00Z`);
    const safeMealMs = Number.isFinite(mealMs) ? mealMs : Date.now();
    const minWindowIso = new Date(safeMealMs - 72 * 3600 * 1000).toISOString().slice(0, 10);
    const maxWindowIso = new Date(safeMealMs + 72 * 3600 * 1000).toISOString().slice(0, 10);

    const supplierIds = new Set<string>();
    const categoryIds = new Set<string>();
    const candidateBatchIds = new Set<string>();

    const primaryIdsArr = [...primaryBatchIds];
    if (primaryIdsArr.length > 0) {
      const ph = primaryIdsArr.map(() => '?').join(', ');
      const batches = db
        .prepare(
          `SELECT fb.id, fb.batch_code, fb.food_name, fb.supplier_id, sup.name AS supplier_name,
                  fb.school_id, fb.category_id, fb.remaining_quantity, fb.unit,
                  fb.status, fb.is_recalled, fb.temperature_c, fb.received_date
           FROM food_batches fb
           JOIN suppliers sup ON sup.id = fb.supplier_id
           WHERE fb.id IN (${ph})`,
        )
        .all(...primaryIdsArr) as unknown as Array<{
        id: string;
        batch_code: string;
        food_name: string;
        supplier_id: string;
        supplier_name: string;
        school_id: string;
        category_id: string;
        remaining_quantity: number;
        unit: string;
        status: string;
        is_recalled: number;
        temperature_c: number | null;
        received_date: string;
      }>;

      for (const b of batches) {
        candidateBatchIds.add(b.id);
        supplierIds.add(b.supplier_id);
        categoryIds.add(b.category_id);

        const isSuspected = incident.suspectedBatchIds.includes(b.id);
        addNode({
          id: `batch:${b.id}`,
          type: 'BATCH',
          layer: 2,
          label: b.batch_code,
          sublabel: `${b.food_name} (Tồn: ${b.remaining_quantity} ${b.unit})`,
          status: b.is_recalled
            ? 'LOCKED'
            : isSuspected || b.status === 'ANOMALY'
              ? 'CRITICAL'
              : 'WARNING',
          meta: {
            batchId: b.id,
            batchCode: b.batch_code,
            remainingQuantity: b.remaining_quantity,
            unit: b.unit,
            temperatureC: b.temperature_c,
            isRecalled: Boolean(b.is_recalled),
            schoolId: b.school_id,
          },
        });

        addNode({
          id: `sup:${b.supplier_id}`,
          type: 'SUPPLIER',
          layer: 3,
          label: b.supplier_name,
          sublabel: 'Nhà cung cấp đầu mối',
          status: isSuspected ? 'CRITICAL' : 'WARNING',
          meta: { supplierId: b.supplier_id },
        });
        edges.push({
          from: `batch:${b.id}`,
          to: `sup:${b.supplier_id}`,
          label: 'Nguồn cung ứng',
          critical: isSuspected,
        });
      }
    }

    // Layer 4: Sibling schools & batches from same supplier within +-72h
    let siblingSchoolCount = 0;
    let siblingBatchCount = 0;
    const siblingSchoolsSeen = new Set<string>();

    if (supplierIds.size > 0) {
      const supArr = [...supplierIds];
      const supPh = supArr.map(() => '?').join(', ');
      const siblingBatches = db
        .prepare(
          `SELECT fb.id, fb.batch_code, fb.food_name, fb.supplier_id, fb.school_id,
                  sch.name AS school_name, sch.student_count, fb.remaining_quantity,
                  fb.unit, fb.status, fb.is_recalled, fb.received_date
           FROM food_batches fb
           JOIN schools sch ON sch.id = fb.school_id
           WHERE fb.supplier_id IN (${supPh})
             AND fb.school_id != ?
             AND SUBSTR(fb.received_date, 1, 10) BETWEEN ? AND ?`,
        )
        .all(...supArr, incident.schoolId, minWindowIso, maxWindowIso) as unknown as Array<{
        id: string;
        batch_code: string;
        food_name: string;
        supplier_id: string;
        school_id: string;
        school_name: string;
        student_count: number;
        remaining_quantity: number;
        unit: string;
        status: string;
        is_recalled: number;
        received_date: string;
      }>;

      for (const sb of siblingBatches) {
        candidateBatchIds.add(sb.id);
        siblingBatchCount += 1;
        if (!siblingSchoolsSeen.has(sb.school_id)) {
          siblingSchoolsSeen.add(sb.school_id);
          siblingSchoolCount += 1;
          totalServingsEstimate += sb.student_count;
          addNode({
            id: `sch:${sb.school_id}`,
            type: 'SIBLING_SCHOOL',
            layer: 4,
            label: sb.school_name,
            sublabel: `Cùng nhập đợt ±72h • ${sb.student_count} HS`,
            status: sb.is_recalled ? 'LOCKED' : 'WARNING',
            meta: { schoolId: sb.school_id, studentCount: sb.student_count },
          });
        }
        addNode({
          id: `sbatch:${sb.id}`,
          type: 'SIBLING_BATCH',
          layer: 4,
          label: `${sb.batch_code}`,
          sublabel: `${sb.food_name} • ${sb.school_name}`,
          status: sb.is_recalled ? 'LOCKED' : 'WARNING',
          meta: {
            batchId: sb.id,
            batchCode: sb.batch_code,
            schoolId: sb.school_id,
            remainingQuantity: sb.remaining_quantity,
            unit: sb.unit,
            isRecalled: Boolean(sb.is_recalled),
          },
        });
        edges.push({
          from: `sup:${sb.supplier_id}`,
          to: `sbatch:${sb.id}`,
          label: 'Liên đới ±72h',
          critical: true,
        });
      }
    }

    // Matching 24h food samples at incident school
    const sampleRows = db
      .prepare(
        `SELECT id, status FROM food_samples
         WHERE school_id = ? AND sample_date = ?`,
      )
      .all(incident.schoolId, incident.mealDate.slice(0, 10)) as unknown as Array<{
      id: string;
      status: string;
    }>;
    const candidateSampleIds = sampleRows.map((s) => s.id);

    return {
      incident,
      nodes,
      edges,
      impactSummary: {
        dishCount,
        batchCount: primaryBatchIds.size,
        supplierCount: supplierIds.size,
        siblingSchoolCount,
        siblingBatchCount,
        totalAffectedServingsEstimate: totalServingsEstimate,
        heldSampleCount: sampleRows.filter((s) => s.status === 'INCIDENT_HELD').length,
      },
      candidateLockdownBatchIds: [...candidateBatchIds],
      candidateSampleIds,
    };
  },

  executeMultiSchoolLockdown(
    incidentId: string,
    actor: { id: string; fullName: string; role: string; schoolId: string | null },
  ): FoodIncidentDto {
    const db = openDatabase();
    const graph = this.buildIncidentTraceGraph(incidentId);
    if (!graph) {
      throw new Error('Không tìm thấy sự cố để phong tỏa.');
    }

    const canLockCitywide =
      actor.role === 'REGULATOR' ||
      actor.role === 'INSPECTOR' ||
      actor.role === 'SYSTEM_ADMIN';
    const nowIso = new Date().toISOString();

    const lockedBatchIds: string[] = [];
    const lockedBatchCodes: string[] = [];
    const lockedSchoolsSet = new Set<string>();
    const heldSampleIds: string[] = [];
    const heldSampleCodes: string[] = [];
    let totalLockedQuantity = 0;

    db.exec('BEGIN');
    try {
      for (const batchId of graph.candidateLockdownBatchIds) {
        const b = db
          .prepare(
            `SELECT id, batch_code, food_name, school_id, warehouse_id, remaining_quantity, unit
             FROM food_batches WHERE id = ?`,
          )
          .get(batchId) as unknown as
          | {
              id: string;
              batch_code: string;
              food_name: string;
              school_id: string;
              warehouse_id: string | null;
              remaining_quantity: number;
              unit: string;
            }
          | undefined;
        if (!b) continue;
        if (!canLockCitywide && actor.schoolId && b.school_id !== actor.schoolId) {
          continue;
        }

        const qty = b.remaining_quantity;
        totalLockedQuantity += qty;

        db.prepare(
          `UPDATE food_batches
           SET status = 'ANOMALY', is_recalled = 1,
               recall_reason = ?, remaining_quantity = 0
           WHERE id = ?`,
        ).run(
          `Phong tỏa khẩn cấp từ sự cố ${graph.incident.incidentCode}`,
          b.id,
        );

        db.prepare(
          `UPDATE ai_verifications
           SET ai_status = 'REJECTED',
               summary = ?,
               updated_at = ?
           WHERE batch_id = ?`,
        ).run(
          `PHONG TỎA KHẨN CẤP (${graph.incident.incidentCode}): Tạm ngưng sử dụng toàn diện.`,
          nowIso,
          b.id,
        );

        if (qty > 0 && b.warehouse_id) {
          db.prepare(
            `INSERT INTO inventory_movements (
              id, warehouse_id, batch_id, movement_type, quantity, unit, actor_name, notes, created_at
            ) VALUES (?, ?, ?, 'ADJUST', ?, ?, ?, ?, ?)`,
          ).run(
            uid('inv'),
            b.warehouse_id,
            b.id,
            qty,
            b.unit,
            actor.fullName,
            `Khóa FEFO liên trường do sự cố ${graph.incident.incidentCode}`,
            nowIso,
          );
        }

        const maxOrd = db
          .prepare(
            `SELECT COALESCE(MAX(step_order), 0) AS max_order FROM traceability_steps WHERE batch_id = ?`,
          )
          .get(b.id) as unknown as { max_order: number };

        db.prepare(
          `INSERT INTO traceability_steps (
            id, batch_id, step_order, stage_name, actor_name, actor_role,
            event_time, location, notes, document_code, status
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ALERT')`,
        ).run(
          uid('step'),
          b.id,
          maxOrd.max_order + 1,
          `Phong tỏa đa trường (${graph.incident.incidentCode})`,
          actor.fullName,
          actor.role,
          nowIso,
          'Trung tâm Điều hành Khủng hoảng FO',
          `Đã khóa ${qty} ${b.unit} tồn kho và ngưng sử dụng trên toàn chuỗi cung ứng liên đới.`,
          graph.incident.incidentCode,
        );

        lockedBatchIds.push(b.id);
        lockedBatchCodes.push(b.batch_code);
        lockedSchoolsSet.add(b.school_id);
      }

      // Flip SEALED 24h food samples of incident school on meal_date to INCIDENT_HELD
      const sealedSamples = db
        .prepare(
          `SELECT id, seal_code, school_id FROM food_samples
           WHERE school_id = ? AND sample_date = ? AND status = 'SEALED'`,
        )
        .all(
          graph.incident.schoolId,
          graph.incident.mealDate.slice(0, 10),
        ) as unknown as Array<{ id: string; seal_code: string; school_id: string }>;

      for (const smp of sealedSamples) {
        db.prepare(
          `UPDATE food_samples
           SET status = 'INCIDENT_HELD',
               notes = COALESCE(notes || ' | ', '') || ?
           WHERE id = ?`,
        ).run(`Niêm phong giữ mẫu phục vụ điều tra sự cố ${graph.incident.incidentCode}.`, smp.id);
        heldSampleIds.push(smp.id);
        heldSampleCodes.push(smp.seal_code);
      }

      // Broadcast ALERT notification to all locked schools
      lockedSchoolsSet.add(graph.incident.schoolId);
      for (const schId of lockedSchoolsSet) {
        db.prepare(
          `INSERT INTO parent_notifications (id, school_id, title, message, severity, created_at)
           VALUES (?, ?, ?, ?, 'ALERT', ?)`,
        ).run(
          uid('noti'),
          schId,
          `Cảnh báo khẩn cấp & Phong tỏa thực phẩm (${graph.incident.incidentCode})`,
          `Cơ quan quản lý và Nhà trường đã kích hoạt phong tỏa ${lockedBatchCodes.length} lô nguyên liệu liên đới (${lockedBatchCodes.join(', ')}), giữ niêm phong ${heldSampleIds.length} mẫu lưu 24h để kiểm nghiệm.`,
          nowIso,
        );
      }

      const summary: IncidentLockdownSummary = {
        lockedBatchIds,
        lockedBatchCodes,
        lockedSchools: [...lockedSchoolsSet],
        heldSampleIds,
        heldSampleCodes,
        totalLockedQuantity,
        executedAt: nowIso,
        executedBy: actor.fullName,
      };

      db.prepare(
        `UPDATE food_incidents
         SET status = 'CONTAINED', lockdown_applied = 1, lockdown_summary_json = ?
         WHERE id = ?`,
      ).run(JSON.stringify(summary), graph.incident.id);

      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    // Post-commit side effects: channels, ledger seal, SSE push
    for (const schId of lockedSchoolsSet) {
      platformExtrasRepository.dispatchChannelNotifications(
        schId,
        `Phong tỏa khẩn cấp ${graph.incident.incidentCode}`,
        `Đã khóa ${lockedBatchCodes.length} lô liên đới (${lockedBatchCodes.join(', ')}) và giữ ${heldSampleIds.length} mẫu lưu 24h.`,
      );
    }

    ledgerCryptoService.safeSealRecord({
      recordType: 'INCIDENT_LOCKDOWN',
      recordId: graph.incident.id,
      schoolId: graph.incident.schoolId,
      actorName: actor.fullName,
      createdAt: nowIso,
    });

    publishRealtimeEvent({
      type: 'INCIDENT_LOCKDOWN',
      severity: 'CRITICAL',
      title: `Đã phong tỏa đa trường (${graph.incident.incidentCode})`,
      message: `Khóa ${lockedBatchCodes.length} lô (${totalLockedQuantity.toFixed(1)} đv), ${lockedSchoolsSet.size} trường, giữ ${heldSampleIds.length} mẫu lưu 24h.`,
      schoolId: graph.incident.schoolId,
    });

    const refreshed = this.getIncidentById(graph.incident.id);
    if (!refreshed) throw new Error('Không thể đọc sự cố sau phong tỏa.');
    return refreshed;
  },

  resolveIncident(id: string, resolutionNote: string): FoodIncidentDto | null {
    const db = openDatabase();
    const res = db
      .prepare(
        `UPDATE food_incidents
         SET status = 'RESOLVED', resolution_note = ?, resolved_at = ?
         WHERE id = ?`,
      )
      .run(resolutionNote.trim(), new Date().toISOString(), id);
    if (Number(res.changes) === 0) return null;
    return this.getIncidentById(id);
  },
};
