import type { BatchStatus } from './batch';
import type { FoodCategoryRecord, SchoolRecord, SupplierRecord } from './order';
import type { NavSectionId, RoleDefinition } from './role';

export type AsyncStatus = 'loading' | 'success' | 'empty' | 'error';

export interface AsyncState<T> {
  status: AsyncStatus;
  data: T | null;
  errorMessage: string | null;
}

export interface BootstrapPayload {
  roles: readonly RoleDefinition[];
  schools: readonly SchoolRecord[];
  suppliers: readonly SupplierRecord[];
  categories: readonly FoodCategoryRecord[];
}

export interface BatchFilterParams {
  search: string;
  status: BatchStatus | 'ALL';
  schoolId: string;
  supplierId?: string;
  aiAlertOnly?: boolean;
  page: number;
  pageSize: number;
}

export interface PaginatedResult<T> {
  items: readonly T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface DailySupplyTrendPoint {
  dayLabel: string;
  validCount: number;
  inTransitCount: number;
  alertCount: number;
}

export interface CategoryComplianceItem {
  category: string;
  totalKgOrUnits: string;
  compliancePercent: number;
}

export interface PipelineStageSummary {
  stepNumber: number;
  title: string;
  metric: string;
  subtitle: string;
  status: 'GOOD' | 'ACTIVE' | 'WARN';
  targetSection: NavSectionId;
}

export interface DashboardSummary {
  totalBatchesToday: number;
  compliantRate: number;
  activeSchoolsCount: number;
  aiAlertsCount: number;
  dailyServingsCount: number;
  coldChainCompliantPercent: number;
  weeklyTrend: readonly DailySupplyTrendPoint[];
  categoryBreakdown: readonly CategoryComplianceItem[];
  pipelineStages: readonly PipelineStageSummary[];
}

export interface SavedUploadRecord {
  url: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  extractedTextSnippet: string;
}

export interface SupplyAnomalyAlert {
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

export interface SupplierRiskScore {
  supplierId: string;
  supplierName: string;
  riskScore: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  reason: string;
}

export interface InterAgencyReport {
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
  supplierBreakdown: ReadonlyArray<{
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
  categoryBreakdown: ReadonlyArray<{
    categoryName: string;
    batchCount: number;
    totalQuantity: number;
    unit: string;
    violationCount: number;
  }>;
  batches: ReadonlyArray<{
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

export interface AuditLogRecord {
  id: string;
  actorUserId: string | null;
  actorName: string;
  actorRole: string;
  action: string;
  entityType: string;
  entityId: string | null;
  schoolId: string | null;
  details: Record<string, unknown>;
  createdAt: string;
}
