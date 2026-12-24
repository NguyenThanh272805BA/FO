import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import {
  checkLoginRateLimit,
  recordLoginFailure,
  resetLoginAttempts,
  securityHeadersMiddleware,
} from './auth/rateLimit.js';
import {
  clearSessionCookie,
  getVerifiedSession,
  setSessionCookie,
} from './auth/session.js';
import {
  isValidEmail,
  isValidFutureOrIsoDate,
  isValidUsername,
  parseFiniteTemp,
  parseNonNegativeNumber,
  parsePositiveNumber,
  sanitizeText,
} from './auth/validation.js';
import { getDbPath, openDatabase, UPLOADS_DIR } from './db/connection.js';
import {
  foodSupplyRepository,
  type AuthenticatedUserDto,
  type PurchaseOrderDto,
  type SupplierCertDetailDto,
} from './repositories/foodSupplyRepository.js';
import { reportAndAiRepository } from './repositories/reportAndAiRepository.js';
import { saveBase64Upload } from './services/uploadService.js';

const PORT = Number(process.env.PORT ?? 4000);
const CORS_ORIGIN = process.env.CORS_ORIGIN ?? 'http://localhost:5173';

export const app = express();
app.use(securityHeadersMiddleware);
app.use(cors({ origin: CORS_ORIGIN, credentials: true }));
app.use(express.json({ limit: '8mb' }));
app.use('/uploads', express.static(UPLOADS_DIR, { maxAge: '1d' }));

openDatabase();

function resolveActor(req: Request): AuthenticatedUserDto | null {
  const session = getVerifiedSession(req);
  if (!session) return null;
  return foodSupplyRepository.getUserById(session.uid, session.ver);
}

function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const actor = resolveActor(req);
  if (!actor) {
    res.status(401).json({
      message: 'Phiên đăng nhập đã hết hạn hoặc không hợp lệ. Vui lòng đăng nhập lại.',
    });
    return;
  }
  res.locals.actor = actor;
  next();
}

function getActor(res: Response): AuthenticatedUserDto {
  return res.locals.actor as AuthenticatedUserDto;
}

function hasPermission(actor: AuthenticatedUserDto, perm: string): boolean {
  return actor.permissions.includes(perm);
}

function hasAnyPermission(
  actor: AuthenticatedUserDto,
  perms: readonly string[],
): boolean {
  return perms.some((p) => actor.permissions.includes(p));
}

function scopedReadSchoolId(
  actor: AuthenticatedUserDto,
  requested: string | undefined | null,
): string {
  if (actor.schoolId) {
    return actor.schoolId;
  }
  return requested && requested.trim() ? requested.trim() : 'ALL';
}

function scopedReadSupplierId(
  actor: AuthenticatedUserDto,
  requested: string | undefined | null,
): string {
  if (actor.supplierId) {
    return actor.supplierId;
  }
  return requested && requested.trim() ? requested.trim() : 'ALL';
}

function assertWriteSchoolScope(
  actor: AuthenticatedUserDto,
  targetSchoolId: string | null | undefined,
  res: Response,
): boolean {
  if (actor.schoolId && targetSchoolId && actor.schoolId !== targetSchoolId) {
    res.status(403).json({
      message: 'Bạn chỉ được phép thao tác dữ liệu thuộc phạm vi trường học của mình.',
    });
    return false;
  }
  return true;
}

function assertWriteSupplierScope(
  actor: AuthenticatedUserDto,
  targetSupplierId: string | null | undefined,
  res: Response,
): boolean {
  if (actor.supplierId && targetSupplierId && actor.supplierId !== targetSupplierId) {
    res.status(403).json({
      message: 'Bạn chỉ được phép thao tác dữ liệu thuộc đơn vị cung ứng của mình.',
    });
    return false;
  }
  return true;
}

// ---------------- PUBLIC HEALTH & QR TRACE ----------------
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    database: getDbPath(),
    timestamp: new Date().toISOString(),
  });
});

app.get('/api/public/trace/:code', (req: Request, res: Response) => {
  const code = sanitizeText(req.params.code, 64);
  if (!code) {
    res.status(400).json({ message: 'Mã lô truy xuất không hợp lệ.' });
    return;
  }
  const trace = foodSupplyRepository.getPublicTraceByCode(code);
  if (!trace) {
    res.status(404).json({ message: 'Không tìm thấy hồ sơ truy xuất cho mã lô này.' });
    return;
  }
  res.json(trace);
});

// ---------------- AUTH (HTTPONLY SIGNED COOKIE + RATE LIMIT) ----------------
app.post('/api/auth/login', (req: Request, res: Response) => {
  const body = req.body as {
    identifier?: string;
    password?: string;
    rememberMe?: boolean;
  };
  const identifier = sanitizeText(body.identifier, 150);
  if (!identifier || !body.password) {
    res.status(400).json({ message: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' });
    return;
  }

  const rate = checkLoginRateLimit(req, identifier);
  if (!rate.allowed) {
    res.setHeader('Retry-After', String(rate.retryAfterSec));
    res.status(429).json({
      message: `Tài khoản tạm thời bị hạn chế đăng nhập do thử sai quá nhiều lần. Vui lòng thử lại sau ${rate.retryAfterSec} giây.`,
    });
    return;
  }

  try {
    const { user, sessionVersion } = foodSupplyRepository.authenticate(
      identifier,
      body.password,
    );
    resetLoginAttempts(req, identifier);
    setSessionCookie(res, user.id, sessionVersion, Boolean(body.rememberMe));
    foodSupplyRepository.recordAuditLog({
      actorUserId: user.id,
      actorName: user.fullName,
      actorRole: user.role,
      action: 'AUTH_LOGIN',
      entityType: 'users',
      entityId: user.id,
      schoolId: user.schoolId,
      details: { username: user.username },
    });
    res.json({ user });
  } catch (err) {
    recordLoginFailure(req, identifier);
    res.status(401).json({
      message:
        err instanceof Error
          ? err.message
          : 'Tên đăng nhập hoặc mật khẩu không chính xác.',
    });
  }
});

app.post('/api/auth/logout', (_req: Request, res: Response) => {
  clearSessionCookie(res);
  res.status(204).send();
});

app.get('/api/auth/me', (req: Request, res: Response) => {
  const user = resolveActor(req);
  if (!user) {
    clearSessionCookie(res);
    res.status(401).json({
      message: 'Phiên đăng nhập không hợp lệ hoặc tài khoản đã bị khóa.',
    });
    return;
  }
  res.json({ user });
});

// All remaining /api routes require a valid server-verified session cookie
app.use('/api', requireAuth);

app.post('/api/auth/change-password', (req: Request, res: Response) => {
  const actor = getActor(res);
  const body = req.body as { currentPassword?: string; newPassword?: string };
  if (!body.currentPassword || !body.newPassword || body.newPassword.length < 6) {
    res.status(400).json({
      message: 'Vui lòng nhập mật khẩu hiện tại và mật khẩu mới từ 6 ký tự trở lên.',
    });
    return;
  }
  try {
    const nextVersion = foodSupplyRepository.changePassword(
      actor.id,
      body.currentPassword,
      body.newPassword,
    );
    setSessionCookie(res, actor.id, nextVersion, false);
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'USER_PASSWORD_CHANGED',
      entityType: 'users',
      entityId: actor.id,
      schoolId: actor.schoolId,
    });
    res.json({ message: 'Đã đổi mật khẩu thành công.' });
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể đổi mật khẩu.',
    });
  }
});

// ---------------- FILE UPLOADS ----------------
app.post('/api/uploads', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (
    !hasAnyPermission(actor, [
      'batch:create',
      'batch:verify_ai',
      'delivery:update',
      'batch:receive',
      'menu:edit',
      'menu:publish',
      'supplier:manage',
    ])
  ) {
    res.status(403).json({ message: 'Bạn không có quyền tải tệp chứng từ hoặc hình ảnh.' });
    return;
  }
  try {
    const body = req.body as {
      fileName?: string;
      mimeType?: string;
      base64Data?: string;
    };
    const fileName = sanitizeText(body.fileName, 120) || 'upload.bin';
    if (!body.base64Data || typeof body.base64Data !== 'string') {
      res.status(400).json({ message: 'Thiếu dữ liệu tệp tải lên.' });
      return;
    }
    const saved = saveBase64Upload({
      fileName,
      mimeType: body.mimeType,
      base64Data: body.base64Data,
    });
    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể lưu tệp tải lên.',
    });
  }
});

// ---------------- USERS & DRIVERS ----------------
app.get('/api/users/drivers', (_req: Request, res: Response) => {
  const actor = getActor(res);
  const supId = actor.supplierId ?? null;
  res.json(foodSupplyRepository.listDeliveryDrivers(supId));
});

app.get('/api/users', (_req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'user:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền xem danh sách tài khoản.' });
    return;
  }
  res.json(foodSupplyRepository.listUsers());
});

app.post('/api/users', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'user:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền tạo tài khoản mới.' });
    return;
  }
  try {
    const body = req.body as {
      username?: string;
      password?: string;
      fullName?: string;
      email?: string;
      phone?: string;
      role?: string;
      organization?: string;
      schoolId?: string | null;
      supplierId?: string | null;
      vehiclePlate?: string | null;
      childClassInfo?: string | null;
    };
    const username = sanitizeText(body.username, 40);
    const fullName = sanitizeText(body.fullName, 120);
    const email = sanitizeText(body.email, 150);
    const organization = sanitizeText(body.organization, 200);
    const role = sanitizeText(body.role, 32);

    if (
      !isValidUsername(username) ||
      !body.password ||
      body.password.length < 6 ||
      fullName.length < 2 ||
      !isValidEmail(email) ||
      !role ||
      organization.length < 2
    ) {
      res.status(400).json({
        message:
          'Vui lòng nhập username hợp lệ (3–40 ký tự), email đúng định dạng, họ tên, đơn vị và mật khẩu từ 6 ký tự.',
      });
      return;
    }

    const created = foodSupplyRepository.createUser({
      username,
      password: body.password,
      fullName,
      email,
      phone: sanitizeText(body.phone, 24) || undefined,
      role,
      organization,
      schoolId: body.schoolId || null,
      supplierId: body.supplierId || null,
      vehiclePlate: sanitizeText(body.vehiclePlate, 24) || null,
      childClassInfo: sanitizeText(body.childClassInfo, 120) || null,
    });

    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'USER_CREATED',
      entityType: 'users',
      entityId: created.id,
      details: { username: created.username, role: created.role },
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message:
        err instanceof Error
          ? err.message
          : 'Không thể tạo tài khoản (có thể trùng username hoặc email).',
    });
  }
});

app.patch('/api/users/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'user:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền chỉnh sửa tài khoản.' });
    return;
  }
  try {
    const body = req.body as {
      fullName?: string;
      email?: string;
      phone?: string | null;
      role?: string;
      organization?: string;
      schoolId?: string | null;
      supplierId?: string | null;
      vehiclePlate?: string | null;
      childClassInfo?: string | null;
    };
    const fullName = sanitizeText(body.fullName, 120);
    const email = sanitizeText(body.email, 150);
    const organization = sanitizeText(body.organization, 200);
    const role = sanitizeText(body.role, 32);

    if (fullName.length < 2 || !isValidEmail(email) || !role || organization.length < 2) {
      res.status(400).json({ message: 'Thông tin cập nhật nhân sự chưa hợp lệ.' });
      return;
    }

    const updated = foodSupplyRepository.updateUser(String(req.params.id), {
      fullName,
      email,
      phone: sanitizeText(body.phone, 24) || null,
      role,
      organization,
      schoolId: body.schoolId || null,
      supplierId: body.supplierId || null,
      vehiclePlate: sanitizeText(body.vehiclePlate, 24) || null,
      childClassInfo: sanitizeText(body.childClassInfo, 120) || null,
    });
    if (!updated) {
      res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
      return;
    }
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'USER_UPDATED',
      entityType: 'users',
      entityId: updated.id,
      details: { role: updated.role, organization: updated.organization },
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể cập nhật tài khoản.',
    });
  }
});

app.post('/api/users/:id/reset-password', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'user:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền cấp lại mật khẩu.' });
    return;
  }
  const body = req.body as { newPassword?: string };
  if (!body.newPassword || body.newPassword.length < 6) {
    res.status(400).json({ message: 'Mật khẩu mới phải từ 6 ký tự trở lên.' });
    return;
  }
  const ok = foodSupplyRepository.resetUserPassword(
    String(req.params.id),
    body.newPassword,
  );
  if (!ok) {
    res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
    return;
  }
  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'USER_PASSWORD_RESET',
    entityType: 'users',
    entityId: String(req.params.id),
  });
  res.json({ message: 'Đã cấp lại mật khẩu mới và thu hồi phiên đăng nhập cũ.' });
});

app.patch('/api/users/:id/status', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'user:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền khóa/mở khóa tài khoản.' });
    return;
  }
  const targetId = String(req.params.id);
  if (targetId === actor.id) {
    res.status(400).json({ message: 'Không thể tự khóa tài khoản đang đăng nhập.' });
    return;
  }
  const body = req.body as { status?: 'ACTIVE' | 'LOCKED' };
  if (body.status !== 'ACTIVE' && body.status !== 'LOCKED') {
    res.status(400).json({ message: 'Trạng thái tài khoản không hợp lệ.' });
    return;
  }
  const ok = foodSupplyRepository.updateUserStatus(targetId, body.status);
  if (!ok) {
    res.status(404).json({ message: 'Không tìm thấy tài khoản.' });
    return;
  }
  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: body.status === 'LOCKED' ? 'USER_LOCKED' : 'USER_UNLOCKED',
    entityType: 'users',
    entityId: targetId,
  });
  res.json({ id: targetId, status: body.status });
});

// ---------------- BOOTSTRAP, CATEGORIES & SCHOOLS ----------------
app.get('/api/bootstrap', (_req: Request, res: Response) => {
  res.json(foodSupplyRepository.getBootstrapData());
});

app.get('/api/categories', (_req: Request, res: Response) => {
  res.json(foodSupplyRepository.listCategories());
});

app.post('/api/categories', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'category:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền thêm danh mục thực phẩm.' });
    return;
  }
  try {
    const body = req.body as {
      code?: string;
      name?: string;
      storageTempMin?: number | null;
      storageTempMax?: number | null;
      minShelfLifeDays?: number;
      defaultUnit?: 'kg' | 'lít' | 'suất' | 'lô';
    };
    const code = sanitizeText(body.code, 32);
    const name = sanitizeText(body.name, 120);
    const allowedUnits = ['kg', 'lít', 'suất', 'lô'];
    if (!code || !name || !body.defaultUnit || !allowedUnits.includes(body.defaultUnit)) {
      res.status(400).json({ message: 'Vui lòng nhập mã, tên danh mục và đơn vị tính chuẩn.' });
      return;
    }
    const tMin = parseFiniteTemp(body.storageTempMin);
    const tMax = parseFiniteTemp(body.storageTempMax);
    if (tMin !== null && tMax !== null && tMin > tMax) {
      res.status(400).json({ message: 'Nhiệt độ tối thiểu không được lớn hơn nhiệt độ tối đa.' });
      return;
    }
    const created = foodSupplyRepository.createCategory({
      code,
      name,
      storageTempMin: tMin,
      storageTempMax: tMax,
      minShelfLifeDays: Math.max(1, Number(body.minShelfLifeDays ?? 1) || 1),
      defaultUnit: body.defaultUnit,
    });
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'CATEGORY_CREATED',
      entityType: 'food_categories',
      entityId: created.id,
      details: { code: created.code, name: created.name },
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể tạo danh mục thực phẩm.',
    });
  }
});

app.patch('/api/categories/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'category:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền sửa danh mục thực phẩm.' });
    return;
  }
  try {
    const body = req.body as {
      code?: string;
      name?: string;
      storageTempMin?: number | null;
      storageTempMax?: number | null;
      minShelfLifeDays?: number;
      defaultUnit?: 'kg' | 'lít' | 'suất' | 'lô';
    };
    const code = sanitizeText(body.code, 32);
    const name = sanitizeText(body.name, 120);
    const allowedUnits = ['kg', 'lít', 'suất', 'lô'];
    if (!code || !name || !body.defaultUnit || !allowedUnits.includes(body.defaultUnit)) {
      res.status(400).json({ message: 'Thông tin danh mục không hợp lệ.' });
      return;
    }
    const tMin = parseFiniteTemp(body.storageTempMin);
    const tMax = parseFiniteTemp(body.storageTempMax);
    if (tMin !== null && tMax !== null && tMin > tMax) {
      res.status(400).json({ message: 'Nhiệt độ tối thiểu không được lớn hơn nhiệt độ tối đa.' });
      return;
    }
    const updated = foodSupplyRepository.updateCategory(String(req.params.id), {
      code,
      name,
      storageTempMin: tMin,
      storageTempMax: tMax,
      minShelfLifeDays: Math.max(1, Number(body.minShelfLifeDays ?? 1) || 1),
      defaultUnit: body.defaultUnit,
    });
    if (!updated) {
      res.status(404).json({ message: 'Không tìm thấy danh mục.' });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể cập nhật danh mục.',
    });
  }
});

app.delete('/api/categories/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'category:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền xóa danh mục thực phẩm.' });
    return;
  }
  try {
    const ok = foodSupplyRepository.deleteCategory(String(req.params.id));
    if (!ok) {
      res.status(404).json({ message: 'Không tìm thấy danh mục.' });
      return;
    }
    res.status(204).send();
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể xóa danh mục.',
    });
  }
});

app.get('/api/schools', (_req: Request, res: Response) => {
  res.json(foodSupplyRepository.listSchools(true));
});

app.post('/api/schools', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'school:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền thêm trường học.' });
    return;
  }
  try {
    const body = req.body as {
      code?: string;
      name?: string;
      address?: string;
      district?: string;
      studentCount?: number;
      kitchenCapacity?: number;
    };
    const code = sanitizeText(body.code, 32);
    const name = sanitizeText(body.name, 200);
    const address = sanitizeText(body.address, 250);
    const district = sanitizeText(body.district, 100);
    if (!code || !name || !address || !district) {
      res.status(400).json({ message: 'Vui lòng nhập đầy đủ mã, tên trường, địa chỉ và quận/huyện.' });
      return;
    }
    const created = foodSupplyRepository.createSchool({
      code,
      name,
      address,
      district,
      studentCount: Math.max(1, Number(body.studentCount ?? 500) || 500),
      kitchenCapacity: Math.max(1, Number(body.kitchenCapacity ?? 600) || 600),
    });
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'SCHOOL_CREATED',
      entityType: 'schools',
      entityId: created.id,
      schoolId: created.id,
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể thêm trường học mới.',
    });
  }
});

app.patch('/api/schools/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'school:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền chỉnh sửa trường học.' });
    return;
  }
  const body = req.body as {
    name?: string;
    address?: string;
    district?: string;
    studentCount?: number;
    kitchenCapacity?: number;
    status?: 'ACTIVE' | 'INACTIVE';
  };
  const name = sanitizeText(body.name, 200);
  const address = sanitizeText(body.address, 250);
  const district = sanitizeText(body.district, 100);
  const status = body.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE';
  if (!name || !address || !district) {
    res.status(400).json({ message: 'Vui lòng nhập đủ tên trường, địa chỉ và quận/huyện.' });
    return;
  }
  const updated = foodSupplyRepository.updateSchool(String(req.params.id), {
    name,
    address,
    district,
    studentCount: Math.max(0, Number(body.studentCount ?? 500) || 0),
    kitchenCapacity: Math.max(0, Number(body.kitchenCapacity ?? 600) || 0),
    status,
  });
  if (!updated) {
    res.status(404).json({ message: 'Không tìm thấy trường học.' });
    return;
  }
  res.json(updated);
});

// ---------------- DASHBOARD & AI ANOMALIES ----------------
app.get('/api/dashboard', (req: Request, res: Response) => {
  const actor = getActor(res);
  const rawSchoolId = typeof req.query.schoolId === 'string' ? req.query.schoolId : null;
  const schoolId = scopedReadSchoolId(actor, rawSchoolId);
  res.json(foodSupplyRepository.getDashboardSummary(schoolId));
});

app.get('/api/ai/anomalies', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const supplierId = scopedReadSupplierId(
    actor,
    typeof req.query.supplierId === 'string' ? req.query.supplierId : undefined,
  );
  res.json(reportAndAiRepository.detectSupplyChainAnomalies({ schoolId, supplierId }));
});

// ---------------- BATCHES, AI, DELIVERY & KITCHEN ----------------
app.get('/api/batches', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (req.query.simulateError === 'true') {
    res.status(503).json({
      message: 'Giả lập lỗi kết nối API giám sát lô hàng (HTTP 503). Vui lòng thử lại.',
    });
    return;
  }

  const search = typeof req.query.search === 'string' ? sanitizeText(req.query.search, 120) : '';
  const status = typeof req.query.status === 'string' ? req.query.status : 'ALL';
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : 'ALL',
  );
  const supplierId = scopedReadSupplierId(
    actor,
    typeof req.query.supplierId === 'string' ? req.query.supplierId : 'ALL',
  );
  const aiAlertOnly = req.query.aiAlertOnly === 'true';
  const page = Math.max(1, Number(req.query.page ?? 1) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 6) || 6));

  res.json(
    foodSupplyRepository.listBatches({
      search,
      status,
      schoolId,
      supplierId,
      assignedDeliveryUserId: actor.role === 'DELIVERY_STAFF' ? actor.id : undefined,
      aiAlertOnly,
      page,
      pageSize,
    }),
  );
});

app.get('/api/batches/by-code/:code', (req: Request, res: Response) => {
  const actor = getActor(res);
  const found = foodSupplyRepository.getBatchByCode(String(req.params.code));
  if (!found) {
    res.status(404).json({ message: 'Không tìm thấy hồ sơ truy xuất cho mã lô này.' });
    return;
  }
  if (actor.schoolId && found.schoolId !== actor.schoolId) {
    res.status(403).json({ message: 'Lô hàng không thuộc phạm vi trường học của bạn.' });
    return;
  }
  if (actor.supplierId && found.supplierId !== actor.supplierId) {
    res.status(403).json({ message: 'Lô hàng không thuộc đơn vị cung ứng của bạn.' });
    return;
  }
  res.json(found);
});

app.post('/api/batches', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'batch:create')) {
    res.status(403).json({ message: 'Bạn không có quyền tạo lô hàng mới.' });
    return;
  }
  try {
    const body = req.body as Record<string, unknown>;
    const foodName = sanitizeText(body.foodName, 200);
    const categoryId = sanitizeText(body.categoryId, 64);
    const supplierId = actor.supplierId ?? sanitizeText(body.supplierId, 64);
    const schoolId = sanitizeText(body.schoolId, 64);
    const certificateNumber = sanitizeText(body.certificateNumber, 100);
    const expiryDate = sanitizeText(body.expiryDate, 40);
    const unit = sanitizeText(body.unit, 16) as 'kg' | 'lít' | 'suất' | 'lô';
    const quantity = parsePositiveNumber(body.quantity);
    const totalValueVnd = parsePositiveNumber(body.totalValueVnd);

    if (!assertWriteSupplierScope(actor, sanitizeText(body.supplierId, 64) || supplierId, res)) {
      return;
    }

    if (
      foodName.length < 2 ||
      !categoryId ||
      !supplierId ||
      !schoolId ||
      certificateNumber.length < 3 ||
      !expiryDate ||
      !['kg', 'lít', 'suất', 'lô'].includes(unit) ||
      quantity === null ||
      totalValueVnd === null
    ) {
      res.status(400).json({ message: 'Dữ liệu tạo lô hàng chưa đầy đủ hoặc không hợp lệ.' });
      return;
    }

    const expiryCheck = isValidFutureOrIsoDate(expiryDate);
    if (!expiryCheck.valid) {
      res.status(400).json({ message: 'Hạn sử dụng phải lớn hơn thời điểm xuất lô hiện tại.' });
      return;
    }

    const created = foodSupplyRepository.createBatch({
      foodName,
      categoryId,
      supplierId,
      schoolId,
      orderId: sanitizeText(body.orderId, 64) || null,
      assignedDeliveryUserId: sanitizeText(body.assignedDeliveryUserId, 64) || null,
      originLocation:
        sanitizeText(body.originLocation, 250) || 'Khai báo điện tử từ nhà cung cấp',
      quantity,
      unit,
      totalValueVnd: Math.round(totalValueVnd),
      temperatureC: parseFiniteTemp(body.temperatureC),
      expiryDate,
      certificateNumber,
      attachmentUrl: sanitizeText(body.attachmentUrl, 255) || null,
      ocrText: sanitizeText(body.ocrText, 2000) || undefined,
    });

    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'BATCH_CREATED',
      entityType: 'food_batches',
      entityId: created.id,
      schoolId: created.schoolId,
      details: { batchCode: created.batchCode, aiStatus: created.aiStatus },
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể lưu lô hàng mới.',
    });
  }
});

app.patch('/api/batches/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'batch:create')) {
    res.status(403).json({ message: 'Bạn không có quyền chỉnh sửa lô hàng.' });
    return;
  }
  const existing = foodSupplyRepository.getBatchById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy lô hàng.' });
    return;
  }
  if (!assertWriteSupplierScope(actor, existing.supplierId, res)) return;

  try {
    const body = req.body as Record<string, unknown>;
    const updated = foodSupplyRepository.updateBatch(existing.id, {
      foodName: body.foodName !== undefined ? sanitizeText(body.foodName, 200) : undefined,
      originLocation:
        body.originLocation !== undefined
          ? sanitizeText(body.originLocation, 250)
          : undefined,
      quantity:
        body.quantity !== undefined
          ? (parsePositiveNumber(body.quantity) ?? undefined)
          : undefined,
      totalValueVnd:
        body.totalValueVnd !== undefined
          ? (parsePositiveNumber(body.totalValueVnd) ?? undefined)
          : undefined,
      expiryDate:
        body.expiryDate !== undefined ? sanitizeText(body.expiryDate, 40) : undefined,
      certificateNumber:
        body.certificateNumber !== undefined
          ? sanitizeText(body.certificateNumber, 100)
          : undefined,
      attachmentUrl:
        body.attachmentUrl !== undefined
          ? sanitizeText(body.attachmentUrl, 255) || null
          : undefined,
      assignedDeliveryUserId:
        body.assignedDeliveryUserId !== undefined
          ? sanitizeText(body.assignedDeliveryUserId, 64) || null
          : undefined,
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể cập nhật lô hàng.',
    });
  }
});

app.post('/api/batches/:id/ocr-check', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['batch:create', 'batch:verify_ai'])) {
    res.status(403).json({ message: 'Bạn không có quyền chạy đối soát OCR chứng từ.' });
    return;
  }
  const existing = foodSupplyRepository.getBatchById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy lô hàng.' });
    return;
  }
  if (!assertWriteSupplierScope(actor, existing.supplierId, res)) return;

  const body = req.body as Record<string, unknown>;
  const updated = foodSupplyRepository.runBatchOcrCheck(existing.id, {
    ocrText: sanitizeText(body.ocrText, 3000) || undefined,
    extractedCertNumber: sanitizeText(body.extractedCertNumber, 100) || undefined,
    extractedHarvestDate: sanitizeText(body.extractedHarvestDate, 40) || undefined,
    extractedExpiryDate: sanitizeText(body.extractedExpiryDate, 40) || undefined,
    attachmentUrl: sanitizeText(body.attachmentUrl, 255) || undefined,
  });
  res.json(updated);
});

app.patch('/api/batches/:id/ai-decision', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'batch:verify_ai')) {
    res.status(403).json({ message: 'Bạn không có quyền phê duyệt đối soát chứng từ AI.' });
    return;
  }
  const body = req.body as {
    decision?: 'CONFIRM_VALID' | 'REQUEST_RECHECK';
    inspectorNote?: string;
  };
  if (body.decision !== 'CONFIRM_VALID' && body.decision !== 'REQUEST_RECHECK') {
    res.status(400).json({ message: 'Quyết định kiểm duyệt không hợp lệ.' });
    return;
  }

  const updated = foodSupplyRepository.updateBatchAiDecision(
    String(req.params.id),
    body.decision,
    actor.fullName,
    actor.id,
    sanitizeText(body.inspectorNote, 400),
  );
  if (!updated) {
    res.status(404).json({ message: 'Không tìm thấy lô hàng trong cơ sở dữ liệu.' });
    return;
  }
  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'BATCH_AI_REVIEWED',
    entityType: 'food_batches',
    entityId: updated.id,
    schoolId: updated.schoolId,
    details: { batchCode: updated.batchCode, decision: body.decision },
  });
  res.json(updated);
});

app.post('/api/batches/:id/delivery-log', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'delivery:update')) {
    res.status(403).json({ message: 'Bạn không có quyền cập nhật hành trình giao nhận.' });
    return;
  }
  const existing = foodSupplyRepository.getBatchById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy lô hàng.' });
    return;
  }
  if (!assertWriteSupplierScope(actor, existing.supplierId, res)) return;

  try {
    const body = req.body as Record<string, unknown>;
    const location = sanitizeText(body.location, 200);
    const temp = parseFiniteTemp(body.temperatureC);
    if (!location || temp === null) {
      res.status(400).json({ message: 'Vui lòng nhập vị trí hiện tại và nhiệt độ thùng lạnh hợp lệ.' });
      return;
    }

    const updated = foodSupplyRepository.addDeliveryCheckpoint(existing.id, {
      actorName: actor.fullName,
      vehiclePlate: actor.vehiclePlate ?? '29C-884.12',
      location,
      temperatureC: temp,
      notes: sanitizeText(body.notes, 300) || 'Vận chuyển bảo ôn an toàn.',
      arrivedAtSchool: Boolean(body.arrivedAtSchool),
      attachmentUrl: sanitizeText(body.attachmentUrl, 255) || null,
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể ghi nhật ký vận chuyển.',
    });
  }
});

app.post('/api/batches/:id/kitchen-receive', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'batch:receive')) {
    res.status(403).json({ message: 'Bạn không có quyền tiếp nhận lô hàng tại bếp ăn.' });
    return;
  }
  const existing = foodSupplyRepository.getBatchById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy lô hàng.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;

  try {
    const body = req.body as Record<string, unknown>;
    const measuredTempC = parseFiniteTemp(body.measuredTempC);
    if (measuredTempC === null || typeof body.accepted !== 'boolean') {
      res.status(400).json({
        message: 'Vui lòng nhập nhiệt độ đo kiểm thực tế và kết quả tiếp nhận.',
      });
      return;
    }

    const updated = foodSupplyRepository.receiveBatchAtKitchen(existing.id, {
      actorName: actor.fullName,
      warehouseId: sanitizeText(body.warehouseId, 64) || null,
      measuredTempC,
      accepted: body.accepted,
      notes:
        sanitizeText(body.notes, 400) ||
        (body.accepted
          ? 'Cảm quan tươi sạch, đủ niêm phong, đã lưu mẫu 24h.'
          : 'Không đạt yêu cầu cảm quan khi tiếp nhận.'),
      attachmentUrl: sanitizeText(body.attachmentUrl, 255) || null,
    });
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: body.accepted ? 'BATCH_KITCHEN_ACCEPTED' : 'BATCH_KITCHEN_REJECTED',
      entityType: 'food_batches',
      entityId: existing.id,
      schoolId: existing.schoolId,
      details: { batchCode: existing.batchCode, measuredTempC },
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể xử lý tiếp nhận tại bếp.',
    });
  }
});

app.delete('/api/batches/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'batch:delete')) {
    res.status(403).json({ message: 'Bạn không có quyền xóa lô hàng.' });
    return;
  }
  const existing = foodSupplyRepository.getBatchById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy lô hàng để xóa.' });
    return;
  }
  foodSupplyRepository.deleteBatch(existing.id);
  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'BATCH_DELETED',
    entityType: 'food_batches',
    entityId: existing.id,
    schoolId: existing.schoolId,
    details: { batchCode: existing.batchCode },
  });
  res.status(204).send();
});

// ---------------- ORDERS ----------------
app.get('/api/orders', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const supplierId = scopedReadSupplierId(
    actor,
    typeof req.query.supplierId === 'string' ? req.query.supplierId : undefined,
  );
  res.json(foodSupplyRepository.listOrders({ schoolId, supplierId }));
});

app.post('/api/orders', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'order:create')) {
    res.status(403).json({ message: 'Bạn không có quyền tạo đơn đặt hàng thực phẩm.' });
    return;
  }
  try {
    const body = req.body as {
      schoolId?: string;
      supplierId?: string;
      deliveryDate?: string;
      itemCount?: number;
      totalAmountVnd?: number;
      notes?: string;
      items?: Array<{
        categoryId?: string | null;
        foodName?: string;
        quantity?: number;
        unit?: 'kg' | 'lít' | 'suất' | 'lô';
        unitPriceVnd?: number;
      }>;
    };
    const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
    const supplierId = sanitizeText(body.supplierId, 64);
    const deliveryDate = sanitizeText(body.deliveryDate, 40);

    if (!assertWriteSchoolScope(actor, sanitizeText(body.schoolId, 64) || schoolId, res)) {
      return;
    }

    const parsedItems = (body.items ?? [])
      .map((it) => ({
        categoryId: sanitizeText(it.categoryId, 64) || null,
        foodName: sanitizeText(it.foodName, 180),
        quantity: parsePositiveNumber(it.quantity) ?? 0,
        unit: (['kg', 'lít', 'suất', 'lô'].includes(String(it.unit))
          ? it.unit
          : 'kg') as 'kg' | 'lít' | 'suất' | 'lô',
        unitPriceVnd: parseNonNegativeNumber(it.unitPriceVnd) ?? 0,
      }))
      .filter((it) => it.foodName.length > 0 && it.quantity > 0);

    if (
      !schoolId ||
      !supplierId ||
      !deliveryDate ||
      (parsedItems.length === 0 && (!body.itemCount || !body.totalAmountVnd))
    ) {
      res.status(400).json({ message: 'Vui lòng nhập đầy đủ nhà cung cấp, ngày giao và danh sách mặt hàng.' });
      return;
    }

    const created = foodSupplyRepository.createOrder({
      schoolId,
      supplierId,
      deliveryDate,
      itemCount: Number(body.itemCount ?? parsedItems.length),
      totalAmountVnd: Number(body.totalAmountVnd ?? 0),
      notes: sanitizeText(body.notes, 300),
      items: parsedItems,
    });
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'ORDER_CREATED',
      entityType: 'purchase_orders',
      entityId: created.id,
      schoolId: created.schoolId,
      details: { orderCode: created.orderCode, totalAmountVnd: created.totalAmountVnd },
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể tạo đơn đặt hàng.',
    });
  }
});

app.patch('/api/orders/:id/status', (req: Request, res: Response) => {
  const actor = getActor(res);
  const body = req.body as { status?: PurchaseOrderDto['status'] };
  const nextStatus = body.status;
  const allowed: Array<PurchaseOrderDto['status']> = [
    'PENDING',
    'APPROVED',
    'DELIVERING',
    'COMPLETED',
    'REJECTED',
  ];
  if (!nextStatus || !allowed.includes(nextStatus)) {
    res.status(400).json({ message: 'Trạng thái đơn hàng không hợp lệ.' });
    return;
  }

  // Permission enforcement per target transition
  if (nextStatus === 'APPROVED' || nextStatus === 'REJECTED') {
    if (!hasPermission(actor, 'order:approve')) {
      res.status(403).json({ message: 'Bạn không có quyền phê duyệt hoặc từ chối đơn hàng.' });
      return;
    }
  } else if (nextStatus === 'DELIVERING') {
    if (!hasPermission(actor, 'order:dispatch')) {
      res.status(403).json({ message: 'Bạn không có quyền xác nhận xuất kho giao đơn hàng.' });
      return;
    }
  } else if (nextStatus === 'COMPLETED') {
    if (!hasAnyPermission(actor, ['batch:receive', 'order:approve'])) {
      res.status(403).json({ message: 'Bạn không có quyền hoàn tất đơn hàng.' });
      return;
    }
  } else {
    res.status(400).json({ message: 'Không hỗ trợ quay ngược về trạng thái chờ duyệt.' });
    return;
  }

  const existing = foodSupplyRepository.getOrderById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy đơn hàng.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;
  if (!assertWriteSupplierScope(actor, existing.supplierId, res)) return;

  try {
    const updated = foodSupplyRepository.updateOrderStatus(existing.id, nextStatus);
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'ORDER_STATUS_CHANGED',
      entityType: 'purchase_orders',
      entityId: existing.id,
      schoolId: existing.schoolId,
      details: { orderCode: existing.orderCode, from: existing.status, to: nextStatus },
    });
    res.json(updated);
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Không thể cập nhật đơn hàng.';
    res.status(400).json({ message: msg.replace(/^(INVALID_TRANSITION|NOT_FOUND):\s*/, '') });
  }
});

// ---------------- SUPPLIERS ----------------
app.get('/api/suppliers', (_req: Request, res: Response) => {
  res.json(foodSupplyRepository.listSuppliers());
});

app.post('/api/suppliers', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'supplier:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền thêm nhà cung cấp.' });
    return;
  }
  try {
    const body = req.body as {
      code?: string;
      name?: string;
      taxCode?: string;
      address?: string;
      phone?: string;
      certificationsDetail?: SupplierCertDetailDto[];
    };
    const code = sanitizeText(body.code, 32);
    const name = sanitizeText(body.name, 200);
    const taxCode = sanitizeText(body.taxCode, 32);
    const address = sanitizeText(body.address, 250);
    const phone = sanitizeText(body.phone, 32);
    if (!code || !name || !taxCode || !address || !phone) {
      res.status(400).json({ message: 'Vui lòng nhập đầy đủ mã, tên, MST, địa chỉ và SĐT nhà cung cấp.' });
      return;
    }
    const certs: SupplierCertDetailDto[] = Array.isArray(body.certificationsDetail)
      ? body.certificationsDetail
          .map((c) => ({
            name: sanitizeText(c.name, 80),
            code: sanitizeText(c.code, 80) || 'ATTP',
            expiryDate: sanitizeText(c.expiryDate, 20) || '2027-12-31',
          }))
          .filter((c) => c.name.length > 0)
      : [{ name: 'VSATTP', code: 'ATTP-MOI', expiryDate: '2027-12-31' }];

    const created = foodSupplyRepository.createSupplier({
      code,
      name,
      taxCode,
      address,
      phone,
      certificationsDetail: certs,
    });
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'SUPPLIER_CREATED',
      entityType: 'suppliers',
      entityId: created.id,
      details: { code: created.code, name: created.name },
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể tạo nhà cung cấp (có thể trùng mã hoặc MST).',
    });
  }
});

app.patch('/api/suppliers/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'supplier:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền chỉnh sửa hồ sơ nhà cung cấp.' });
    return;
  }
  try {
    const body = req.body as {
      name?: string;
      taxCode?: string;
      address?: string;
      phone?: string;
      certificationsDetail?: SupplierCertDetailDto[];
      status?: 'ACTIVE' | 'WARNING' | 'SUSPENDED';
    };
    const name = sanitizeText(body.name, 200);
    const taxCode = sanitizeText(body.taxCode, 32);
    const address = sanitizeText(body.address, 250);
    const phone = sanitizeText(body.phone, 32);
    if (!name || !taxCode || !address || !phone) {
      res.status(400).json({ message: 'Thông tin hồ sơ nhà cung cấp không hợp lệ.' });
      return;
    }
    const certs: SupplierCertDetailDto[] = Array.isArray(body.certificationsDetail)
      ? body.certificationsDetail
          .map((c) => ({
            name: sanitizeText(c.name, 80),
            code: sanitizeText(c.code, 80) || 'ATTP',
            expiryDate: sanitizeText(c.expiryDate, 20) || '2027-12-31',
          }))
          .filter((c) => c.name.length > 0)
      : [];

    const updated = foodSupplyRepository.updateSupplier(String(req.params.id), {
      name,
      taxCode,
      address,
      phone,
      certificationsDetail: certs,
      status: body.status,
    });
    if (!updated) {
      res.status(404).json({ message: 'Không tìm thấy nhà cung cấp.' });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể cập nhật nhà cung cấp.',
    });
  }
});

app.patch('/api/suppliers/:id/status', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'supplier:manage')) {
    res.status(403).json({ message: 'Bạn không có quyền cập nhật trạng thái nhà cung cấp.' });
    return;
  }
  const body = req.body as { status?: 'ACTIVE' | 'WARNING' | 'SUSPENDED' };
  if (body.status !== 'ACTIVE' && body.status !== 'WARNING' && body.status !== 'SUSPENDED') {
    res.status(400).json({ message: 'Trạng thái nhà cung cấp không hợp lệ.' });
    return;
  }
  const ok = foodSupplyRepository.updateSupplierStatus(String(req.params.id), body.status);
  if (!ok) {
    res.status(404).json({ message: 'Không tìm thấy nhà cung cấp.' });
    return;
  }
  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'SUPPLIER_STATUS_CHANGED',
    entityType: 'suppliers',
    entityId: String(req.params.id),
    details: { status: body.status },
  });
  res.json({ id: req.params.id, status: body.status });
});

// ---------------- WAREHOUSES & INVENTORY ----------------
app.get('/api/warehouses', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  res.json(foodSupplyRepository.listWarehouses(schoolId));
});

app.post('/api/warehouses', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['warehouse:check', 'school:manage'])) {
    res.status(403).json({ message: 'Bạn không có quyền tạo điểm kho mới.' });
    return;
  }
  try {
    const body = req.body as Record<string, unknown>;
    const code = sanitizeText(body.code, 32);
    const name = sanitizeText(body.name, 150);
    const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
    const storageType = sanitizeText(body.storageType, 20) as
      | 'COLD'
      | 'DRY'
      | 'SAMPLE_24H';
    if (!assertWriteSchoolScope(actor, sanitizeText(body.schoolId, 64) || schoolId, res)) {
      return;
    }
    if (
      !code ||
      !name ||
      !schoolId ||
      !['COLD', 'DRY', 'SAMPLE_24H'].includes(storageType)
    ) {
      res.status(400).json({ message: 'Vui lòng nhập đủ mã kho, tên kho, trường và loại kho.' });
      return;
    }
    const created = foodSupplyRepository.createWarehouse({
      code,
      name,
      schoolId,
      storageType,
      currentTempC: parseFiniteTemp(body.currentTempC) ?? (storageType === 'DRY' ? 22 : 3.5),
      humidityPercent: parseNonNegativeNumber(body.humidityPercent) ?? 62,
      managerName: sanitizeText(body.managerName, 120) || actor.fullName,
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể tạo kho mới.',
    });
  }
});

app.patch('/api/warehouses/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['warehouse:check', 'school:manage'])) {
    res.status(403).json({ message: 'Bạn không có quyền sửa thông tin kho.' });
    return;
  }
  const existing = foodSupplyRepository.getWarehouseById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy kho hàng.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;

  const body = req.body as Record<string, unknown>;
  const name = sanitizeText(body.name, 150) || existing.name;
  const storageType = (['COLD', 'DRY', 'SAMPLE_24H'].includes(String(body.storageType))
    ? body.storageType
    : existing.storageType) as 'COLD' | 'DRY' | 'SAMPLE_24H';
  const managerName = sanitizeText(body.managerName, 120) || existing.managerName;

  const updated = foodSupplyRepository.updateWarehouse(existing.id, {
    name,
    storageType,
    managerName,
  });
  res.json(updated);
});

app.patch('/api/warehouses/:id/check', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'warehouse:check')) {
    res.status(403).json({ message: 'Bạn không có quyền ghi nhật ký nhiệt độ kho.' });
    return;
  }
  const existing = foodSupplyRepository.getWarehouseById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy kho hàng.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;

  const body = req.body as Record<string, unknown>;
  const currentTempC = parseFiniteTemp(body.currentTempC);
  const humidityPercent = parseNonNegativeNumber(body.humidityPercent);
  if (currentTempC === null || humidityPercent === null || humidityPercent > 100) {
    res.status(400).json({ message: 'Vui lòng nhập nhiệt độ và độ ẩm kiểm tra kho hợp lệ.' });
    return;
  }
  const updated = foodSupplyRepository.updateWarehouseCheck(existing.id, {
    currentTempC,
    humidityPercent,
    managerName: actor.fullName,
    notes: sanitizeText(body.notes, 250) || undefined,
  });
  res.json(updated);
});

app.get('/api/warehouses/:id/logs', (req: Request, res: Response) => {
  const actor = getActor(res);
  const existing = foodSupplyRepository.getWarehouseById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy kho hàng.' });
    return;
  }
  if (actor.schoolId && existing.schoolId !== actor.schoolId) {
    res.status(403).json({ message: 'Kho hàng không thuộc phạm vi trường của bạn.' });
    return;
  }
  res.json(foodSupplyRepository.listWarehouseCheckLogs(existing.id));
});

app.get('/api/inventory/stock', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const warehouseId =
    typeof req.query.warehouseId === 'string' ? req.query.warehouseId : undefined;
  res.json({
    stock: foodSupplyRepository.listInventoryStockFefo({ schoolId, warehouseId }),
    movements: foodSupplyRepository.listInventoryMovements(schoolId),
  });
});

app.post('/api/inventory/issue', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['warehouse:check', 'batch:receive'])) {
    res.status(403).json({ message: 'Bạn không có quyền xuất kho chế biến.' });
    return;
  }
  try {
    const body = req.body as {
      batchId?: string;
      quantity?: number;
      notes?: string;
    };
    const batchId = sanitizeText(body.batchId, 64);
    const quantity = parsePositiveNumber(body.quantity);
    if (!batchId || quantity === null) {
      res.status(400).json({ message: 'Vui lòng chọn lô hàng và nhập số lượng xuất nấu > 0.' });
      return;
    }
    const batch = foodSupplyRepository.getBatchById(batchId);
    if (!batch) {
      res.status(404).json({ message: 'Không tìm thấy lô hàng.' });
      return;
    }
    if (!assertWriteSchoolScope(actor, batch.schoolId, res)) return;

    const result = foodSupplyRepository.issueInventoryForCooking({
      batchId,
      quantity,
      actorName: actor.fullName,
      notes: sanitizeText(body.notes, 250) || undefined,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể xuất kho.',
    });
  }
});

// ---------------- MENUS, NOTIFICATIONS & PARENT PORTAL ----------------
app.post('/api/menus', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['menu:edit', 'menu:publish'])) {
    res.status(403).json({ message: 'Bạn không có quyền khởi tạo hoặc chỉnh sửa thực đơn.' });
    return;
  }
  try {
    const body = req.body as Record<string, unknown>;
    const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
    if (!assertWriteSchoolScope(actor, sanitizeText(body.schoolId, 64) || schoolId, res)) {
      return;
    }
    const menuDate = sanitizeText(body.menuDate, 32) || new Date().toISOString().slice(0, 10);
    const gradeGroup = sanitizeText(body.gradeGroup, 100) || 'Khối Bán trú';
    const totalServings = Math.max(1, Number(body.totalServings ?? 1000) || 1000);
    const status =
      body.status === 'PUBLISHED' && hasPermission(actor, 'menu:publish')
        ? 'PUBLISHED'
        : body.status === 'DRAFT'
          ? 'DRAFT'
          : undefined;

    const result = foodSupplyRepository.upsertDailyMenu({
      schoolId,
      menuDate,
      gradeGroup,
      totalServings,
      kitchenSupervisor: actor.fullName,
      dispatchTime: sanitizeText(body.dispatchTime, 16) || undefined,
      sampleCabinetTempC: parseFiniteTemp(body.sampleCabinetTempC),
      mealPhotoUrl: sanitizeText(body.mealPhotoUrl, 255) || undefined,
      status,
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể lưu thông tin thực đơn.',
    });
  }
});

app.patch('/api/menus/:id/status', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'menu:publish')) {
    res.status(403).json({ message: 'Chỉ Ban giám hiệu mới có quyền phê duyệt & công bố thực đơn.' });
    return;
  }
  const body = req.body as { status?: 'DRAFT' | 'PUBLISHED' };
  if (body.status !== 'DRAFT' && body.status !== 'PUBLISHED') {
    res.status(400).json({ message: 'Trạng thái thực đơn không hợp lệ.' });
    return;
  }
  const menuSchoolId = foodSupplyRepository.getMenuSchoolId(String(req.params.id));
  if (!menuSchoolId) {
    res.status(404).json({ message: 'Không tìm thấy thực đơn.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, menuSchoolId, res)) return;

  const updated = foodSupplyRepository.updateMenuStatus(
    String(req.params.id),
    body.status,
  );
  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: body.status === 'PUBLISHED' ? 'MENU_PUBLISHED' : 'MENU_DRAFTED',
    entityType: 'daily_menus',
    entityId: String(req.params.id),
    schoolId: menuSchoolId,
  });
  res.json(updated);
});

app.post('/api/menus/dishes', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['menu:edit', 'menu:publish'])) {
    res.status(403).json({ message: 'Bạn không có quyền thêm món ăn vào thực đơn.' });
    return;
  }
  try {
    const body = req.body as {
      schoolId?: string;
      menuDate?: string;
      name?: string;
      mealPeriod?: 'Bữa trưa' | 'Bữa phụ chiều';
      calories?: number;
      proteinG?: number;
      carbsG?: number;
      fatG?: number;
      description?: string;
      imageUrl?: string | null;
      batchId?: string;
      batchIds?: string[];
    };
    const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
    if (!assertWriteSchoolScope(actor, sanitizeText(body.schoolId, 64) || schoolId, res)) {
      return;
    }
    const name = sanitizeText(body.name, 180);
    const batchIds = Array.isArray(body.batchIds)
      ? body.batchIds.map((id) => sanitizeText(id, 64)).filter(Boolean)
      : body.batchId
        ? [sanitizeText(body.batchId, 64)]
        : [];

    if (
      !schoolId ||
      !name ||
      (body.mealPeriod !== 'Bữa trưa' && body.mealPeriod !== 'Bữa phụ chiều') ||
      batchIds.length === 0
    ) {
      res.status(400).json({
        message: 'Vui lòng nhập tên món, bữa ăn và chọn ít nhất 1 lô nguyên liệu.',
      });
      return;
    }
    const menuData = foodSupplyRepository.addDishToSchoolMenu({
      schoolId,
      menuDate: sanitizeText(body.menuDate, 32) || undefined,
      kitchenSupervisor: actor.fullName,
      name,
      mealPeriod: body.mealPeriod,
      calories: Math.max(10, Number(body.calories ?? 350) || 350),
      proteinG: Math.max(0, Number(body.proteinG ?? 18) || 18),
      carbsG: Math.max(0, Number(body.carbsG ?? 40) || 40),
      fatG: Math.max(0, Number(body.fatG ?? 9) || 9),
      description:
        sanitizeText(body.description, 350) ||
        'Chế biến từ nguyên liệu đã kiểm thực 3 bước.',
      imageUrl: sanitizeText(body.imageUrl, 255) || null,
      batchIds,
    });
    res.status(201).json(menuData);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể thêm món vào thực đơn.',
    });
  }
});

app.patch('/api/menus/dishes/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['menu:edit', 'menu:publish'])) {
    res.status(403).json({ message: 'Bạn không có quyền chỉnh sửa món ăn.' });
    return;
  }
  const body = req.body as Record<string, unknown>;
  const name = sanitizeText(body.name, 180);
  const mealPeriod =
    body.mealPeriod === 'Bữa phụ chiều' ? 'Bữa phụ chiều' : 'Bữa trưa';
  if (!name) {
    res.status(400).json({ message: 'Tên món ăn không được để trống.' });
    return;
  }
  const batchIds = Array.isArray(body.batchIds)
    ? (body.batchIds as unknown[]).map((id) => sanitizeText(id, 64)).filter(Boolean)
    : undefined;

  const updated = foodSupplyRepository.updateDish(String(req.params.id), {
    name,
    mealPeriod,
    calories: Math.max(10, Number(body.calories ?? 350) || 350),
    proteinG: Math.max(0, Number(body.proteinG ?? 18) || 0),
    carbsG: Math.max(0, Number(body.carbsG ?? 40) || 0),
    fatG: Math.max(0, Number(body.fatG ?? 9) || 0),
    description: sanitizeText(body.description, 350) || 'Chế biến đạt chuẩn bán trú.',
    imageUrl: sanitizeText(body.imageUrl, 255) || null,
    batchIds,
  });
  if (!updated) {
    res.status(404).json({ message: 'Không tìm thấy món ăn.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, updated.schoolId, res)) return;
  res.json(updated);
});

app.delete('/api/menus/dishes/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['menu:edit', 'menu:publish'])) {
    res.status(403).json({ message: 'Bạn không có quyền xóa món ăn.' });
    return;
  }
  const deleted = foodSupplyRepository.deleteDish(String(req.params.id));
  if (!deleted) {
    res.status(404).json({ message: 'Không tìm thấy món ăn.' });
    return;
  }
  res.status(204).send();
});

app.post('/api/notifications', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'notification:create')) {
    res.status(403).json({ message: 'Bạn không có quyền phát hành thông báo phụ huynh.' });
    return;
  }
  const body = req.body as {
    schoolId?: string;
    title?: string;
    message?: string;
    severity?: 'INFO' | 'GOOD' | 'ALERT';
  };
  const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
  if (!assertWriteSchoolScope(actor, sanitizeText(body.schoolId, 64) || schoolId, res)) {
    return;
  }
  const title = sanitizeText(body.title, 180);
  const message = sanitizeText(body.message, 600);
  if (!schoolId || !title || !message) {
    res.status(400).json({ message: 'Vui lòng nhập tiêu đề và nội dung thông báo phụ huynh.' });
    return;
  }
  const severity =
    body.severity === 'GOOD' || body.severity === 'ALERT' ? body.severity : 'INFO';
  const created = foodSupplyRepository.createParentNotification({
    schoolId,
    title,
    message,
    severity,
  });
  res.status(201).json(created);
});

app.post('/api/notifications/:id/read', (req: Request, res: Response) => {
  const actor = getActor(res);
  foodSupplyRepository.markNotificationRead(String(req.params.id), actor.id);
  res.status(204).send();
});

app.get('/api/parent-portal', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const menuDate =
    typeof req.query.menuDate === 'string' ? req.query.menuDate : undefined;
  const includeDrafts =
    actor.role === 'SCHOOL_ADMIN' ||
    actor.role === 'KITCHEN_STAFF' ||
    actor.role === 'REGULATOR' ||
    actor.role === 'SYSTEM_ADMIN';

  res.json(
    foodSupplyRepository.getParentPortalData({
      schoolId,
      menuDate,
      userId: actor.id,
      includeDrafts,
    }),
  );
});

app.post('/api/parent-portal/feedback', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'feedback:submit')) {
    res.status(403).json({ message: 'Chỉ tài khoản Phụ huynh mới được gửi đánh giá bữa ăn.' });
    return;
  }
  const body = req.body as {
    menuId?: string;
    rating?: number;
    comment?: string;
  };
  const menuId = sanitizeText(body.menuId, 64);
  const comment = sanitizeText(body.comment, 500);
  const rating = Number(body.rating);

  if (!menuId || !Number.isInteger(rating) || rating < 1 || rating > 5 || comment.length < 5) {
    res.status(400).json({
      message: 'Vui lòng chọn số sao (1–5) và nhập nội dung phản hồi tối thiểu 5 ký tự.',
    });
    return;
  }

  const menuSchoolId = foodSupplyRepository.getMenuSchoolId(menuId);
  if (!menuSchoolId) {
    res.status(404).json({ message: 'Không tìm thấy thực đơn cần đánh giá.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, menuSchoolId, res)) return;

  // Enforce authenticated actor identity (prevent parentName spoofing!)
  const parentDisplay = actor.childClassInfo
    ? `${actor.fullName} (${actor.childClassInfo})`
    : actor.fullName;

  const feedback = foodSupplyRepository.createParentFeedback({
    menuId,
    parentUserId: actor.id,
    parentName: parentDisplay,
    rating,
    comment,
  });
  res.status(201).json(feedback);
});

app.post('/api/parent-portal/feedback/:id/reply', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'feedback:reply')) {
    res.status(403).json({ message: 'Bạn không có quyền phản hồi góp ý của phụ huynh.' });
    return;
  }
  const body = req.body as { replyText?: string };
  const replyText = sanitizeText(body.replyText, 500);
  if (replyText.length < 3) {
    res.status(400).json({ message: 'Vui lòng nhập nội dung phản hồi từ nhà trường/bếp ăn.' });
    return;
  }
  const result = foodSupplyRepository.replyToParentFeedback(
    String(req.params.id),
    replyText,
    `${actor.fullName} (${actor.roleLabel})`,
  );
  if (!result) {
    res.status(404).json({ message: 'Không tìm thấy góp ý của phụ huynh.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, result.schoolId, res)) return;
  res.json(result.feedback);
});

// ---------------- REPORTS & AUDIT LOGS ----------------
app.get('/api/reports/summary', (req: Request, res: Response) => {
  const actor = getActor(res);
  const fromDate =
    typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined;
  const toDate =
    typeof req.query.toDate === 'string' ? req.query.toDate : undefined;
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const supplierId = scopedReadSupplierId(
    actor,
    typeof req.query.supplierId === 'string' ? req.query.supplierId : undefined,
  );
  res.json(
    reportAndAiRepository.getInterAgencyReport({
      fromDate,
      toDate,
      schoolId,
      supplierId,
    }),
  );
});

app.get('/api/reports/export', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'report:export')) {
    res.status(403).json({ message: 'Bạn không có quyền xuất tệp báo cáo liên ngành.' });
    return;
  }
  const fromDate =
    typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined;
  const toDate =
    typeof req.query.toDate === 'string' ? req.query.toDate : undefined;
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const supplierId = scopedReadSupplierId(
    actor,
    typeof req.query.supplierId === 'string' ? req.query.supplierId : undefined,
  );
  const report = reportAndAiRepository.getInterAgencyReport({
    fromDate,
    toDate,
    schoolId,
    supplierId,
  });
  const csv = reportAndAiRepository.buildReportCsvUtf8Bom(report);
  const fileTag = `${report.fromDate}_${report.toDate}`;

  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'REPORT_EXPORTED',
    entityType: 'reports',
    schoolId: schoolId === 'ALL' ? null : schoolId,
    details: { fromDate: report.fromDate, toDate: report.toDate, rows: report.totalBatches },
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="bao-cao-attp-fo-${fileTag}.csv"`,
  );
  res.send(csv);
});

app.get('/api/audit-logs', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'audit:read')) {
    res.status(403).json({ message: 'Bạn không có quyền xem nhật ký kiểm toán hệ thống.' });
    return;
  }
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const limit = Number(req.query.limit ?? 60) || 60;
  res.json(foodSupplyRepository.listAuditLogs({ schoolId, limit }));
});

if (process.env.FO_DISABLE_LISTEN !== '1') {
  app.listen(PORT, () => {
    console.log(`[FO Backend API] Running at http://localhost:${PORT}`);
    console.log(`[FO Backend API] Connected to SQLite DB: ${getDbPath()}`);
  });
}
