import { apiRequest } from './apiClient';
import type {
  AuditLogRecord,
  BatchFilterParams,
  BootstrapPayload,
  DashboardSummary,
  InterAgencyReport,
  PaginatedResult,
  SavedUploadRecord,
  SupplierRiskScore,
  SupplyAnomalyAlert,
} from '@/types/api';
import type { CreateBatchPayload, FoodBatch, PublicTracePayload } from '@/types/batch';
import type {
  ParentFeedbackPayload,
  ParentFeedbackRecord,
  ParentPortalPayload,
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

  async uploadFile(file: File): Promise<SavedUploadRecord> {
    const base64Data = await fileToDataUrl(file);
    return apiRequest<SavedUploadRecord>('/uploads', {
      method: 'POST',
      body: JSON.stringify({
        fileName: file.name,
        mimeType: file.type,
        base64Data,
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
};
