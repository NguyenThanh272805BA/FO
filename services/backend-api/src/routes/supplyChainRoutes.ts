import { type Request, type Response, Router } from 'express';
import {
  isValidFutureOrIsoDate,
  parseFiniteTemp,
  parseNonNegativeNumber,
  parsePositiveNumber,
  sanitizeText,
} from '../auth/validation.js';
import {
  assertWriteSchoolScope,
  assertWriteSupplierScope,
  getActor,
  hasAnyPermission,
  hasPermission,
  scopedReadSchoolId,
  scopedReadSupplierId,
} from '../middleware/authMiddleware.js';
import {
  foodSupplyRepository,
  type PurchaseOrderDto,
} from '../repositories/foodSupplyRepository.js';
import { recallRepository } from '../repositories/recallRepository.js';
import { reportAndAiRepository } from '../repositories/reportAndAiRepository.js';

export const supplyChainRoutes = Router();

// ---------------- DASHBOARD & AI ANOMALIES ----------------
supplyChainRoutes.get('/dashboard', (req: Request, res: Response) => {
  const actor = getActor(res);
  const rawSchoolId = typeof req.query.schoolId === 'string' ? req.query.schoolId : null;
  const schoolId = scopedReadSchoolId(actor, rawSchoolId);
  res.json(foodSupplyRepository.getDashboardSummary(schoolId));
});

supplyChainRoutes.get('/ai/anomalies', (req: Request, res: Response) => {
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
supplyChainRoutes.get('/batches', (req: Request, res: Response) => {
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
  const fromDate = typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined;
  const toDate = typeof req.query.toDate === 'string' ? req.query.toDate : undefined;
  const expiryFilter = typeof req.query.expiryFilter === 'string' ? req.query.expiryFilter : undefined;
  const sortBy = typeof req.query.sortBy === 'string' ? req.query.sortBy : undefined;
  const sortDir = typeof req.query.sortDir === 'string' ? req.query.sortDir : undefined;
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
      fromDate,
      toDate,
      expiryFilter,
      sortBy,
      sortDir,
      page,
      pageSize,
    }),
  );
});

supplyChainRoutes.get('/batches/by-code/:code', (req: Request, res: Response) => {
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

supplyChainRoutes.post('/batches', (req: Request, res: Response) => {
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

supplyChainRoutes.patch('/batches/:id', (req: Request, res: Response) => {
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

supplyChainRoutes.post('/batches/:id/ocr-check', (req: Request, res: Response) => {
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

supplyChainRoutes.patch('/batches/:id/ai-decision', (req: Request, res: Response) => {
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

supplyChainRoutes.post('/batches/:id/delivery-log', (req: Request, res: Response) => {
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
      res.status(400).json({
        message: 'Vui lòng nhập vị trí hiện tại và nhiệt độ thùng lạnh hợp lệ.',
      });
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

supplyChainRoutes.post('/batches/:id/kitchen-receive', (req: Request, res: Response) => {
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

    const acceptedQuantity =
      body.acceptedQuantity !== undefined && body.acceptedQuantity !== null
        ? parseNonNegativeNumber(body.acceptedQuantity)
        : null;
    const rejectedQuantity =
      body.rejectedQuantity !== undefined && body.rejectedQuantity !== null
        ? parseNonNegativeNumber(body.rejectedQuantity)
        : null;

    if (acceptedQuantity !== null && acceptedQuantity > existing.quantity) {
      res.status(400).json({
        message: `Số lượng thực nhận không được vượt quá số lượng lô giao (${existing.quantity} ${existing.unit}).`,
      });
      return;
    }

    const updated = foodSupplyRepository.receiveBatchAtKitchen(existing.id, {
      actorName: actor.fullName,
      warehouseId: sanitizeText(body.warehouseId, 64) || null,
      measuredTempC,
      accepted: body.accepted,
      acceptedQuantity,
      rejectedQuantity,
      rejectionReason: sanitizeText(body.rejectionReason, 300) || null,
      isPartialDelivery: Boolean(body.isPartialDelivery),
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
      details: {
        batchCode: existing.batchCode,
        measuredTempC,
        acceptedQuantity: updated?.acceptedQuantity ?? existing.quantity,
        rejectedQuantity: updated?.rejectedQuantity ?? 0,
      },
    });
    res.json(updated);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể xử lý tiếp nhận tại bếp.',
    });
  }
});

supplyChainRoutes.delete('/batches/:id', (req: Request, res: Response) => {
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

// ---------------- EMERGENCY RECALLS & 1-CLICK IMPACT TRACE ----------------
supplyChainRoutes.get('/recalls/impact/:codeOrId', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF') {
    res.status(403).json({ message: 'Bạn không có quyền truy vết thu hồi khẩn cấp.' });
    return;
  }
  const impact = recallRepository.getBatchImpactByCodeOrId(String(req.params.codeOrId));
  if (!impact) {
    res.status(404).json({ message: 'Không tìm thấy lô hàng để truy vết tác động.' });
    return;
  }
  if (actor.schoolId && impact.schoolId !== actor.schoolId) {
    res.status(403).json({ message: 'Lô hàng không thuộc phạm vi trường học của bạn.' });
    return;
  }
  res.json(impact);
});

supplyChainRoutes.get('/recalls', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const statusParam = typeof req.query.status === 'string' ? req.query.status : undefined;
  const status =
    statusParam === 'ACTIVE' || statusParam === 'RESOLVED' ? statusParam : undefined;
  res.json(recallRepository.listRecalls({ schoolId, status }));
});

supplyChainRoutes.post('/recalls', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (
    !hasAnyPermission(actor, ['batch:verify_ai', 'batch:delete', 'menu:publish', 'batch:receive'])
  ) {
    res.status(403).json({ message: 'Bạn không có quyền kích hoạt lệnh thu hồi khẩn cấp.' });
    return;
  }

  const body = req.body as {
    batchIdOrCode?: string;
    severity?: 'HIGH' | 'CRITICAL';
    reason?: string;
    notifyParents?: boolean;
  };
  const batchIdOrCode = sanitizeText(body.batchIdOrCode, 64);
  const reason = sanitizeText(body.reason, 400);
  if (!batchIdOrCode || reason.length < 5) {
    res.status(400).json({
      message: 'Vui lòng chọn lô hàng và nhập lý do thu hồi tối thiểu 5 ký tự.',
    });
    return;
  }

  const impact = recallRepository.getBatchImpactByCodeOrId(batchIdOrCode);
  if (!impact) {
    res.status(404).json({ message: 'Không tìm thấy lô hàng cần thu hồi.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, impact.schoolId, res)) return;

  try {
    const created = recallRepository.initiateRecall({
      batchIdOrCode: impact.batchId,
      severity: body.severity === 'HIGH' ? 'HIGH' : 'CRITICAL',
      reason,
      notifyParents: body.notifyParents !== false,
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.roleLabel,
    });
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'BATCH_RECALLED',
      entityType: 'batch_recalls',
      entityId: created.id,
      schoolId: created.schoolId,
      details: {
        recallCode: created.recallCode,
        batchCode: created.batchCode,
        lockedQuantity: created.lockedQuantity,
      },
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể kích hoạt lệnh thu hồi.',
    });
  }
});

supplyChainRoutes.patch('/recalls/:id/resolve', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['batch:verify_ai', 'batch:delete', 'menu:publish'])) {
    res.status(403).json({ message: 'Bạn không có quyền đóng sự cố thu hồi.' });
    return;
  }
  const existing = recallRepository.listRecalls().find((r) => r.id === String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy lệnh thu hồi.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;

  const body = req.body as { resolutionNote?: string };
  const resolutionNote = sanitizeText(body.resolutionNote, 400);
  if (resolutionNote.length < 5) {
    res.status(400).json({ message: 'Vui lòng nhập kết quả xử lý sự cố tối thiểu 5 ký tự.' });
    return;
  }
  const updated = recallRepository.resolveRecall(existing.id, resolutionNote);
  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'RECALL_RESOLVED',
    entityType: 'batch_recalls',
    entityId: existing.id,
    schoolId: existing.schoolId,
    details: { recallCode: existing.recallCode },
  });
  res.json(updated);
});

// ---------------- ORDERS (WITH OPTIONAL SERVER-SIDE PAGINATION) ----------------
supplyChainRoutes.get('/orders', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const supplierId = scopedReadSupplierId(
    actor,
    typeof req.query.supplierId === 'string' ? req.query.supplierId : undefined,
  );

  // Support server-side pagination when page or paginated=true is passed; keep array default for compatibility
  if (req.query.page !== undefined || req.query.paginated === 'true') {
    const page = Math.max(1, Number(req.query.page ?? 1) || 1);
    const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 8) || 8));
    const status = typeof req.query.status === 'string' ? req.query.status : 'ALL';
    const search = typeof req.query.search === 'string' ? sanitizeText(req.query.search, 120) : '';
    res.json(
      foodSupplyRepository.listOrdersPaginated({
        schoolId,
        supplierId,
        status,
        search,
        page,
        pageSize,
      }),
    );
    return;
  }

  res.json(foodSupplyRepository.listOrders({ schoolId, supplierId }));
});

supplyChainRoutes.post('/orders', (req: Request, res: Response) => {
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
      res.status(400).json({
        message: 'Vui lòng nhập đầy đủ nhà cung cấp, ngày giao và danh sách mặt hàng.',
      });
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

supplyChainRoutes.patch('/orders/:id/status', (req: Request, res: Response) => {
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
