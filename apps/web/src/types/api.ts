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
  fromDate?: string;
  toDate?: string;
  expiryFilter?: 'ALL' | 'EXPIRING_48H' | 'EXPIRED';
  sortBy?: 'received_date' | 'expiry_date' | 'quantity' | 'total_value_vnd' | 'batch_code';
  sortDir?: 'asc' | 'desc';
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
  storedName?: string;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  visibility?: 'PUBLIC' | 'PRIVATE';
  category?: 'MEAL_PHOTO' | 'DOCUMENT' | 'DELIVERY_PROOF' | 'INSPECTION';
  extractedTextSnippet: string;
}

export interface KitchenInspectionRecord {
  id: string;
  schoolId: string;
  schoolName: string;
  menuId: string | null;
  inspectionDate: string;
  stepNumber: 1 | 2 | 3;
  batchId: string | null;
  batchCode: string | null;
  dishName: string | null;
  checkTime: string;
  sensoryResult: 'PASS' | 'FAIL';
  tempC: number | null;
  hygieneStatus: 'PASS' | 'FAIL';
  notes: string;
  inspectorName: string;
  approverName: string | null;
  attachmentUrl: string | null;
  createdAt: string;
}

export interface FoodSampleRecord {
  id: string;
  schoolId: string;
  schoolName: string;
  menuId: string | null;
  sampleDate: string;
  dishName: string;
  mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
  weightGrams: number;
  sealCode: string;
  cabinetTempC: number | null;
  sealedAt: string;
  sealedBy: string;
  destroyDueAt: string;
  destroyedAt: string | null;
  destroyedBy: string | null;
  status: 'SEALED' | 'DESTROYED' | 'INCIDENT_HELD';
  notes: string | null;
  createdAt: string;
}

export interface AffectedMenuImpact {
  menuId: string;
  menuDate: string;
  schoolId: string;
  schoolName: string;
  gradeGroup: string;
  totalServings: number;
  dishNames: readonly string[];
}

export interface BatchImpactReport {
  batchId: string;
  batchCode: string;
  foodName: string;
  supplierName: string;
  schoolId: string;
  schoolName: string;
  warehouseId: string | null;
  warehouseName: string | null;
  status: string;
  isRecalled: boolean;
  recallReason: string | null;
  remainingQuantity: number;
  unit: string;
  affectedSchools: ReadonlyArray<{ schoolId: string; schoolName: string }>;
  affectedMenus: readonly AffectedMenuImpact[];
  affectedClasses: readonly string[];
  estimatedAffectedServings: number;
}

export interface BatchRecallRecord {
  id: string;
  recallCode: string;
  batchId: string;
  batchCode: string;
  foodName: string;
  supplierName: string;
  schoolId: string;
  schoolName: string;
  severity: 'HIGH' | 'CRITICAL';
  reason: string;
  affectedSchools: ReadonlyArray<{ schoolId: string; schoolName: string }>;
  affectedMenus: readonly AffectedMenuImpact[];
  affectedClasses: readonly string[];
  lockedQuantity: number;
  unit: string;
  status: 'ACTIVE' | 'RESOLVED';
  initiatedByName: string;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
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

export interface ProactiveAlertRecord {
  key: string;
  severity: 'HIGH' | 'MEDIUM' | 'INFO';
  category:
    | 'RECALL'
    | 'TEMP'
    | 'EXPIRY'
    | 'SAMPLE'
    | 'ORDER'
    | 'MENU'
    | 'FEEDBACK'
    | 'CERT'
    | 'COMPLIANCE'
    | 'AUDIT'
    | 'RESET_REQUEST';
  title: string;
  detail: string;
  targetSection: NavSectionId;
  entityCode?: string;
  createdAt: string;
  isRead: boolean;
}

export interface RecipeIngredientPer100 {
  itemName: string;
  quantityPer100: number;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  categoryId?: string | null;
}

export interface RecipeRecord {
  id: string;
  code: string;
  schoolId: string | null;
  name: string;
  mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
  calories: number;
  proteinG: number;
  carbsG: number;
  fatG: number;
  allergenTags: readonly string[];
  ingredientsPer100: readonly RecipeIngredientPer100[];
  description: string;
  imageUrl: string;
  createdAt: string;
}

export interface WeeklyDayPlan {
  date: string;
  dayLabel: string;
  menuId: string | null;
  status: 'DRAFT' | 'PUBLISHED' | 'EMPTY';
  totalServings: number;
  dishes: ReadonlyArray<{
    id: string;
    name: string;
    mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
    calories: number;
  }>;
}

export interface ProcurementSuggestionResponse {
  weekStartDate: string;
  totalServingsFactor: number;
  items: ReadonlyArray<{
    itemName: string;
    unit: 'kg' | 'lít' | 'suất' | 'lô';
    categoryId: string | null;
    totalQuantity: number;
    suggestedSupplierId: string | null;
    suggestedSupplierName: string | null;
    suggestedUnitPriceVnd: number;
    estimatedLineTotalVnd: number;
  }>;
  estimatedGrandTotalVnd: number;
}

export interface MealAttendanceRecord {
  id: string;
  schoolId: string;
  schoolName: string;
  attendanceDate: string;
  gradeGroup: string;
  enrolledCount: number;
  absentCount: number;
  confirmedServings: number;
  unitMealBudgetVnd: number;
  recordedBy: string;
  notes: string | null;
  createdAt: string;
}

export interface PriceContractRecord {
  id: string;
  supplierId: string;
  supplierName: string;
  schoolId: string | null;
  schoolName: string | null;
  categoryId: string | null;
  categoryName: string | null;
  itemName: string;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  contractPriceVnd: number;
  effectiveFrom: string;
  effectiveTo: string;
  status: 'ACTIVE' | 'EXPIRED';
  createdAt: string;
}

export interface MonthlyReconciliation {
  month: string;
  schoolId: string;
  totalConfirmedServings: number;
  totalOrderedValueVnd: number;
  totalAcceptedValueVnd: number;
  totalReturnedValueVnd: number;
  averageBudgetPerMealVnd: number;
  averageActualCostPerMealVnd: number;
  budgetVarianceVnd: number;
  supplierRows: ReadonlyArray<{
    supplierId: string;
    supplierCode: string;
    supplierName: string;
    orderCount: number;
    orderedAmountVnd: number;
    acceptedAmountVnd: number;
    returnedAmountVnd: number;
    discrepancyCount: number;
  }>;
}

export interface ComplianceDocumentRecord {
  id: string;
  schoolId: string | null;
  schoolName: string | null;
  supplierId: string | null;
  supplierName: string | null;
  docType: 'ATTP_CERT' | 'CONTRACT' | 'STAFF_HEALTH' | 'STAFF_TRAINING';
  title: string;
  holderName: string | null;
  docNumber: string;
  issuedDate: string;
  expiryDate: string;
  daysUntilExpiry: number;
  expiryStatus: 'VALID' | 'EXPIRING_SOON' | 'EXPIRED';
  attachmentUrl: string | null;
  notes: string | null;
  createdAt: string;
}

export interface AuditChecklistItem {
  criterion: string;
  score: number;
  maxScore: number;
  note?: string;
}

export interface InspectionAuditRecord {
  id: string;
  auditCode: string;
  schoolId: string;
  schoolName: string;
  auditType: 'PERIODIC' | 'SURPRISE';
  auditDate: string;
  inspectorUserId: string;
  inspectorName: string;
  checklist: readonly AuditChecklistItem[];
  totalScore: number;
  maxScore: number;
  conclusion: 'PASS' | 'CONDITIONAL' | 'FAIL';
  correctiveDeadline: string | null;
  correctiveStatus: 'NONE' | 'OPEN' | 'RESOLVED';
  correctiveNote: string | null;
  attachmentUrl: string | null;
  createdAt: string;
}

export interface PasswordResetRequestRecord {
  id: string;
  userId: string | null;
  identifierSubmitted: string;
  reason: string | null;
  status: 'PENDING' | 'COMPLETED' | 'REJECTED';
  handledByUserId: string | null;
  handledAt: string | null;
  createdAt: string;
}

export interface IotSensorRecord {
  id: string;
  sensorCode: string;
  name: string;
  schoolId: string;
  schoolName: string;
  warehouseId: string;
  warehouseName: string;
  keyPrefix: string;
  status: 'ACTIVE' | 'REVOKED';
  lastReadingAt: string | null;
  createdAt: string;
}

export interface NotificationChannelRecord {
  id: string;
  schoolId: string;
  channelType: 'EMAIL' | 'ZALO_OA' | 'WEBHOOK';
  endpointOrAddress: string;
  enabled: boolean;
  updatedAt: string;
}

export interface NotificationDeliveryRecord {
  id: string;
  schoolId: string;
  channelType: 'EMAIL' | 'ZALO_OA' | 'WEBHOOK';
  recipientSummary: string;
  title: string;
  status: 'SIMULATED' | 'SENT' | 'FAILED';
  detail: string | null;
  createdAt: string;
}

export interface QuickSearchResult {
  batches: ReadonlyArray<{ id: string; code: string; label: string; meta: string }>;
  orders: ReadonlyArray<{ id: string; code: string; label: string; meta: string }>;
  schools: ReadonlyArray<{ id: string; code: string; label: string; meta: string }>;
  suppliers: ReadonlyArray<{ id: string; code: string; label: string; meta: string }>;
}

export interface DocumentExtractResponse {
  provider: 'GEMINI_API' | 'LOCAL_FALLBACK';
  confidence: number;
  extracted: {
    foodName?: string;
    certificateNumber?: string;
    quantity?: number;
    unit?: 'kg' | 'lít' | 'suất' | 'lô';
    expiryDate?: string;
    originLocation?: string;
  };
  note: string;
}

export interface BulkImportResult {
  importedCount: number;
  skippedCount: number;
  errors: readonly string[];
}
