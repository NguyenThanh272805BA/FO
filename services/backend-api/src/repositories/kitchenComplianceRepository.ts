import crypto from 'node:crypto';
import { openDatabase } from '../db/connection.js';
import { ledgerCryptoService } from '../services/ledgerCryptoService.js';

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

export interface KitchenInspectionDto {
  id: string;
  schoolId: string;
  schoolName: string;
  menuId: string | null;
  inspectionDate: string;
  stepNumber: 1 | 2 | 3;
  batchId: string | null;
  batchCode: string | null;
  dishName: string | null;
  checkTime: string;
  sensoryResult: 'PASS' | 'FAIL';
  tempC: number | null;
  hygieneStatus: 'PASS' | 'FAIL';
  notes: string;
  inspectorName: string;
  approverName: string | null;
  attachmentUrl: string | null;
  createdAt: string;
}

export interface FoodSampleDto {
  id: string;
  schoolId: string;
  schoolName: string;
  menuId: string | null;
  sampleDate: string;
  dishName: string;
  mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
  weightGrams: number;
  sealCode: string;
  cabinetTempC: number | null;
  sealedAt: string;
  sealedBy: string;
  destroyDueAt: string;
  destroyedAt: string | null;
  destroyedBy: string | null;
  status: 'SEALED' | 'DESTROYED' | 'INCIDENT_HELD';
  notes: string | null;
  createdAt: string;
}

interface InspectionRow {
  id: string;
  school_id: string;
  school_name: string;
  menu_id: string | null;
  inspection_date: string;
  step_number: 1 | 2 | 3;
  batch_id: string | null;
  batch_code: string | null;
  dish_name: string | null;
  check_time: string;
  sensory_result: 'PASS' | 'FAIL';
  temp_c: number | null;
  hygiene_status: 'PASS' | 'FAIL';
  notes: string;
  inspector_name: string;
  approver_name: string | null;
  attachment_url: string | null;
  created_at: string;
}

interface SampleRow {
  id: string;
  school_id: string;
  school_name: string;
  menu_id: string | null;
  sample_date: string;
  dish_name: string;
  meal_period: 'Bữa trưa' | 'Bữa phụ chiều';
  weight_grams: number;
  seal_code: string;
  cabinet_temp_c: number | null;
  sealed_at: string;
  sealed_by: string;
  destroy_due_at: string;
  destroyed_at: string | null;
  destroyed_by: string | null;
  status: 'SEALED' | 'DESTROYED' | 'INCIDENT_HELD';
  notes: string | null;
  created_at: string;
}

function mapInspection(r: InspectionRow): KitchenInspectionDto {
  return {
    id: r.id,
    schoolId: r.school_id,
    schoolName: r.school_name,
    menuId: r.menu_id,
    inspectionDate: r.inspection_date,
    stepNumber: r.step_number,
    batchId: r.batch_id,
    batchCode: r.batch_code,
    dishName: r.dish_name,
    checkTime: r.check_time,
    sensoryResult: r.sensory_result,
    tempC: r.temp_c,
    hygieneStatus: r.hygiene_status,
    notes: r.notes,
    inspectorName: r.inspector_name,
    approverName: r.approver_name,
    attachmentUrl: r.attachment_url,
    createdAt: r.created_at,
  };
}

function mapSample(r: SampleRow): FoodSampleDto {
  return {
    id: r.id,
    schoolId: r.school_id,
    schoolName: r.school_name,
    menuId: r.menu_id,
    sampleDate: r.sample_date,
    dishName: r.dish_name,
    mealPeriod: r.meal_period,
    weightGrams: r.weight_grams,
    sealCode: r.seal_code,
    cabinetTempC: r.cabinet_temp_c,
    sealedAt: r.sealed_at,
    sealedBy: r.sealed_by,
    destroyDueAt: r.destroy_due_at,
    destroyedAt: r.destroyed_at,
    destroyedBy: r.destroyed_by,
    status: r.status,
    notes: r.notes,
    createdAt: r.created_at,
  };
}

export const kitchenComplianceRepository = {
  listInspections(filters?: {
    schoolId?: string;
    date?: string;
    stepNumber?: number;
  }): KitchenInspectionDto[] {
    const db = openDatabase();
    const conds: string[] = [];
    const vals: Array<string | number> = [];

    if (filters?.schoolId && filters.schoolId !== 'ALL') {
      conds.push('ki.school_id = ?');
      vals.push(filters.schoolId);
    }
    if (filters?.date) {
      conds.push('ki.inspection_date = ?');
      vals.push(filters.date.slice(0, 10));
    }
    if (filters?.stepNumber && [1, 2, 3].includes(filters.stepNumber)) {
      conds.push('ki.step_number = ?');
      vals.push(filters.stepNumber);
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';

    const rows = db
      .prepare(
        `SELECT ki.id, ki.school_id, sch.name AS school_name, ki.menu_id, ki.inspection_date,
                ki.step_number, ki.batch_id, fb.batch_code, ki.dish_name, ki.check_time,
                ki.sensory_result, ki.temp_c, ki.hygiene_status, ki.notes,
                ki.inspector_name, ki.approver_name, ki.attachment_url, ki.created_at
         FROM kitchen_inspections ki
         JOIN schools sch ON sch.id = ki.school_id
         LEFT JOIN food_batches fb ON fb.id = ki.batch_id
         ${whereSql}
         ORDER BY ki.inspection_date DESC, ki.step_number ASC, ki.check_time ASC`,
      )
      .all(...vals) as unknown as InspectionRow[];

    return rows.map(mapInspection);
  },

  getInspectionById(id: string): KitchenInspectionDto | null {
    const db = openDatabase();
    const row = db
      .prepare(
        `SELECT ki.id, ki.school_id, sch.name AS school_name, ki.menu_id, ki.inspection_date,
                ki.step_number, ki.batch_id, fb.batch_code, ki.dish_name, ki.check_time,
                ki.sensory_result, ki.temp_c, ki.hygiene_status, ki.notes,
                ki.inspector_name, ki.approver_name, ki.attachment_url, ki.created_at
         FROM kitchen_inspections ki
         JOIN schools sch ON sch.id = ki.school_id
         LEFT JOIN food_batches fb ON fb.id = ki.batch_id
         WHERE ki.id = ?`,
      )
      .get(id) as unknown as InspectionRow | undefined;
    return row ? mapInspection(row) : null;
  },

  createInspection(input: {
    schoolId: string;
    menuId?: string | null;
    inspectionDate: string;
    stepNumber: 1 | 2 | 3;
    batchId?: string | null;
    dishName?: string | null;
    checkTime: string;
    sensoryResult: 'PASS' | 'FAIL';
    tempC?: number | null;
    hygieneStatus: 'PASS' | 'FAIL';
    notes: string;
    inspectorName: string;
    approverName?: string | null;
    attachmentUrl?: string | null;
  }): KitchenInspectionDto {
    const db = openDatabase();
    const id = uid('insp');
    const dateKey = input.inspectionDate.slice(0, 10);
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO kitchen_inspections (
        id, school_id, menu_id, inspection_date, step_number, batch_id, dish_name,
        check_time, sensory_result, temp_c, hygiene_status, notes,
        inspector_name, approver_name, attachment_url, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      input.schoolId,
      input.menuId || null,
      dateKey,
      input.stepNumber,
      input.batchId || null,
      input.dishName || null,
      input.checkTime,
      input.sensoryResult,
      input.tempC ?? null,
      input.hygieneStatus,
      input.notes,
      input.inspectorName,
      input.approverName || null,
      input.attachmentUrl || null,
      nowIso,
    );

    const created = this.getInspectionById(id);
    if (!created) throw new Error('Không thể đọc bản ghi kiểm thực vừa lưu.');
    ledgerCryptoService.safeSealRecord({
      recordType: 'KITCHEN_INSPECTION',
      recordId: created.id,
      schoolId: created.schoolId,
      batchId: created.batchId,
      batchCode: created.batchCode,
      actorName: created.inspectorName,
      createdAt: created.createdAt,
    });
    return created;
  },

  deleteInspection(id: string): boolean {
    const db = openDatabase();
    const res = db.prepare(`DELETE FROM kitchen_inspections WHERE id = ?`).run(id);
    return Number(res.changes) > 0;
  },

  listSamples(filters?: {
    schoolId?: string;
    date?: string;
    status?: 'SEALED' | 'DESTROYED' | 'INCIDENT_HELD';
  }): FoodSampleDto[] {
    const db = openDatabase();
    const conds: string[] = [];
    const vals: string[] = [];

    if (filters?.schoolId && filters.schoolId !== 'ALL') {
      conds.push('fs.school_id = ?');
      vals.push(filters.schoolId);
    }
    if (filters?.date) {
      conds.push('fs.sample_date = ?');
      vals.push(filters.date.slice(0, 10));
    }
    if (filters?.status) {
      conds.push('fs.status = ?');
      vals.push(filters.status);
    }
    const whereSql = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';

    const rows = db
      .prepare(
        `SELECT fs.id, fs.school_id, sch.name AS school_name, fs.menu_id, fs.sample_date,
                fs.dish_name, fs.meal_period, fs.weight_grams, fs.seal_code, fs.cabinet_temp_c,
                fs.sealed_at, fs.sealed_by, fs.destroy_due_at, fs.destroyed_at, fs.destroyed_by,
                fs.status, fs.notes, fs.created_at
         FROM food_samples fs
         JOIN schools sch ON sch.id = fs.school_id
         ${whereSql}
         ORDER BY fs.sample_date DESC, fs.sealed_at DESC`,
      )
      .all(...vals) as unknown as SampleRow[];

    return rows.map(mapSample);
  },

  getSampleById(id: string): FoodSampleDto | null {
    const db = openDatabase();
    const row = db
      .prepare(
        `SELECT fs.id, fs.school_id, sch.name AS school_name, fs.menu_id, fs.sample_date,
                fs.dish_name, fs.meal_period, fs.weight_grams, fs.seal_code, fs.cabinet_temp_c,
                fs.sealed_at, fs.sealed_by, fs.destroy_due_at, fs.destroyed_at, fs.destroyed_by,
                fs.status, fs.notes, fs.created_at
         FROM food_samples fs
         JOIN schools sch ON sch.id = fs.school_id
         WHERE fs.id = ?`,
      )
      .get(id) as unknown as SampleRow | undefined;
    return row ? mapSample(row) : null;
  },

  createSample(input: {
    schoolId: string;
    menuId?: string | null;
    sampleDate: string;
    dishName: string;
    mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
    weightGrams: number;
    sealCode: string;
    cabinetTempC?: number | null;
    sealedAt?: string;
    sealedBy: string;
    notes?: string | null;
  }): FoodSampleDto {
    const db = openDatabase();
    const id = uid('smp');
    const dateKey = input.sampleDate.slice(0, 10);
    const sealedAtIso = input.sealedAt || new Date().toISOString();
    const sealedMs = Date.parse(sealedAtIso);
    const destroyDueAt = new Date(
      (Number.isFinite(sealedMs) ? sealedMs : Date.now()) + 24 * 60 * 60 * 1000,
    ).toISOString();
    const nowIso = new Date().toISOString();

    db.prepare(
      `INSERT INTO food_samples (
        id, school_id, menu_id, sample_date, dish_name, meal_period, weight_grams,
        seal_code, cabinet_temp_c, sealed_at, sealed_by, destroy_due_at, status, notes, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'SEALED', ?, ?)`,
    ).run(
      id,
      input.schoolId,
      input.menuId || null,
      dateKey,
      input.dishName,
      input.mealPeriod,
      input.weightGrams,
      input.sealCode,
      input.cabinetTempC ?? 3.8,
      sealedAtIso,
      input.sealedBy,
      destroyDueAt,
      input.notes || null,
      nowIso,
    );

    const created = this.getSampleById(id);
    if (!created) throw new Error('Không thể đọc bản ghi mẫu lưu vừa tạo.');
    ledgerCryptoService.safeSealRecord({
      recordType: 'FOOD_SAMPLE',
      recordId: created.id,
      schoolId: created.schoolId,
      actorName: created.sealedBy,
      createdAt: created.sealedAt,
    });
    return created;
  },

  updateSampleStatus(
    id: string,
    input: {
      status: 'DESTROYED' | 'INCIDENT_HELD' | 'SEALED';
      actorName: string;
      notes?: string | null;
    },
  ): FoodSampleDto | null {
    const db = openDatabase();
    const existing = this.getSampleById(id);
    if (!existing) return null;

    const nowIso = new Date().toISOString();
    const destroyedAt = input.status === 'DESTROYED' ? nowIso : existing.destroyedAt;
    const destroyedBy = input.status === 'DESTROYED' ? input.actorName : existing.destroyedBy;
    const mergedNotes = input.notes?.trim()
      ? existing.notes
        ? `${existing.notes} | ${input.notes.trim()}`
        : input.notes.trim()
      : existing.notes;

    db.prepare(
      `UPDATE food_samples
       SET status = ?, destroyed_at = ?, destroyed_by = ?, notes = ?
       WHERE id = ?`,
    ).run(input.status, destroyedAt, destroyedBy, mergedNotes, id);

    return this.getSampleById(id);
  },
};
