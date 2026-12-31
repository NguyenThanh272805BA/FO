import { API_BASE_URL, apiRequest } from './apiClient';
import type {
  CommandMapPayload,
  CustomReportDatasetSchema,
  CustomReportResult,
  DemandForecastPayload,
  FoodIncidentRecord,
  IncidentTraceGraph,
  LedgerEntryRecord,
  LedgerVerificationResult,
  MohNutritionStandard,
  NutritionAgeTier,
  NutritionWeekAudit,
  OptimizeWeekResult,
  PriceAnomalyRow,
  ProcurementTenderRecord,
  RealtimeEventPayload,
  RouteReplayPayload,
  SupplierScorecardRow,
  TenderItemSpec,
} from '@/types/enterprise';
import type {
  AuditChecklistItem,
  AuditLogRecord,
  BatchFilterParams,
  BatchImpactReport,
  BatchRecallRecord,
  BootstrapPayload,
  BulkImportResult,
  ComplianceDocumentRecord,
  DashboardSummary,
  DocumentExtractResponse,
  FoodSampleRecord,
  InspectionAuditRecord,
  InterAgencyReport,
  IotSensorRecord,
  KitchenInspectionRecord,
  MealAttendanceRecord,
  MonthlyReconciliation,
  NotificationChannelRecord,
  NotificationDeliveryRecord,
  PaginatedResult,
  PasswordResetRequestRecord,
  PriceContractRecord,
  ProactiveAlertRecord,
  ProcurementSuggestionResponse,
  QuickSearchResult,
  RecipeIngredientPer100,
  RecipeRecord,
  SavedUploadRecord,
  SupplierRiskScore,
  SupplyAnomalyAlert,
  WeeklyDayPlan,
} from '@/types/api';
import type { CreateBatchPayload, FoodBatch, PublicTracePayload } from '@/types/batch';
import type {
  ParentFeedbackPayload,
  ParentFeedbackRecord,
  ParentPortalPayload,
  StudentRecord,
} from '@/types/menu';
import type {
  FoodCategoryRecord,
  InventoryMovementRecord,
  InventoryStockItem,
  OrderStatus,
  PurchaseOrder,
  SchoolRecord,
  SupplierCertDetail,
  SupplierRecord,
  WarehouseCheckLogRecord,
  WarehouseRecord,
} from '@/types/order';
import type {
  AuthenticatedUser,
  DeliveryDriverOption,
  UserAccountRow,
  UserRole,
} from '@/types/role';

export function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Không thể đọc nội dung tệp.'));
      }
    };
    reader.onerror = () => reject(new Error('Lỗi đọc tệp từ thiết bị.'));
    reader.readAsDataURL(file);
  });
}

export const foodSupplyService = {
  // Public QR Trace
  getPublicTrace(batchCode: string): Promise<PublicTracePayload> {
    return apiRequest<PublicTracePayload>(
      `/public/trace/${encodeURIComponent(batchCode)}`,
      { skipUnauthorizedBroadcast: true },
    );
  },

  // Auth & Accounts
  async login(
    identifier: string,
    password: string,
    rememberMe = false,
  ): Promise<AuthenticatedUser> {
    const res = await apiRequest<{ user: AuthenticatedUser }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, rememberMe }),
      skipUnauthorizedBroadcast: true,
    });
    return res.user;
  },

  logout(): Promise<void> {
    return apiRequest<void>('/auth/logout', {
      method: 'POST',
      skipUnauthorizedBroadcast: true,
    });
  },

  async getCurrentUser(): Promise<AuthenticatedUser> {
    const res = await apiRequest<{ user: AuthenticatedUser }>('/auth/me', {
      skipUnauthorizedBroadcast: true,
    });
    return res.user;
  },

  changePassword(currentPassword: string, newPassword: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword }),
    });
  },

  async uploadFile(
    file: File,
    options?: {
      visibility?: 'PUBLIC' | 'PRIVATE';
      category?: 'MEAL_PHOTO' | 'DOCUMENT' | 'DELIVERY_PROOF' | 'INSPECTION';
    },
  ): Promise<SavedUploadRecord> {
    const base64Data = await fileToDataUrl(file);
    return apiRequest<SavedUploadRecord>('/uploads', {
      method: 'POST',
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type,
        base64Data,
        visibility: options?.visibility,
        category: options?.category,
      }),
    });
  },

  listDrivers(): Promise<readonly DeliveryDriverOption[]> {
    return apiRequest<readonly DeliveryDriverOption[]>('/users/drivers');
  },

  listUsers(): Promise<readonly UserAccountRow[]> {
    return apiRequest<readonly UserAccountRow[]>('/users');
  },

  createUser(payload: {
    username: string;
    password: string;
    fullName: string;
    email: string;
    phone?: string;
    role: UserRole;
    organization: string;
    schoolId?: string | null;
    supplierId?: string | null;
    vehiclePlate?: string | null;
    childClassInfo?: string | null;
  }): Promise<UserAccountRow> {
    return apiRequest<UserAccountRow>('/users', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateUser(
    userId: string,
    payload: {
      fullName: string;
      email: string;
      phone?: string | null;
      role: UserRole;
      organization: string;
      schoolId?: string | null;
      supplierId?: string | null;
      vehiclePlate?: string | null;
      childClassInfo?: string | null;
    },
  ): Promise<UserAccountRow> {
    return apiRequest<UserAccountRow>(`/users/${encodeURIComponent(userId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  resetUserPassword(userId: string, newPassword: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>(
      `/users/${encodeURIComponent(userId)}/reset-password`,
      {
        method: 'POST',
        body: JSON.stringify({ newPassword }),
      },
    );
  },

  updateUserStatus(
    userId: string,
    status: 'ACTIVE' | 'LOCKED',
  ): Promise<{ id: string; status: 'ACTIVE' | 'LOCKED' }> {
    return apiRequest(`/users/${encodeURIComponent(userId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  // Bootstrap & Master Data
  getBootstrapData(): Promise<BootstrapPayload> {
    return apiRequest<BootstrapPayload>('/bootstrap');
  },

  createCategory(payload: {
    code: string;
    name: string;
    storageTempMin: number | null;
    storageTempMax: number | null;
    minShelfLifeDays: number;
    defaultUnit: 'kg' | 'lít' | 'suất' | 'lô';
  }): Promise<FoodCategoryRecord> {
    return apiRequest<FoodCategoryRecord>('/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateCategory(
    categoryId: string,
    payload: {
      code: string;
      name: string;
      storageTempMin: number | null;
      storageTempMax: number | null;
      minShelfLifeDays: number;
      defaultUnit: 'kg' | 'lít' | 'suất' | 'lô';
    },
  ): Promise<FoodCategoryRecord> {
    return apiRequest<FoodCategoryRecord>(
      `/categories/${encodeURIComponent(categoryId)}`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },

  deleteCategory(categoryId: string): Promise<void> {
    return apiRequest<void>(`/categories/${encodeURIComponent(categoryId)}`, {
      method: 'DELETE',
    });
  },

  listSchools(): Promise<readonly SchoolRecord[]> {
    return apiRequest<readonly SchoolRecord[]>('/schools');
  },

  createSchool(payload: {
    code: string;
    name: string;
    address: string;
    district: string;
    studentCount: number;
    kitchenCapacity: number;
  }): Promise<SchoolRecord> {
    return apiRequest<SchoolRecord>('/schools', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateSchool(
    schoolId: string,
    payload: {
      name: string;
      address: string;
      district: string;
      studentCount: number;
      kitchenCapacity: number;
      status: 'ACTIVE' | 'INACTIVE';
    },
  ): Promise<SchoolRecord> {
    return apiRequest<SchoolRecord>(`/schools/${encodeURIComponent(schoolId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  listSuppliers(): Promise<readonly SupplierRecord[]> {
    return apiRequest<readonly SupplierRecord[]>('/suppliers');
  },

  createSupplier(payload: {
    code: string;
    name: string;
    taxCode: string;
    address: string;
    phone: string;
    certificationsDetail: readonly SupplierCertDetail[];
  }): Promise<SupplierRecord> {
    return apiRequest<SupplierRecord>('/suppliers', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateSupplier(
    supplierId: string,
    payload: {
      name: string;
      taxCode: string;
      address: string;
      phone: string;
      certificationsDetail: readonly SupplierCertDetail[];
      status?: 'ACTIVE' | 'WARNING' | 'SUSPENDED';
    },
  ): Promise<SupplierRecord> {
    return apiRequest<SupplierRecord>(`/suppliers/${encodeURIComponent(supplierId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updateSupplierStatus(
    supplierId: string,
    status: 'ACTIVE' | 'WARNING' | 'SUSPENDED',
  ): Promise<{ id: string; status: string }> {
    return apiRequest(`/suppliers/${encodeURIComponent(supplierId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  // Dashboard & AI Anomalies
  getDashboardSummary(schoolId: string): Promise<DashboardSummary> {
    const query = new URLSearchParams({ schoolId });
    return apiRequest<DashboardSummary>(`/dashboard?${query.toString()}`);
  },

  getAiAnomalies(schoolId?: string): Promise<{
    alerts: readonly SupplyAnomalyAlert[];
    supplierRiskScores: readonly SupplierRiskScore[];
  }> {
    const qs = schoolId ? `?${new URLSearchParams({ schoolId }).toString()}` : '';
    return apiRequest(`/ai/anomalies${qs}`);
  },

  // Batches, AI OCR, Delivery, Kitchen
  listBatches(
    params: BatchFilterParams,
    simulateError = false,
  ): Promise<PaginatedResult<FoodBatch>> {
    const query = new URLSearchParams({
      search: params.search,
      status: params.status,
      schoolId: params.schoolId,
      supplierId: params.supplierId ?? 'ALL',
      page: String(params.page),
      pageSize: String(params.pageSize),
    });
    if (params.aiAlertOnly) {
      query.set('aiAlertOnly', 'true');
    }
    if (params.fromDate) query.set('fromDate', params.fromDate);
    if (params.toDate) query.set('toDate', params.toDate);
    if (params.expiryFilter && params.expiryFilter !== 'ALL') {
      query.set('expiryFilter', params.expiryFilter);
    }
    if (params.sortBy) query.set('sortBy', params.sortBy);
    if (params.sortDir) query.set('sortDir', params.sortDir);
    if (simulateError) {
      query.set('simulateError', 'true');
    }
    return apiRequest<PaginatedResult<FoodBatch>>(`/batches?${query.toString()}`);
  },

  getBatchByCode(batchCode: string): Promise<FoodBatch> {
    return apiRequest<FoodBatch>(`/batches/by-code/${encodeURIComponent(batchCode)}`);
  },

  createBatch(payload: CreateBatchPayload): Promise<FoodBatch> {
    return apiRequest<FoodBatch>('/batches', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateBatch(
    batchId: string,
    payload: Partial<CreateBatchPayload>,
  ): Promise<FoodBatch> {
    return apiRequest<FoodBatch>(`/batches/${encodeURIComponent(batchId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  runBatchOcrCheck(
    batchId: string,
    payload: {
      ocrText?: string;
      extractedCertNumber?: string;
      extractedHarvestDate?: string;
      extractedExpiryDate?: string;
      attachmentUrl?: string;
    },
  ): Promise<FoodBatch> {
    return apiRequest<FoodBatch>(
      `/batches/${encodeURIComponent(batchId)}/ocr-check`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  updateBatchAiDecision(
    batchId: string,
    decision: 'CONFIRM_VALID' | 'REQUEST_RECHECK',
    inspectorNote?: string,
  ): Promise<FoodBatch> {
    return apiRequest<FoodBatch>(`/batches/${encodeURIComponent(batchId)}/ai-decision`, {
      method: 'PATCH',
      body: JSON.stringify({ decision, inspectorNote }),
    });
  },

  addDeliveryCheckpoint(
    batchId: string,
    payload: {
      location: string;
      temperatureC: number;
      notes: string;
      arrivedAtSchool: boolean;
      attachmentUrl?: string | null;
    },
  ): Promise<FoodBatch> {
    return apiRequest<FoodBatch>(`/batches/${encodeURIComponent(batchId)}/delivery-log`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  receiveBatchAtKitchen(
    batchId: string,
    payload: {
      warehouseId: string | null;
      measuredTempC: number;
      accepted: boolean;
      acceptedQuantity?: number | null;
      rejectedQuantity?: number | null;
      rejectionReason?: string | null;
      isPartialDelivery?: boolean;
      notes: string;
      attachmentUrl?: string | null;
    },
  ): Promise<FoodBatch> {
    return apiRequest<FoodBatch>(`/batches/${encodeURIComponent(batchId)}/kitchen-receive`, {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteBatch(batchId: string): Promise<void> {
    return apiRequest<void>(`/batches/${encodeURIComponent(batchId)}`, {
      method: 'DELETE',
    });
  },

  // Orders, Warehouses, Inventory FEFO
  listOrders(filters?: {
    schoolId?: string;
    supplierId?: string;
  }): Promise<readonly PurchaseOrder[]> {
    const query = new URLSearchParams();
    if (filters?.schoolId) query.set('schoolId', filters.schoolId);
    if (filters?.supplierId) query.set('supplierId', filters.supplierId);
    const qs = query.toString();
    return apiRequest<readonly PurchaseOrder[]>(`/orders${qs ? `?${qs}` : ''}`);
  },

  listOrdersPaginated(filters: {
    schoolId?: string;
    supplierId?: string;
    status?: string;
    search?: string;
    page: number;
    pageSize: number;
  }): Promise<PaginatedResult<PurchaseOrder>> {
    const query = new URLSearchParams({
      paginated: 'true',
      page: String(filters.page),
      pageSize: String(filters.pageSize),
    });
    if (filters.schoolId) query.set('schoolId', filters.schoolId);
    if (filters.supplierId) query.set('supplierId', filters.supplierId);
    if (filters.status && filters.status !== 'ALL') query.set('status', filters.status);
    if (filters.search) query.set('search', filters.search);
    return apiRequest<PaginatedResult<PurchaseOrder>>(`/orders?${query.toString()}`);
  },

  createOrder(payload: {
    schoolId: string;
    supplierId: string;
    deliveryDate: string;
    itemCount?: number;
    totalAmountVnd?: number;
    notes: string;
    items?: ReadonlyArray<{
      categoryId?: string | null;
      foodName: string;
      quantity: number;
      unit: 'kg' | 'lít' | 'suất' | 'lô';
      unitPriceVnd: number;
    }>;
  }): Promise<PurchaseOrder> {
    return apiRequest<PurchaseOrder>('/orders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateOrderStatus(orderId: string, status: OrderStatus): Promise<PurchaseOrder> {
    return apiRequest<PurchaseOrder>(`/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  listWarehouses(schoolId?: string): Promise<readonly WarehouseRecord[]> {
    const qs =
      schoolId && schoolId !== 'ALL'
        ? `?${new URLSearchParams({ schoolId }).toString()}`
        : '';
    return apiRequest<readonly WarehouseRecord[]>(`/warehouses${qs}`);
  },

  createWarehouse(payload: {
    code: string;
    name: string;
    schoolId: string;
    storageType: 'COLD' | 'DRY' | 'SAMPLE_24H';
    currentTempC: number;
    humidityPercent: number;
    managerName?: string;
  }): Promise<WarehouseRecord> {
    return apiRequest<WarehouseRecord>('/warehouses', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateWarehouse(
    warehouseId: string,
    payload: {
      name: string;
      storageType: 'COLD' | 'DRY' | 'SAMPLE_24H';
      managerName: string;
    },
  ): Promise<WarehouseRecord> {
    return apiRequest<WarehouseRecord>(`/warehouses/${encodeURIComponent(warehouseId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updateWarehouseCheck(
    warehouseId: string,
    payload: { currentTempC: number; humidityPercent: number; notes?: string },
  ): Promise<WarehouseRecord> {
    return apiRequest<WarehouseRecord>(
      `/warehouses/${encodeURIComponent(warehouseId)}/check`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },

  listWarehouseLogs(warehouseId: string): Promise<readonly WarehouseCheckLogRecord[]> {
    return apiRequest<readonly WarehouseCheckLogRecord[]>(
      `/warehouses/${encodeURIComponent(warehouseId)}/logs`,
    );
  },

  getInventoryStock(schoolId?: string): Promise<{
    stock: readonly InventoryStockItem[];
    movements: readonly InventoryMovementRecord[];
  }> {
    const qs =
      schoolId && schoolId !== 'ALL'
        ? `?${new URLSearchParams({ schoolId }).toString()}`
        : '';
    return apiRequest(`/inventory/stock${qs}`);
  },

  issueInventory(payload: {
    batchId: string;
    quantity: number;
    notes?: string;
  }): Promise<{ batchId: string; remainingQuantity: number; unit: string }> {
    return apiRequest('/inventory/issue', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // Menus & Parent Portal
  upsertDailyMenu(payload: {
    schoolId: string;
    menuDate: string;
    gradeGroup: string;
    totalServings: number;
    dispatchTime?: string;
    sampleCabinetTempC?: number | null;
    mealPhotoUrl?: string | null;
    status?: 'DRAFT' | 'PUBLISHED';
  }): Promise<ParentPortalPayload> {
    return apiRequest<ParentPortalPayload>('/menus', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateMenuStatus(
    menuId: string,
    status: 'DRAFT' | 'PUBLISHED',
  ): Promise<{ id: string; status: 'DRAFT' | 'PUBLISHED' }> {
    return apiRequest(`/menus/${encodeURIComponent(menuId)}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  addDishToMenu(payload: {
    schoolId: string;
    menuDate?: string;
    name: string;
    mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    description: string;
    imageUrl?: string | null;
    batchId?: string;
    batchIds?: readonly string[];
  }): Promise<ParentPortalPayload> {
    return apiRequest<ParentPortalPayload>('/menus/dishes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateDish(
    dishId: string,
    payload: {
      name: string;
      mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
      calories: number;
      proteinG: number;
      carbsG: number;
      fatG: number;
      description: string;
      imageUrl?: string | null;
      batchIds?: readonly string[];
    },
  ): Promise<{ menuId: string }> {
    return apiRequest(`/menus/dishes/${encodeURIComponent(dishId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  deleteDish(dishId: string): Promise<void> {
    return apiRequest<void>(`/menus/dishes/${encodeURIComponent(dishId)}`, {
      method: 'DELETE',
    });
  },

  createParentNotification(payload: {
    schoolId: string;
    title: string;
    message: string;
    severity: 'INFO' | 'GOOD' | 'ALERT';
  }): Promise<{ id: string }> {
    return apiRequest('/notifications', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  markNotificationRead(notificationId: string): Promise<void> {
    return apiRequest<void>(
      `/notifications/${encodeURIComponent(notificationId)}/read`,
      { method: 'POST' },
    );
  },

  getParentPortalData(
    schoolId?: string,
    menuDate?: string,
  ): Promise<ParentPortalPayload> {
    const params = new URLSearchParams();
    if (schoolId && schoolId !== 'ALL') params.set('schoolId', schoolId);
    if (menuDate) params.set('menuDate', menuDate);
    const qs = params.toString();
    return apiRequest<ParentPortalPayload>(`/parent-portal${qs ? `?${qs}` : ''}`);
  },

  submitParentFeedback(payload: ParentFeedbackPayload): Promise<ParentFeedbackRecord> {
    return apiRequest<ParentFeedbackRecord>('/parent-portal/feedback', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  replyToFeedback(feedbackId: string, replyText: string): Promise<ParentFeedbackRecord> {
    return apiRequest<ParentFeedbackRecord>(
      `/parent-portal/feedback/${encodeURIComponent(feedbackId)}/reply`,
      {
        method: 'POST',
        body: JSON.stringify({ replyText }),
      },
    );
  },

  // Reports & Audit Logs
  getReportSummary(params: {
    fromDate?: string;
    toDate?: string;
    schoolId?: string;
    supplierId?: string;
  }): Promise<InterAgencyReport> {
    const q = new URLSearchParams();
    if (params.fromDate) q.set('fromDate', params.fromDate);
    if (params.toDate) q.set('toDate', params.toDate);
    if (params.schoolId) q.set('schoolId', params.schoolId);
    if (params.supplierId) q.set('supplierId', params.supplierId);
    const qs = q.toString();
    return apiRequest<InterAgencyReport>(`/reports/summary${qs ? `?${qs}` : ''}`);
  },

  getReportExportUrl(params: {
    fromDate?: string;
    toDate?: string;
    schoolId?: string;
    supplierId?: string;
  }): string {
    const q = new URLSearchParams();
    if (params.fromDate) q.set('fromDate', params.fromDate);
    if (params.toDate) q.set('toDate', params.toDate);
    if (params.schoolId) q.set('schoolId', params.schoolId);
    if (params.supplierId) q.set('supplierId', params.supplierId);
    return `/api/reports/export?${q.toString()}`;
  },

  listAuditLogs(schoolId?: string): Promise<readonly AuditLogRecord[]> {
    const qs =
      schoolId && schoolId !== 'ALL'
        ? `?${new URLSearchParams({ schoolId }).toString()}`
        : '';
    return apiRequest<readonly AuditLogRecord[]>(`/audit-logs${qs}`);
  },

  listAuditLogsPaginated(params: {
    schoolId?: string;
    page: number;
    pageSize: number;
  }): Promise<PaginatedResult<AuditLogRecord>> {
    const q = new URLSearchParams({
      paginated: 'true',
      page: String(params.page),
      pageSize: String(params.pageSize),
    });
    if (params.schoolId && params.schoolId !== 'ALL') q.set('schoolId', params.schoolId);
    return apiRequest<PaginatedResult<AuditLogRecord>>(`/audit-logs?${q.toString()}`);
  },

  listInventoryMovementsPaginated(params: {
    schoolId?: string;
    warehouseId?: string;
    page: number;
    pageSize: number;
  }): Promise<PaginatedResult<InventoryMovementRecord>> {
    const q = new URLSearchParams({
      page: String(params.page),
      pageSize: String(params.pageSize),
    });
    if (params.schoolId && params.schoolId !== 'ALL') q.set('schoolId', params.schoolId);
    if (params.warehouseId && params.warehouseId !== 'ALL') {
      q.set('warehouseId', params.warehouseId);
    }
    return apiRequest<PaginatedResult<InventoryMovementRecord>>(
      `/inventory/movements?${q.toString()}`,
    );
  },

  // Sổ Kiểm thực 3 bước & Sổ Lưu mẫu 24h (QĐ 1246/QĐ-BYT)
  listKitchenInspections(params?: {
    schoolId?: string;
    date?: string;
  }): Promise<readonly KitchenInspectionRecord[]> {
    const q = new URLSearchParams();
    if (params?.schoolId && params.schoolId !== 'ALL') q.set('schoolId', params.schoolId);
    if (params?.date) q.set('date', params.date);
    const qs = q.toString();
    return apiRequest<readonly KitchenInspectionRecord[]>(
      `/kitchen-compliance/inspections${qs ? `?${qs}` : ''}`,
    );
  },

  createKitchenInspection(payload: {
    schoolId: string;
    menuId?: string | null;
    inspectionDate: string;
    stepNumber: 1 | 2 | 3;
    batchId?: string | null;
    dishName?: string | null;
    checkTime: string;
    sensoryResult: 'PASS' | 'FAIL';
    tempC?: number | null;
    hygieneStatus: 'PASS' | 'FAIL';
    notes: string;
    approverName?: string | null;
    attachmentUrl?: string | null;
  }): Promise<KitchenInspectionRecord> {
    return apiRequest<KitchenInspectionRecord>('/kitchen-compliance/inspections', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteKitchenInspection(id: string): Promise<void> {
    return apiRequest<void>(`/kitchen-compliance/inspections/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  listFoodSamples(params?: {
    schoolId?: string;
    date?: string;
  }): Promise<readonly FoodSampleRecord[]> {
    const q = new URLSearchParams();
    if (params?.schoolId && params.schoolId !== 'ALL') q.set('schoolId', params.schoolId);
    if (params?.date) q.set('date', params.date);
    const qs = q.toString();
    return apiRequest<readonly FoodSampleRecord[]>(
      `/kitchen-compliance/samples${qs ? `?${qs}` : ''}`,
    );
  },

  createFoodSample(payload: {
    schoolId: string;
    menuId?: string | null;
    sampleDate: string;
    dishName: string;
    mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
    weightGrams: number;
    sealCode: string;
    cabinetTempC?: number | null;
    notes?: string | null;
  }): Promise<FoodSampleRecord> {
    return apiRequest<FoodSampleRecord>('/kitchen-compliance/samples', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateFoodSampleStatus(
    id: string,
    payload: { status: 'DESTROYED' | 'INCIDENT_HELD' | 'SEALED'; notes?: string },
  ): Promise<FoodSampleRecord> {
    return apiRequest<FoodSampleRecord>(
      `/kitchen-compliance/samples/${encodeURIComponent(id)}/status`,
      {
        method: 'PATCH',
        body: JSON.stringify(payload),
      },
    );
  },

  // Emergency Recalls & 1-Click Impact Trace
  getBatchRecallImpact(codeOrId: string): Promise<BatchImpactReport> {
    return apiRequest<BatchImpactReport>(
      `/recalls/impact/${encodeURIComponent(codeOrId)}`,
    );
  },

  listRecalls(schoolId?: string): Promise<readonly BatchRecallRecord[]> {
    const qs =
      schoolId && schoolId !== 'ALL'
        ? `?${new URLSearchParams({ schoolId }).toString()}`
        : '';
    return apiRequest<readonly BatchRecallRecord[]>(`/recalls${qs}`);
  },

  initiateRecall(payload: {
    batchIdOrCode: string;
    severity: 'HIGH' | 'CRITICAL';
    reason: string;
    notifyParents?: boolean;
  }): Promise<BatchRecallRecord> {
    return apiRequest<BatchRecallRecord>('/recalls', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  resolveRecall(recallId: string, resolutionNote: string): Promise<BatchRecallRecord> {
    return apiRequest<BatchRecallRecord>(
      `/recalls/${encodeURIComponent(recallId)}/resolve`,
      {
        method: 'PATCH',
        body: JSON.stringify({ resolutionNote }),
      },
    );
  },

  // Students & Food Allergies
  listStudents(params?: {
    schoolId?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<PaginatedResult<StudentRecord>> {
    const q = new URLSearchParams();
    if (params?.schoolId && params.schoolId !== 'ALL') q.set('schoolId', params.schoolId);
    if (params?.search) q.set('search', params.search);
    if (params?.page) q.set('page', String(params.page));
    if (params?.pageSize) q.set('pageSize', String(params.pageSize));
    const qs = q.toString();
    return apiRequest<PaginatedResult<StudentRecord>>(`/students${qs ? `?${qs}` : ''}`);
  },

  createStudent(payload: {
    studentCode: string;
    fullName: string;
    schoolId: string;
    className: string;
    gradeGroup: string;
    parentUserId?: string | null;
    allergens: readonly string[];
    dietaryNotes?: string | null;
  }): Promise<StudentRecord> {
    return apiRequest<StudentRecord>('/students', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateStudent(
    studentId: string,
    payload: {
      fullName: string;
      className: string;
      gradeGroup: string;
      parentUserId?: string | null;
      allergens: readonly string[];
      dietaryNotes?: string | null;
      status?: 'ACTIVE' | 'INACTIVE';
    },
  ): Promise<StudentRecord> {
    return apiRequest<StudentRecord>(`/students/${encodeURIComponent(studentId)}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  updateStudentAllergens(
    studentId: string,
    allergens: readonly string[],
    dietaryNotes: string | null,
  ): Promise<StudentRecord> {
    return apiRequest<StudentRecord>(
      `/students/${encodeURIComponent(studentId)}/allergens`,
      {
        method: 'PATCH',
        body: JSON.stringify({ allergens, dietaryNotes }),
      },
    );
  },

  deleteStudent(studentId: string): Promise<void> {
    return apiRequest<void>(`/students/${encodeURIComponent(studentId)}`, {
      method: 'DELETE',
    });
  },

  // ---------------- V0.5.0: ALERT CENTER, QUICK SEARCH, PROFILE & FORGOT PW ----------------
  requestPasswordReset(identifier: string, reason?: string): Promise<{ message: string }> {
    return apiRequest<{ message: string }>('/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ identifier, reason }),
      skipUnauthorizedBroadcast: true,
    });
  },

  getAlertCenter(): Promise<{
    alerts: readonly ProactiveAlertRecord[];
    unreadCount: number;
  }> {
    return apiRequest('/alerts/center');
  },

  markAlertRead(alertKey: string): Promise<void> {
    return apiRequest<void>('/alerts/read', {
      method: 'POST',
      body: JSON.stringify({ alertKey }),
    });
  },

  markAllAlertsRead(alertKeys?: readonly string[]): Promise<void> {
    return apiRequest<void>('/alerts/read-all', {
      method: 'POST',
      body: JSON.stringify({ alertKeys }),
    });
  },

  quickSearch(query: string): Promise<QuickSearchResult> {
    return apiRequest<QuickSearchResult>(
      `/search/quick?${new URLSearchParams({ q: query }).toString()}`,
    );
  },

  updateOwnProfile(payload: {
    fullName: string;
    email: string;
    phone?: string;
  }): Promise<{ user: AuthenticatedUser }> {
    return apiRequest('/profile', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getOwnLoginHistory(): Promise<
    ReadonlyArray<{ id: string; action: string; createdAt: string }>
  > {
    return apiRequest('/profile/login-history');
  },

  listPasswordRequests(): Promise<readonly PasswordResetRequestRecord[]> {
    return apiRequest('/admin/password-requests');
  },

  resolvePasswordRequest(
    id: string,
    status: 'COMPLETED' | 'REJECTED',
  ): Promise<PasswordResetRequestRecord> {
    return apiRequest(`/admin/password-requests/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    });
  },

  // ---------------- RECIPES, WEEKLY MEAL PLANNER, ATTENDANCE & FINANCE ----------------
  listRecipes(schoolId?: string): Promise<readonly RecipeRecord[]> {
    const qs =
      schoolId && schoolId !== 'ALL'
        ? `?${new URLSearchParams({ schoolId }).toString()}`
        : '';
    return apiRequest(`/recipes${qs}`);
  },

  createRecipe(payload: {
    code?: string;
    schoolId?: string | null;
    name: string;
    mealPeriod: 'Bữa trưa' | 'Bữa phụ chiều';
    calories: number;
    proteinG: number;
    carbsG: number;
    fatG: number;
    allergenTags: readonly string[];
    ingredientsPer100: readonly RecipeIngredientPer100[];
    description: string;
    imageUrl?: string;
  }): Promise<RecipeRecord> {
    return apiRequest('/recipes', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteRecipe(id: string): Promise<void> {
    return apiRequest(`/recipes/${encodeURIComponent(id)}`, { method: 'DELETE' });
  },

  getWeeklyMenu(schoolId: string, weekStartDate: string): Promise<readonly WeeklyDayPlan[]> {
    const q = new URLSearchParams({ schoolId, weekStartDate });
    return apiRequest(`/menus/week?${q.toString()}`);
  },

  addRecipeToWeekDay(payload: {
    schoolId: string;
    menuDate: string;
    recipeId: string;
    totalServings: number;
  }): Promise<{ menuId: string; dishId: string }> {
    return apiRequest('/menus/week/add-recipe', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  cloneWeeklyMenu(payload: {
    schoolId: string;
    sourceWeekStart: string;
    targetWeekStart: string;
  }): Promise<{ clonedMenus: number; clonedDishes: number }> {
    return apiRequest('/menus/week/clone', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  publishWeeklyMenus(payload: {
    schoolId: string;
    weekStartDate: string;
  }): Promise<{ publishedMenus: number }> {
    return apiRequest('/menus/week/publish', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getWeeklyProcurement(
    schoolId: string,
    weekStartDate: string,
  ): Promise<ProcurementSuggestionResponse> {
    const q = new URLSearchParams({ schoolId, weekStartDate });
    return apiRequest(`/menus/week/procurement?${q.toString()}`);
  },

  listAttendance(params?: {
    schoolId?: string;
    month?: string;
  }): Promise<readonly MealAttendanceRecord[]> {
    const q = new URLSearchParams();
    if (params?.schoolId && params.schoolId !== 'ALL') q.set('schoolId', params.schoolId);
    if (params?.month) q.set('month', params.month);
    const qs = q.toString();
    return apiRequest(`/attendance${qs ? `?${qs}` : ''}`);
  },

  upsertAttendance(payload: {
    schoolId: string;
    attendanceDate: string;
    gradeGroup: string;
    enrolledCount: number;
    absentCount: number;
    unitMealBudgetVnd: number;
    notes?: string;
  }): Promise<MealAttendanceRecord> {
    return apiRequest('/attendance', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listPriceContracts(params?: {
    schoolId?: string;
    supplierId?: string;
  }): Promise<readonly PriceContractRecord[]> {
    const q = new URLSearchParams();
    if (params?.schoolId && params.schoolId !== 'ALL') q.set('schoolId', params.schoolId);
    if (params?.supplierId && params.supplierId !== 'ALL') {
      q.set('supplierId', params.supplierId);
    }
    const qs = q.toString();
    return apiRequest(`/price-contracts${qs ? `?${qs}` : ''}`);
  },

  createPriceContract(payload: {
    supplierId: string;
    schoolId?: string | null;
    categoryId?: string | null;
    itemName: string;
    unit: 'kg' | 'lít' | 'suất' | 'lô';
    contractPriceVnd: number;
    effectiveFrom: string;
    effectiveTo: string;
  }): Promise<PriceContractRecord> {
    return apiRequest('/price-contracts', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deletePriceContract(id: string): Promise<void> {
    return apiRequest(`/price-contracts/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  getMonthlyReconciliation(params: {
    month: string;
    schoolId?: string;
    supplierId?: string;
  }): Promise<MonthlyReconciliation> {
    const q = new URLSearchParams({ month: params.month });
    if (params.schoolId && params.schoolId !== 'ALL') q.set('schoolId', params.schoolId);
    if (params.supplierId && params.supplierId !== 'ALL') {
      q.set('supplierId', params.supplierId);
    }
    return apiRequest(`/finance/reconciliation?${q.toString()}`);
  },

  getReportXlsxExportUrl(params: {
    fromDate?: string;
    toDate?: string;
    schoolId?: string;
    supplierId?: string;
  }): string {
    const q = new URLSearchParams();
    if (params.fromDate) q.set('fromDate', params.fromDate);
    if (params.toDate) q.set('toDate', params.toDate);
    if (params.schoolId) q.set('schoolId', params.schoolId);
    if (params.supplierId) q.set('supplierId', params.supplierId);
    return `/api/reports/export-xlsx?${q.toString()}`;
  },

  // ---------------- COMPLIANCE DOCS & INSPECTION AUDITS ----------------
  listComplianceDocs(params?: {
    schoolId?: string;
    docType?: string;
  }): Promise<readonly ComplianceDocumentRecord[]> {
    const q = new URLSearchParams();
    if (params?.schoolId && params.schoolId !== 'ALL') q.set('schoolId', params.schoolId);
    if (params?.docType && params.docType !== 'ALL') q.set('docType', params.docType);
    const qs = q.toString();
    return apiRequest(`/compliance-docs${qs ? `?${qs}` : ''}`);
  },

  createComplianceDoc(payload: {
    schoolId?: string | null;
    supplierId?: string | null;
    docType: 'ATTP_CERT' | 'CONTRACT' | 'STAFF_HEALTH' | 'STAFF_TRAINING';
    title: string;
    holderName?: string;
    docNumber: string;
    issuedDate: string;
    expiryDate: string;
    attachmentUrl?: string | null;
    notes?: string;
  }): Promise<ComplianceDocumentRecord> {
    return apiRequest('/compliance-docs', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  deleteComplianceDoc(id: string): Promise<void> {
    return apiRequest(`/compliance-docs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  listInspectionAudits(schoolId?: string): Promise<readonly InspectionAuditRecord[]> {
    const qs =
      schoolId && schoolId !== 'ALL'
        ? `?${new URLSearchParams({ schoolId }).toString()}`
        : '';
    return apiRequest(`/inspection-audits${qs}`);
  },

  createInspectionAudit(payload: {
    schoolId: string;
    auditType: 'PERIODIC' | 'SURPRISE';
    auditDate: string;
    checklist: readonly AuditChecklistItem[];
    correctiveDeadline?: string;
    correctiveNote?: string;
    attachmentUrl?: string | null;
  }): Promise<InspectionAuditRecord> {
    return apiRequest('/inspection-audits', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateInspectionCorrective(
    id: string,
    payload: { correctiveStatus: 'OPEN' | 'RESOLVED'; correctiveNote?: string },
  ): Promise<InspectionAuditRecord> {
    return apiRequest(`/inspection-audits/${encodeURIComponent(id)}/corrective`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  // ---------------- BULK IMPORTS, IOT, CHANNELS & EXTERNAL AI ADAPTER ----------------
  importStudents(
    schoolId: string,
    rows: ReadonlyArray<{
      studentCode: string;
      fullName: string;
      className: string;
      gradeGroup?: string;
      allergens?: string[];
      dietaryNotes?: string;
    }>,
  ): Promise<BulkImportResult> {
    return apiRequest('/import/students', {
      method: 'POST',
      body: JSON.stringify({ schoolId, rows }),
    });
  },

  listIotSensors(schoolId?: string): Promise<readonly IotSensorRecord[]> {
    const qs =
      schoolId && schoolId !== 'ALL'
        ? `?${new URLSearchParams({ schoolId }).toString()}`
        : '';
    return apiRequest(`/iot/sensors${qs}`);
  },

  createIotSensor(payload: {
    name: string;
    schoolId: string;
    warehouseId: string;
  }): Promise<{ sensor: IotSensorRecord; plainApiKey: string }> {
    return apiRequest('/iot/sensors', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  revokeIotSensor(id: string): Promise<{ id: string; status: 'REVOKED' }> {
    return apiRequest(`/iot/sensors/${encodeURIComponent(id)}/revoke`, {
      method: 'PATCH',
    });
  },

  listNotificationChannels(
    schoolId?: string,
  ): Promise<readonly NotificationChannelRecord[]> {
    const qs =
      schoolId && schoolId !== 'ALL'
        ? `?${new URLSearchParams({ schoolId }).toString()}`
        : '';
    return apiRequest(`/channels${qs}`);
  },

  upsertNotificationChannel(payload: {
    schoolId: string;
    channelType: 'EMAIL' | 'ZALO_OA' | 'WEBHOOK';
    endpointOrAddress: string;
    enabled: boolean;
  }): Promise<NotificationChannelRecord> {
    return apiRequest('/channels', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  listNotificationDeliveries(
    schoolId?: string,
  ): Promise<readonly NotificationDeliveryRecord[]> {
    const qs =
      schoolId && schoolId !== 'ALL'
        ? `?${new URLSearchParams({ schoolId }).toString()}`
        : '';
    return apiRequest(`/channels/deliveries${qs}`);
  },

  extractDocumentWithAi(payload: {
    fileName: string;
    mimeType: string;
    base64Data?: string;
    rawText?: string;
  }): Promise<DocumentExtractResponse> {
    return apiRequest('/ai/extract-document', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  // ---------------- FO V1.0.0: SSE, COMMAND MAP, LEDGER & WAR-ROOM ----------------
  subscribeRealtimeEvents(
    onEvent: (event: RealtimeEventPayload) => void,
    onStatusChange?: (connected: boolean) => void,
  ): () => void {
    const source = new EventSource(`${API_BASE_URL}/events/stream`, {
      withCredentials: true,
    });
    source.addEventListener('connected', () => {
      onStatusChange?.(true);
    });
    source.addEventListener('fo-event', (e: Event) => {
      const msg = e as MessageEvent<string>;
      try {
        const parsed = JSON.parse(msg.data) as RealtimeEventPayload;
        onEvent(parsed);
      } catch {
        // ignore malformed event
      }
    });
    source.onerror = () => {
      onStatusChange?.(false);
    };
    return () => {
      source.close();
      onStatusChange?.(false);
    };
  },

  getCommandMap(schoolId?: string): Promise<CommandMapPayload> {
    const qs =
      schoolId && schoolId !== 'ALL'
        ? `?${new URLSearchParams({ schoolId }).toString()}`
        : '';
    return apiRequest<CommandMapPayload>(`/command-center/map${qs}`);
  },

  getRouteReplay(batchId: string): Promise<RouteReplayPayload> {
    return apiRequest<RouteReplayPayload>(
      `/command-center/routes/${encodeURIComponent(batchId)}/replay`,
    );
  },

  sendTelemetryPing(payload: {
    batchId: string;
    lat: number;
    lng: number;
    speedKmh?: number;
    temperatureC: number;
    locationLabel: string;
    vehiclePlate?: string;
  }): Promise<{ id: string; status: 'NORMAL' | 'WARNING'; event: RealtimeEventPayload }> {
    return apiRequest('/command-center/telemetry', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  listLedgerEntries(params?: {
    schoolId?: string;
    batchCode?: string;
    limit?: number;
  }): Promise<readonly LedgerEntryRecord[]> {
    const q = new URLSearchParams();
    if (params?.schoolId && params.schoolId !== 'ALL') q.set('schoolId', params.schoolId);
    if (params?.batchCode) q.set('batchCode', params.batchCode);
    if (params?.limit) q.set('limit', String(params.limit));
    const qs = q.toString();
    return apiRequest<readonly LedgerEntryRecord[]>(`/ledger/entries${qs ? `?${qs}` : ''}`);
  },

  verifyIntegrityLedger(params?: {
    schoolId?: string;
    batchCode?: string;
  }): Promise<LedgerVerificationResult> {
    const q = new URLSearchParams();
    if (params?.schoolId && params.schoolId !== 'ALL') q.set('schoolId', params.schoolId);
    if (params?.batchCode) q.set('batchCode', params.batchCode);
    const qs = q.toString();
    return apiRequest<LedgerVerificationResult>(`/ledger/verify${qs ? `?${qs}` : ''}`);
  },

  listIncidents(schoolId?: string): Promise<readonly FoodIncidentRecord[]> {
    const qs =
      schoolId && schoolId !== 'ALL'
        ? `?${new URLSearchParams({ schoolId }).toString()}`
        : '';
    return apiRequest<readonly FoodIncidentRecord[]>(`/incidents${qs}`);
  },

  createIncident(payload: {
    schoolId: string;
    mealDate: string;
    affectedClasses: readonly string[];
    affectedCount: number;
    symptoms: string;
    severity: 'MEDIUM' | 'HIGH' | 'CRITICAL';
    suspectedBatchIds: readonly string[];
  }): Promise<FoodIncidentRecord> {
    return apiRequest<FoodIncidentRecord>('/incidents', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getIncidentTraceGraph(incidentId: string): Promise<IncidentTraceGraph> {
    return apiRequest<IncidentTraceGraph>(
      `/incidents/${encodeURIComponent(incidentId)}/trace-graph`,
    );
  },

  lockdownIncident(incidentId: string): Promise<FoodIncidentRecord> {
    return apiRequest<FoodIncidentRecord>(
      `/incidents/${encodeURIComponent(incidentId)}/lockdown`,
      { method: 'POST' },
    );
  },

  resolveIncident(
    incidentId: string,
    resolutionNote: string,
  ): Promise<FoodIncidentRecord> {
    return apiRequest<FoodIncidentRecord>(
      `/incidents/${encodeURIComponent(incidentId)}/resolve`,
      {
        method: 'PATCH',
        body: JSON.stringify({ resolutionNote }),
      },
    );
  },

  // ---------------- FO V1.0.0: NUTRITION OPTIMIZER & BI ANALYTICS ----------------
  getNutritionStandards(): Promise<readonly MohNutritionStandard[]> {
    return apiRequest('/nutrition/standards');
  },

  auditWeeklyNutrition(params: {
    schoolId: string;
    weekStartDate: string;
    ageTier: NutritionAgeTier;
  }): Promise<NutritionWeekAudit> {
    const q = new URLSearchParams({
      schoolId: params.schoolId,
      weekStartDate: params.weekStartDate,
      ageTier: params.ageTier,
    });
    return apiRequest<NutritionWeekAudit>(`/nutrition/audit-week?${q.toString()}`);
  },

  optimizeWeeklyMenu(payload: {
    schoolId: string;
    weekStartDate: string;
    ageTier: NutritionAgeTier;
    targetBudgetVnd: number;
    avoidAllergens: readonly string[];
    applyToPlanner: boolean;
  }): Promise<OptimizeWeekResult> {
    return apiRequest<OptimizeWeekResult>('/nutrition/optimize-week', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getSupplierScorecard(params?: {
    schoolId?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<readonly SupplierScorecardRow[]> {
    const q = new URLSearchParams();
    if (params?.schoolId && params.schoolId !== 'ALL') q.set('schoolId', params.schoolId);
    if (params?.fromDate) q.set('fromDate', params.fromDate);
    if (params?.toDate) q.set('toDate', params.toDate);
    const qs = q.toString();
    return apiRequest<readonly SupplierScorecardRow[]>(`/bi/scorecard${qs ? `?${qs}` : ''}`);
  },

  getPriceAnomalyRadar(schoolId?: string): Promise<readonly PriceAnomalyRow[]> {
    const qs =
      schoolId && schoolId !== 'ALL'
        ? `?${new URLSearchParams({ schoolId }).toString()}`
        : '';
    return apiRequest<readonly PriceAnomalyRow[]>(`/bi/price-radar${qs}`);
  },

  getDemandForecast(params?: {
    schoolId?: string;
    horizonDays?: number;
  }): Promise<DemandForecastPayload> {
    const q = new URLSearchParams();
    if (params?.schoolId && params.schoolId !== 'ALL') q.set('schoolId', params.schoolId);
    if (params?.horizonDays) q.set('horizonDays', String(params.horizonDays));
    const qs = q.toString();
    return apiRequest<DemandForecastPayload>(`/bi/forecast${qs ? `?${qs}` : ''}`);
  },

  getCustomReportSchemas(): Promise<readonly CustomReportDatasetSchema[]> {
    return apiRequest('/bi/report-schemas');
  },

  runCustomReport(payload: {
    dataset: 'batches' | 'orders' | 'inspections' | 'suppliers';
    columns: readonly string[];
    schoolId?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<CustomReportResult> {
    return apiRequest<CustomReportResult>('/bi/custom-report', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  async exportCustomReportXlsx(payload: {
    dataset: 'batches' | 'orders' | 'inspections' | 'suppliers';
    columns: readonly string[];
    schoolId?: string;
    fromDate?: string;
    toDate?: string;
  }): Promise<void> {
    const res = await fetch(`${API_BASE_URL}/bi/custom-report/export-xlsx`, {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      throw new Error('Không thể xuất tệp Excel báo cáo tùy biến.');
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `FO-BaoCao-${payload.dataset}-${new Date().toISOString().slice(0, 10)}.xlsx`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  },

  // ---------------- FO V1.0.0: E-PROCUREMENT RFQ & SLA ----------------
  listTenders(params?: {
    schoolId?: string;
    status?: string;
  }): Promise<readonly ProcurementTenderRecord[]> {
    const q = new URLSearchParams();
    if (params?.schoolId && params.schoolId !== 'ALL') q.set('schoolId', params.schoolId);
    if (params?.status && params.status !== 'ALL') q.set('status', params.status);
    const qs = q.toString();
    return apiRequest<readonly ProcurementTenderRecord[]>(
      `/procurement/tenders${qs ? `?${qs}` : ''}`,
    );
  },

  createTender(payload: {
    schoolId: string;
    title: string;
    periodLabel: string;
    deadlineDate: string;
    priceWeight: number;
    slaWeight: number;
    items: readonly TenderItemSpec[];
  }): Promise<ProcurementTenderRecord> {
    return apiRequest<ProcurementTenderRecord>('/procurement/tenders', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  submitTenderBid(
    tenderId: string,
    payload: {
      prices: ReadonlyArray<{ itemName: string; unitPriceVnd: number }>;
      notes?: string;
    },
  ): Promise<ProcurementTenderRecord> {
    return apiRequest<ProcurementTenderRecord>(
      `/procurement/tenders/${encodeURIComponent(tenderId)}/bids`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  awardTender(
    tenderId: string,
    bidId: string,
  ): Promise<{ tender: ProcurementTenderRecord; createdContractsCount: number }> {
    return apiRequest(`/procurement/tenders/${encodeURIComponent(tenderId)}/award`, {
      method: 'POST',
      body: JSON.stringify({ bidId }),
    });
  },

  closeTender(tenderId: string): Promise<ProcurementTenderRecord> {
    return apiRequest<ProcurementTenderRecord>(
      `/procurement/tenders/${encodeURIComponent(tenderId)}/close`,
      { method: 'PATCH' },
    );
  },
};
