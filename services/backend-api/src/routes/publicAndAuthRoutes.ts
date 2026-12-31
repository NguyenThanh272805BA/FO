import express, { type Request, type Response, Router } from 'express';
import {
  checkLoginRateLimit,
  recordLoginFailure,
  resetLoginAttempts,
} from '../auth/rateLimit.js';
import { clearSessionCookie, setSessionCookie } from '../auth/session.js';
import { sanitizeText } from '../auth/validation.js';
import { getDbPath, PUBLIC_UPLOADS_DIR } from '../db/connection.js';
import {
  getActor,
  hasAnyPermission,
  requireAuth,
  resolveActor,
} from '../middleware/authMiddleware.js';
import { foodSupplyRepository } from '../repositories/foodSupplyRepository.js';
import {
  getUploadedFileMetadata,
  resolvePrivateUploadPath,
  saveBase64Upload,
  type UploadCategory,
  type UploadVisibility,
} from '../services/uploadService.js';

export const publicRoutes = Router();
export const protectedAuthAndUploadRoutes = Router();

// Public static meal photos only (/uploads/public/*)
publicRoutes.use('/uploads/public', express.static(PUBLIC_UPLOADS_DIR, { maxAge: '1d' }));

// Protected private documents & invoices (/uploads/private/:storedName)
publicRoutes.get('/uploads/private/:storedName', (req: Request, res: Response) => {
  const actor = resolveActor(req);
  if (!actor) {
    res.status(401).json({
      message: 'Vui lòng đăng nhập để xem chứng từ hoặc hóa đơn nội bộ.',
    });
    return;
  }

  // Parents cannot download internal invoices/certificates with pricing or tax info
  if (actor.role === 'PARENT') {
    res.status(403).json({
      message: 'Tài khoản phụ huynh không có quyền tải chứng từ nội bộ của nhà cung cấp/bếp ăn.',
    });
    return;
  }

  const storedName = String(req.params.storedName ?? '');
  const meta = getUploadedFileMetadata(storedName);
  if (meta) {
    if (actor.schoolId && meta.schoolId && actor.schoolId !== meta.schoolId) {
      res.status(403).json({ message: 'Tệp chứng từ không thuộc phạm vi trường học của bạn.' });
      return;
    }
    if (actor.supplierId && meta.supplierId && actor.supplierId !== meta.supplierId) {
      res.status(403).json({ message: 'Tệp chứng từ không thuộc phạm vi nhà cung cấp của bạn.' });
      return;
    }
  }

  const filePath = resolvePrivateUploadPath(storedName);
  if (!filePath) {
    res.status(404).json({ message: 'Không tìm thấy tệp chứng từ.' });
    return;
  }

  if (meta?.mimeType) {
    res.setHeader('Content-Type', meta.mimeType);
  }
  res.setHeader('Cache-Control', 'private, max-age=3600');
  res.sendFile(filePath);
});

// ---------------- PUBLIC HEALTH & QR TRACE ----------------
publicRoutes.get('/api/health', (_req: Request, res: Response) => {
  res.json({
    status: 'ok',
    database: getDbPath(),
    timestamp: new Date().toISOString(),
  });
});

publicRoutes.get('/api/public/trace/:code', (req: Request, res: Response) => {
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
publicRoutes.post('/api/auth/login', (req: Request, res: Response) => {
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

publicRoutes.post('/api/auth/logout', (_req: Request, res: Response) => {
  clearSessionCookie(res);
  res.status(204).send();
});

publicRoutes.get('/api/auth/me', (req: Request, res: Response) => {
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

// ---------------- PROTECTED AUTH & FILE UPLOADS ----------------
protectedAuthAndUploadRoutes.use(requireAuth);

protectedAuthAndUploadRoutes.post('/auth/change-password', (req: Request, res: Response) => {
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

protectedAuthAndUploadRoutes.post('/uploads', (req: Request, res: Response) => {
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
      'school:manage',
      'user:manage',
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
      visibility?: UploadVisibility;
      category?: UploadCategory;
    };
    const fileName = sanitizeText(body.fileName, 120) || 'upload.bin';
    if (!body.base64Data || typeof body.base64Data !== 'string') {
      res.status(400).json({ message: 'Thiếu dữ liệu tệp tải lên.' });
      return;
    }

    const validCategories: readonly UploadCategory[] = [
      'MEAL_PHOTO',
      'DOCUMENT',
      'DELIVERY_PROOF',
      'INSPECTION',
    ];
    const category: UploadCategory =
      body.category && validCategories.includes(body.category)
        ? body.category
        : 'DOCUMENT';
    const visibility: UploadVisibility =
      body.visibility === 'PUBLIC' || body.visibility === 'PRIVATE'
        ? body.visibility
        : category === 'MEAL_PHOTO'
          ? 'PUBLIC'
          : 'PRIVATE';

    const saved = saveBase64Upload({
      fileName,
      mimeType: body.mimeType,
      base64Data: body.base64Data,
      visibility,
      category,
      uploadedByUserId: actor.id,
      schoolId: actor.schoolId,
      supplierId: actor.supplierId,
    });
    res.status(201).json(saved);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể lưu tệp tải lên.',
    });
  }
});
