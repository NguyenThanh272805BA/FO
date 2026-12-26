export type OrderStatus = 'PENDING' | 'APPROVED' | 'DELIVERING' | 'COMPLETED' | 'REJECTED';

export interface OrderItemRecord {
  id: string;
  orderId: string;
  categoryId: string | null;
  foodName: string;
  quantity: number;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  unitPriceVnd: number;
  lineTotalVnd: number;
  deliveredQuantity?: number;
  rejectedQuantity?: number;
  discrepancyNote?: string | null;
}

export interface PurchaseOrder {
  id: string;
  orderCode: string;
  schoolId: string;
  schoolName: string;
  supplierId: string;
  supplierName: string;
  deliveryDate: string;
  itemCount: number;
  totalAmountVnd: number;
  acceptedValueVnd?: number;
  fulfillmentPercent?: number;
  notes: string | null;
  status: OrderStatus;
  items?: readonly OrderItemRecord[];
}

export interface SupplierCertDetail {
  name: string;
  code: string;
  expiryDate: string;
}

export interface SupplierRecord {
  id: string;
  code: string;
  name: string;
  taxCode: string;
  address: string;
  phone: string;
  certifications: readonly string[];
  certificationsDetail?: readonly SupplierCertDetail[];
  activeSchools: number;
  complianceRate: number;
  status: 'ACTIVE' | 'WARNING' | 'SUSPENDED';
}

export interface SchoolRecord {
  id: string;
  code: string;
  name: string;
  address: string;
  district: string;
  studentCount: number;
  kitchenCapacity: number;
  status: 'ACTIVE' | 'INACTIVE' | string;
}

export interface FoodCategoryRecord {
  id: string;
  code: string;
  name: string;
  storageTempMin: number | null;
  storageTempMax: number | null;
  minShelfLifeDays: number;
  defaultUnit: 'kg' | 'lít' | 'suất' | 'lô';
}

export interface WarehouseRecord {
  id: string;
  code: string;
  name: string;
  schoolId: string;
  schoolName: string;
  storageType: 'COLD' | 'DRY' | 'SAMPLE_24H';
  currentTempC: number | null;
  humidityPercent: number | null;
  managerName: string;
  lastCheckedAt: string;
  status: 'NORMAL' | 'WARNING';
  batchesInStock?: number;
  nearExpiryCount?: number;
}

export interface WarehouseCheckLogRecord {
  id: string;
  warehouseId: string;
  temperatureC: number;
  humidityPercent: number;
  status: 'NORMAL' | 'WARNING';
  checkedBy: string;
  notes: string | null;
  checkedAt: string;
}

export interface InventoryStockItem {
  batchId: string;
  batchCode: string;
  foodName: string;
  categoryName: string;
  warehouseId: string | null;
  warehouseName: string;
  schoolId: string;
  schoolName: string;
  initialQuantity: number;
  remainingQuantity: number;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  expiryDate: string;
  hoursUntilExpiry: number;
  nearExpiry: boolean;
}

export interface InventoryMovementRecord {
  id: string;
  warehouseId: string;
  warehouseName: string;
  batchId: string;
  batchCode: string;
  foodName: string;
  movementType: 'IN' | 'OUT_COOKING' | 'ADJUST';
  quantity: number;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  actorName: string;
  notes: string | null;
  createdAt: string;
}
