import { openDatabase } from '../db/connection.js';
import type { XlsxSheetInput } from '../services/xlsxBuilder.js';
import type { AuthenticatedUserDto } from './foodSupplyRepository.js';
import { mealPlanAndFinanceRepository } from './mealPlanAndFinanceRepository.js';

export interface SupplierScorecardRowDto {
  supplierId: string;
  supplierCode: string;
  supplierName: string;
  status: string;
  batchCount: number;
  orderCount: number;
  fulfillmentRatePct: number;
  rejectionRatePct: number;
  coldChainViolations: number;
  recallCount: number;
  complianceRate: number;
  slaScore: number;
  grade: 'A' | 'B' | 'C' | 'D';
}

export interface PriceAnomalyRowDto {
  orderItemId: string;
  orderCode: string;
  deliveryDate: string;
  schoolId: string;
  schoolName: string;
  supplierId: string;
  supplierName: string;
  foodName: string;
  quantity: number;
  unit: string;
  unitPriceVnd: number;
  contractPriceVnd: number | null;
  cityAvgPriceVnd: number;
  variancePct: number;
  excessCostVnd: number;
  flag: 'NORMAL' | 'ELEVATED' | 'ANOMALY';
}

export interface DemandForecastDto {
  schoolId: string;
  horizonDays: number;
  historicalAvgServingsPerDay: number;
  trendPct: number;
  forecastTotalServings: number;
  estimatedTotalBudgetVnd: number;
  dailyPoints: Array<{
    date: string;
    dayLabel: string;
    predictedServings: number;
    estimatedBudgetVnd: number;
  }>;
  ingredientForecast: Array<{
    itemName: string;
    unit: string;
    estimatedQuantity: number;
    estimatedCostVnd: number;
  }>;
}

export interface CustomReportColumnDef {
  key: string;
  label: string;
}

export interface CustomReportDatasetSchema {
  dataset: 'batches' | 'orders' | 'inspections' | 'suppliers';
  label: string;
  description: string;
  columns: CustomReportColumnDef[];
}

export interface CustomReportResultDto {
  dataset: 'batches' | 'orders' | 'inspections' | 'suppliers';
  title: string;
  generatedAt: string;
  columns: CustomReportColumnDef[];
  rows: Array<Record<string, string | number | null>>;
  totalRows: number;
}

const REPORT_SCHEMAS: CustomReportDatasetSchema[] = [
  {
    dataset: 'batches',
    label: 'Lô thực phẩm & Chuỗi lạnh',
    description: 'Chi tiết lô hàng, nhiệt độ, hạn sử dụng, trạng thái kiểm định & thu hồi.',
    columns: [
      { key: 'batchCode', label: 'Mã lô' },
      { key: 'foodName', label: 'Tên thực phẩm' },
      { key: 'supplierName', label: 'Nhà cung cấp' },
      { key: 'schoolName', label: 'Trường học' },
      { key: 'quantity', label: 'Số lượng' },
      { key: 'unit', label: 'Đơn vị' },
      { key: 'temperatureC', label: 'Nhiệt độ (°C)' },
      { key: 'totalValueVnd', label: 'Giá trị (VND)' },
      { key: 'status', label: 'Trạng thái' },
      { key: 'receivedDate', label: 'Ngày nhập' },
      { key: 'expiryDate', label: 'Hạn sử dụng' },
    ],
  },
  {
    dataset: 'orders',
    label: 'Đơn đặt hàng cung ứng',
    description: 'Tổng hợp đơn hàng theo trường, nhà cung cấp, giá trị và tiến độ giao.',
    columns: [
      { key: 'orderCode', label: 'Mã đơn' },
      { key: 'schoolName', label: 'Trường học' },
      { key: 'supplierName', label: 'Nhà cung cấp' },
      { key: 'deliveryDate', label: 'Ngày giao' },
      { key: 'itemCount', label: 'Số mặt hàng' },
      { key: 'totalAmountVnd', label: 'Tổng giá trị (VND)' },
      { key: 'status', label: 'Trạng thái' },
    ],
  },
  {
    dataset: 'inspections',
    label: 'Sổ Kiểm thực 3 bước (QĐ 1246)',
    description: 'Kết quả kiểm tra cảm quan, nhiệt độ tâm món và vệ sinh bếp ăn.',
    columns: [
      { key: 'inspectionDate', label: 'Ngày kiểm thực' },
      { key: 'schoolName', label: 'Trường học' },
      { key: 'stepNumber', label: 'Bước' },
      { key: 'dishName', label: 'Món / Nguyên liệu' },
      { key: 'checkTime', label: 'Giờ đo' },
      { key: 'tempC', label: 'Nhiệt độ (°C)' },
      { key: 'sensoryResult', label: 'Cảm quan' },
      { key: 'hygieneStatus', label: 'Vệ sinh' },
      { key: 'inspectorName', label: 'Người kiểm tra' },
    ],
  },
  {
    dataset: 'suppliers',
    label: 'Bảng điểm SLA Nhà cung cấp',
    description: 'Xếp hạng SLA, tỷ lệ giao đủ, tỷ lệ từ chối và vi phạm chuỗi lạnh.',
    columns: [
      { key: 'supplierCode', label: 'Mã NCC' },
      { key: 'supplierName', label: 'Tên nhà cung cấp' },
      { key: 'batchCount', label: 'Số lô' },
      { key: 'fulfillmentRatePct', label: 'Tỷ lệ giao đủ (%)' },
      { key: 'rejectionRatePct', label: 'Tỷ lệ từ chối (%)' },
      { key: 'coldChainViolations', label: 'Vi phạm lạnh' },
      { key: 'recallCount', label: 'Số lần thu hồi' },
      { key: 'slaScore', label: 'Điểm SLA' },
      { key: 'grade', label: 'Xếp loại' },
    ],
  },
];

export const biAnalyticsRepository = {
  getSupplierScorecard(filters?: {
    schoolId?: string;
    fromDate?: string;
    toDate?: string;
  }): SupplierScorecardRowDto[] {
    const db = openDatabase();
    const suppliers = db
      .prepare(
        `SELECT id, code, name, compliance_rate, status FROM suppliers ORDER BY compliance_rate DESC`,
      )
      .all() as unknown as Array<{
      id: string;
      code: string;
      name: string;
      compliance_rate: number;
      status: string;
    }>;

    const schoolFilter = filters?.schoolId && filters.schoolId !== 'ALL' ? filters.schoolId : null;
    const fromDate = filters?.fromDate ? filters.fromDate.slice(0, 10) : null;
    const toDate = filters?.toDate ? filters.toDate.slice(0, 10) : null;

    return suppliers
      .map((sup) => {
        const bConds = ['supplier_id = ?'];
        const bVals: string[] = [sup.id];
        if (schoolFilter) {
          bConds.push('school_id = ?');
          bVals.push(schoolFilter);
        }
        if (fromDate) {
          bConds.push('SUBSTR(received_date, 1, 10) >= ?');
          bVals.push(fromDate);
        }
        if (toDate) {
          bConds.push('SUBSTR(received_date, 1, 10) <= ?');
          bVals.push(toDate);
        }
        const batchStats = db
          .prepare(
            `SELECT COUNT(*) AS cnt,
                    COALESCE(SUM(quantity), 0) AS total_qty,
                    COALESCE(SUM(rejected_quantity), 0) AS rej_qty,
                    COALESCE(SUM(CASE WHEN status IN ('ANOMALY', 'REVIEW_NEEDED') THEN 1 ELSE 0 END), 0) AS violation_cnt,
                    COALESCE(SUM(CASE WHEN is_recalled = 1 THEN 1 ELSE 0 END), 0) AS recall_cnt
             FROM food_batches WHERE ${bConds.join(' AND ')}`,
          )
          .get(...bVals) as unknown as {
          cnt: number;
          total_qty: number;
          rej_qty: number;
          violation_cnt: number;
          recall_cnt: number;
        };

        const oConds = ['supplier_id = ?'];
        const oVals: string[] = [sup.id];
        if (schoolFilter) {
          oConds.push('school_id = ?');
          oVals.push(schoolFilter);
        }
        const orderStats = db
          .prepare(
            `SELECT COUNT(*) AS cnt,
                    COALESCE(SUM(CASE WHEN status = 'COMPLETED' THEN 1 ELSE 0 END), 0) AS done_cnt
             FROM purchase_orders WHERE ${oConds.join(' AND ')}`,
          )
          .get(...oVals) as unknown as { cnt: number; done_cnt: number };

        const rejectionRatePct =
          batchStats.total_qty > 0
            ? Math.round((batchStats.rej_qty / batchStats.total_qty) * 1000) / 10
            : 0;
        const fulfillmentRatePct = Math.max(0, Math.round((100 - rejectionRatePct) * 10) / 10);

        // Weighted SLA score: 50% compliance rate + 25% fulfillment - cold chain & recall penalties
        const penalty =
          batchStats.violation_cnt * 6 +
          batchStats.recall_cnt * 15 +
          rejectionRatePct * 1.2 +
          (sup.status === 'WARNING' ? 8 : sup.status === 'SUSPENDED' ? 25 : 0);
        const slaScore = Math.max(
          0,
          Math.min(
            100,
            Math.round((sup.compliance_rate * 0.7 + fulfillmentRatePct * 0.3 - penalty * 0.6) * 10) /
              10,
          ),
        );

        const grade: 'A' | 'B' | 'C' | 'D' =
          slaScore >= 90 ? 'A' : slaScore >= 80 ? 'B' : slaScore >= 65 ? 'C' : 'D';

        return {
          supplierId: sup.id,
          supplierCode: sup.code,
          supplierName: sup.name,
          status: sup.status,
          batchCount: batchStats.cnt,
          orderCount: orderStats.cnt,
          fulfillmentRatePct,
          rejectionRatePct,
          coldChainViolations: batchStats.violation_cnt,
          recallCount: batchStats.recall_cnt,
          complianceRate: sup.compliance_rate,
          slaScore,
          grade,
        };
      })
      .sort((a, b) => b.slaScore - a.slaScore);
  },

  getPriceAnomalyRadar(filters?: { schoolId?: string }): PriceAnomalyRowDto[] {
    const db = openDatabase();
    const schoolFilter = filters?.schoolId && filters.schoolId !== 'ALL' ? filters.schoolId : null;

    const allRows = db
      .prepare(
        `SELECT oi.id AS order_item_id, po.order_code, po.delivery_date, po.school_id,
                sch.name AS school_name, po.supplier_id, sup.name AS supplier_name,
                oi.food_name, oi.quantity, oi.unit, oi.unit_price_vnd
         FROM order_items oi
         JOIN purchase_orders po ON po.id = oi.order_id
         JOIN schools sch ON sch.id = po.school_id
         JOIN suppliers sup ON sup.id = po.supplier_id
         ORDER BY po.delivery_date DESC`,
      )
      .all() as unknown as Array<{
      order_item_id: string;
      order_code: string;
      delivery_date: string;
      school_id: string;
      school_name: string;
      supplier_id: string;
      supplier_name: string;
      food_name: string;
      quantity: number;
      unit: string;
      unit_price_vnd: number;
    }>;

    const contracts = db
      .prepare(
        `SELECT supplier_id, school_id, item_name, contract_price_vnd
         FROM supplier_price_contracts WHERE status = 'ACTIVE'`,
      )
      .all() as unknown as Array<{
      supplier_id: string;
      school_id: string | null;
      item_name: string;
      contract_price_vnd: number;
    }>;

    // Citywide average unit price per normalized item name
    const citySum = new Map<string, { sum: number; cnt: number }>();
    for (const r of allRows) {
      const k = r.food_name.trim().toLowerCase();
      const prev = citySum.get(k) ?? { sum: 0, cnt: 0 };
      prev.sum += r.unit_price_vnd;
      prev.cnt += 1;
      citySum.set(k, prev);
    }

    const filtered = schoolFilter
      ? allRows.filter((r) => r.school_id === schoolFilter)
      : allRows;

    return filtered
      .map((r) => {
        const lowerName = r.food_name.trim().toLowerCase();
        const avgEntry = citySum.get(lowerName);
        const cityAvgPriceVnd = avgEntry
          ? Math.round(avgEntry.sum / avgEntry.cnt)
          : r.unit_price_vnd;

        // Match contract: prefer same supplier/school, else best active item match
        const exactContract = contracts.find(
          (c) =>
            c.supplier_id === r.supplier_id &&
            (c.school_id === null || c.school_id === r.school_id) &&
            (lowerName.includes(c.item_name.toLowerCase()) ||
              c.item_name.toLowerCase().includes(lowerName)),
        );
        const itemContract =
          exactContract ??
          contracts.find(
            (c) =>
              lowerName.includes(c.item_name.toLowerCase()) ||
              c.item_name.toLowerCase().includes(lowerName),
          );

        const contractPriceVnd = itemContract?.contract_price_vnd ?? null;
        const baseline = contractPriceVnd ?? cityAvgPriceVnd;
        const variancePct =
          baseline > 0
            ? Math.round(((r.unit_price_vnd - baseline) / baseline) * 1000) / 10
            : 0;
        const excessCostVnd =
          r.unit_price_vnd > baseline
            ? Math.round((r.unit_price_vnd - baseline) * r.quantity)
            : 0;

        const flag: 'NORMAL' | 'ELEVATED' | 'ANOMALY' =
          variancePct >= 15 ? 'ANOMALY' : variancePct >= 5 ? 'ELEVATED' : 'NORMAL';

        return {
          orderItemId: r.order_item_id,
          orderCode: r.order_code,
          deliveryDate: r.delivery_date,
          schoolId: r.school_id,
          schoolName: r.school_name,
          supplierId: r.supplier_id,
          supplierName: r.supplier_name,
          foodName: r.food_name,
          quantity: r.quantity,
          unit: r.unit,
          unitPriceVnd: r.unit_price_vnd,
          contractPriceVnd,
          cityAvgPriceVnd,
          variancePct,
          excessCostVnd,
          flag,
        };
      })
      .sort((a, b) => b.variancePct - a.variancePct);
  },

  getDemandForecast(filters: {
    schoolId: string;
    horizonDays: number;
  }): DemandForecastDto {
    const db = openDatabase();
    const horizonDays = Math.min(30, Math.max(5, Math.round(filters.horizonDays || 7)));
    const isAll = !filters.schoolId || filters.schoolId === 'ALL';

    const schoolTotals = db
      .prepare(
        `SELECT COALESCE(SUM(student_count), 1000) AS total_students FROM schools ${isAll ? '' : 'WHERE id = ?'}`,
      )
      .get(...(isAll ? [] : [filters.schoolId])) as unknown as {
      total_students: number;
    };

    const attRows = db
      .prepare(
        `SELECT attendance_date, SUM(confirmed_servings) AS servings,
                AVG(unit_meal_budget_vnd) AS avg_budget
         FROM meal_attendance
         ${isAll ? '' : 'WHERE school_id = ?'}
         GROUP BY attendance_date
         ORDER BY attendance_date DESC
         LIMIT 14`,
      )
      .all(...(isAll ? [] : [filters.schoolId])) as unknown as Array<{
      attendance_date: string;
      servings: number;
      avg_budget: number;
    }>;

    const avgBudget =
      attRows.length > 0
        ? Math.round(attRows.reduce((s, r) => s + r.avg_budget, 0) / attRows.length)
        : 35000;
    const baseAvgServings =
      attRows.length > 0
        ? Math.round(attRows.reduce((s, r) => s + r.servings, 0) / attRows.length)
        : Math.round(schoolTotals.total_students * 0.96);

    let trendPct = 0;
    if (attRows.length >= 2) {
      const latest = attRows[0].servings;
      const oldest = attRows[attRows.length - 1].servings;
      if (oldest > 0) {
        trendPct = Math.round(((latest - oldest) / oldest) * 1000) / 10;
      }
    }

    const weekdayLabels = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const dailyPoints: DemandForecastDto['dailyPoints'] = [];
    const cursor = new Date();
    cursor.setHours(0, 0, 0, 0);

    while (dailyPoints.length < horizonDays) {
      cursor.setDate(cursor.getDate() + 1);
      const dow = cursor.getDay();
      if (dow === 0 || dow === 6) continue; // school weekdays only
      const stepFactor = 1 + (trendPct / 100) * (dailyPoints.length / horizonDays) * 0.35;
      const predictedServings = Math.max(100, Math.round(baseAvgServings * stepFactor));
      dailyPoints.push({
        date: cursor.toISOString().slice(0, 10),
        dayLabel: weekdayLabels[dow] ?? '',
        predictedServings,
        estimatedBudgetVnd: predictedServings * avgBudget,
      });
    }

    const forecastTotalServings = dailyPoints.reduce((s, p) => s + p.predictedServings, 0);
    const estimatedTotalBudgetVnd = dailyPoints.reduce(
      (s, p) => s + p.estimatedBudgetVnd,
      0,
    );

    // Aggregate ingredient demand across recipe library average
    const recipes = mealPlanAndFinanceRepository.listRecipes(isAll ? undefined : filters.schoolId);
    const contracts = mealPlanAndFinanceRepository.listPriceContracts({
      schoolId: isAll ? undefined : filters.schoolId,
      status: 'ACTIVE',
    });
    const ingMap = new Map<
      string,
      { itemName: string; unit: string; totalPer100: number; count: number }
    >();
    for (const r of recipes) {
      for (const ing of r.ingredientsPer100) {
        const key = `${ing.itemName.toLowerCase()}|${ing.unit}`;
        const prev = ingMap.get(key) ?? {
          itemName: ing.itemName,
          unit: ing.unit,
          totalPer100: 0,
          count: 0,
        };
        prev.totalPer100 += ing.quantityPer100;
        prev.count += 1;
        ingMap.set(key, prev);
      }
    }

    const servingRatio = forecastTotalServings / 100 / Math.max(1, Math.min(5, recipes.length));
    const ingredientForecast = [...ingMap.values()]
      .map((item) => {
        const estimatedQuantity = Math.round(item.totalPer100 * servingRatio * 10) / 10;
        const contract = contracts.find(
          (c) =>
            c.itemName.toLowerCase().includes(item.itemName.toLowerCase()) ||
            item.itemName.toLowerCase().includes(c.itemName.toLowerCase()),
        );
        const unitPrice =
          contract?.contractPriceVnd ?? (item.unit === 'suất' ? 8500 : 45000);
        return {
          itemName: item.itemName,
          unit: item.unit,
          estimatedQuantity,
          estimatedCostVnd: Math.round(estimatedQuantity * unitPrice),
        };
      })
      .sort((a, b) => b.estimatedCostVnd - a.estimatedCostVnd)
      .slice(0, 10);

    return {
      schoolId: isAll ? 'ALL' : filters.schoolId,
      horizonDays,
      historicalAvgServingsPerDay: baseAvgServings,
      trendPct,
      forecastTotalServings,
      estimatedTotalBudgetVnd,
      dailyPoints,
      ingredientForecast,
    };
  },

  getCustomReportSchemas(): CustomReportDatasetSchema[] {
    return REPORT_SCHEMAS;
  },

  runCustomReport(input: {
    dataset: 'batches' | 'orders' | 'inspections' | 'suppliers';
    columns: string[];
    schoolId?: string;
    fromDate?: string;
    toDate?: string;
    actor: AuthenticatedUserDto;
  }): CustomReportResultDto {
    const schema = REPORT_SCHEMAS.find((s) => s.dataset === input.dataset) ?? REPORT_SCHEMAS[0];
    const allowedKeySet = new Set(schema.columns.map((c) => c.key));
    const selectedCols = input.columns
      .filter((k) => allowedKeySet.has(k))
      .map((k) => schema.columns.find((c) => c.key === k)!)
      .filter(Boolean);
    const activeColumns = selectedCols.length > 0 ? selectedCols : schema.columns;

    const effectiveSchoolId = input.actor.schoolId ?? (input.schoolId && input.schoolId !== 'ALL' ? input.schoolId : null);
    const fromDate = input.fromDate?.slice(0, 10) || null;
    const toDate = input.toDate?.slice(0, 10) || null;
    const db = openDatabase();
    let rawRows: Array<Record<string, string | number | null>> = [];

    if (schema.dataset === 'batches') {
      const conds: string[] = [];
      const vals: string[] = [];
      if (effectiveSchoolId) {
        conds.push('fb.school_id = ?');
        vals.push(effectiveSchoolId);
      }
      if (input.actor.supplierId) {
        conds.push('fb.supplier_id = ?');
        vals.push(input.actor.supplierId);
      }
      if (fromDate) {
        conds.push('SUBSTR(fb.received_date, 1, 10) >= ?');
        vals.push(fromDate);
      }
      if (toDate) {
        conds.push('SUBSTR(fb.received_date, 1, 10) <= ?');
        vals.push(toDate);
      }
      const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      rawRows = db
        .prepare(
          `SELECT fb.batch_code AS batchCode, fb.food_name AS foodName,
                  sup.name AS supplierName, sch.name AS schoolName,
                  fb.quantity, fb.unit, fb.temperature_c AS temperatureC,
                  fb.total_value_vnd AS totalValueVnd, fb.status,
                  fb.received_date AS receivedDate, fb.expiry_date AS expiryDate
           FROM food_batches fb
           JOIN suppliers sup ON sup.id = fb.supplier_id
           JOIN schools sch ON sch.id = fb.school_id
           ${where} ORDER BY fb.received_date DESC LIMIT 500`,
        )
        .all(...vals) as unknown as Array<Record<string, string | number | null>>;
    } else if (schema.dataset === 'orders') {
      const conds: string[] = [];
      const vals: string[] = [];
      if (effectiveSchoolId) {
        conds.push('po.school_id = ?');
        vals.push(effectiveSchoolId);
      }
      if (input.actor.supplierId) {
        conds.push('po.supplier_id = ?');
        vals.push(input.actor.supplierId);
      }
      if (fromDate) {
        conds.push('SUBSTR(po.delivery_date, 1, 10) >= ?');
        vals.push(fromDate);
      }
      if (toDate) {
        conds.push('SUBSTR(po.delivery_date, 1, 10) <= ?');
        vals.push(toDate);
      }
      const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      rawRows = db
        .prepare(
          `SELECT po.order_code AS orderCode, sch.name AS schoolName,
                  sup.name AS supplierName, po.delivery_date AS deliveryDate,
                  po.item_count AS itemCount, po.total_amount_vnd AS totalAmountVnd, po.status
           FROM purchase_orders po
           JOIN schools sch ON sch.id = po.school_id
           JOIN suppliers sup ON sup.id = po.supplier_id
           ${where} ORDER BY po.delivery_date DESC LIMIT 500`,
        )
        .all(...vals) as unknown as Array<Record<string, string | number | null>>;
    } else if (schema.dataset === 'inspections') {
      const conds: string[] = [];
      const vals: string[] = [];
      if (effectiveSchoolId) {
        conds.push('ki.school_id = ?');
        vals.push(effectiveSchoolId);
      }
      if (fromDate) {
        conds.push('ki.inspection_date >= ?');
        vals.push(fromDate);
      }
      if (toDate) {
        conds.push('ki.inspection_date <= ?');
        vals.push(toDate);
      }
      const where = conds.length > 0 ? `WHERE ${conds.join(' AND ')}` : '';
      rawRows = db
        .prepare(
          `SELECT ki.inspection_date AS inspectionDate, sch.name AS schoolName,
                  ki.step_number AS stepNumber, ki.dish_name AS dishName,
                  ki.check_time AS checkTime, ki.temp_c AS tempC,
                  ki.sensory_result AS sensoryResult, ki.hygiene_status AS hygieneStatus,
                  ki.inspector_name AS inspectorName
           FROM kitchen_inspections ki
           JOIN schools sch ON sch.id = ki.school_id
           ${where} ORDER BY ki.inspection_date DESC LIMIT 500`,
        )
        .all(...vals) as unknown as Array<Record<string, string | number | null>>;
    } else {
      const cards = this.getSupplierScorecard({
        schoolId: effectiveSchoolId ?? 'ALL',
        fromDate: fromDate ?? undefined,
        toDate: toDate ?? undefined,
      });
      rawRows = cards.map((c) => ({
        supplierCode: c.supplierCode,
        supplierName: c.supplierName,
        batchCount: c.batchCount,
        fulfillmentRatePct: c.fulfillmentRatePct,
        rejectionRatePct: c.rejectionRatePct,
        coldChainViolations: c.coldChainViolations,
        recallCount: c.recallCount,
        slaScore: c.slaScore,
        grade: c.grade,
      }));
    }

    const projected = rawRows.map((row) => {
      const obj: Record<string, string | number | null> = {};
      for (const col of activeColumns) {
        obj[col.key] = row[col.key] ?? null;
      }
      return obj;
    });

    return {
      dataset: schema.dataset,
      title: schema.label,
      generatedAt: new Date().toISOString(),
      columns: activeColumns,
      rows: projected,
      totalRows: projected.length,
    };
  },

  toXlsxSheets(report: CustomReportResultDto): XlsxSheetInput[] {
    return [
      {
        name: report.title,
        headers: report.columns.map((c) => c.label),
        rows: report.rows.map((r) => report.columns.map((c) => r[c.key] ?? '')),
      },
    ];
  },
};
