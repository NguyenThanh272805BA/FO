import crypto from 'node:crypto';
import { openDatabase } from '../db/connection.js';
import { publishRealtimeEvent } from '../services/realtimeEventBus.js';
import type { AuthenticatedUserDto } from './foodSupplyRepository.js';

function uid(prefix: string): string {
  return `${prefix}-${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
}

function sha256Hex(raw: string): string {
  return crypto.createHash('sha256').update(raw, 'utf8').digest('hex');
}

export interface PasswordResetRequestDto {
  id: string;
  userId: string | null;
  identifierSubmitted: string;
  reason: string | null;
  status: 'PENDING' | 'COMPLETED' | 'REJECTED';
  handledByUserId: string | null;
  handledAt: string | null;
  createdAt: string;
}

export interface IotSensorDto {
  id: string;
  sensorCode: string;
  name: string;
  schoolId: string;
  schoolName: string;
  warehouseId: string;
  warehouseName: string;
  keyPrefix: string;
  status: 'ACTIVE' | 'REVOKED';
  lastReadingAt: string | null;
  createdAt: string;
}

export interface NotificationChannelDto {
  id: string;
  schoolId: string;
  channelType: 'EMAIL' | 'ZALO_OA' | 'WEBHOOK';
  endpointOrAddress: string;
  enabled: boolean;
  updatedAt: string;
}

export interface NotificationDeliveryDto {
  id: string;
  schoolId: string;
  channelType: 'EMAIL' | 'ZALO_OA' | 'WEBHOOK';
  recipientSummary: string;
  title: string;
  status: 'SIMULATED' | 'SENT' | 'FAILED';
  detail: string | null;
  createdAt: string;
}

export const platformExtrasRepository = {
  // ---------------- PROFILE & LOGIN HISTORY ----------------
  updateOwnProfile(
    userId: string,
    input: { fullName: string; email: string; phone: string | null },
  ): boolean {
    const db = openDatabase();
    const res = db
      .prepare(`UPDATE users SET full_name = ?, email = ?, phone = ? WHERE id = ?`)
      .run(input.fullName.trim(), input.email.trim(), input.phone?.trim() || null, userId);
    return Number(res.changes) > 0;
  },

  listOwnLoginHistory(userId: string) {
    const db = openDatabase();
    const rows = db
      .prepare(
        `SELECT id, action, details_json, created_at
         FROM audit_logs
         WHERE actor_user_id = ? AND action IN ('AUTH_LOGIN', 'USER_PASSWORD_CHANGED')
         ORDER BY created_at DESC
         LIMIT 20`,
      )
      .all(userId) as unknown as Array<{
      id: string;
      action: string;
      details_json: string;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      action: r.action,
      createdAt: r.created_at,
    }));
  },

  // ---------------- FORGOT PASSWORD REQUESTS (ZERO ENUMERATION) ----------------
  createPasswordResetRequest(identifierSubmitted: string, reason: string | null): void {
    const db = openDatabase();
    const normalized = identifierSubmitted.trim().toLowerCase();
    const matched = db
      .prepare(
        `SELECT id FROM users WHERE LOWER(username) = ? OR LOWER(email) = ? LIMIT 1`,
      )
      .get(normalized, normalized) as unknown as { id: string } | undefined;

    db.prepare(
      `INSERT INTO password_reset_requests (
        id, user_id, identifier_submitted, reason, status, created_at
      ) VALUES (?, ?, ?, ?, 'PENDING', ?)`,
    ).run(
      uid('prr'),
      matched?.id ?? null,
      identifierSubmitted.trim().slice(0, 150),
      reason?.trim().slice(0, 300) || null,
      new Date().toISOString(),
    );
  },

  listPasswordResetRequests(): PasswordResetRequestDto[] {
    const db = openDatabase();
    const rows = db
      .prepare(
        `SELECT id, user_id, identifier_submitted, reason, status,
                handled_by_user_id, handled_at, created_at
         FROM password_reset_requests
         ORDER BY CASE status WHEN 'PENDING' THEN 0 ELSE 1 END, created_at DESC
         LIMIT 50`,
      )
      .all() as unknown as Array<{
      id: string;
      user_id: string | null;
      identifier_submitted: string;
      reason: string | null;
      status: PasswordResetRequestDto['status'];
      handled_by_user_id: string | null;
      handled_at: string | null;
      created_at: string;
    }>;
    return rows.map((r) => ({
      id: r.id,
      userId: r.user_id,
      identifierSubmitted: r.identifier_submitted,
      reason: r.reason,
      status: r.status,
      handledByUserId: r.handled_by_user_id,
      handledAt: r.handled_at,
      createdAt: r.created_at,
    }));
  },

  resolvePasswordResetRequest(
    id: string,
    status: 'COMPLETED' | 'REJECTED',
    handlerId: string,
  ): PasswordResetRequestDto | null {
    const db = openDatabase();
    const res = db
      .prepare(
        `UPDATE password_reset_requests
         SET status = ?, handled_by_user_id = ?, handled_at = ?
         WHERE id = ?`,
      )
      .run(status, handlerId, new Date().toISOString(), id);
    if (Number(res.changes) === 0) return null;
    return this.listPasswordResetRequests().find((r) => r.id === id) ?? null;
  },

  // ---------------- IOT SENSORS & TELEMETRY ----------------
  listIotSensors(schoolId?: string): IotSensorDto[] {
    const db = openDatabase();
    const hasSchool = Boolean(schoolId && schoolId !== 'ALL');
    const rows = db
      .prepare(
        `SELECT s.id, s.sensor_code, s.name, s.school_id, sch.name AS school_name,
                s.warehouse_id, w.name AS warehouse_name, s.key_prefix, s.status,
                s.last_reading_at, s.created_at
         FROM iot_sensors s
         JOIN schools sch ON sch.id = s.school_id
         JOIN warehouses w ON w.id = s.warehouse_id
         ${hasSchool ? 'WHERE s.school_id = ?' : ''}
         ORDER BY s.created_at DESC`,
      )
      .all(...(hasSchool ? [schoolId!] : [])) as unknown as Array<{
      id: string;
      sensor_code: string;
      name: string;
      school_id: string;
      school_name: string;
      warehouse_id: string;
      warehouse_name: string;
      key_prefix: string;
      status: 'ACTIVE' | 'REVOKED';
      last_reading_at: string | null;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      sensorCode: r.sensor_code,
      name: r.name,
      schoolId: r.school_id,
      schoolName: r.school_name,
      warehouseId: r.warehouse_id,
      warehouseName: r.warehouse_name,
      keyPrefix: r.key_prefix,
      status: r.status,
      lastReadingAt: r.last_reading_at,
      createdAt: r.created_at,
    }));
  },

  createIotSensor(input: {
    name: string;
    schoolId: string;
    warehouseId: string;
  }): { sensor: IotSensorDto; plainApiKey: string } {
    const db = openDatabase();
    const id = uid('iot');
    const sensorCode = `SENS-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const plainApiKey = `fo_iot_${crypto.randomBytes(18).toString('hex')}`;
    const keyHash = sha256Hex(plainApiKey);
    const keyPrefix = plainApiKey.slice(0, 14);

    db.prepare(
      `INSERT INTO iot_sensors (
        id, sensor_code, name, school_id, warehouse_id, api_key_hash, key_prefix, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
    ).run(
      id,
      sensorCode,
      input.name.trim(),
      input.schoolId,
      input.warehouseId,
      keyHash,
      keyPrefix,
      new Date().toISOString(),
    );

    const created = this.listIotSensors().find((s) => s.id === id);
    if (!created) throw new Error('Không thể đọc cảm biến IoT vừa tạo.');
    return { sensor: created, plainApiKey };
  },

  revokeIotSensor(id: string): boolean {
    const db = openDatabase();
    const res = db
      .prepare(`UPDATE iot_sensors SET status = 'REVOKED' WHERE id = ?`)
      .run(id);
    return Number(res.changes) > 0;
  },

  ingestIotTelemetry(
    apiKey: string,
    payload: { temperatureC: number; humidityPercent: number; notes?: string },
  ): { warehouseId: string; sensorCode: string; status: 'NORMAL' | 'WARNING' } | null {
    const db = openDatabase();
    const keyHash = sha256Hex(apiKey.trim());
    const sensor = db
      .prepare(
        `SELECT s.id, s.sensor_code, s.name, s.warehouse_id, w.storage_type
         FROM iot_sensors s
         JOIN warehouses w ON w.id = s.warehouse_id
         WHERE s.api_key_hash = ? AND s.status = 'ACTIVE'
         LIMIT 1`,
      )
      .get(keyHash) as unknown as
      | {
          id: string;
          sensor_code: string;
          name: string;
          warehouse_id: string;
          storage_type: 'COLD' | 'DRY' | 'SAMPLE_24H';
        }
      | undefined;

    if (!sensor) return null;

    const isWarn =
      sensor.storage_type === 'COLD'
        ? payload.temperatureC < -4 || payload.temperatureC > 8 || payload.humidityPercent > 88
        : sensor.storage_type === 'SAMPLE_24H'
          ? payload.temperatureC < 0 || payload.temperatureC > 6
          : payload.temperatureC < 10 || payload.temperatureC > 32 || payload.humidityPercent > 75;

    const status: 'NORMAL' | 'WARNING' = isWarn ? 'WARNING' : 'NORMAL';
    const nowIso = new Date().toISOString();

    db.exec('BEGIN');
    try {
      db.prepare(
        `UPDATE warehouses
         SET current_temp_c = ?, humidity_percent = ?, status = ?, last_checked_at = ?
         WHERE id = ?`,
      ).run(
        payload.temperatureC,
        payload.humidityPercent,
        status,
        nowIso,
        sensor.warehouse_id,
      );
      db.prepare(
        `INSERT INTO warehouse_check_logs (
          id, warehouse_id, temperature_c, humidity_percent, status, checked_by, notes, checked_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      ).run(
        uid('whl'),
        sensor.warehouse_id,
        payload.temperatureC,
        payload.humidityPercent,
        status,
        `IoT ${sensor.sensor_code}`,
        payload.notes?.trim() || `Dữ liệu tự động từ ${sensor.name}.`,
        nowIso,
      );
      db.prepare(`UPDATE iot_sensors SET last_reading_at = ? WHERE id = ?`).run(
        nowIso,
        sensor.id,
      );
      db.exec('COMMIT');
    } catch (err) {
      db.exec('ROLLBACK');
      throw err;
    }

    if (status === 'WARNING') {
      publishRealtimeEvent({
        type: 'TEMP_ALERT',
        severity: 'CRITICAL',
        title: `Cảm biến IoT ${sensor.sensor_code} vượt ngưỡng`,
        message: `Nhiệt độ kho ghi nhận ${payload.temperatureC}°C (${payload.humidityPercent}% độ ẩm).`,
        temperatureC: payload.temperatureC,
      });
    }

    return { warehouseId: sensor.warehouse_id, sensorCode: sensor.sensor_code, status };
  },

  // ---------------- EXTERNAL NOTIFICATION CHANNELS ----------------
  listNotificationChannels(schoolId?: string): NotificationChannelDto[] {
    const db = openDatabase();
    const hasSchool = Boolean(schoolId && schoolId !== 'ALL');
    const rows = db
      .prepare(
        `SELECT id, school_id, channel_type, endpoint_or_address, enabled, updated_at
         FROM notification_channels
         ${hasSchool ? 'WHERE school_id = ?' : ''}
         ORDER BY channel_type ASC`,
      )
      .all(...(hasSchool ? [schoolId!] : [])) as unknown as Array<{
      id: string;
      school_id: string;
      channel_type: 'EMAIL' | 'ZALO_OA' | 'WEBHOOK';
      endpoint_or_address: string;
      enabled: number;
      updated_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      schoolId: r.school_id,
      channelType: r.channel_type,
      endpointOrAddress: r.endpoint_or_address,
      enabled: Boolean(r.enabled),
      updatedAt: r.updated_at,
    }));
  },

  upsertNotificationChannel(input: {
    schoolId: string;
    channelType: 'EMAIL' | 'ZALO_OA' | 'WEBHOOK';
    endpointOrAddress: string;
    enabled: boolean;
  }): NotificationChannelDto {
    const db = openDatabase();
    const id = uid('nch');
    const nowIso = new Date().toISOString();
    db.prepare(
      `INSERT INTO notification_channels (id, school_id, channel_type, endpoint_or_address, enabled, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(school_id, channel_type) DO UPDATE SET
         endpoint_or_address = excluded.endpoint_or_address,
         enabled = excluded.enabled,
         updated_at = excluded.updated_at`,
    ).run(
      id,
      input.schoolId,
      input.channelType,
      input.endpointOrAddress.trim(),
      input.enabled ? 1 : 0,
      nowIso,
    );
    const saved = this.listNotificationChannels(input.schoolId).find(
      (c) => c.channelType === input.channelType,
    );
    if (!saved) throw new Error('Không thể lưu cấu hình kênh thông báo.');
    return saved;
  },

  dispatchChannelNotifications(
    schoolId: string,
    title: string,
    message: string,
  ): void {
    const db = openDatabase();
    const activeChannels = this.listNotificationChannels(schoolId).filter(
      (c) => c.enabled,
    );
    const nowIso = new Date().toISOString();
    for (const ch of activeChannels) {
      db.prepare(
        `INSERT INTO notification_deliveries (
          id, school_id, channel_type, recipient_summary, title, status, detail, created_at
        ) VALUES (?, ?, ?, ?, ?, 'SIMULATED', ?, ?)`,
      ).run(
        uid('ndl'),
        schoolId,
        ch.channelType,
        ch.endpointOrAddress,
        title.slice(0, 180),
        `Đã xếp hàng phát tin (${ch.channelType}): ${message.slice(0, 160)}`,
        nowIso,
      );
    }
  },

  listNotificationDeliveries(schoolId?: string): NotificationDeliveryDto[] {
    const db = openDatabase();
    const hasSchool = Boolean(schoolId && schoolId !== 'ALL');
    const rows = db
      .prepare(
        `SELECT id, school_id, channel_type, recipient_summary, title, status, detail, created_at
         FROM notification_deliveries
         ${hasSchool ? 'WHERE school_id = ?' : ''}
         ORDER BY created_at DESC LIMIT 30`,
      )
      .all(...(hasSchool ? [schoolId!] : [])) as unknown as Array<{
      id: string;
      school_id: string;
      channel_type: 'EMAIL' | 'ZALO_OA' | 'WEBHOOK';
      recipient_summary: string;
      title: string;
      status: 'SIMULATED' | 'SENT' | 'FAILED';
      detail: string | null;
      created_at: string;
    }>;

    return rows.map((r) => ({
      id: r.id,
      schoolId: r.school_id,
      channelType: r.channel_type,
      recipientSummary: r.recipient_summary,
      title: r.title,
      status: r.status,
      detail: r.detail,
      createdAt: r.created_at,
    }));
  },

  // ---------------- GLOBAL QUICK SEARCH (CTRL+K) ----------------
  quickGlobalSearch(actor: AuthenticatedUserDto, rawQuery: string) {
    const q = rawQuery.trim();
    if (!q) {
      return { batches: [], orders: [], schools: [], suppliers: [] };
    }
    const pat = `%${q}%`;
    const db = openDatabase();

    const batchConds = ['(fb.batch_code LIKE ? OR fb.food_name LIKE ?)'];
    const batchVals: string[] = [pat, pat];
    if (actor.schoolId) {
      batchConds.push('fb.school_id = ?');
      batchVals.push(actor.schoolId);
    }
    if (actor.supplierId) {
      batchConds.push('fb.supplier_id = ?');
      batchVals.push(actor.supplierId);
    }
    const batches =
      actor.role === 'PARENT'
        ? []
        : (db
            .prepare(
              `SELECT fb.id, fb.batch_code AS code, fb.food_name AS label, fb.status AS meta
               FROM food_batches fb WHERE ${batchConds.join(' AND ')}
               ORDER BY fb.received_date DESC LIMIT 5`,
            )
            .all(...batchVals) as unknown as Array<{
            id: string;
            code: string;
            label: string;
            meta: string;
          }>);

    const orderConds = ['(po.order_code LIKE ? OR sup.name LIKE ?)'];
    const orderVals: string[] = [pat, pat];
    if (actor.schoolId) {
      orderConds.push('po.school_id = ?');
      orderVals.push(actor.schoolId);
    }
    if (actor.supplierId) {
      orderConds.push('po.supplier_id = ?');
      orderVals.push(actor.supplierId);
    }
    const orders =
      actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF'
        ? []
        : (db
            .prepare(
              `SELECT po.id, po.order_code AS code, sup.name AS label, po.status AS meta
               FROM purchase_orders po
               JOIN suppliers sup ON sup.id = po.supplier_id
               WHERE ${orderConds.join(' AND ')}
               ORDER BY po.delivery_date DESC LIMIT 5`,
            )
            .all(...orderVals) as unknown as Array<{
            id: string;
            code: string;
            label: string;
            meta: string;
          }>);

    const schools =
      actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF'
        ? []
        : (db
            .prepare(
              `SELECT id, code, name AS label, district AS meta FROM schools
               WHERE (code LIKE ? OR name LIKE ?) ${actor.schoolId ? 'AND id = ?' : ''}
               LIMIT 5`,
            )
            .all(pat, pat, ...(actor.schoolId ? [actor.schoolId] : [])) as unknown as Array<{
            id: string;
            code: string;
            label: string;
            meta: string;
          }>);

    const suppliers =
      actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF'
        ? []
        : (db
            .prepare(
              `SELECT id, code, name AS label, status AS meta FROM suppliers
               WHERE (code LIKE ? OR name LIKE ?) ${actor.supplierId ? 'AND id = ?' : ''}
               LIMIT 5`,
            )
            .all(pat, pat, ...(actor.supplierId ? [actor.supplierId] : [])) as unknown as Array<{
            id: string;
            code: string;
            label: string;
            meta: string;
          }>);

    return { batches, orders, schools, suppliers };
  },

  // ---------------- BULK IMPORTS (STUDENTS & CATEGORIES) ----------------
  bulkImportStudents(
    schoolId: string,
    rows: ReadonlyArray<{
      studentCode: string;
      fullName: string;
      className: string;
      gradeGroup?: string;
      allergens?: string[];
      dietaryNotes?: string;
    }>,
  ): { importedCount: number; skippedCount: number; errors: string[] } {
    const db = openDatabase();
    let importedCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const code = r.studentCode?.trim().toUpperCase() ?? '';
      const name = r.fullName?.trim() ?? '';
      const cls = r.className?.trim() ?? '';
      if (!code || !name || !cls) {
        skippedCount += 1;
        errors.push(`Dòng ${i + 1}: thiếu mã HS, họ tên hoặc lớp.`);
        continue;
      }
      try {
        const res = db
          .prepare(
            `INSERT OR IGNORE INTO students (
              id, student_code, full_name, school_id, class_name, grade_group,
              allergens_json, dietary_notes, status, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
          )
          .run(
            uid('stu'),
            code,
            name,
            schoolId,
            cls,
            r.gradeGroup?.trim() || 'Khối Bán trú',
            JSON.stringify(
              (r.allergens ?? []).map((a) => a.trim()).filter(Boolean),
            ),
            r.dietaryNotes?.trim() || null,
            new Date().toISOString(),
          );
        if (Number(res.changes) > 0) {
          importedCount += 1;
        } else {
          skippedCount += 1;
          errors.push(`Dòng ${i + 1}: mã học sinh ${code} đã tồn tại.`);
        }
      } catch {
        skippedCount += 1;
        errors.push(`Dòng ${i + 1}: không thể lưu học sinh ${code}.`);
      }
    }

    return { importedCount, skippedCount, errors };
  },

  bulkImportCategories(
    rows: ReadonlyArray<{
      code: string;
      name: string;
      storageTempMin?: number | null;
      storageTempMax?: number | null;
      minShelfLifeDays?: number;
      defaultUnit?: 'kg' | 'lít' | 'suất' | 'lô';
    }>,
  ): { importedCount: number; skippedCount: number; errors: string[] } {
    const db = openDatabase();
    let importedCount = 0;
    let skippedCount = 0;
    const errors: string[] = [];

    for (let i = 0; i < rows.length; i += 1) {
      const r = rows[i];
      const code = r.code?.trim().toUpperCase() ?? '';
      const name = r.name?.trim() ?? '';
      const unit =
        r.defaultUnit && ['kg', 'lít', 'suất', 'lô'].includes(r.defaultUnit)
          ? r.defaultUnit
          : 'kg';
      if (!code || !name) {
        skippedCount += 1;
        errors.push(`Dòng ${i + 1}: thiếu mã hoặc tên danh mục.`);
        continue;
      }
      try {
        const res = db
          .prepare(
            `INSERT OR IGNORE INTO food_categories (
              id, code, name, storage_temp_min, storage_temp_max, min_shelf_life_days, default_unit
            ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            uid('cat'),
            code,
            name,
            r.storageTempMin ?? null,
            r.storageTempMax ?? null,
            Math.max(1, Number(r.minShelfLifeDays ?? 2) || 2),
            unit,
          );
        if (Number(res.changes) > 0) {
          importedCount += 1;
        } else {
          skippedCount += 1;
          errors.push(`Dòng ${i + 1}: danh mục ${code} / ${name} đã tồn tại.`);
        }
      } catch {
        skippedCount += 1;
        errors.push(`Dòng ${i + 1}: không thể lưu danh mục ${code}.`);
      }
    }

    return { importedCount, skippedCount, errors };
  },
};
