export interface OcrDocumentInput {
  batchFoodName: string;
  declaredCertNumber: string;
  declaredExpiryDate: string;
  receivedDate: string;
  declaredTempC: number | null;
  categoryCode: string;
  categoryName: string;
  storageTempMin: number | null;
  storageTempMax: number | null;
  minShelfLifeDays: number;
  supplierStatus: 'ACTIVE' | 'WARNING' | 'SUSPENDED';
  expiredCertNames: readonly string[];
  ocrText?: string;
  extractedCertNumber?: string;
  extractedHarvestDate?: string;
  extractedExpiryDate?: string;
}

export interface OcrVerificationOutput {
  aiStatus: 'VERIFIED' | 'WARNING' | 'REJECTED';
  batchStatus: 'VALID' | 'IN_TRANSIT' | 'REVIEW_NEEDED' | 'ANOMALY';
  confidence: number;
  summary: string;
  mismatchLabel: string | null;
  expectedValue: string | null;
  detectedValue: string | null;
}

function extractPatternsFromRawOcr(rawText: string): {
  certCode?: string;
  harvestDate?: string;
  expiryDate?: string;
} {
  const certMatch = rawText.match(
    /\b(?:KD-TY|VG-HN|VG-MB|HQ-TS|CBCL|VSATTP|ISO|ATTP)[A-Z0-9-]{3,24}\b/i,
  );
  const dateMatches = [
    ...rawText.matchAll(/\b(\d{1,2}[/-]\d{1,2}[/-]\d{4}|\d{4}-\d{2}-\d{2})\b/g),
  ].map((m) => m[1]);

  return {
    certCode: certMatch ? certMatch[0].toUpperCase() : undefined,
    harvestDate: dateMatches[0],
    expiryDate: dateMatches.length > 1 ? dateMatches[dateMatches.length - 1] : undefined,
  };
}

function normalizeDatePrefix(dateStr: string): string {
  const trimmed = dateStr.trim();
  const dmy = trimmed.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, '0')}-${dmy[1].padStart(2, '0')}`;
  }
  return trimmed.slice(0, 10);
}

export function runDocumentOcrVerification(
  input: OcrDocumentInput,
  currentBatchStatus: 'VALID' | 'IN_TRANSIT' | 'REVIEW_NEEDED' | 'ANOMALY' = 'IN_TRANSIT',
): OcrVerificationOutput {
  const issues: Array<{
    severity: 'WARNING' | 'REJECTED';
    label: string;
    expected: string;
    detected: string;
    note: string;
  }> = [];

  let confidence = 97;

  // 1. Supplier standing & certificate expiration check
  if (input.supplierStatus === 'SUSPENDED') {
    issues.push({
      severity: 'REJECTED',
      label: 'Tư cách pháp lý Nhà cung cấp',
      expected: 'Nhà cung cấp đang hoạt động (ACTIVE)',
      detected: 'Nhà cung cấp đang bị đình chỉ (SUSPENDED)',
      note: 'Đơn vị cung ứng đang trong diện đình chỉ cung cấp thực phẩm trường học.',
    });
    confidence -= 45;
  } else if (input.expiredCertNames.length > 0) {
    issues.push({
      severity: 'WARNING',
      label: 'Hiệu lực chứng nhận ATTP / VietGAP',
      expected: 'Tất cả chứng nhận còn hiệu lực',
      detected: `Hết hạn: ${input.expiredCertNames.join(', ')}`,
      note: `Phát hiện chứng nhận hết hạn (${input.expiredCertNames.join(', ')}).`,
    });
    confidence -= 22;
  } else if (input.supplierStatus === 'WARNING') {
    confidence -= 6;
  }

  // 2. Category temperature threshold check
  if (
    input.declaredTempC !== null &&
    input.storageTempMin !== null &&
    input.storageTempMax !== null
  ) {
    if (
      input.declaredTempC < input.storageTempMin ||
      input.declaredTempC > input.storageTempMax
    ) {
      const delta = Math.max(
        input.storageTempMin - input.declaredTempC,
        input.declaredTempC - input.storageTempMax,
      );
      issues.push({
        severity: delta > 5 ? 'REJECTED' : 'WARNING',
        label: `Ngưỡng nhiệt độ bảo quản (${input.categoryName})`,
        expected: `${input.storageTempMin}°C đến ${input.storageTempMax}°C`,
        detected: `${input.declaredTempC}°C`,
        note: `Nhiệt độ lô hàng (${input.declaredTempC}°C) nằm ngoài dải chuẩn ${input.storageTempMin}°C–${input.storageTempMax}°C của nhóm ${input.categoryName}.`,
      });
      confidence -= delta > 5 ? 34 : 20;
    }
  }

  // 3. Category minimum shelf-life check
  const recMs = Date.parse(input.receivedDate);
  const expMs = Date.parse(input.declaredExpiryDate);
  if (!Number.isNaN(recMs) && !Number.isNaN(expMs)) {
    const daysLeft = Math.floor((expMs - recMs) / (1000 * 60 * 60 * 24));
    if (daysLeft <= 0) {
      issues.push({
        severity: 'REJECTED',
        label: 'Hạn sử dụng thực phẩm',
        expected: `≥ ${input.minShelfLifeDays} ngày kể từ ngày nhập`,
        detected: `Đã hết hạn (${normalizeDatePrefix(input.declaredExpiryDate)})`,
        note: 'Thực phẩm đã quá hạn sử dụng tại thời điểm đối soát.',
      });
      confidence -= 50;
    } else if (daysLeft < input.minShelfLifeDays) {
      issues.push({
        severity: 'WARNING',
        label: `Ngưỡng hạn sử dụng tối thiểu (${input.categoryName})`,
        expected: `≥ ${input.minShelfLifeDays} ngày kể từ ngày nhập`,
        detected: `Còn ${daysLeft} ngày (HSD ${normalizeDatePrefix(input.declaredExpiryDate)})`,
        note: `Hạn sử dụng còn ${daysLeft} ngày, ngắn hơn ngưỡng chuẩn ${input.minShelfLifeDays} ngày của nhóm ${input.categoryName}.`,
      });
      confidence -= 21;
    }
  }

  // 4. OCR text / extracted fields cross-check
  const parsedOcr = input.ocrText ? extractPatternsFromRawOcr(input.ocrText) : {};
  const ocrCert = (input.extractedCertNumber || parsedOcr.certCode || '').trim();
  if (
    ocrCert &&
    ocrCert.toUpperCase() !== input.declaredCertNumber.trim().toUpperCase()
  ) {
    issues.push({
      severity: 'WARNING',
      label: 'Số chứng từ OCR vs Hồ sơ khai báo',
      expected: input.declaredCertNumber.trim().toUpperCase(),
      detected: ocrCert.toUpperCase(),
      note: `Mã chứng từ đọc từ ảnh OCR (${ocrCert}) không khớp với mã khai báo (${input.declaredCertNumber}).`,
    });
    confidence -= 24;
  }

  const ocrExpiry = input.extractedExpiryDate || parsedOcr.expiryDate;
  if (ocrExpiry) {
    const normDeclared = normalizeDatePrefix(input.declaredExpiryDate);
    const normOcr = normalizeDatePrefix(ocrExpiry);
    if (normOcr !== normDeclared) {
      issues.push({
        severity: 'WARNING',
        label: 'Hạn sử dụng trên tem OCR vs Phiếu xuất kho',
        expected: normDeclared,
        detected: normOcr,
        note: `Hạn dùng/ngày trên chứng từ OCR (${normOcr}) lệch so với khai báo (${normDeclared}).`,
      });
      confidence -= 19;
    }
  }

  const ocrHarvest = input.extractedHarvestDate || parsedOcr.harvestDate;
  if (ocrHarvest && !Number.isNaN(recMs)) {
    const harvMs = Date.parse(normalizeDatePrefix(ocrHarvest));
    if (!Number.isNaN(harvMs)) {
      const ageDays = Math.floor((recMs - harvMs) / (1000 * 60 * 60 * 24));
      if (ageDays > 3 && ['CAT-THIT', 'CAT-RAU', 'CAT-TS'].includes(input.categoryCode)) {
        issues.push({
          severity: 'WARNING',
          label: 'Độ tươi ngày thu hoạch/giết mổ trên tem OCR',
          expected: 'Thu hoạch trong vòng ≤ 2 ngày trước giao nhận',
          detected: `Cách ${ageDays} ngày (${normalizeDatePrefix(ocrHarvest)})`,
          note: `AI OCR phát hiện ngày thu hoạch (${normalizeDatePrefix(ocrHarvest)}) cách ngày giao ${ageDays} ngày đối với thực phẩm tươi.`,
        });
        confidence -= 18;
      }
    }
  }

  const boundedConfidence = Math.max(32, Math.min(99, confidence));

  if (issues.length === 0) {
    return {
      aiStatus: 'VERIFIED',
      batchStatus: currentBatchStatus === 'VALID' ? 'VALID' : 'IN_TRANSIT',
      confidence: boundedConfidence,
      summary: `AI đối soát hợp lệ chứng từ ${input.declaredCertNumber}: nhiệt độ, hạn sử dụng và hồ sơ nhà cung cấp đều đạt ngưỡng chuẩn nhóm ${input.categoryName}.`,
      mismatchLabel: null,
      expectedValue: null,
      detectedValue: null,
    };
  }

  const hasRejected = issues.some((i) => i.severity === 'REJECTED');
  const primary = issues.find((i) => i.severity === 'REJECTED') ?? issues[0];

  return {
    aiStatus: hasRejected ? 'REJECTED' : 'WARNING',
    batchStatus: hasRejected ? 'ANOMALY' : 'REVIEW_NEEDED',
    confidence: boundedConfidence,
    summary: issues.map((i) => i.note).join(' '),
    mismatchLabel: primary.label,
    expectedValue: primary.expected,
    detectedValue: primary.detected,
  };
}

export interface AiMealReviewDto {
  status: 'PASS' | 'REVIEW_NEEDED';
  confidence: number;
  totalCalories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  traceabilityCoveragePercent: number;
  imageVerified: boolean;
  summary: string;
  warnings: string[];
  analyzedAt: string;
}

export function analyzeMealTrayAndMenu(input: {
  hasCustomMealPhoto: boolean;
  sampleCabinetTempC: number | null;
  dishes: ReadonlyArray<{
    name: string;
    mealPeriod: string;
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    linkedValidBatchCount: number;
    totalIngredientCount: number;
  }>;
}): AiMealReviewDto {
  const warnings: string[] = [];
  const totalCalories = input.dishes.reduce((s, d) => s + d.calories, 0);
  const proteinG = input.dishes.reduce((s, d) => s + d.proteinG, 0);
  const carbsG = input.dishes.reduce((s, d) => s + d.carbsG, 0);
  const fatG = input.dishes.reduce((s, d) => s + d.fatG, 0);

  const totalIng = input.dishes.reduce((s, d) => s + d.totalIngredientCount, 0);
  const validIng = input.dishes.reduce((s, d) => s + d.linkedValidBatchCount, 0);
  const coverage =
    totalIng === 0 ? 0 : Math.round((validIng / totalIng) * 100);

  if (input.dishes.length < 2) {
    warnings.push('Thực đơn ngày có ít hơn 2 món công bố, cần rà soát đủ cơ cấu bữa trưa & bữa phụ.');
  }
  if (totalCalories < 550 || totalCalories > 1350) {
    warnings.push(
      `Tổng năng lượng thực đơn (${totalCalories} kcal) nằm ngoài khung khuyến nghị bán trú học đường (550–1.350 kcal).`,
    );
  }
  if (coverage < 100) {
    warnings.push(
      `Tỷ lệ nguyên liệu liên kết lô đạt chuẩn VALID hiện đạt ${coverage}% (cần đạt 100% trước giờ chia suất).`,
    );
  }
  if (input.sampleCabinetTempC !== null && input.sampleCabinetTempC > 6.0) {
    warnings.push(
      `Nhiệt độ tủ lưu mẫu 24h (${input.sampleCabinetTempC}°C) cao hơn ngưỡng khuyến nghị ≤ 6°C.`,
    );
  }

  const confidence = Math.max(
    62,
    Math.min(
      99,
      94 + (input.hasCustomMealPhoto ? 4 : -3) - warnings.length * 8,
    ),
  );

  const status: 'PASS' | 'REVIEW_NEEDED' =
    warnings.length === 0 ? 'PASS' : 'REVIEW_NEEDED';

  const summary =
    warnings.length === 0
      ? `AI xác nhận khay ăn & thực đơn (${input.dishes.length} món, ${totalCalories} kcal) cân đối dinh dưỡng, 100% nguyên liệu gắn mã lô đạt chuẩn.`
      : `AI phát hiện ${warnings.length} điểm cần lưu ý trên thực đơn/khay ăn hôm nay.`;

  return {
    status,
    confidence,
    totalCalories,
    proteinG,
    carbsG,
    fatG,
    traceabilityCoveragePercent: coverage,
    imageVerified: input.hasCustomMealPhoto,
    summary,
    warnings,
    analyzedAt: new Date().toISOString(),
  };
}

export interface SupplyAnomalyAlertDto {
  id: string;
  severity: 'HIGH' | 'MEDIUM' | 'LOW';
  category: 'COLD_CHAIN' | 'SHELF_LIFE' | 'SUPPLIER_RISK' | 'PRICE_OUTLIER' | 'DOCUMENT_AI';
  title: string;
  description: string;
  entityCode: string;
  schoolId: string | null;
  supplierId: string | null;
  detectedAt: string;
}
