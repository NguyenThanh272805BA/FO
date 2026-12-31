import { type Request, type Response, Router } from 'express';
import { parseFiniteTemp, parseNonNegativeNumber, sanitizeText } from '../auth/validation.js';
import { openDatabase } from '../db/connection.js';
import {
  assertWriteSchoolScope,
  getActor,
  hasAnyPermission,
  scopedReadSchoolId,
} from '../middleware/authMiddleware.js';
import { foodSupplyRepository } from '../repositories/foodSupplyRepository.js';
import { incidentWarRoomRepository } from '../repositories/incidentWarRoomRepository.js';
import { ledgerCryptoService } from '../services/ledgerCryptoService.js';
import {
  getRecentEventsForActor,
  publishRealtimeEvent,
  registerSseClient,
} from '../services/realtimeEventBus.js';

export const commandCenterRoutes = Router();

// ---------------- REAL-TIME SSE STREAM ----------------
commandCenterRoutes.get('/events/stream', (req: Request, res: Response) => {
  const actor = getActor(res);
  registerSseClient(req, res, actor);
});

commandCenterRoutes.get('/events/recent', (_req: Request, res: Response) => {
  const actor = getActor(res);
  res.json(getRecentEventsForActor(actor, 20));
});

// ---------------- COLD-CHAIN GEOSPATIAL COMMAND MAP & ROUTE REPLAY ----------------
commandCenterRoutes.get('/command-center/map', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const db = openDatabase();
  const hasSchool = schoolId && schoolId !== 'ALL';

  const schools = db
    .prepare(
      `SELECT sch.id, sch.code, sch.name, sch.district, sch.student_count, sch.lat, sch.lng, sch.status,
              (SELECT COUNT(*) FROM food_batches fb WHERE fb.school_id = sch.id AND fb.status = 'ANOMALY') AS anomaly_count,
              (SELECT COUNT(*) FROM food_incidents fi WHERE fi.school_id = sch.id AND fi.status != 'RESOLVED') AS open_incidents,
              (SELECT COUNT(*) FROM warehouses w WHERE w.school_id = sch.id AND w.status = 'WARNING') AS temp_warnings
       FROM schools sch
       ${hasSchool ? 'WHERE sch.id = ?' : ''}
       ORDER BY sch.name ASC`,
    )
    .all(...(hasSchool ? [schoolId] : [])) as unknown as Array<{
    id: string;
    code: string;
    name: string;
    district: string;
    student_count: number;
    lat: number | null;
    lng: number | null;
    status: string;
    anomaly_count: number;
    open_incidents: number;
    temp_warnings: number;
  }>;

  const suppliers = db
    .prepare(
      `SELECT id, code, name, address, compliance_rate, lat, lng, status
       FROM suppliers ORDER BY name ASC`,
    )
    .all() as unknown as Array<{
    id: string;
    code: string;
    name: string;
    address: string;
    compliance_rate: number;
    lat: number | null;
    lng: number | null;
    status: string;
  }>;

  const routesRows = db
    .prepare(
      `SELECT DISTINCT fb.id AS batch_id, fb.batch_code, fb.food_name, fb.status AS batch_status,
              fb.school_id, sch.name AS school_name, fb.supplier_id, sup.name AS supplier_name,
              fb.temperature_c, fc.storage_temp_min, fc.storage_temp_max
       FROM food_batches fb
       JOIN schools sch ON sch.id = fb.school_id
       JOIN suppliers sup ON sup.id = fb.supplier_id
       JOIN food_categories fc ON fc.id = fb.category_id
       WHERE EXISTS (SELECT 1 FROM vehicle_telemetry_points v WHERE v.batch_id = fb.id)
       ${hasSchool ? 'AND fb.school_id = ?' : ''}
       ORDER BY fb.received_date DESC`,
    )
    .all(...(hasSchool ? [schoolId] : [])) as unknown as Array<{
    batch_id: string;
    batch_code: string;
    food_name: string;
    batch_status: string;
    school_id: string;
    school_name: string;
    supplier_id: string;
    supplier_name: string;
    temperature_c: number | null;
    storage_temp_min: number | null;
    storage_temp_max: number | null;
  }>;

  const activeRoutes = routesRows.map((r) => {
    const points = db
      .prepare(
        `SELECT id, vehicle_plate, driver_name, lat, lng, speed_kmh, temperature_c,
                status, location_label, recorded_at
         FROM vehicle_telemetry_points
         WHERE batch_id = ?
         ORDER BY recorded_at ASC`,
      )
      .all(r.batch_id) as unknown as Array<{
      id: string;
      vehicle_plate: string;
      driver_name: string;
      lat: number;
      lng: number;
      speed_kmh: number;
      temperature_c: number;
      status: 'NORMAL' | 'WARNING';
      location_label: string;
      recorded_at: string;
    }>;

    const latest = points[points.length - 1];
    return {
      batchId: r.batch_id,
      batchCode: r.batch_code,
      foodName: r.food_name,
      batchStatus: r.batch_status,
      schoolId: r.school_id,
      schoolName: r.school_name,
      supplierId: r.supplier_id,
      supplierName: r.supplier_name,
      vehiclePlate: latest?.vehicle_plate ?? 'N/A',
      driverName: latest?.driver_name ?? 'N/A',
      latestTempC: latest?.temperature_c ?? r.temperature_c ?? 0,
      latestLat: latest?.lat ?? 21.0468,
      latestLng: latest?.lng ?? 105.7926,
      latestLocation: latest?.location_label ?? '',
      latestRecordedAt: latest?.recorded_at ?? '',
      hasWarning: points.some((p) => p.status === 'WARNING'),
      storageTempMin: r.storage_temp_min,
      storageTempMax: r.storage_temp_max,
      pointCount: points.length,
      points: points.map((p) => ({
        id: p.id,
        lat: p.lat,
        lng: p.lng,
        speedKmh: p.speed_kmh,
        temperatureC: p.temperature_c,
        status: p.status,
        locationLabel: p.location_label,
        recordedAt: p.recorded_at,
      })),
    };
  });

  res.json({
    schools: schools.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      district: s.district,
      studentCount: s.student_count,
      lat: s.lat ?? 21.0285,
      lng: s.lng ?? 105.8542,
      status: s.status,
      anomalyCount: s.anomaly_count,
      openIncidents: s.open_incidents,
      tempWarnings: s.temp_warnings,
    })),
    suppliers: suppliers.map((s) => ({
      id: s.id,
      code: s.code,
      name: s.name,
      address: s.address,
      complianceRate: s.compliance_rate,
      lat: s.lat ?? 21.08,
      lng: s.lng ?? 105.8,
      status: s.status,
    })),
    activeRoutes,
    recentEvents: getRecentEventsForActor(actor, 15),
    stats: {
      totalTrackedVehicles: activeRoutes.length,
      activeWarningRoutes: activeRoutes.filter((r) => r.hasWarning).length,
      openIncidentsCount: schools.reduce((s, sch) => s + sch.open_incidents, 0),
      tempWarningWarehouses: schools.reduce((s, sch) => s + sch.temp_warnings, 0),
    },
  });
});

commandCenterRoutes.get(
  '/command-center/routes/:batchId/replay',
  (req: Request, res: Response) => {
    const actor = getActor(res);
    const batch = foodSupplyRepository.getBatchById(String(req.params.batchId));
    if (!batch) {
      res.status(404).json({ message: 'Không tìm thấy lô hàng.' });
      return;
    }
    if (actor.schoolId && batch.schoolId !== actor.schoolId) {
      res.status(403).json({ message: 'Lô hàng không thuộc phạm vi trường học của bạn.' });
      return;
    }
    const db = openDatabase();
    const points = db
      .prepare(
        `SELECT id, vehicle_plate, driver_name, lat, lng, speed_kmh, temperature_c,
                status, location_label, recorded_at
         FROM vehicle_telemetry_points
         WHERE batch_id = ?
         ORDER BY recorded_at ASC`,
      )
      .all(batch.id) as unknown as Array<{
      id: string;
      vehicle_plate: string;
      driver_name: string;
      lat: number;
      lng: number;
      speed_kmh: number;
      temperature_c: number;
      status: 'NORMAL' | 'WARNING';
      location_label: string;
      recorded_at: string;
    }>;

    res.json({
      batchId: batch.id,
      batchCode: batch.batchCode,
      foodName: batch.foodName,
      supplierName: batch.supplierName,
      schoolName: batch.schoolName,
      storageTempMin: batch.storageTempMin,
      storageTempMax: batch.storageTempMax,
      points: points.map((p) => ({
        id: p.id,
        vehiclePlate: p.vehicle_plate,
        driverName: p.driver_name,
        lat: p.lat,
        lng: p.lng,
        speedKmh: p.speed_kmh,
        temperatureC: p.temperature_c,
        status: p.status,
        locationLabel: p.location_label,
        recordedAt: p.recorded_at,
      })),
    });
  },
);

commandCenterRoutes.post('/command-center/telemetry', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (
    !hasAnyPermission(actor, [
      'delivery:update',
      'batch:verify_ai',
      'warehouse:check',
      'school:manage',
      'user:manage',
    ])
  ) {
    res.status(403).json({ message: 'Bạn không có quyền gửi điểm đo hành trình chuỗi lạnh.' });
    return;
  }

  const body = req.body as Record<string, unknown>;
  const batchId = sanitizeText(body.batchId, 64);
  const temperatureC = parseFiniteTemp(body.temperatureC);
  const rawLat = typeof body.lat === 'number' ? body.lat : Number(body.lat);
  const rawLng = typeof body.lng === 'number' ? body.lng : Number(body.lng);
  const lat = Number.isFinite(rawLat) && rawLat >= -90 && rawLat <= 90 ? rawLat : null;
  const lng = Number.isFinite(rawLng) && rawLng >= -180 && rawLng <= 180 ? rawLng : null;
  const speedKmh = parseNonNegativeNumber(body.speedKmh) ?? 32;
  const locationLabel = sanitizeText(body.locationLabel, 200) || 'Điểm kiểm soát chuỗi lạnh';

  if (!batchId || temperatureC === null || lat === null || lng === null) {
    res.status(400).json({ message: 'Vui lòng cung cấp batchId, lat, lng và temperatureC hợp lệ.' });
    return;
  }

  const batch = foodSupplyRepository.getBatchById(batchId);
  if (!batch) {
    res.status(404).json({ message: 'Không tìm thấy lô hàng.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, batch.schoolId, res)) return;

  const outOfRange =
    batch.storageTempMin !== null &&
    batch.storageTempMax !== null &&
    (temperatureC < batch.storageTempMin || temperatureC > batch.storageTempMax);
  const status: 'NORMAL' | 'WARNING' = outOfRange ? 'WARNING' : 'NORMAL';
  const nowIso = new Date().toISOString();
  const db = openDatabase();
  const pointId = `vtp-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
  const vehiclePlate = sanitizeText(body.vehiclePlate, 32) || actor.vehiclePlate || '29C-884.12';

  db.prepare(
    `INSERT INTO vehicle_telemetry_points (
      id, batch_id, vehicle_plate, driver_name, lat, lng, speed_kmh, temperature_c,
      status, location_label, recorded_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    pointId,
    batch.id,
    vehiclePlate,
    actor.fullName,
    lat,
    lng,
    speedKmh,
    temperatureC,
    status,
    locationLabel,
    nowIso,
  );

  const event = publishRealtimeEvent({
    type: outOfRange ? 'TEMP_ALERT' : 'DELIVERY_CHECKPOINT',
    severity: outOfRange ? 'CRITICAL' : 'INFO',
    title: outOfRange
      ? `Cảnh báo nhiệt độ xe lạnh (${batch.batchCode})`
      : `Cập nhật GPS ${batch.batchCode}`,
    message: `${locationLabel} • ${temperatureC}°C • ${speedKmh} km/h`,
    schoolId: batch.schoolId,
    supplierId: batch.supplierId,
    batchId: batch.id,
    batchCode: batch.batchCode,
    temperatureC,
    lat,
    lng,
  });

  res.status(201).json({
    id: pointId,
    batchId: batch.id,
    temperatureC,
    status,
    recordedAt: nowIso,
    event,
  });
});

// ---------------- TAMPER-EVIDENT HASH CHAIN & ECDSA LEDGER ----------------
commandCenterRoutes.get('/ledger/entries', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF') {
    res.status(403).json({ message: 'Bạn không có quyền xem sổ cái mật mã nội bộ.' });
    return;
  }
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const batchCode =
    typeof req.query.batchCode === 'string' ? sanitizeText(req.query.batchCode, 64) : undefined;
  const limit = Math.min(200, Math.max(1, Number(req.query.limit ?? 80) || 80));
  res.json(ledgerCryptoService.listLedgerEntries({ schoolId, batchCode, limit }));
});

commandCenterRoutes.get('/ledger/verify', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF') {
    res.status(403).json({ message: 'Bạn không có quyền kiểm toán sổ cái.' });
    return;
  }
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const batchCode =
    typeof req.query.batchCode === 'string' ? sanitizeText(req.query.batchCode, 64) : undefined;
  res.json(ledgerCryptoService.verifyIntegrityChain({ schoolId, batchCode }));
});

// ---------------- INCIDENT WAR-ROOM & MULTI-SCHOOL TRACE GRAPH ----------------
commandCenterRoutes.get('/incidents', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF') {
    res.status(403).json({ message: 'Bạn không có quyền xem Phòng Điều hành Khủng hoảng.' });
    return;
  }
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  res.json(incidentWarRoomRepository.listIncidents({ schoolId, status }));
});

commandCenterRoutes.post('/incidents', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (
    !hasAnyPermission(actor, [
      'batch:verify_ai',
      'menu:publish',
      'batch:receive',
      'school:manage',
      'user:manage',
    ])
  ) {
    res.status(403).json({ message: 'Bạn không có quyền báo cáo sự cố an toàn thực phẩm.' });
    return;
  }

  const body = req.body as {
    schoolId?: string;
    mealDate?: string;
    affectedClasses?: string[];
    affectedCount?: number;
    symptoms?: string;
    severity?: 'MEDIUM' | 'HIGH' | 'CRITICAL';
    suspectedBatchIds?: string[];
  };
  const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
  if (!schoolId) {
    res.status(400).json({ message: 'Vui lòng chọn trường học xảy ra sự cố.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, sanitizeText(body.schoolId, 64) || schoolId, res)) {
    return;
  }
  const symptoms = sanitizeText(body.symptoms, 500);
  if (symptoms.length < 5) {
    res.status(400).json({ message: 'Vui lòng mô tả triệu chứng nghi ngờ tối thiểu 5 ký tự.' });
    return;
  }

  const severity: 'MEDIUM' | 'HIGH' | 'CRITICAL' =
    body.severity === 'CRITICAL' || body.severity === 'MEDIUM' ? body.severity : 'HIGH';
  const affectedClasses = Array.isArray(body.affectedClasses)
    ? body.affectedClasses.map((c) => sanitizeText(c, 32)).filter(Boolean)
    : [];
  const suspectedBatchIds = Array.isArray(body.suspectedBatchIds)
    ? body.suspectedBatchIds.map((b) => sanitizeText(b, 64)).filter(Boolean)
    : [];

  const created = incidentWarRoomRepository.createIncident({
    schoolId,
    mealDate: sanitizeText(body.mealDate, 20) || new Date().toISOString().slice(0, 10),
    affectedClasses,
    affectedCount: Number(body.affectedCount ?? 1) || 1,
    symptoms,
    severity,
    suspectedBatchIds,
    reportedByUserId: actor.id,
    reportedByName: actor.fullName,
  });

  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'INCIDENT_REPORTED',
    entityType: 'food_incidents',
    entityId: created.id,
    schoolId: created.schoolId,
    details: { incidentCode: created.incidentCode, severity: created.severity },
  });

  res.status(201).json(created);
});

commandCenterRoutes.get('/incidents/:id/trace-graph', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF') {
    res.status(403).json({ message: 'Bạn không có quyền truy cập đồ thị truy vết sự cố.' });
    return;
  }
  const existing = incidentWarRoomRepository.getIncidentById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy sự cố.' });
    return;
  }
  if (actor.schoolId && existing.schoolId !== actor.schoolId) {
    res.status(403).json({ message: 'Sự cố không thuộc phạm vi trường học của bạn.' });
    return;
  }
  res.json(incidentWarRoomRepository.buildIncidentTraceGraph(existing.id));
});

commandCenterRoutes.post('/incidents/:id/lockdown', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (
    !hasAnyPermission(actor, [
      'batch:verify_ai',
      'batch:delete',
      'menu:publish',
      'school:manage',
    ])
  ) {
    res.status(403).json({ message: 'Bạn không có quyền kích hoạt phong tỏa đa trường.' });
    return;
  }
  const existing = incidentWarRoomRepository.getIncidentById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy sự cố.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;

  try {
    const updated = incidentWarRoomRepository.executeMultiSchoolLockdown(existing.id, {
      id: actor.id,
      fullName: actor.fullName,
      role: actor.role,
      schoolId: actor.schoolId,
    });
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'INCIDENT_LOCKDOWN_EXECUTED',
      entityType: 'food_incidents',
      entityId: updated.id,
      schoolId: updated.schoolId,
      details: {
        incidentCode: updated.incidentCode,
        lockedBatches: updated.lockdownSummary?.lockedBatchCodes.length ?? 0,
      },
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể kích hoạt phong tỏa.',
    });
  }
});

commandCenterRoutes.patch('/incidents/:id/resolve', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (
    !hasAnyPermission(actor, [
      'batch:verify_ai',
      'batch:delete',
      'menu:publish',
      'school:manage',
    ])
  ) {
    res.status(403).json({ message: 'Bạn không có quyền đóng sự cố.' });
    return;
  }
  const existing = incidentWarRoomRepository.getIncidentById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy sự cố.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;

  const body = req.body as { resolutionNote?: string };
  const resolutionNote = sanitizeText(body.resolutionNote, 500);
  if (resolutionNote.length < 5) {
    res.status(400).json({ message: 'Vui lòng nhập kết luận xử lý tối thiểu 5 ký tự.' });
    return;
  }
  const updated = incidentWarRoomRepository.resolveIncident(existing.id, resolutionNote);
  res.json(updated);
});
