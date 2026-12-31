import { type Request, type Response, Router } from 'express';
import { checkLoginRateLimit, recordLoginFailure } from '../auth/rateLimit.js';
import {
  isValidEmail,
  parseFiniteTemp,
  parseNonNegativeNumber,
  sanitizeText,
} from '../auth/validation.js';
import {
  assertWriteSchoolScope,
  getActor,
  hasAnyPermission,
  hasPermission,
  scopedReadSchoolId,
  scopedReadSupplierId,
} from '../middleware/authMiddleware.js';
import { alertCenterRepository } from '../repositories/alertCenterRepository.js';
import {
  complianceAuditRepository,
  type AuditChecklistItem,
  type ComplianceDocumentDto,
} from '../repositories/complianceAuditRepository.js';
import { foodSupplyRepository } from '../repositories/foodSupplyRepository.js';
import { platformExtrasRepository } from '../repositories/platformExtrasRepository.js';
import { extractDocumentFields } from '../services/externalAiAdapter.js';

export const publicPlatformExtrasRoutes = Router();
export const governanceAndExtrasRoutes = Router();

// ---------------- PUBLIC: FORGOT PASSWORD (NO ENUMERATION) ----------------
publicPlatformExtrasRoutes.post('/api/auth/forgot-password', (req: Request, res: Response) => {
  const body = req.body as { identifier?: string; reason?: string };
  const identifier = sanitizeText(body.identifier, 150);
  if (!identifier) {
    res.status(400).json({ message: 'Vui lòng nhập tên đăng nhập hoặc email đã đăng ký.' });
    return;
  }

  const rate = checkLoginRateLimit(req, `forgot:${identifier}`);
  if (!rate.allowed) {
    res.status(429).json({
      message: `Bạn đã gửi yêu cầu quá nhiều lần. Vui lòng thử lại sau ${rate.retryAfterSec} giây.`,
    });
    return;
  }
  recordLoginFailure(req, `forgot:${identifier}`);

  platformExtrasRepository.createPasswordResetRequest(
    identifier,
    sanitizeText(body.reason, 300) || null,
  );

  // Always return identical generic 200 response to prevent account enumeration
  res.json({
    message:
      'Nếu tài khoản tồn tại trong hệ thống, yêu cầu cấp lại mật khẩu đã được chuyển tới quản trị viên đơn vị.',
  });
});

// ---------------- PUBLIC API-KEY: IOT SENSOR TELEMETRY ----------------
publicPlatformExtrasRoutes.post('/api/iot/telemetry', (req: Request, res: Response) => {
  const sensorKey = req.header('x-sensor-key') ?? '';
  if (!sensorKey.trim()) {
    res.status(401).json({ message: 'Thiếu khóa xác thực cảm biến (x-sensor-key).' });
    return;
  }

  const body = req.body as {
    temperatureC?: number;
    humidityPercent?: number;
    notes?: string;
  };
  const temperatureC = parseFiniteTemp(body.temperatureC);
  const humidityPercent = parseNonNegativeNumber(body.humidityPercent) ?? 65;
  if (temperatureC === null || humidityPercent > 100) {
    res.status(400).json({ message: 'Thông số nhiệt độ / độ ẩm không hợp lệ.' });
    return;
  }

  const result = platformExtrasRepository.ingestIotTelemetry(sensorKey, {
    temperatureC,
    humidityPercent,
    notes: sanitizeText(body.notes, 200) || undefined,
  });
  if (!result) {
    res.status(401).json({ message: 'Khóa cảm biến IoT không hợp lệ hoặc đã bị thu hồi.' });
    return;
  }
  res.json(result);
});

// ---------------- NOTIFICATION BELL / ALERT CENTER ----------------
governanceAndExtrasRoutes.get('/alerts/center', (_req: Request, res: Response) => {
  const actor = getActor(res);
  const alerts = alertCenterRepository.getProactiveAlertsForUser(actor);
  const unreadCount = alerts.filter((a) => !a.isRead).length;
  res.json({ alerts, unreadCount });
});

governanceAndExtrasRoutes.post('/alerts/read', (req: Request, res: Response) => {
  const actor = getActor(res);
  const body = req.body as { alertKey?: string };
  const key = sanitizeText(body.alertKey, 160);
  if (key) {
    alertCenterRepository.markAlertRead(key, actor.id);
  }
  res.status(204).send();
});

governanceAndExtrasRoutes.post('/alerts/read-all', (req: Request, res: Response) => {
  const actor = getActor(res);
  const body = req.body as { alertKeys?: string[] };
  const keys = Array.isArray(body.alertKeys)
    ? body.alertKeys.map((k) => sanitizeText(k, 160)).filter(Boolean)
    : alertCenterRepository.getProactiveAlertsForUser(actor).map((a) => a.key);
  alertCenterRepository.markAllAlertsRead(keys, actor.id);
  res.status(204).send();
});

// ---------------- COMPLIANCE & STAFF HEALTH DOCUMENTS ----------------
governanceAndExtrasRoutes.get('/compliance-docs', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF') {
    res.status(403).json({ message: 'Bạn không có quyền xem hồ sơ pháp lý nội bộ.' });
    return;
  }
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const supplierId = scopedReadSupplierId(
    actor,
    typeof req.query.supplierId === 'string' ? req.query.supplierId : undefined,
  );
  const docType = typeof req.query.docType === 'string' ? req.query.docType : undefined;
  res.json(
    complianceAuditRepository.listComplianceDocs({ schoolId, supplierId, docType }),
  );
});

governanceAndExtrasRoutes.post('/compliance-docs', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (
    !hasAnyPermission(actor, [
      'school:manage',
      'supplier:manage',
      'user:manage',
      'menu:publish',
      'batch:verify_ai',
    ])
  ) {
    res.status(403).json({ message: 'Bạn không có quyền thêm hồ sơ pháp lý.' });
    return;
  }
  const body = req.body as Record<string, unknown>;
  const validTypes: readonly ComplianceDocumentDto['docType'][] = [
    'ATTP_CERT',
    'CONTRACT',
    'STAFF_HEALTH',
    'STAFF_TRAINING',
  ];
  const docType = sanitizeText(body.docType, 32) as ComplianceDocumentDto['docType'];
  const title = sanitizeText(body.title, 200);
  const docNumber = sanitizeText(body.docNumber, 100);
  const issuedDate = sanitizeText(body.issuedDate, 20);
  const expiryDate = sanitizeText(body.expiryDate, 20);

  if (!validTypes.includes(docType) || !title || !docNumber || !issuedDate || !expiryDate) {
    res.status(400).json({ message: 'Vui lòng nhập đầy đủ loại giấy tờ, tiêu đề, số hiệu và thời hạn.' });
    return;
  }
  const schoolId = actor.schoolId ?? (sanitizeText(body.schoolId, 64) || null);
  if (!assertWriteSchoolScope(actor, schoolId, res)) return;

  const created = complianceAuditRepository.createComplianceDoc({
    schoolId,
    supplierId: actor.supplierId ?? (sanitizeText(body.supplierId, 64) || null),
    docType,
    title,
    holderName: sanitizeText(body.holderName, 150) || null,
    docNumber,
    issuedDate,
    expiryDate,
    attachmentUrl: sanitizeText(body.attachmentUrl, 255) || null,
    notes: sanitizeText(body.notes, 350) || null,
  });
  res.status(201).json(created);
});

governanceAndExtrasRoutes.patch('/compliance-docs/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (
    !hasAnyPermission(actor, [
      'school:manage',
      'supplier:manage',
      'user:manage',
      'menu:publish',
      'batch:verify_ai',
    ])
  ) {
    res.status(403).json({ message: 'Bạn không có quyền sửa hồ sơ pháp lý.' });
    return;
  }
  const existing = complianceAuditRepository
    .listComplianceDocs()
    .find((d) => d.id === String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy hồ sơ pháp lý.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;

  const body = req.body as Record<string, unknown>;
  const updated = complianceAuditRepository.updateComplianceDoc(existing.id, {
    title: sanitizeText(body.title, 200) || existing.title,
    holderName: sanitizeText(body.holderName, 150) || existing.holderName,
    docNumber: sanitizeText(body.docNumber, 100) || existing.docNumber,
    issuedDate: sanitizeText(body.issuedDate, 20) || existing.issuedDate,
    expiryDate: sanitizeText(body.expiryDate, 20) || existing.expiryDate,
    attachmentUrl: sanitizeText(body.attachmentUrl, 255) || null,
    notes: sanitizeText(body.notes, 350) || null,
  });
  res.json(updated);
});

governanceAndExtrasRoutes.delete('/compliance-docs/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (
    !hasAnyPermission(actor, [
      'school:manage',
      'user:manage',
      'menu:publish',
      'batch:verify_ai',
    ])
  ) {
    res.status(403).json({ message: 'Bạn không có quyền xóa hồ sơ pháp lý.' });
    return;
  }
  const existing = complianceAuditRepository
    .listComplianceDocs()
    .find((d) => d.id === String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy hồ sơ pháp lý.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;
  complianceAuditRepository.deleteComplianceDoc(existing.id);
  res.status(204).send();
});

// ---------------- PERIODIC & SURPRISE INSPECTION AUDITS ----------------
governanceAndExtrasRoutes.get('/inspection-audits', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF') {
    res.status(403).json({ message: 'Bạn không có quyền xem sổ biên bản thanh tra.' });
    return;
  }
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const correctiveStatus =
    typeof req.query.correctiveStatus === 'string'
      ? req.query.correctiveStatus
      : undefined;
  res.json(
    complianceAuditRepository.listInspectionAudits({ schoolId, correctiveStatus }),
  );
});

governanceAndExtrasRoutes.post('/inspection-audits', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['batch:verify_ai', 'school:manage'])) {
    res.status(403).json({ message: 'Chỉ Cơ quan quản lý hoặc Đoàn giám sát mới có quyền lập biên bản thanh tra.' });
    return;
  }
  const body = req.body as Record<string, unknown>;
  const schoolId = sanitizeText(body.schoolId, 64);
  const auditDate =
    sanitizeText(body.auditDate, 20) || new Date().toISOString().slice(0, 10);
  const auditType = body.auditType === 'SURPRISE' ? 'SURPRISE' : 'PERIODIC';
  const checklistRaw = Array.isArray(body.checklist)
    ? (body.checklist as Array<Record<string, unknown>>)
    : [];
  const checklist: AuditChecklistItem[] = checklistRaw
    .map((c) => ({
      criterion: sanitizeText(c.criterion, 160),
      score: Math.max(0, Number(c.score ?? 0) || 0),
      maxScore: Math.max(1, Number(c.maxScore ?? 25) || 25),
      note: sanitizeText(c.note, 200) || undefined,
    }))
    .filter((c) => c.criterion.length > 0);

  if (!schoolId || checklist.length === 0) {
    res.status(400).json({ message: 'Vui lòng chọn trường học và nhập tối thiểu 1 tiêu chí chấm điểm.' });
    return;
  }

  const created = complianceAuditRepository.createInspectionAudit({
    schoolId,
    auditType,
    auditDate,
    inspectorUserId: actor.id,
    inspectorName: actor.fullName,
    checklist,
    correctiveDeadline: sanitizeText(body.correctiveDeadline, 20) || null,
    correctiveNote: sanitizeText(body.correctiveNote, 400) || null,
    attachmentUrl: sanitizeText(body.attachmentUrl, 255) || null,
  });
  res.status(201).json(created);
});

governanceAndExtrasRoutes.patch(
  '/inspection-audits/:id/corrective',
  (req: Request, res: Response) => {
    const actor = getActor(res);
    if (!hasAnyPermission(actor, ['batch:verify_ai', 'school:manage', 'menu:publish'])) {
      res.status(403).json({ message: 'Bạn không có quyền cập nhật trạng thái khắc phục.' });
      return;
    }
    const existing = complianceAuditRepository
      .listInspectionAudits()
      .find((a) => a.id === String(req.params.id));
    if (!existing) {
      res.status(404).json({ message: 'Không tìm thấy biên bản thanh tra.' });
      return;
    }
    if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;

    const body = req.body as {
      correctiveStatus?: 'OPEN' | 'RESOLVED';
      correctiveNote?: string;
    };
    const updated = complianceAuditRepository.updateInspectionCorrective(existing.id, {
      correctiveStatus: body.correctiveStatus === 'OPEN' ? 'OPEN' : 'RESOLVED',
      correctiveNote: sanitizeText(body.correctiveNote, 400) || null,
    });
    res.json(updated);
  },
);

// ---------------- OWN PROFILE & LOGIN HISTORY ----------------
governanceAndExtrasRoutes.get('/profile', (_req: Request, res: Response) => {
  res.json({ user: getActor(res) });
});

governanceAndExtrasRoutes.patch('/profile', (req: Request, res: Response) => {
  const actor = getActor(res);
  const body = req.body as { fullName?: string; email?: string; phone?: string };
  const fullName = sanitizeText(body.fullName, 120);
  const email = sanitizeText(body.email, 150);
  if (fullName.length < 2 || !isValidEmail(email)) {
    res.status(400).json({ message: 'Vui lòng nhập họ tên hợp lệ và đúng định dạng email.' });
    return;
  }
  try {
    platformExtrasRepository.updateOwnProfile(actor.id, {
      fullName,
      email,
      phone: sanitizeText(body.phone, 24) || null,
    });
    const refreshed = foodSupplyRepository.getUserById(actor.id);
    res.json({ user: refreshed });
  } catch (err) {
    res.status(400).json({
      message:
        err instanceof Error
          ? err.message
          : 'Không thể cập nhật hồ sơ (có thể email đã được sử dụng).',
    });
  }
});

governanceAndExtrasRoutes.get('/profile/login-history', (_req: Request, res: Response) => {
  const actor = getActor(res);
  res.json(platformExtrasRepository.listOwnLoginHistory(actor.id));
});

// ---------------- ADMIN PASSWORD RESET REQUEST QUEUE ----------------
governanceAndExtrasRoutes.get('/admin/password-requests', (_req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'user:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền xem yêu cầu đặt lại mật khẩu.' });
    return;
  }
  res.json(platformExtrasRepository.listPasswordResetRequests());
});

governanceAndExtrasRoutes.patch(
  '/admin/password-requests/:id',
  (req: Request, res: Response) => {
    const actor = getActor(res);
    if (!hasPermission(actor, 'user:manage')) {
      res.status(403).json({ message: 'Bạn không có quyền xử lý yêu cầu đặt lại mật khẩu.' });
      return;
    }
    const body = req.body as { status?: 'COMPLETED' | 'REJECTED' };
    const status = body.status === 'REJECTED' ? 'REJECTED' : 'COMPLETED';
    const updated = platformExtrasRepository.resolvePasswordResetRequest(
      String(req.params.id),
      status,
      actor.id,
    );
    if (!updated) {
      res.status(404).json({ message: 'Không tìm thấy yêu cầu.' });
      return;
    }
    res.json(updated);
  },
);

// ---------------- BULK IMPORTS ----------------
governanceAndExtrasRoutes.post('/import/students', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['school:manage', 'user:manage', 'order:create', 'menu:publish'])) {
    res.status(403).json({ message: 'Bạn không có quyền nhập danh sách học sinh.' });
    return;
  }
  const body = req.body as {
    schoolId?: string;
    rows?: Array<{
      studentCode: string;
      fullName: string;
      className: string;
      gradeGroup?: string;
      allergens?: string[];
      dietaryNotes?: string;
    }>;
  };
  const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
  if (!schoolId || !Array.isArray(body.rows) || body.rows.length === 0) {
    res.status(400).json({ message: 'Thiếu trường học hoặc danh sách dòng dữ liệu nhập.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, schoolId, res)) return;
  res.json(platformExtrasRepository.bulkImportStudents(schoolId, body.rows.slice(0, 500)));
});

governanceAndExtrasRoutes.post('/import/categories', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'category:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền nhập danh mục thực phẩm.' });
    return;
  }
  const body = req.body as {
    rows?: Array<{
      code: string;
      name: string;
      storageTempMin?: number | null;
      storageTempMax?: number | null;
      minShelfLifeDays?: number;
      defaultUnit?: 'kg' | 'lít' | 'suất' | 'lô';
    }>;
  };
  if (!Array.isArray(body.rows) || body.rows.length === 0) {
    res.status(400).json({ message: 'Danh sách danh mục nhập trống.' });
    return;
  }
  res.json(platformExtrasRepository.bulkImportCategories(body.rows.slice(0, 200)));
});

// ---------------- IOT SENSORS & NOTIFICATION CHANNELS ----------------
governanceAndExtrasRoutes.get('/iot/sensors', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['user:manage', 'school:manage', 'warehouse:check'])) {
    res.status(403).json({ message: 'Bạn không có quyền xem danh sách cảm biến IoT.' });
    return;
  }
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  res.json(platformExtrasRepository.listIotSensors(schoolId));
});

governanceAndExtrasRoutes.post('/iot/sensors', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['user:manage', 'school:manage'])) {
    res.status(403).json({ message: 'Bạn không có quyền đăng ký cảm biến IoT.' });
    return;
  }
  const body = req.body as { name?: string; schoolId?: string; warehouseId?: string };
  const name = sanitizeText(body.name, 150);
  const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
  const warehouseId = sanitizeText(body.warehouseId, 64);
  if (!name || !schoolId || !warehouseId) {
    res.status(400).json({ message: 'Vui lòng nhập tên cảm biến, trường học và kho gắn kết.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, sanitizeText(body.schoolId, 64) || schoolId, res)) {
    return;
  }
  const warehouse = foodSupplyRepository.getWarehouseById(warehouseId);
  if (!warehouse || warehouse.schoolId !== schoolId) {
    res.status(400).json({
      message: 'Kho được chọn không tồn tại hoặc không thuộc trường học đã chọn.',
    });
    return;
  }
  const created = platformExtrasRepository.createIotSensor({ name, schoolId, warehouseId });
  res.status(201).json(created);
});

governanceAndExtrasRoutes.patch('/iot/sensors/:id/revoke', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['user:manage', 'school:manage'])) {
    res.status(403).json({ message: 'Bạn không có quyền thu hồi khóa cảm biến.' });
    return;
  }
  const ok = platformExtrasRepository.revokeIotSensor(String(req.params.id));
  if (!ok) {
    res.status(404).json({ message: 'Không tìm thấy cảm biến.' });
    return;
  }
  res.json({ id: req.params.id, status: 'REVOKED' });
});

governanceAndExtrasRoutes.get('/channels', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['user:manage', 'school:manage', 'notification:create'])) {
    res.status(403).json({ message: 'Bạn không có quyền xem cấu hình kênh thông báo.' });
    return;
  }
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  res.json(platformExtrasRepository.listNotificationChannels(schoolId));
});

governanceAndExtrasRoutes.put('/channels', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['user:manage', 'school:manage', 'notification:create'])) {
    res.status(403).json({ message: 'Bạn không có quyền cấu hình kênh thông báo ngoài.' });
    return;
  }
  const body = req.body as {
    schoolId?: string;
    channelType?: 'EMAIL' | 'ZALO_OA' | 'WEBHOOK';
    endpointOrAddress?: string;
    enabled?: boolean;
  };
  const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
  if (!assertWriteSchoolScope(actor, schoolId, res)) return;
  const endpointOrAddress = sanitizeText(body.endpointOrAddress, 255);
  const channelType = body.channelType;
  if (
    !schoolId ||
    !endpointOrAddress ||
    (channelType !== 'EMAIL' && channelType !== 'ZALO_OA' && channelType !== 'WEBHOOK')
  ) {
    res.status(400).json({ message: 'Cấu hình kênh thông báo chưa hợp lệ.' });
    return;
  }
  const saved = platformExtrasRepository.upsertNotificationChannel({
    schoolId,
    channelType,
    endpointOrAddress,
    enabled: Boolean(body.enabled),
  });
  res.json(saved);
});

governanceAndExtrasRoutes.get('/channels/deliveries', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['user:manage', 'school:manage', 'notification:create'])) {
    res.status(403).json({ message: 'Bạn không có quyền xem lịch sử gửi thông báo.' });
    return;
  }
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  res.json(platformExtrasRepository.listNotificationDeliveries(schoolId));
});

// ---------------- EXTERNAL AI DOCUMENT EXTRACT ADAPTER ----------------
governanceAndExtrasRoutes.post('/ai/extract-document', async (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['batch:create', 'batch:verify_ai'])) {
    res.status(403).json({ message: 'Bạn không có quyền dùng công cụ bóc tách chứng từ.' });
    return;
  }
  const body = req.body as {
    fileName?: string;
    mimeType?: string;
    base64Data?: string;
    rawText?: string;
  };
  const result = await extractDocumentFields({
    fileName: sanitizeText(body.fileName, 120),
    mimeType: sanitizeText(body.mimeType, 80) || 'image/jpeg',
    base64Data: typeof body.base64Data === 'string' ? body.base64Data : undefined,
    rawText: sanitizeText(body.rawText, 3000),
  });
  res.json(result);
});

// ---------------- GLOBAL QUICK SEARCH (CTRL+K) ----------------
governanceAndExtrasRoutes.get('/search/quick', (req: Request, res: Response) => {
  const actor = getActor(res);
  const q = typeof req.query.q === 'string' ? sanitizeText(req.query.q, 100) : '';
  res.json(platformExtrasRepository.quickGlobalSearch(actor, q));
});
