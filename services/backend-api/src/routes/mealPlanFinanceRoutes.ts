import { type Request, type Response, Router } from 'express';
import {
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
  scopedReadSupplierId,
} from '../middleware/authMiddleware.js';
import { foodSupplyRepository } from '../repositories/foodSupplyRepository.js';
import { kitchenComplianceRepository } from '../repositories/kitchenComplianceRepository.js';
import {
  mealPlanAndFinanceRepository,
  type RecipeIngredientPer100,
} from '../repositories/mealPlanAndFinanceRepository.js';
import { reportAndAiRepository } from '../repositories/reportAndAiRepository.js';
import { buildMultiSheetXlsx } from '../services/xlsxBuilder.js';

export const mealPlanFinanceRoutes = Router();

// ---------------- RECIPES LIBRARY ----------------
mealPlanFinanceRoutes.get('/recipes', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  res.json(mealPlanAndFinanceRepository.listRecipes(schoolId));
});

mealPlanFinanceRoutes.post('/recipes', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['menu:edit', 'menu:publish', 'category:manage'])) {
    res.status(403).json({ message: 'Bạn không có quyền thêm món ăn chuẩn vào thư viện.' });
    return;
  }
  try {
    const body = req.body as Record<string, unknown>;
    const code = sanitizeText(body.code, 32) || `MA-${Date.now().toString().slice(-4)}`;
    const name = sanitizeText(body.name, 180);
    const mealPeriod =
      body.mealPeriod === 'Bữa phụ chiều' ? 'Bữa phụ chiều' : 'Bữa trưa';
    if (name.length < 2) {
      res.status(400).json({ message: 'Tên món ăn chuẩn phải từ 2 ký tự trở lên.' });
      return;
    }

    const allergenTags = Array.isArray(body.allergenTags)
      ? (body.allergenTags as unknown[])
          .map((x) => sanitizeText(x, 60))
          .filter(Boolean)
      : [];
    const ingredientsPer100: RecipeIngredientPer100[] = Array.isArray(
      body.ingredientsPer100,
    )
      ? (body.ingredientsPer100 as Array<Record<string, unknown>>)
          .map((i) => ({
            itemName: sanitizeText(i.itemName, 160),
            quantityPer100: parsePositiveNumber(i.quantityPer100) ?? 0,
            unit: (['kg', 'lít', 'suất', 'lô'].includes(String(i.unit))
              ? i.unit
              : 'kg') as 'kg' | 'lít' | 'suất' | 'lô',
            categoryId: sanitizeText(i.categoryId, 64) || null,
          }))
          .filter((i) => i.itemName.length > 0 && i.quantityPer100 > 0)
      : [];

    const created = mealPlanAndFinanceRepository.createRecipe({
      code,
      schoolId: actor.schoolId ?? (sanitizeText(body.schoolId, 64) || null),
      name,
      mealPeriod,
      calories: Math.max(0, Number(body.calories ?? 380) || 380),
      proteinG: Math.max(0, Number(body.proteinG ?? 20) || 0),
      carbsG: Math.max(0, Number(body.carbsG ?? 45) || 0),
      fatG: Math.max(0, Number(body.fatG ?? 10) || 0),
      allergenTags,
      ingredientsPer100,
      description:
        sanitizeText(body.description, 350) || 'Món ăn bán trú cân đối dinh dưỡng.',
      imageUrl: sanitizeText(body.imageUrl, 255) || '/images/meal-main.jpg',
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể tạo món ăn chuẩn.',
    });
  }
});

mealPlanFinanceRoutes.patch('/recipes/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['menu:edit', 'menu:publish', 'category:manage'])) {
    res.status(403).json({ message: 'Bạn không có quyền sửa món ăn chuẩn.' });
    return;
  }
  const existing = mealPlanAndFinanceRepository
    .listRecipes()
    .find((r) => r.id === String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy món ăn chuẩn.' });
    return;
  }
  if (actor.schoolId && existing.schoolId !== actor.schoolId) {
    res.status(403).json({
      message: 'Bạn không có quyền sửa món ăn chuẩn dùng chung hoặc của trường khác.',
    });
    return;
  }
  const body = req.body as Record<string, unknown>;
  const name = sanitizeText(body.name, 180);
  if (name.length < 2) {
    res.status(400).json({ message: 'Tên món ăn không hợp lệ.' });
    return;
  }
  const allergenTags = Array.isArray(body.allergenTags)
    ? (body.allergenTags as unknown[]).map((x) => sanitizeText(x, 60)).filter(Boolean)
    : [];
  const ingredientsPer100: RecipeIngredientPer100[] = Array.isArray(
    body.ingredientsPer100,
  )
    ? (body.ingredientsPer100 as Array<Record<string, unknown>>)
        .map((i) => ({
          itemName: sanitizeText(i.itemName, 160),
          quantityPer100: parsePositiveNumber(i.quantityPer100) ?? 0,
          unit: (['kg', 'lít', 'suất', 'lô'].includes(String(i.unit))
            ? i.unit
            : 'kg') as 'kg' | 'lít' | 'suất' | 'lô',
          categoryId: sanitizeText(i.categoryId, 64) || null,
        }))
        .filter((i) => i.itemName.length > 0 && i.quantityPer100 > 0)
    : [];

  const updated = mealPlanAndFinanceRepository.updateRecipe(existing.id, {
    name,
    mealPeriod: body.mealPeriod === 'Bữa phụ chiều' ? 'Bữa phụ chiều' : 'Bữa trưa',
    calories: Math.max(0, Number(body.calories ?? 380) || 380),
    proteinG: Math.max(0, Number(body.proteinG ?? 20) || 0),
    carbsG: Math.max(0, Number(body.carbsG ?? 45) || 0),
    fatG: Math.max(0, Number(body.fatG ?? 10) || 0),
    allergenTags,
    ingredientsPer100,
    description: sanitizeText(body.description, 350) || 'Món ăn bán trú.',
    imageUrl: sanitizeText(body.imageUrl, 255) || null,
  });
  res.json(updated);
});

mealPlanFinanceRoutes.delete('/recipes/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['menu:edit', 'menu:publish', 'category:manage'])) {
    res.status(403).json({ message: 'Bạn không có quyền xóa món ăn chuẩn.' });
    return;
  }
  const existing = mealPlanAndFinanceRepository
    .listRecipes()
    .find((r) => r.id === String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy món ăn chuẩn.' });
    return;
  }
  if (actor.schoolId && existing.schoolId !== actor.schoolId) {
    res.status(403).json({
      message: 'Bạn không có quyền xóa món ăn chuẩn dùng chung hoặc của trường khác.',
    });
    return;
  }
  mealPlanAndFinanceRepository.deleteRecipe(existing.id);
  res.status(204).send();
});

// ---------------- WEEKLY MENU PLANNER & PROCUREMENT ----------------
mealPlanFinanceRoutes.get('/menus/week', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = actor.schoolId ?? (sanitizeText(req.query.schoolId, 64) || 'sch-01');
  const weekStartDate =
    sanitizeText(req.query.weekStartDate, 20) || '2026-12-21';
  res.json(mealPlanAndFinanceRepository.getWeeklyMenuPlan(schoolId, weekStartDate));
});

mealPlanFinanceRoutes.post('/menus/week/add-recipe', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['menu:edit', 'menu:publish'])) {
    res.status(403).json({ message: 'Bạn không có quyền xếp thực đơn tuần.' });
    return;
  }
  const body = req.body as {
    schoolId?: string;
    menuDate?: string;
    recipeId?: string;
    totalServings?: number;
  };
  const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
  if (!assertWriteSchoolScope(actor, schoolId, res)) return;
  const menuDate = sanitizeText(body.menuDate, 20);
  const recipeId = sanitizeText(body.recipeId, 64);
  if (!schoolId || !menuDate || !recipeId) {
    res.status(400).json({ message: 'Thiếu trường học, ngày hoặc món ăn chuẩn.' });
    return;
  }
  try {
    const out = mealPlanAndFinanceRepository.addRecipeToDayMenu({
      schoolId,
      menuDate,
      recipeId,
      totalServings: Math.max(1, Number(body.totalServings ?? 1200) || 1200),
      actorName: actor.fullName,
    });
    res.status(201).json(out);
  } catch (err) {
    res.status(400).json({
      message: err instanceof Error ? err.message : 'Không thể thêm món vào lịch tuần.',
    });
  }
});

mealPlanFinanceRoutes.post('/menus/week/clone', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['menu:edit', 'menu:publish'])) {
    res.status(403).json({ message: 'Bạn không có quyền sao chép thực đơn tuần.' });
    return;
  }
  const body = req.body as {
    schoolId?: string;
    sourceWeekStart?: string;
    targetWeekStart?: string;
  };
  const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
  if (!assertWriteSchoolScope(actor, schoolId, res)) return;
  const source = sanitizeText(body.sourceWeekStart, 20);
  const target = sanitizeText(body.targetWeekStart, 20);
  if (!schoolId || !source || !target) {
    res.status(400).json({ message: 'Vui lòng chọn tuần nguồn và tuần đích.' });
    return;
  }
  res.json(
    mealPlanAndFinanceRepository.cloneWeeklyMenu(
      schoolId,
      source,
      target,
      actor.fullName,
    ),
  );
});

mealPlanFinanceRoutes.post('/menus/week/publish', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'menu:publish')) {
    res.status(403).json({ message: 'Chỉ Ban giám hiệu mới có quyền công bố thực đơn tuần.' });
    return;
  }
  const body = req.body as { schoolId?: string; weekStartDate?: string };
  const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
  if (!assertWriteSchoolScope(actor, schoolId, res)) return;
  const weekStart = sanitizeText(body.weekStartDate, 20);
  if (!schoolId || !weekStart) {
    res.status(400).json({ message: 'Thiếu trường học hoặc ngày đầu tuần.' });
    return;
  }
  const count = mealPlanAndFinanceRepository.publishWeeklyMenus(schoolId, weekStart);
  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'MENU_PUBLISHED',
    entityType: 'daily_menus',
    schoolId,
    details: { weekStartDate: weekStart, count },
  });
  res.json({ publishedMenus: count });
});

mealPlanFinanceRoutes.get('/menus/week/procurement', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = actor.schoolId ?? (sanitizeText(req.query.schoolId, 64) || 'sch-01');
  const weekStart = sanitizeText(req.query.weekStartDate, 20) || '2026-12-21';
  res.json(
    mealPlanAndFinanceRepository.calculateWeeklyProcurement(schoolId, weekStart),
  );
});

// ---------------- DAILY MEAL ATTENDANCE ----------------
mealPlanFinanceRoutes.get('/attendance', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const month = typeof req.query.month === 'string' ? req.query.month : undefined;
  res.json(mealPlanAndFinanceRepository.listAttendance({ schoolId, month }));
});

mealPlanFinanceRoutes.post('/attendance', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['order:create', 'menu:publish', 'menu:edit', 'batch:receive'])) {
    res.status(403).json({ message: 'Bạn không có quyền chốt suất ăn hằng ngày.' });
    return;
  }
  const body = req.body as Record<string, unknown>;
  const schoolId = actor.schoolId ?? sanitizeText(body.schoolId, 64);
  if (!assertWriteSchoolScope(actor, schoolId, res)) return;
  const attendanceDate = sanitizeText(body.attendanceDate, 20);
  const gradeGroup = sanitizeText(body.gradeGroup, 100) || 'Khối 1 – 5 (Bán trú)';
  const enrolledCount = parseNonNegativeNumber(body.enrolledCount);
  const absentCount = parseNonNegativeNumber(body.absentCount) ?? 0;
  const unitMealBudgetVnd = parseNonNegativeNumber(body.unitMealBudgetVnd) ?? 35000;

  if (!schoolId || !attendanceDate || enrolledCount === null) {
    res.status(400).json({ message: 'Vui lòng nhập ngày, sĩ số đăng ký bán trú hợp lệ.' });
    return;
  }

  const saved = mealPlanAndFinanceRepository.upsertAttendance({
    schoolId,
    attendanceDate,
    gradeGroup,
    enrolledCount,
    absentCount,
    unitMealBudgetVnd,
    recordedBy: actor.fullName,
    notes: sanitizeText(body.notes, 300) || null,
  });
  res.status(201).json(saved);
});

// ---------------- SUPPLIER PRICE CONTRACTS ----------------
mealPlanFinanceRoutes.get('/price-contracts', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const supplierId = scopedReadSupplierId(
    actor,
    typeof req.query.supplierId === 'string' ? req.query.supplierId : undefined,
  );
  res.json(mealPlanAndFinanceRepository.listPriceContracts({ schoolId, supplierId }));
});

mealPlanFinanceRoutes.post('/price-contracts', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['supplier:manage', 'order:approve', 'order:create'])) {
    res.status(403).json({ message: 'Bạn không có quyền thêm bảng giá hợp đồng.' });
    return;
  }
  const body = req.body as Record<string, unknown>;
  const supplierId = sanitizeText(body.supplierId, 64);
  const itemName = sanitizeText(body.itemName, 180);
  const unit = sanitizeText(body.unit, 16) as 'kg' | 'lít' | 'suất' | 'lô';
  const price = parseNonNegativeNumber(body.contractPriceVnd);
  const effectiveFrom = sanitizeText(body.effectiveFrom, 20);
  const effectiveTo = sanitizeText(body.effectiveTo, 20);

  if (
    !supplierId ||
    !itemName ||
    !['kg', 'lít', 'suất', 'lô'].includes(unit) ||
    price === null ||
    !effectiveFrom ||
    !effectiveTo
  ) {
    res.status(400).json({ message: 'Vui lòng nhập đầy đủ NCC, tên hàng, đơn vị, đơn giá và hiệu lực.' });
    return;
  }
  const created = mealPlanAndFinanceRepository.createPriceContract({
    supplierId,
    schoolId: actor.schoolId ?? (sanitizeText(body.schoolId, 64) || null),
    categoryId: sanitizeText(body.categoryId, 64) || null,
    itemName,
    unit,
    contractPriceVnd: price,
    effectiveFrom,
    effectiveTo,
  });
  res.status(201).json(created);
});

mealPlanFinanceRoutes.patch('/price-contracts/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['supplier:manage', 'order:approve', 'order:create'])) {
    res.status(403).json({ message: 'Bạn không có quyền sửa bảng giá hợp đồng.' });
    return;
  }
  const existing = mealPlanAndFinanceRepository
    .listPriceContracts()
    .find((c) => c.id === String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy dòng bảng giá hợp đồng.' });
    return;
  }
  if (actor.schoolId && existing.schoolId !== actor.schoolId) {
    res.status(403).json({
      message: 'Bạn không có quyền sửa bảng giá hợp đồng dùng chung hoặc của trường khác.',
    });
    return;
  }
  if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;

  const body = req.body as Record<string, unknown>;
  const price = parseNonNegativeNumber(body.contractPriceVnd);
  const effectiveTo = sanitizeText(body.effectiveTo, 20);
  if (price === null || !effectiveTo) {
    res.status(400).json({ message: 'Đơn giá và ngày hết hạn không hợp lệ.' });
    return;
  }
  const updated = mealPlanAndFinanceRepository.updatePriceContract(existing.id, {
    contractPriceVnd: price,
    effectiveTo,
    status: body.status === 'EXPIRED' ? 'EXPIRED' : 'ACTIVE',
  });
  res.json(updated);
});

mealPlanFinanceRoutes.delete('/price-contracts/:id', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasAnyPermission(actor, ['supplier:manage', 'order:approve'])) {
    res.status(403).json({ message: 'Bạn không có quyền xóa bảng giá hợp đồng.' });
    return;
  }
  const existing = mealPlanAndFinanceRepository
    .listPriceContracts()
    .find((c) => c.id === String(req.params.id));
  if (!existing) {
    res.status(404).json({ message: 'Không tìm thấy bảng giá hợp đồng.' });
    return;
  }
  if (actor.schoolId && existing.schoolId !== actor.schoolId) {
    res.status(403).json({
      message: 'Bạn không có quyền xóa bảng giá hợp đồng dùng chung hoặc của trường khác.',
    });
    return;
  }
  if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;

  mealPlanAndFinanceRepository.deletePriceContract(existing.id);
  res.status(204).send();
});

// ---------------- MONTHLY DEBT RECONCILIATION ----------------
mealPlanFinanceRoutes.get('/finance/reconciliation', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF') {
    res.status(403).json({ message: 'Bạn không có quyền xem đối soát công nợ tháng.' });
    return;
  }
  const month =
    typeof req.query.month === 'string' && /^\d{4}-\d{2}/.test(req.query.month)
      ? req.query.month.slice(0, 7)
      : '2026-12';
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const supplierId = scopedReadSupplierId(
    actor,
    typeof req.query.supplierId === 'string' ? req.query.supplierId : undefined,
  );
  res.json(
    mealPlanAndFinanceRepository.getMonthlyReconciliation({
      month,
      schoolId,
      supplierId,
    }),
  );
});

// ---------------- MULTI-SHEET EXCEL (.XLSX) REPORT EXPORT ----------------
mealPlanFinanceRoutes.get('/reports/export-xlsx', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (!hasPermission(actor, 'report:export')) {
    res.status(403).json({ message: 'Bạn không có quyền xuất tệp Excel (.xlsx).' });
    return;
  }
  const fromDate =
    typeof req.query.fromDate === 'string' ? req.query.fromDate : '2026-12-01';
  const toDate = typeof req.query.toDate === 'string' ? req.query.toDate : '2026-12-31';
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const supplierId = scopedReadSupplierId(
    actor,
    typeof req.query.supplierId === 'string' ? req.query.supplierId : undefined,
  );
  const month = toDate.slice(0, 7);

  const report = reportAndAiRepository.getInterAgencyReport({
    fromDate,
    toDate,
    schoolId,
    supplierId,
  });
  const recon = mealPlanAndFinanceRepository.getMonthlyReconciliation({
    month,
    schoolId,
    supplierId,
  });
  const inspections = kitchenComplianceRepository.listInspections({
    schoolId: schoolId === 'ALL' ? undefined : schoolId,
  });

  const xlsxBuf = buildMultiSheetXlsx([
    {
      name: 'Tong quan',
      headers: ['Chỉ tiêu', 'Giá trị'],
      rows: [
        ['Từ ngày', report.fromDate],
        ['Đến ngày', report.toDate],
        ['Học sinh thụ hưởng', report.totalStudentsServed],
        ['Tổng số lô hàng', report.totalBatches],
        ['Số lô đạt chuẩn', report.validBatches],
        ['Số lô bất thường', report.anomalyBatches],
        ['Tỷ lệ tuân thủ (%)', report.overallComplianceRate],
        ['Giá trị cung ứng (VND)', report.totalValueVnd],
        ['Điểm đánh giá TB Phụ huynh', report.averageParentRating],
        ['Tổng suất ăn chốt tháng', recon.totalConfirmedServings],
        ['Chi phí TB / suất ăn (VND)', recon.averageActualCostPerMealVnd],
      ],
    },
    {
      name: 'Chi tiet lo hang',
      headers: [
        'Mã lô',
        'Ngày nhận',
        'Thực phẩm',
        'Nhóm hàng',
        'Nhà cung cấp',
        'Trường học',
        'Số lượng',
        'Đơn vị',
        'Giá trị (VND)',
        'Nhiệt độ (°C)',
        'Trạng thái',
        'Chứng từ',
      ],
      rows: report.batches.map((b) => [
        b.batchCode,
        b.receivedDate.slice(0, 10),
        b.foodName,
        b.categoryName,
        b.supplierName,
        b.schoolName,
        b.quantity,
        b.unit,
        b.totalValueVnd,
        b.temperatureC ?? '',
        b.status,
        b.certificateNumber,
      ]),
    },
    {
      name: 'Cong no NCC',
      headers: [
        'Mã NCC',
        'Nhà cung cấp',
        'Số đơn',
        'Tổng đặt hàng (VND)',
        'Thực nhận (VND)',
        'Trả lại (VND)',
        'Số dòng chênh lệch',
      ],
      rows: recon.supplierRows.map((s) => [
        s.supplierCode,
        s.supplierName,
        s.orderCount,
        s.orderedAmountVnd,
        s.acceptedAmountVnd,
        s.returnedAmountVnd,
        s.discrepancyCount,
      ]),
    },
    {
      name: 'Kiem thuc 3 buoc',
      headers: [
        'Ngày',
        'Bước',
        'Giờ',
        'Trường học',
        'Món / Nguyên liệu',
        'Nhiệt độ (°C)',
        'Cảm quan',
        'Vệ sinh',
        'Người kiểm tra',
        'Ghi chú',
      ],
      rows: inspections.map((i) => [
        i.inspectionDate,
        `Bước ${i.stepNumber}`,
        i.checkTime,
        i.schoolName,
        i.dishName ?? 'Khu bếp',
        i.tempC ?? '',
        i.sensoryResult === 'PASS' ? 'Đạt' : 'Không đạt',
        i.hygieneStatus === 'PASS' ? 'Đạt' : 'Chưa đạt',
        i.inspectorName,
        i.notes,
      ]),
    },
  ]);

  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'REPORT_EXPORTED',
    entityType: 'reports',
    schoolId: schoolId === 'ALL' ? null : schoolId,
    details: { format: 'XLSX', fromDate, toDate, sheets: 4 },
  });

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  );
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="bao-cao-fo-${fromDate}_${toDate}.xlsx"`,
  );
  res.send(xlsxBuf);
});
