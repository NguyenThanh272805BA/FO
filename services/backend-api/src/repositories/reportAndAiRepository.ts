import { openDatabase } from '../db/connection.js';
import type { SupplyAnomalyAlertDto } from '../services/aiEngine.js';
import { foodSupplyRepository } from './foodSupplyRepository.js';

export interface InterAgencyReportDto {
  fromDate: string;
  toDate: string;
  schoolId: string;
  totalStudentsServed: number;
  totalBatches: number;
  validBatches: number;
  anomalyBatches: number;
  totalValueVnd: number;
  overallComplianceRate: number;
  averageParentRating: number;
  supplierBreakdown: Array<{
    supplierId: string;
    supplierCode: string;
    supplierName: string;
    batchCount: number;
    validCount: number;
    violationCount: number;
    totalValueVnd: number;
    complianceRate: number;
    riskScore: number;
    status: string;
  }>;
  categoryBreakdown: Array<{
    categoryName: string;
    batchCount: number;
    totalQuantity: number;
    unit: string;
    violationCount: number;
  }>;
  batches: Array<{
    batchCode: string;
    receivedDate: string;
    foodName: string;
    categoryName: string;
    supplierName: string;
    schoolName: string;
    quantity: number;
    unit: string;
    totalValueVnd: number;
    temperatureC: number | null;
    status: string;
    aiStatus: string;
    certificateNumber: string;
  }>;
}

function escapeCsvCell(val: string | number | null | undefined): string {
  const s = val === null || val === undefined ? '' : String(val);
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export const reportAndAiRepository = {
  getInterAgencyReport(filters: {
    fromDate?: string;
    toDate?: string;
    schoolId?: string;
    supplierId?: string;
  }): InterAgencyReportDto {
    const db = openDatabase();
    const fromDate = filters.fromDate?.slice(0, 10) || '2026-01-01';
    const toDate = filters.toDate?.slice(0, 10) || '2027-12-31';
    const schoolId = filters.schoolId || 'ALL';
    const supplierId = filters.supplierId || 'ALL';

    const conds = [
      'SUBSTR(fb.received_date, 1, 10) >= ?',
      'SUBSTR(fb.received_date, 1, 10) <= ?',
    ];
    const vals: string[] = [fromDate, toDate];

    if (schoolId !== 'ALL') {
      conds.push('fb.school_id = ?');
      vals.push(schoolId);
    }
    if (supplierId !== 'ALL') {
      conds.push('fb.supplier_id = ?');
      vals.push(supplierId);
    }
    const whereSql = `WHERE ${conds.join(' AND ')}`;

    const batchRows = db
      .prepare(
        `SELECT fb.batch_code, fb.received_date, fb.food_name, fc.name AS category_name,
                fb.supplier_id, sup.code AS supplier_code, sup.name AS supplier_name, sup.status AS supplier_status,
                fb.school_id, sch.name AS school_name,
                fb.quantity, fb.unit, fb.total_value_vnd, fb.temperature_c,
                fb.status, COALESCE(av.ai_status, 'ANALYZING') AS ai_status, fb.certificate_number
         FROM food_batches fb
         JOIN food_categories fc ON fc.id = fb.category_id
         JOIN suppliers sup ON sup.id = fb.supplier_id
         JOIN schools sch ON sch.id = fb.school_id
         LEFT JOIN ai_verifications av ON av.batch_id = fb.id
         ${whereSql}
         ORDER BY fb.received_date DESC`,
      )
      .all(...vals) as unknown as Array<{
      batch_code: string;
      received_date: string;
      food_name: string;
      category_name: string;
      supplier_id: string;
      supplier_code: string;
      supplier_name: string;
      supplier_status: string;
      school_id: string;
      school_name: string;
      quantity: number;
      unit: string;
      total_value_vnd: number;
      temperature_c: number | null;
      status: string;
      ai_status: string;
      certificate_number: string;
    }>;

    const schoolServingsRow = db
      .prepare(
        `SELECT COALESCE(SUM(student_count), 0) AS total_students
         FROM schools WHERE status = 'ACTIVE' ${schoolId !== 'ALL' ? 'AND id = ?' : ''}`,
      )
      .get(...(schoolId !== 'ALL' ? [schoolId] : [])) as unknown as {
      total_students: number;
    };

    const ratingRow = db
      .prepare(
        `SELECT AVG(pf.rating) AS avg_rating
         FROM parent_feedbacks pf
         JOIN daily_menus dm ON dm.id = pf.menu_id
         ${schoolId !== 'ALL' ? 'WHERE dm.school_id = ?' : ''}`,
      )
      .get(...(schoolId !== 'ALL' ? [schoolId] : [])) as unknown as {
      avg_rating: number | null;
    };

    const totalBatches = batchRows.length;
    const validBatches = batchRows.filter((b) => b.status === 'VALID').length;
    const anomalyBatches = batchRows.filter(
      (b) =>
        b.status === 'ANOMALY' ||
        b.status === 'REVIEW_NEEDED' ||
        b.ai_status === 'WARNING' ||
        b.ai_status === 'REJECTED',
    ).length;
    const totalValueVnd = batchRows.reduce((s, b) => s + b.total_value_vnd, 0);
    const overallComplianceRate =
      totalBatches === 0 ? 100 : Math.round((validBatches / totalBatches) * 1000) / 10;

    // Supplier breakdown
    const supMap = new Map<
      string,
      {
        supplierId: string;
        supplierCode: string;
        supplierName: string;
        batchCount: number;
        validCount: number;
        violationCount: number;
        totalValueVnd: number;
        status: string;
      }
    >();
    for (const b of batchRows) {
      const entry = supMap.get(b.supplier_id) ?? {
        supplierId: b.supplier_id,
        supplierCode: b.supplier_code,
        supplierName: b.supplier_name,
        batchCount: 0,
        validCount: 0,
        violationCount: 0,
        totalValueVnd: 0,
        status: b.supplier_status,
      };
      entry.batchCount += 1;
      if (b.status === 'VALID') entry.validCount += 1;
      if (
        b.status === 'ANOMALY' ||
        b.status === 'REVIEW_NEEDED' ||
        b.ai_status === 'WARNING' ||
        b.ai_status === 'REJECTED'
      ) {
        entry.violationCount += 1;
      }
      entry.totalValueVnd += b.total_value_vnd;
      supMap.set(b.supplier_id, entry);
    }

    const supplierBreakdown = [...supMap.values()].map((s) => {
      const complianceRate =
        s.batchCount === 0
          ? 100
          : Math.round((s.validCount / s.batchCount) * 1000) / 10;
      const riskScore = Math.min(
        100,
        Math.round(
          (s.violationCount / Math.max(1, s.batchCount)) * 75 +
            (s.status === 'SUSPENDED' ? 35 : s.status === 'WARNING' ? 15 : 0),
        ),
      );
      return {
        ...s,
        complianceRate,
        riskScore,
      };
    });

    // Category breakdown
    const catMap = new Map<
      string,
      {
        categoryName: string;
        batchCount: number;
        totalQuantity: number;
        unit: string;
        violationCount: number;
      }
    >();
    for (const b of batchRows) {
      const entry = catMap.get(b.category_name) ?? {
        categoryName: b.category_name,
        batchCount: 0,
        totalQuantity: 0,
        unit: b.unit,
        violationCount: 0,
      };
      entry.batchCount += 1;
      entry.totalQuantity = Math.round((entry.totalQuantity + b.quantity) * 100) / 100;
      if (b.status === 'ANOMALY' || b.status === 'REVIEW_NEEDED') {
        entry.violationCount += 1;
      }
      catMap.set(b.category_name, entry);
    }

    return {
      fromDate,
      toDate,
      schoolId,
      totalStudentsServed: schoolServingsRow.total_students ?? 0,
      totalBatches,
      validBatches,
      anomalyBatches,
      totalValueVnd,
      overallComplianceRate,
      averageParentRating: ratingRow.avg_rating
        ? Math.round(ratingRow.avg_rating * 10) / 10
        : 5.0,
      supplierBreakdown,
      categoryBreakdown: [...catMap.values()],
      batches: batchRows.map((b) => ({
        batchCode: b.batch_code,
        receivedDate: b.received_date,
        foodName: b.food_name,
        categoryName: b.category_name,
        supplierName: b.supplier_name,
        schoolName: b.school_name,
        quantity: b.quantity,
        unit: b.unit,
        totalValueVnd: b.total_value_vnd,
        temperatureC: b.temperature_c,
        status: b.status,
        aiStatus: b.ai_status,
        certificateNumber: b.certificate_number,
      })),
    };
  },

  buildReportCsvUtf8Bom(report: InterAgencyReportDto): string {
    const headers = [
      'Mã lô',
      'Thời gian tiếp nhận',
      'Tên thực phẩm',
      'Nhóm thực phẩm',
      'Nhà cung cấp',
      'Trường tiếp nhận',
      'Số lượng',
      'Đơn vị',
      'Giá trị (VND)',
      'Nhiệt độ (°C)',
      'Trạng thái lô',
      'Trạng thái AI',
      'Số chứng từ',
    ];
    const lines = [headers.map(escapeCsvCell).join(',')];
    for (const b of report.batches) {
      lines.push(
        [
          b.batchCode,
          b.receivedDate,
          b.foodName,
          b.categoryName,
          b.supplierName,
          b.schoolName,
          b.quantity,
          b.unit,
          b.totalValueVnd,
          b.temperatureC ?? '',
          b.status,
          b.aiStatus,
          b.certificateNumber,
        ]
          .map(escapeCsvCell)
          .join(','),
      );
    }
    return `\uFEFF${lines.join('\r\n')}`;
  },

  detectSupplyChainAnomalies(filters?: {
    schoolId?: string;
    supplierId?: string;
  }): {
    alerts: SupplyAnomalyAlertDto[];
    supplierRiskScores: Array<{
      supplierId: string;
      supplierName: string;
      riskScore: number;
      riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
      reason: string;
    }>;
  } {
    const db = openDatabase();
    const schoolId = filters?.schoolId || 'ALL';
    const supplierId = filters?.supplierId || 'ALL';
    const alerts: SupplyAnomalyAlertDto[] = [];
    const nowIso = new Date().toISOString();

    // 1. Cold-chain & category temperature excursions
    const tempRows = db
      .prepare(
        `SELECT fb.id, fb.batch_code, fb.food_name, fb.temperature_c, fb.school_id, fb.supplier_id,
                fb.received_date, fc.name AS cat_name, fc.storage_temp_min, fc.storage_temp_max,
                sch.name AS school_name
         FROM food_batches fb
         JOIN food_categories fc ON fc.id = fb.category_id
         JOIN schools sch ON sch.id = fb.school_id
         WHERE fb.temperature_c IS NOT NULL
           AND fc.storage_temp_min IS NOT NULL
           AND fc.storage_temp_max IS NOT NULL
           AND (fb.temperature_c < fc.storage_temp_min OR fb.temperature_c > fc.storage_temp_max)
           ${schoolId !== 'ALL' ? 'AND fb.school_id = ?' : ''}
           ${supplierId !== 'ALL' ? 'AND fb.supplier_id = ?' : ''}`,
      )
      .all(
        ...[
          ...(schoolId !== 'ALL' ? [schoolId] : []),
          ...(supplierId !== 'ALL' ? [supplierId] : []),
        ],
      ) as unknown as Array<{
      id: string;
      batch_code: string;
      food_name: string;
      temperature_c: number;
      school_id: string;
      supplier_id: string;
      received_date: string;
      cat_name: string;
      storage_temp_min: number;
      storage_temp_max: number;
      school_name: string;
    }>;

    for (const t of tempRows) {
      alerts.push({
        id: `anom-temp-${t.id}`,
        severity: 'HIGH',
        category: 'COLD_CHAIN',
        title: `Lệch ngưỡng nhiệt độ chuỗi lạnh (${t.batch_code})`,
        description: `${t.food_name} tại ${t.school_name} ghi nhận ${t.temperature_c}°C (ngưỡng chuẩn ${t.cat_name}: ${t.storage_temp_min}°C đến ${t.storage_temp_max}°C).`,
        entityCode: t.batch_code,
        schoolId: t.school_id,
        supplierId: t.supplier_id,
        detectedAt: t.received_date,
      });
    }

    // 2. Near-expiry FEFO stock in school warehouses
    const stockItems = foodSupplyRepository.listInventoryStockFefo({
      schoolId,
    });
    for (const st of stockItems) {
      if (st.nearExpiry) {
        alerts.push({
          id: `anom-exp-${st.batchId}`,
          severity: st.hoursUntilExpiry <= 0 ? 'HIGH' : 'MEDIUM',
          category: 'SHELF_LIFE',
          title:
            st.hoursUntilExpiry <= 0
              ? `Lô tồn kho đã quá hạn sử dụng (${st.batchCode})`
              : `Cảnh báo FEFO sắp hết hạn trong ${st.hoursUntilExpiry}h (${st.batchCode})`,
          description: `${st.foodName} còn tồn ${st.remainingQuantity} ${st.unit} tại ${st.warehouseName} (${st.schoolName}).`,
          entityCode: st.batchCode,
          schoolId: st.schoolId,
          supplierId: null,
          detectedAt: nowIso,
        });
      }
    }

    // 3. Price statistical outliers (> 1.75x average unit price in category)
    const priceRows = db
      .prepare(
        `SELECT fb.id, fb.batch_code, fb.food_name, fb.quantity, fb.unit, fb.total_value_vnd,
                fb.school_id, fb.supplier_id, fb.received_date, fc.id AS cat_id, fc.name AS cat_name
         FROM food_batches fb
         JOIN food_categories fc ON fc.id = fb.category_id
         WHERE fb.quantity > 0`,
      )
      .all() as unknown as Array<{
      id: string;
      batch_code: string;
      food_name: string;
      quantity: number;
      unit: string;
      total_value_vnd: number;
      school_id: string;
      supplier_id: string;
      received_date: string;
      cat_id: string;
      cat_name: string;
    }>;

    const unitPricesByCat = new Map<string, number[]>();
    for (const p of priceRows) {
      const list = unitPricesByCat.get(p.cat_id) ?? [];
      list.push(p.total_value_vnd / p.quantity);
      unitPricesByCat.set(p.cat_id, list);
    }

    for (const p of priceRows) {
      if (schoolId !== 'ALL' && p.school_id !== schoolId) continue;
      if (supplierId !== 'ALL' && p.supplier_id !== supplierId) continue;
      const list = unitPricesByCat.get(p.cat_id) ?? [];
      if (list.length < 2) continue;
      const avg = list.reduce((a, b) => a + b, 0) / list.length;
      const unitPrice = p.total_value_vnd / p.quantity;
      if (avg > 0 && (unitPrice > avg * 1.85 || unitPrice < avg * 0.35)) {
        alerts.push({
          id: `anom-price-${p.id}`,
          severity: 'MEDIUM',
          category: 'PRICE_OUTLIER',
          title: `Đơn giá bất thường so với mặt bằng nhóm ${p.cat_name} (${p.batch_code})`,
          description: `Đơn giá ${Math.round(unitPrice).toLocaleString('vi-VN')} ₫/${p.unit} lệch đáng kể so với trung bình nhóm (${Math.round(avg).toLocaleString('vi-VN')} ₫/${p.unit}).`,
          entityCode: p.batch_code,
          schoolId: p.school_id,
          supplierId: p.supplier_id,
          detectedAt: p.received_date,
        });
      }
    }

    // 4. Supplier risk scoring & expiring certificates
    const suppliers = foodSupplyRepository.listSuppliers();
    const soonDate = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const supplierRiskScores = suppliers
      .filter((s) => supplierId === 'ALL' || s.id === supplierId)
      .map((s) => {
        const supBatches = db
          .prepare(
            `SELECT COUNT(*) AS total,
                    SUM(CASE WHEN status IN ('ANOMALY', 'REVIEW_NEEDED') THEN 1 ELSE 0 END) AS bad
             FROM food_batches WHERE supplier_id = ?`,
          )
          .get(s.id) as unknown as { total: number; bad: number | null };

        const expiringCerts = s.certificationsDetail.filter(
          (c) => c.expiryDate.slice(0, 10) <= soonDate,
        );
        for (const cert of expiringCerts) {
          alerts.push({
            id: `anom-cert-${s.id}-${cert.code}`,
            severity: cert.expiryDate.slice(0, 10) < nowIso.slice(0, 10) ? 'HIGH' : 'MEDIUM',
            category: 'SUPPLIER_RISK',
            title: `Chứng nhận ${cert.name} của ${s.code} sắp/đã hết hạn`,
            description: `${s.name} có chứng nhận ${cert.name} (${cert.code}) hạn ngày ${cert.expiryDate.slice(0, 10)}.`,
            entityCode: s.code,
            schoolId: null,
            supplierId: s.id,
            detectedAt: nowIso,
          });
        }

        const violationRatio =
          supBatches.total === 0 ? 0 : (supBatches.bad ?? 0) / supBatches.total;
        const score = Math.min(
          100,
          Math.round(
            violationRatio * 60 +
              expiringCerts.length * 18 +
              (s.status === 'SUSPENDED' ? 40 : s.status === 'WARNING' ? 15 : 0),
          ),
        );
        const riskLevel: 'LOW' | 'MEDIUM' | 'HIGH' =
          score >= 50 ? 'HIGH' : score >= 22 ? 'MEDIUM' : 'LOW';
        const reason =
          score === 0
            ? '100% lô hàng đạt chuẩn, chứng nhận còn hiệu lực dài hạn.'
            : `${supBatches.bad ?? 0}/${supBatches.total} lô có cảnh báo; ${expiringCerts.length} chứng chỉ cần gia hạn.`;

        return {
          supplierId: s.id,
          supplierName: s.name,
          riskScore: score,
          riskLevel,
          reason,
        };
      })
      .sort((a, b) => b.riskScore - a.riskScore);

    return { alerts, supplierRiskScores };
  },
};
