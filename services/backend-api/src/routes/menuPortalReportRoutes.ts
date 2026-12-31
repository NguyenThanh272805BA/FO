import { type Request, type Response, Router } from 'express';
import { parseFiniteTemp, sanitizeText } from '../auth/validation.js';
import {
  assertWriteSchoolScope,
  getActor,
  hasAnyPermission,
  hasPermission,
  scopedReadSchoolId,
  scopedReadSupplierId,
} from '../middleware/authMiddleware.js';
import { foodSupplyRepository } from '../repositories/foodSupplyRepository.js';
import { reportAndAiRepository } from '../repositories/reportAndAiRepository.js';

export const menuPortalReportRoutes = Router();

// ---------------- MENUS, NOTIFICATIONS & PARENT PORTAL ----------------
menuPortalReportRoutes.post('/menus', (req: Request, res: Response) => {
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

menuPortalReportRoutes.patch('/menus/:id/status', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'menu:publish')) {
    res.status(403).json({
      message: 'Chỉ Ban giám hiệu mới có quyền phê duyệt & công bố thực đơn.',
    });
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

  const updated = foodSupplyRepository.updateMenuStatus(String(req.params.id), body.status);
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

menuPortalReportRoutes.post('/menus/dishes', (req: Request, res: Response) => {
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

menuPortalReportRoutes.patch('/menus/dishes/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['menu:edit', 'menu:publish'])) {
    res.status(403).json({ message: 'Bạn không có quyền chỉnh sửa món ăn.' });
    return;
  }
  const dishId = String(req.params.id);
  const dishSchoolId = foodSupplyRepository.getDishSchoolId(dishId);
  if (!dishSchoolId) {
    res.status(404).json({ message: 'Không tìm thấy món ăn.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, dishSchoolId, res)) return;

  const body = req.body as Record<string, unknown>;
  const name = sanitizeText(body.name, 180);
  const mealPeriod = body.mealPeriod === 'Bữa phụ chiều' ? 'Bữa phụ chiều' : 'Bữa trưa';
  if (!name) {
    res.status(400).json({ message: 'Tên món ăn không được để trống.' });
    return;
  }
  const batchIds = Array.isArray(body.batchIds)
    ? (body.batchIds as unknown[]).map((id) => sanitizeText(id, 64)).filter(Boolean)
    : undefined;

  const updated = foodSupplyRepository.updateDish(dishId, {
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
  res.json(updated);
});

menuPortalReportRoutes.delete('/menus/dishes/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['menu:edit', 'menu:publish'])) {
    res.status(403).json({ message: 'Bạn không có quyền xóa món ăn.' });
    return;
  }
  const dishId = String(req.params.id);
  const dishSchoolId = foodSupplyRepository.getDishSchoolId(dishId);
  if (!dishSchoolId) {
    res.status(404).json({ message: 'Không tìm thấy món ăn.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, dishSchoolId, res)) return;

  foodSupplyRepository.deleteDish(dishId);
  res.status(204).send();
});

menuPortalReportRoutes.post('/notifications', (req: Request, res: Response) => {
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

menuPortalReportRoutes.post('/notifications/:id/read', (req: Request, res: Response) => {
  const actor = getActor(res);
  foodSupplyRepository.markNotificationRead(String(req.params.id), actor.id);
  res.status(204).send();
});

menuPortalReportRoutes.get('/parent-portal', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const menuDate = typeof req.query.menuDate === 'string' ? req.query.menuDate : undefined;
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

menuPortalReportRoutes.post('/parent-portal/feedback', (req: Request, res: Response) => {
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

  if (
    !menuId ||
    !Number.isInteger(rating) ||
    rating < 1 ||
    rating > 5 ||
    comment.length < 5
  ) {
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

menuPortalReportRoutes.post(
  '/parent-portal/feedback/:id/reply',
  (req: Request, res: Response) => {
    const actor = getActor(res);
    if (!hasPermission(actor, 'feedback:reply')) {
      res.status(403).json({ message: 'Bạn không có quyền phản hồi góp ý của phụ huynh.' });
      return;
    }
    const feedbackId = String(req.params.id);
    const feedbackSchoolId = foodSupplyRepository.getFeedbackSchoolId(feedbackId);
    if (!feedbackSchoolId) {
      res.status(404).json({ message: 'Không tìm thấy góp ý của phụ huynh.' });
      return;
    }
    if (!assertWriteSchoolScope(actor, feedbackSchoolId, res)) return;

    const body = req.body as { replyText?: string };
    const replyText = sanitizeText(body.replyText, 500);
    if (replyText.length < 3) {
      res.status(400).json({ message: 'Vui lòng nhập nội dung phản hồi từ nhà trường/bếp ăn.' });
      return;
    }
    const result = foodSupplyRepository.replyToParentFeedback(
      feedbackId,
      replyText,
      `${actor.fullName} (${actor.roleLabel})`,
    );
    if (!result) {
      res.status(404).json({ message: 'Không tìm thấy góp ý của phụ huynh.' });
      return;
    }
    res.json(result.feedback);
  },
);

// ---------------- REPORTS & AUDIT LOGS ----------------
menuPortalReportRoutes.get('/reports/summary', (req: Request, res: Response) => {
  const actor = getActor(res);
  const fromDate = typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined;
  const toDate = typeof req.query.toDate === 'string' ? req.query.toDate : undefined;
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

menuPortalReportRoutes.get('/reports/export', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'report:export')) {
    res.status(403).json({ message: 'Bạn không có quyền xuất tệp báo cáo liên ngành.' });
    return;
  }
  const fromDate = typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined;
  const toDate = typeof req.query.toDate === 'string' ? req.query.toDate : undefined;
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

menuPortalReportRoutes.get('/audit-logs', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'audit:read')) {
    res.status(403).json({ message: 'Bạn không có quyền xem nhật ký kiểm toán hệ thống.' });
    return;
  }
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );

  if (req.query.page !== undefined || req.query.paginated === 'true') {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 15) || 15));
    const action = typeof req.query.action === 'string' ? req.query.action : 'ALL';
    res.json(
      foodSupplyRepository.listAuditLogsPaginated({
        schoolId,
        action,
        page,
        pageSize,
      }),
    );
    return;
  }

  const limit = Number(req.query.limit ?? 60) || 60;
  res.json(foodSupplyRepository.listAuditLogs({ schoolId, limit }));
});
