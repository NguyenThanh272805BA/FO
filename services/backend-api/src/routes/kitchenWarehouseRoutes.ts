import { type Request, type Response, Router } from 'express';
import {
  parseFiniteTemp,
  parseNonNegativeNumber,
  parsePositiveNumber,
  sanitizeText,
} from '../auth/validation.js';
import {
  assertWriteSchoolScope,
  getActor,
  hasAnyPermission,
  hasPermission,
  scopedReadSchoolId,
} from '../middleware/authMiddleware.js';
import { foodSupplyRepository } from '../repositories/foodSupplyRepository.js';
import { kitchenComplianceRepository } from '../repositories/kitchenComplianceRepository.js';
import { studentRepository } from '../repositories/studentRepository.js';

export const kitchenWarehouseRoutes = Router();

// ---------------- WAREHOUSES & INVENTORY ----------------
kitchenWarehouseRoutes.get('/warehouses', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  res.json(foodSupplyRepository.listWarehouses(schoolId));
});

kitchenWarehouseRoutes.post('/warehouses', (req: Request, res: Response) => {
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

kitchenWarehouseRoutes.patch('/warehouses/:id', (req: Request, res: Response) => {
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

kitchenWarehouseRoutes.patch('/warehouses/:id/check', (req: Request, res: Response) => {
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

kitchenWarehouseRoutes.get('/warehouses/:id/logs', (req: Request, res: Response) => {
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

kitchenWarehouseRoutes.get('/inventory/stock', (req: Request, res: Response) => {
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

kitchenWarehouseRoutes.get('/inventory/movements', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const warehouseId =
    typeof req.query.warehouseId === 'string' ? req.query.warehouseId : undefined;
  const page = Math.max(1, Number(req.query.page ?? 1) || 1);
  const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 12) || 12));
  res.json(
    foodSupplyRepository.listInventoryMovementsPaginated({
      schoolId,
      warehouseId,
      page,
      pageSize,
    }),
  );
});

kitchenWarehouseRoutes.post('/inventory/issue', (req: Request, res: Response) => {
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

// ---------------- SỔ KIỂM THỰC 3 BƯỚC & LƯU MẪU 24H (QĐ 1246/QĐ-BYT) ----------------
kitchenWarehouseRoutes.get('/kitchen-compliance/inspections', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const date = typeof req.query.date === 'string' ? req.query.date : undefined;
  const stepRaw = Number(req.query.stepNumber);
  const stepNumber = [1, 2, 3].includes(stepRaw) ? stepRaw : undefined;
  res.json(kitchenComplianceRepository.listInspections({ schoolId, date, stepNumber }));
});

kitchenWarehouseRoutes.post('/kitchen-compliance/inspections', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['batch:receive', 'warehouse:check', 'menu:edit', 'menu:publish'])) {
    res.status(403).json({ message: 'Bạn không có quyền ghi Sổ Kiểm thực 3 bước.' });
    return;
  }
  try {
    const body = req.body as Record<string, unknown>;
    const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
    if (!schoolId) {
      res.status(400).json({ message: 'Vui lòng chọn trường học.' });
      return;
    }
    if (!assertWriteSchoolScope(actor, sanitizeText(body.schoolId, 64) || schoolId, res)) {
      return;
    }

    const stepNumber = Number(body.stepNumber);
    if (![1, 2, 3].includes(stepNumber)) {
      res.status(400).json({ message: 'Bước kiểm thực phải là 1, 2 hoặc 3.' });
      return;
    }
    const inspectionDate =
      sanitizeText(body.inspectionDate, 20) || new Date().toISOString().slice(0, 10);
    const checkTime = sanitizeText(body.checkTime, 16) || new Date().toTimeString().slice(0, 5);
    const notes = sanitizeText(body.notes, 500);
    if (notes.length < 3) {
      res.status(400).json({ message: 'Vui lòng nhập nhận xét cảm quan/quy trình tối thiểu 3 ký tự.' });
      return;
    }

    const created = kitchenComplianceRepository.createInspection({
      schoolId,
      menuId: sanitizeText(body.menuId, 64) || null,
      inspectionDate,
      stepNumber: stepNumber as 1 | 2 | 3,
      batchId: sanitizeText(body.batchId, 64) || null,
      dishName: sanitizeText(body.dishName, 200) || null,
      checkTime,
      sensoryResult: body.sensoryResult === 'FAIL' ? 'FAIL' : 'PASS',
      tempC: parseFiniteTemp(body.tempC),
      hygieneStatus: body.hygieneStatus === 'FAIL' ? 'FAIL' : 'PASS',
      notes,
      inspectorName: actor.fullName,
      approverName: sanitizeText(body.approverName, 120) || null,
      attachmentUrl: sanitizeText(body.attachmentUrl, 255) || null,
    });

    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'KITCHEN_INSPECTION_RECORDED',
      entityType: 'kitchen_inspections',
      entityId: created.id,
      schoolId: created.schoolId,
      details: {
        inspectionDate: created.inspectionDate,
        stepNumber: created.stepNumber,
        sensoryResult: created.sensoryResult,
      },
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể lưu phiếu kiểm thực.',
    });
  }
});

kitchenWarehouseRoutes.delete(
  '/kitchen-compliance/inspections/:id',
  (req: Request, res: Response) => {
    const actor = getActor(res);
    if (!hasAnyPermission(actor, ['batch:receive', 'menu:publish', 'batch:delete'])) {
      res.status(403).json({ message: 'Bạn không có quyền xóa phiếu kiểm thực.' });
      return;
    }
    const existing = kitchenComplianceRepository.getInspectionById(String(req.params.id));
    if (!existing) {
      res.status(404).json({ message: 'Không tìm thấy phiếu kiểm thực.' });
      return;
    }
    if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;
    kitchenComplianceRepository.deleteInspection(existing.id);
    res.status(204).send();
  },
);

kitchenWarehouseRoutes.get('/kitchen-compliance/samples', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const date = typeof req.query.date === 'string' ? req.query.date : undefined;
  const st = typeof req.query.status === 'string' ? req.query.status : undefined;
  const status =
    st === 'SEALED' || st === 'DESTROYED' || st === 'INCIDENT_HELD' ? st : undefined;
  res.json(kitchenComplianceRepository.listSamples({ schoolId, date, status }));
});

kitchenWarehouseRoutes.post('/kitchen-compliance/samples', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['batch:receive', 'warehouse:check', 'menu:edit', 'menu:publish'])) {
    res.status(403).json({ message: 'Bạn không có quyền tạo mẫu lưu 24 giờ.' });
    return;
  }
  try {
    const body = req.body as Record<string, unknown>;
    const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
    if (!schoolId) {
      res.status(400).json({ message: 'Vui lòng chọn trường học.' });
      return;
    }
    if (!assertWriteSchoolScope(actor, sanitizeText(body.schoolId, 64) || schoolId, res)) {
      return;
    }
    const dishName = sanitizeText(body.dishName, 200);
    const sealCode = sanitizeText(body.sealCode, 60);
    const weightGrams = parsePositiveNumber(body.weightGrams);
    const mealPeriod =
      body.mealPeriod === 'Bữa phụ chiều' ? 'Bữa phụ chiều' : 'Bữa trưa';
    if (!dishName || !sealCode || weightGrams === null) {
      res.status(400).json({
        message: 'Vui lòng nhập tên món, mã niêm phong và khối lượng mẫu (gram) > 0.',
      });
      return;
    }

    const created = kitchenComplianceRepository.createSample({
      schoolId,
      menuId: sanitizeText(body.menuId, 64) || null,
      sampleDate: sanitizeText(body.sampleDate, 20) || new Date().toISOString().slice(0, 10),
      dishName,
      mealPeriod,
      weightGrams,
      sealCode,
      cabinetTempC: parseFiniteTemp(body.cabinetTempC) ?? 3.8,
      sealedAt: sanitizeText(body.sealedAt, 40) || new Date().toISOString(),
      sealedBy: actor.fullName,
      notes: sanitizeText(body.notes, 350) || null,
    });
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'FOOD_SAMPLE_SEALED',
      entityType: 'food_samples',
      entityId: created.id,
      schoolId: created.schoolId,
      details: { sealCode: created.sealCode, dishName: created.dishName },
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể lưu mẫu thực phẩm.',
    });
  }
});

kitchenWarehouseRoutes.patch(
  '/kitchen-compliance/samples/:id/status',
  (req: Request, res: Response) => {
    const actor = getActor(res);
    if (
      !hasAnyPermission(actor, [
        'batch:receive',
        'warehouse:check',
        'menu:publish',
        'batch:verify_ai',
      ])
    ) {
      res.status(403).json({ message: 'Bạn không có quyền cập nhật trạng thái mẫu lưu.' });
      return;
    }
    const existing = kitchenComplianceRepository.getSampleById(String(req.params.id));
    if (!existing) {
      res.status(404).json({ message: 'Không tìm thấy mẫu lưu thực phẩm.' });
      return;
    }
    if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;

    const body = req.body as {
      status?: 'DESTROYED' | 'INCIDENT_HELD' | 'SEALED';
      notes?: string;
    };
    if (
      body.status !== 'DESTROYED' &&
      body.status !== 'INCIDENT_HELD' &&
      body.status !== 'SEALED'
    ) {
      res.status(400).json({ message: 'Trạng thái mẫu lưu không hợp lệ.' });
      return;
    }

    const updated = kitchenComplianceRepository.updateSampleStatus(existing.id, {
      status: body.status,
      actorName: actor.fullName,
      notes: sanitizeText(body.notes, 300) || null,
    });
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action:
        body.status === 'DESTROYED' ? 'FOOD_SAMPLE_DESTROYED' : 'FOOD_SAMPLE_HELD',
      entityType: 'food_samples',
      entityId: existing.id,
      schoolId: existing.schoolId,
      details: { sealCode: existing.sealCode, status: body.status },
    });
    res.json(updated);
  },
);

// ---------------- STUDENTS & FOOD ALLERGY MANAGEMENT ----------------
kitchenWarehouseRoutes.get('/students', (req: Request, res: Response) => {
  const actor = getActor(res);
  const page = Math.max(1, Number(req.query.page ?? 1) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(req.query.pageSize ?? 20) || 20));
  const search = typeof req.query.search === 'string' ? sanitizeText(req.query.search, 120) : '';

  if (actor.role === 'PARENT') {
    res.json(
      studentRepository.listStudents({
        parentUserId: actor.id,
        search,
        page,
        pageSize,
      }),
    );
    return;
  }

  if (
    !hasAnyPermission(actor, [
      'school:manage',
      'user:manage',
      'order:create',
      'menu:publish',
      'menu:edit',
      'batch:receive',
      'batch:verify_ai',
    ])
  ) {
    res.status(403).json({ message: 'Bạn không có quyền xem danh sách học sinh.' });
    return;
  }

  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  res.json(studentRepository.listStudents({ schoolId, search, page, pageSize }));
});

kitchenWarehouseRoutes.post('/students', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['school:manage', 'user:manage', 'order:create', 'menu:publish'])) {
    res.status(403).json({ message: 'Bạn không có quyền thêm hồ sơ học sinh.' });
    return;
  }
  try {
    const body = req.body as {
      studentCode?: string;
      fullName?: string;
      schoolId?: string;
      className?: string;
      gradeGroup?: string;
      parentUserId?: string | null;
      allergens?: string[];
      dietaryNotes?: string | null;
    };
    const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
    if (!assertWriteSchoolScope(actor, sanitizeText(body.schoolId, 64) || schoolId, res)) {
      return;
    }
    const studentCode = sanitizeText(body.studentCode, 40);
    const fullName = sanitizeText(body.fullName, 120);
    const className = sanitizeText(body.className, 32);
    const gradeGroup = sanitizeText(body.gradeGroup, 80) || 'Khối Bán trú';
    if (!studentCode || fullName.length < 2 || !schoolId || !className) {
      res.status(400).json({ message: 'Vui lòng nhập mã học sinh, họ tên, trường và lớp học.' });
      return;
    }
    const allergens = Array.isArray(body.allergens)
      ? body.allergens.map((a) => sanitizeText(a, 60)).filter(Boolean)
      : [];

    const created = studentRepository.createStudent({
      studentCode,
      fullName,
      schoolId,
      className,
      gradeGroup,
      parentUserId: sanitizeText(body.parentUserId, 64) || null,
      allergens,
      dietaryNotes: sanitizeText(body.dietaryNotes, 350) || null,
    });
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'STUDENT_CREATED',
      entityType: 'students',
      entityId: created.id,
      schoolId: created.schoolId,
      details: { studentCode: created.studentCode, allergens: created.allergens },
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message:
        err instanceof Error
          ? err.message
          : 'Không thể tạo hồ sơ học sinh (có thể trùng mã học sinh).',
    });
  }
});

kitchenWarehouseRoutes.patch('/students/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['school:manage', 'user:manage', 'order:create', 'menu:publish'])) {
    res.status(403).json({ message: 'Bạn không có quyền sửa hồ sơ học sinh.' });
    return;
  }
  const existing = studentRepository.getStudentById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy học sinh.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;

  const body = req.body as {
    fullName?: string;
    className?: string;
    gradeGroup?: string;
    parentUserId?: string | null;
    allergens?: string[];
    dietaryNotes?: string | null;
    status?: 'ACTIVE' | 'INACTIVE';
  };
  const fullName = sanitizeText(body.fullName, 120) || existing.fullName;
  const className = sanitizeText(body.className, 32) || existing.className;
  const gradeGroup = sanitizeText(body.gradeGroup, 80) || existing.gradeGroup;
  const allergens = Array.isArray(body.allergens)
    ? body.allergens.map((a) => sanitizeText(a, 60)).filter(Boolean)
    : existing.allergens;

  const updated = studentRepository.updateStudent(existing.id, {
    fullName,
    className,
    gradeGroup,
    parentUserId:
      body.parentUserId !== undefined
        ? sanitizeText(body.parentUserId, 64) || null
        : existing.parentUserId,
    allergens,
    dietaryNotes:
      body.dietaryNotes !== undefined
        ? sanitizeText(body.dietaryNotes, 350) || null
        : existing.dietaryNotes,
    status: body.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE',
  });
  res.json(updated);
});

kitchenWarehouseRoutes.patch('/students/:id/allergens', (req: Request, res: Response) => {
  const actor = getActor(res);
  const existing = studentRepository.getStudentById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy hồ sơ học sinh.' });
    return;
  }

  const isParentOwner = actor.role === 'PARENT' && existing.parentUserId === actor.id;
  const canSchoolManage = hasAnyPermission(actor, [
    'school:manage',
    'user:manage',
    'order:create',
    'menu:publish',
    'menu:edit',
  ]);

  if (!isParentOwner && !canSchoolManage) {
    res.status(403).json({ message: 'Bạn chỉ được phép cập nhật thông tin dị ứng của con em mình.' });
    return;
  }
  if (!isParentOwner && !assertWriteSchoolScope(actor, existing.schoolId, res)) {
    return;
  }

  const body = req.body as { allergens?: string[]; dietaryNotes?: string | null };
  const allergens = Array.isArray(body.allergens)
    ? body.allergens.map((a) => sanitizeText(a, 60)).filter(Boolean)
    : [];
  const dietaryNotes = sanitizeText(body.dietaryNotes, 350) || null;

  const updated = studentRepository.updateStudentAllergens(existing.id, allergens, dietaryNotes);
  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'STUDENT_ALLERGENS_UPDATED',
    entityType: 'students',
    entityId: existing.id,
    schoolId: existing.schoolId,
    details: { studentCode: existing.studentCode, allergens },
  });
  res.json(updated);
});

kitchenWarehouseRoutes.delete('/students/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['school:manage', 'user:manage', 'order:create'])) {
    res.status(403).json({ message: 'Bạn không có quyền xóa hồ sơ học sinh.' });
    return;
  }
  const existing = studentRepository.getStudentById(String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy học sinh.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;
  studentRepository.deleteStudent(existing.id);
  res.status(204).send();
});
