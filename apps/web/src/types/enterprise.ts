export type RealtimeEventType =
  | 'DELIVERY_CHECKPOINT'
  | 'TEMP_ALERT'
  | 'RECALL_ALERT'
  | 'INCIDENT_LOCKDOWN'
  | 'LEDGER_SEALED'
  | 'TENDER_UPDATED';

export interface RealtimeEventPayload {
  id: string;
  type: RealtimeEventType;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  title: string;
  message: string;
  schoolId?: string | null;
  supplierId?: string | null;
  batchId?: string | null;
  batchCode?: string | null;
  temperatureC?: number | null;
  lat?: number | null;
  lng?: number | null;
  timestamp: string;
}

export interface CommandMapSchool {
  id: string;
  code: string;
  name: string;
  district: string;
  studentCount: number;
  lat: number;
  lng: number;
  status: string;
  anomalyCount: number;
  openIncidents: number;
  tempWarnings: number;
}

export interface CommandMapSupplier {
  id: string;
  code: string;
  name: string;
  address: string;
  complianceRate: number;
  lat: number;
  lng: number;
  status: string;
}

export interface TelemetryPoint {
  id: string;
  lat: number;
  lng: number;
  speedKmh: number;
  temperatureC: number;
  status: 'NORMAL' | 'WARNING';
  locationLabel: string;
  recordedAt: string;
  vehiclePlate?: string;
  driverName?: string;
}

export interface CommandMapRoute {
  batchId: string;
  batchCode: string;
  foodName: string;
  batchStatus: string;
  schoolId: string;
  schoolName: string;
  supplierId: string;
  supplierName: string;
  vehiclePlate: string;
  driverName: string;
  latestTempC: number;
  latestLat: number;
  latestLng: number;
  latestLocation: string;
  latestRecordedAt: string;
  hasWarning: boolean;
  storageTempMin: number | null;
  storageTempMax: number | null;
  pointCount: number;
  points: readonly TelemetryPoint[];
}

export interface CommandMapPayload {
  schools: readonly CommandMapSchool[];
  suppliers: readonly CommandMapSupplier[];
  activeRoutes: readonly CommandMapRoute[];
  recentEvents: readonly RealtimeEventPayload[];
  stats: {
    totalTrackedVehicles: number;
    activeWarningRoutes: number;
    openIncidentsCount: number;
    tempWarningWarehouses: number;
  };
}

export interface RouteReplayPayload {
  batchId: string;
  batchCode: string;
  foodName: string;
  supplierName: string;
  schoolName: string;
  storageTempMin: number | null;
  storageTempMax: number | null;
  points: readonly TelemetryPoint[];
}

export interface BatchLedgerProof {
  intact: boolean;
  blockCount: number;
  latestHash: string | null;
  keyId: string;
  publicKeyFingerprint: string;
  algorithm: string;
  verifiedAt: string;
}

export type LedgerRecordType =
  | 'TRACEABILITY_STEP'
  | 'KITCHEN_INSPECTION'
  | 'FOOD_SAMPLE'
  | 'BATCH_RECALL'
  | 'INCIDENT_LOCKDOWN';

export interface LedgerEntryRecord {
  seqNo: number;
  id: string;
  recordType: LedgerRecordType;
  recordId: string;
  schoolId: string | null;
  batchId: string | null;
  batchCode: string | null;
  payloadSnapshot: Record<string, unknown>;
  payloadHash: string;
  prevHash: string;
  entryHash: string;
  signatureB64: string;
  keyId: string;
  actorName: string;
  createdAt: string;
  status: 'VERIFIED' | 'TAMPERED';
  tamperReason?: string;
}

export interface LedgerTamperIssue {
  seqNo: number;
  entryId: string;
  recordType: LedgerRecordType;
  recordId: string;
  batchCode: string | null;
  tamperType:
    | 'PREV_HASH_MISMATCH'
    | 'PAYLOAD_HASH_MISMATCH'
    | 'ENTRY_HASH_MISMATCH'
    | 'INVALID_SIGNATURE'
    | 'SOURCE_MODIFIED'
    | 'SOURCE_DELETED';
  message: string;
}

export interface LedgerVerificationResult {
  intact: boolean;
  totalBlocks: number;
  verifiedBlocks: number;
  tamperedBlocks: number;
  keyId: string;
  algorithm: string;
  publicKeyFingerprint: string;
  verifiedAt: string;
  issues: readonly LedgerTamperIssue[];
  blocks: readonly LedgerEntryRecord[];
}

export interface IncidentLockdownSummary {
  lockedBatchIds: readonly string[];
  lockedBatchCodes: readonly string[];
  lockedSchools: readonly string[];
  heldSampleIds: readonly string[];
  heldSampleCodes: readonly string[];
  totalLockedQuantity: number;
  executedAt: string;
  executedBy: string;
}

export interface FoodIncidentRecord {
  id: string;
  incidentCode: string;
  schoolId: string;
  schoolName: string;
  mealDate: string;
  affectedClasses: readonly string[];
  affectedCount: number;
  symptoms: string;
  severity: 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'INVESTIGATING' | 'CONTAINED' | 'RESOLVED';
  suspectedBatchIds: readonly string[];
  lockdownApplied: boolean;
  lockdownSummary: IncidentLockdownSummary | null;
  reportedByName: string;
  resolutionNote: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

export type TraceGraphNodeType =
  | 'INCIDENT'
  | 'DISH'
  | 'BATCH'
  | 'SUPPLIER'
  | 'SIBLING_SCHOOL'
  | 'SIBLING_BATCH';

export interface TraceGraphNode {
  id: string;
  type: TraceGraphNodeType;
  layer: 0 | 1 | 2 | 3 | 4;
  label: string;
  sublabel: string;
  status: 'NORMAL' | 'WARNING' | 'CRITICAL' | 'LOCKED';
  meta: Record<string, string | number | boolean | null>;
}

export interface TraceGraphEdge {
  from: string;
  to: string;
  label: string;
  critical: boolean;
}

export interface IncidentTraceGraph {
  incident: FoodIncidentRecord;
  nodes: readonly TraceGraphNode[];
  edges: readonly TraceGraphEdge[];
  impactSummary: {
    dishCount: number;
    batchCount: number;
    supplierCount: number;
    siblingSchoolCount: number;
    siblingBatchCount: number;
    totalAffectedServingsEstimate: number;
    heldSampleCount: number;
  };
  candidateLockdownBatchIds: readonly string[];
  candidateSampleIds: readonly string[];
}

export type NutritionAgeTier = 'PRESCHOOL' | 'PRIMARY' | 'SECONDARY';

export interface MohNutritionStandard {
  tier: NutritionAgeTier;
  label: string;
  ageRange: string;
  minKcal: number;
  maxKcal: number;
  targetKcal: number;
  proteinPctMin: number;
  proteinPctMax: number;
  fatPctMin: number;
  fatPctMax: number;
  carbPctMin: number;
  carbPctMax: number;
}

export interface NutritionDayAudit {
  date: string;
  dayLabel: string;
  hasMenu: boolean;
  dishNames: readonly string[];
  totalKcal: number;
  proteinG: number;
  fatG: number;
  carbsG: number;
  proteinPct: number;
  fatPct: number;
  carbPct: number;
  estimatedCostVnd: number;
  kcalStatus: 'OK' | 'LOW' | 'HIGH' | 'EMPTY';
  allergenConflicts: ReadonlyArray<{ allergen: string; affectedStudents: number }>;
  repeatedDishes: readonly string[];
}

export interface NutritionWeekAudit {
  schoolId: string;
  weekStartDate: string;
  standard: MohNutritionStandard;
  nutritionScore: number;
  averageKcal: number;
  averageProteinPct: number;
  averageFatPct: number;
  averageCarbPct: number;
  averageCostPerServingVnd: number;
  repeatDishCount: number;
  allergenConflictCount: number;
  schoolAllergens: ReadonlyArray<{ allergen: string; studentCount: number }>;
  days: readonly NutritionDayAudit[];
  recommendations: readonly string[];
}

export interface OptimizedDayPlan {
  date: string;
  dayLabel: string;
  recipes: ReadonlyArray<{
    id: string;
    code: string;
    name: string;
    mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
    calories: number;
    proteinG: number;
    fatG: number;
    carbsG: number;
    allergenTags: readonly string[];
    costPerServingVnd: number;
  }>;
  totalKcal: number;
  proteinPct: number;
  fatPct: number;
  carbPct: number;
  estimatedCostVnd: number;
  kcalStatus: 'OK' | 'LOW' | 'HIGH';
  allergenFlags: readonly string[];
}

export interface OptimizeWeekResult {
  schoolId: string;
  weekStartDate: string;
  standard: MohNutritionStandard;
  targetBudgetVnd: number;
  avoidAllergens: readonly string[];
  appliedToPlanner: boolean;
  appliedMenusCount: number;
  averageKcal: number;
  averageCostPerServingVnd: number;
  averageProteinPct: number;
  averageFatPct: number;
  averageCarbPct: number;
  fitnessScore: number;
  days: readonly OptimizedDayPlan[];
}

export interface SupplierScorecardRow {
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

export interface PriceAnomalyRow {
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

export interface DemandForecastPayload {
  schoolId: string;
  horizonDays: number;
  historicalAvgServingsPerDay: number;
  trendPct: number;
  forecastTotalServings: number;
  estimatedTotalBudgetVnd: number;
  dailyPoints: ReadonlyArray<{
    date: string;
    dayLabel: string;
    predictedServings: number;
    estimatedBudgetVnd: number;
  }>;
  ingredientForecast: ReadonlyArray<{
    itemName: string;
    unit: string;
    estimatedQuantity: number;
    estimatedCostVnd: number;
  }>;
}

export interface CustomReportDatasetSchema {
  dataset: 'batches' | 'orders' | 'inspections' | 'suppliers';
  label: string;
  description: string;
  columns: ReadonlyArray<{ key: string; label: string }>;
}

export interface CustomReportResult {
  dataset: 'batches' | 'orders' | 'inspections' | 'suppliers';
  title: string;
  generatedAt: string;
  columns: ReadonlyArray<{ key: string; label: string }>;
  rows: ReadonlyArray<Record<string, string | number | null>>;
  totalRows: number;
}

export interface TenderItemSpec {
  itemName: string;
  categoryId?: string | null;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  estimatedQty: number;
  ceilingPriceVnd: number;
}

export interface TenderBidRecord {
  id: string;
  tenderId: string;
  supplierId: string;
  supplierName: string;
  bidItems: ReadonlyArray<{
    itemName: string;
    unit: 'kg' | 'lít' | 'suất' | 'lô';
    estimatedQty: number;
    unitPriceVnd: number;
    lineTotalVnd: number;
  }>;
  totalBidVnd: number;
  slaScore: number;
  priceScore: number;
  compositeScore: number;
  certificationsSnapshot: readonly string[];
  notes: string | null;
  status: 'SUBMITTED' | 'SHORTLISTED' | 'AWARDED' | 'REJECTED';
  submittedByName: string;
  createdAt: string;
  isOwnBid?: boolean;
}

export interface ProcurementTenderRecord {
  id: string;
  tenderCode: string;
  schoolId: string;
  schoolName: string;
  title: string;
  periodLabel: string;
  deadlineDate: string;
  items: readonly TenderItemSpec[];
  priceWeight: number;
  slaWeight: number;
  status: 'OPEN' | 'CLOSED' | 'AWARDED';
  awardedBidId: string | null;
  awardedSupplierId: string | null;
  awardedSupplierName: string | null;
  createdByName: string;
  createdAt: string;
  bids: readonly TenderBidRecord[];
  bidCount: number;
}
