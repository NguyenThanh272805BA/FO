import { type Request, type Response, Router } from 'express';
import { parsePositiveNumber, sanitizeText } from '../auth/validation.js';
import {
  assertWriteSchoolScope,
  getActor,
  hasAnyPermission,
  scopedReadSchoolId,
} from '../middleware/authMiddleware.js';
import { biAnalyticsRepository } from '../repositories/biAnalyticsRepository.js';
import { foodSupplyRepository } from '../repositories/foodSupplyRepository.js';
import {
  procurementTenderRepository,
  type TenderItemSpec,
} from '../repositories/procurementTenderRepository.js';
import {
  nutritionOptimizerService,
  type NutritionAgeTier,
} from '../services/nutritionOptimizerService.js';
import { buildMultiSheetXlsx } from '../services/xlsxBuilder.js';

export const biAndProcurementRoutes = Router();

function parseAgeTier(raw: unknown): NutritionAgeTier {
  if (raw === 'PRESCHOOL' || raw === 'SECONDARY' || raw === 'PRIMARY') {
    return raw;
  }
  return 'PRIMARY';
}

// ---------------- MOH NUTRITION AUDIT & BUDGET OPTIMIZER ----------------
biAndProcurementRoutes.get('/nutrition/standards', (_req: Request, res: Response) => {
  res.json(nutritionOptimizerService.getStandards());
});

biAndProcurementRoutes.get('/nutrition/audit-week', (req: Request, res: Response) => {
  const actor = getActor(res);
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const targetSchoolId = schoolId === 'ALL' ? 'sch-01' : schoolId;
  const weekStartDate =
    typeof req.query.weekStartDate === 'string' && req.query.weekStartDate.trim()
      ? req.query.weekStartDate.trim().slice(0, 10)
      : '2026-12-21';
  const ageTier = parseAgeTier(req.query.ageTier);
  res.json(
    nutritionOptimizerService.auditWeeklyNutrition(targetSchoolId, weekStartDate, ageTier),
  );
});

biAndProcurementRoutes.post('/nutrition/optimize-week', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (
    !hasAnyPermission(actor, [
      'menu:edit',
      'menu:publish',
      'school:manage',
      'report:export',
      'user:manage',
    ])
  ) {
    res.status(403).json({ message: 'Bạn không có quyền sử dụng Bộ tối ưu thực đơn.' });
    return;
  }
  const body = req.body as {
    schoolId?: string;
    weekStartDate?: string;
    ageTier?: string;
    targetBudgetVnd?: number;
    avoidAllergens?: string[];
    applyToPlanner?: boolean;
  };
  const requestedSchoolId = sanitizeText(body.schoolId, 64);
  const schoolId = actor.schoolId ?? (requestedSchoolId && requestedSchoolId !== 'ALL' ? requestedSchoolId : 'sch-01');
  if (!assertWriteSchoolScope(actor, requestedSchoolId && requestedSchoolId !== 'ALL' ? requestedSchoolId : schoolId, res)) {
    return;
  }

  const weekStartDate =
    sanitizeText(body.weekStartDate, 20) || '2026-12-28';
  const targetBudgetVnd = Math.max(
    10000,
    Math.min(200000, Number(body.targetBudgetVnd ?? 35000) || 35000),
  );
  const avoidAllergens = Array.isArray(body.avoidAllergens)
    ? body.avoidAllergens.map((a) => sanitizeText(a, 60)).filter(Boolean)
    : [];
  const applyToPlanner =
    Boolean(body.applyToPlanner) &&
    hasAnyPermission(actor, ['menu:edit', 'menu:publish']);

  const result = nutritionOptimizerService.optimizeWeeklyMenu({
    schoolId,
    weekStartDate,
    ageTier: parseAgeTier(body.ageTier),
    targetBudgetVnd,
    avoidAllergens,
    applyToPlanner,
    actorName: actor.fullName,
  });

  if (applyToPlanner) {
    foodSupplyRepository.recordAuditLog({
      actorUserId: actor.id,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'NUTRITION_WEEK_OPTIMIZED',
      entityType: 'daily_menus',
      entityId: `${schoolId}:${weekStartDate}`,
      schoolId,
      details: {
        ageTier: result.standard.tier,
        targetBudgetVnd,
        appliedMenusCount: result.appliedMenusCount,
      },
    });
  }

  res.json(result);
});

// ---------------- BI SCORECARD, PRICE RADAR, FORECAST & CUSTOM REPORTS ----------------
biAndProcurementRoutes.get('/bi/scorecard', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF') {
    res.status(403).json({ message: 'Bạn không có quyền xem bảng điểm SLA nhà cung cấp.' });
    return;
  }
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const fromDate =
    typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined;
  const toDate = typeof req.query.toDate === 'string' ? req.query.toDate : undefined;
  res.json(biAnalyticsRepository.getSupplierScorecard({ schoolId, fromDate, toDate }));
});

biAndProcurementRoutes.get('/bi/price-radar', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF') {
    res.status(403).json({ message: 'Bạn không có quyền xem Radar bất thường giá.' });
    return;
  }
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  res.json(biAnalyticsRepository.getPriceAnomalyRadar({ schoolId }));
});

biAndProcurementRoutes.get('/bi/forecast', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF') {
    res.status(403).json({ message: 'Bạn không có quyền xem dự báo nhu cầu.' });
    return;
  }
  const schoolId = scopedReadSchoolId(
    actor,
    typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
  );
  const horizonDays = Number(req.query.horizonDays ?? 7) || 7;
  res.json(biAnalyticsRepository.getDemandForecast({ schoolId, horizonDays }));
});

biAndProcurementRoutes.get('/bi/report-schemas', (_req: Request, res: Response) => {
  res.json(biAnalyticsRepository.getCustomReportSchemas());
});

biAndProcurementRoutes.post('/bi/custom-report', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF') {
    res.status(403).json({ message: 'Bạn không có quyền tạo báo cáo tùy biến.' });
    return;
  }
  const body = req.body as {
    dataset?: 'batches' | 'orders' | 'inspections' | 'suppliers';
    columns?: string[];
    schoolId?: string;
    fromDate?: string;
    toDate?: string;
  };
  const dataset =
    body.dataset === 'orders' ||
    body.dataset === 'inspections' ||
    body.dataset === 'suppliers'
      ? body.dataset
      : 'batches';
  const columns = Array.isArray(body.columns)
    ? body.columns.map((c) => sanitizeText(c, 48)).filter(Boolean)
    : [];
  const schoolId = scopedReadSchoolId(actor, sanitizeText(body.schoolId, 64));

  res.json(
    biAnalyticsRepository.runCustomReport({
      dataset,
      columns,
      schoolId,
      fromDate: sanitizeText(body.fromDate, 20) || undefined,
      toDate: sanitizeText(body.toDate, 20) || undefined,
      actor,
    }),
  );
});

biAndProcurementRoutes.post(
  '/bi/custom-report/export-xlsx',
  (req: Request, res: Response) => {
    const actor = getActor(res);
    if (actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF') {
      res.status(403).json({ message: 'Bạn không có quyền xuất báo cáo Excel.' });
      return;
    }
    const body = req.body as {
      dataset?: 'batches' | 'orders' | 'inspections' | 'suppliers';
      columns?: string[];
      schoolId?: string;
      fromDate?: string;
      toDate?: string;
    };
    const dataset =
      body.dataset === 'orders' ||
      body.dataset === 'inspections' ||
      body.dataset === 'suppliers'
        ? body.dataset
        : 'batches';
    const columns = Array.isArray(body.columns)
      ? body.columns.map((c) => sanitizeText(c, 48)).filter(Boolean)
      : [];
    const schoolId = scopedReadSchoolId(actor, sanitizeText(body.schoolId, 64));

    const report = biAnalyticsRepository.runCustomReport({
      dataset,
      columns,
      schoolId,
      fromDate: sanitizeText(body.fromDate, 20) || undefined,
      toDate: sanitizeText(body.toDate, 20) || undefined,
      actor,
    });
    const buffer = buildMultiSheetXlsx(biAnalyticsRepository.toXlsxSheets(report));
    const fileName = `FO-BaoCao-${dataset}-${new Date().toISOString().slice(0, 10)}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.send(buffer);
  },
);

// ---------------- E-PROCUREMENT RFQ & SLA AUTO-SCORING ----------------
biAndProcurementRoutes.get('/procurement/tenders', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (actor.role === 'PARENT' || actor.role === 'DELIVERY_STAFF') {
    res.status(403).json({ message: 'Bạn không có quyền xem hồ sơ mời chào giá.' });
    return;
  }
  const schoolId =
    actor.role === 'SUPPLIER'
      ? (typeof req.query.schoolId === 'string' ? req.query.schoolId : 'ALL')
      : scopedReadSchoolId(
          actor,
          typeof req.query.schoolId === 'string' ? req.query.schoolId : undefined,
        );
  const status = typeof req.query.status === 'string' ? req.query.status : undefined;
  res.json(
    procurementTenderRepository.listTenders({
      schoolId,
      status,
      supplierId: actor.supplierId,
      actorRole: actor.role,
    }),
  );
});

biAndProcurementRoutes.post('/procurement/tenders', (req: Request, res: Response) => {
  const actor = getActor(res);
  if (
    !hasAnyPermission(actor, ['order:approve', 'order:create', 'school:manage', 'user:manage'])
  ) {
    res.status(403).json({ message: 'Bạn không có quyền mở gói mời chào giá mới.' });
    return;
  }
  const body = req.body as {
    schoolId?: string;
    title?: string;
    periodLabel?: string;
    deadlineDate?: string;
    priceWeight?: number;
    slaWeight?: number;
    items?: Array<{
      itemName?: string;
      categoryId?: string | null;
      unit?: string;
      estimatedQty?: number;
      ceilingPriceVnd?: number;
    }>;
  };
  const requestedSchoolId = sanitizeText(body.schoolId, 64);
  const schoolId = actor.schoolId ?? requestedSchoolId;
  if (!schoolId) {
    res.status(400).json({ message: 'Vui lòng chọn trường học mở gói chào giá.' });
    return;
  }
  if (!assertWriteSchoolScope(actor, requestedSchoolId || schoolId, res)) return;

  const title = sanitizeText(body.title, 200);
  const periodLabel = sanitizeText(body.periodLabel, 100);
  const deadlineDate = sanitizeText(body.deadlineDate, 20);
  const items: TenderItemSpec[] = Array.isArray(body.items)
    ? body.items
        .map((it) => ({
          itemName: sanitizeText(it.itemName, 160),
          categoryId: sanitizeText(it.categoryId, 64) || null,
          unit: (['kg', 'lít', 'suất', 'lô'].includes(String(it.unit))
            ? it.unit
            : 'kg') as 'kg' | 'lít' | 'suất' | 'lô',
          estimatedQty: parsePositiveNumber(it.estimatedQty) ?? 0,
          ceilingPriceVnd: parsePositiveNumber(it.ceilingPriceVnd) ?? 0,
        }))
        .filter((it) => it.itemName.length > 0 && it.estimatedQty > 0 && it.ceilingPriceVnd > 0)
    : [];

  if (title.length < 4 || !periodLabel || !deadlineDate || items.length === 0) {
    res.status(400).json({
      message: 'Vui lòng nhập tiêu đề, kỳ cung ứng, hạn nộp và tối thiểu 1 mặt hàng hợp lệ.',
    });
    return;
  }

  const priceWeight = Number(body.priceWeight ?? 60);
  const slaWeight = Number(body.slaWeight ?? 40);
  const created = procurementTenderRepository.createTender({
    schoolId,
    title,
    periodLabel,
    deadlineDate,
    items,
    priceWeight: Number.isFinite(priceWeight) ? priceWeight : 60,
    slaWeight: Number.isFinite(slaWeight) ? slaWeight : 40,
    createdByName: actor.fullName,
  });

  foodSupplyRepository.recordAuditLog({
    actorUserId: actor.id,
    actorName: actor.fullName,
    actorRole: actor.role,
    action: 'TENDER_CREATED',
    entityType: 'procurement_tenders',
    entityId: created.id,
    schoolId: created.schoolId,
    details: { tenderCode: created.tenderCode, itemCount: created.items.length },
  });

  res.status(201).json(created);
});

biAndProcurementRoutes.post(
  '/procurement/tenders/:id/bids',
  (req: Request, res: Response) => {
    const actor = getActor(res);
    if (actor.role !== 'SUPPLIER' || !actor.supplierId) {
      res.status(403).json({ message: 'Chỉ tài khoản Nhà cung cấp mới có thể nộp báo giá dự thầu.' });
      return;
    }
    const body = req.body as {
      prices?: Array<{ itemName?: string; unitPriceVnd?: number }>;
      notes?: string;
    };
    const prices = Array.isArray(body.prices)
      ? body.prices
          .map((p) => ({
            itemName: sanitizeText(p.itemName, 160),
            unitPriceVnd: parsePositiveNumber(p.unitPriceVnd) ?? 0,
          }))
          .filter((p) => p.itemName.length > 0 && p.unitPriceVnd > 0)
      : [];
    if (prices.length === 0) {
      res.status(400).json({ message: 'Vui lòng nhập đơn giá chào thầu hợp lệ.' });
      return;
    }

    try {
      const updated = procurementTenderRepository.submitBid(String(req.params.id), {
        supplierId: actor.supplierId,
        prices,
        notes: sanitizeText(body.notes, 400) || null,
        submittedByName: actor.fullName,
      });
      res.status(201).json(updated);
    } catch (err) {
      res.status(400).json({
        message: err instanceof Error ? err.message : 'Không thể nộp báo giá.',
      });
    }
  },
);

biAndProcurementRoutes.post(
  '/procurement/tenders/:id/award',
  (req: Request, res: Response) => {
    const actor = getActor(res);
    if (!hasAnyPermission(actor, ['order:approve', 'school:manage', 'user:manage'])) {
      res.status(403).json({ message: 'Bạn không có quyền trao thầu gói chào giá.' });
      return;
    }
    const existing = procurementTenderRepository.getTenderById(String(req.params.id));
    if (!existing) {
      res.status(404).json({ message: 'Không tìm thấy gói mời chào giá.' });
      return;
    }
    if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;

    const body = req.body as { bidId?: string };
    const bidId = sanitizeText(body.bidId, 64);
    if (!bidId) {
      res.status(400).json({ message: 'Vui lòng chọn hồ sơ nhà cung cấp trúng thầu.' });
      return;
    }

    try {
      const result = procurementTenderRepository.awardTender(existing.id, bidId);
      foodSupplyRepository.recordAuditLog({
        actorUserId: actor.id,
        actorName: actor.fullName,
        actorRole: actor.role,
        action: 'TENDER_AWARDED',
        entityType: 'procurement_tenders',
        entityId: existing.id,
        schoolId: existing.schoolId,
        details: {
          tenderCode: existing.tenderCode,
          awardedSupplierName: result.tender.awardedSupplierName,
          createdContractsCount: result.createdContractsCount,
        },
      });
      res.json(result);
    } catch (err) {
      res.status(400).json({
        message: err instanceof Error ? err.message : 'Không thể trao thầu.',
      });
    }
  },
);

biAndProcurementRoutes.patch(
  '/procurement/tenders/:id/close',
  (req: Request, res: Response) => {
    const actor = getActor(res);
    if (!hasAnyPermission(actor, ['order:approve', 'school:manage', 'user:manage'])) {
      res.status(403).json({ message: 'Bạn không có quyền đóng gói mời chào giá.' });
      return;
    }
    const existing = procurementTenderRepository.getTenderById(String(req.params.id));
    if (!existing) {
      res.status(404).json({ message: 'Không tìm thấy gói mời chào giá.' });
      return;
    }
    if (!assertWriteSchoolScope(actor, existing.schoolId, res)) return;
    res.json(procurementTenderRepository.closeTender(existing.id));
  },
);
