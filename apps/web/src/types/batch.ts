import type { BatchLedgerProof } from '@/types/enterprise';

export type BatchStatus =
  | 'VALID'
  | 'IN_TRANSIT'
  | 'REVIEW_NEEDED'
  | 'ANOMALY';

export type AiVerificationStatus =
  | 'VERIFIED'
  | 'ANALYZING'
  | 'WARNING'
  | 'REJECTED';

export interface TraceabilityStep {
  id: string;
  stageName: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
  location: string;
  notes: string;
  documentCode?: string;
  attachmentUrl?: string;
  status: 'COMPLETED' | 'IN_PROGRESS' | 'ALERT';
}

export interface FoodBatch {
  id: string;
  batchCode: string;
  foodName: string;
  categoryId: string;
  category: string;
  storageTempMin?: number | null;
  storageTempMax?: number | null;
  supplierId: string;
  supplierName: string;
  originLocation: string;
  schoolId: string;
  schoolName: string;
  warehouseId?: string | null;
  orderId?: string | null;
  assignedDeliveryUserId?: string | null;
  quantity: number;
  remainingQuantity?: number;
  acceptedQuantity?: number | null;
  rejectedQuantity?: number;
  rejectionReason?: string | null;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  totalValueVnd: number;
  temperatureC?: number;
  receivedDate: string;
  expiryDate: string;
  status: BatchStatus;
  isRecalled?: boolean;
  recallReason?: string | null;
  aiStatus: AiVerificationStatus;
  aiConfidence: number;
  aiSummary: string;
  inspectorNote?: string;
  aiMismatchDetail?: {
    documentLabel: string;
    expectedValue: string;
    detectedValue: string;
  };
  certificateNumber: string;
  attachmentUrl?: string;
  traceabilitySteps: readonly TraceabilityStep[];
  ledgerProof?: BatchLedgerProof;
}

export interface PublicTracePayload {
  batchCode: string;
  foodName: string;
  category: string;
  supplierName: string;
  originLocation: string;
  schoolName: string;
  quantity: number;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  temperatureC?: number;
  receivedDate: string;
  expiryDate: string;
  status: BatchStatus;
  isRecalled?: boolean;
  recallReason?: string | null;
  aiStatus: AiVerificationStatus;
  aiConfidence: number;
  aiSummary: string;
  certificateNumber: string;
  attachmentUrl?: string;
  traceabilitySteps: readonly TraceabilityStep[];
  ledgerProof?: BatchLedgerProof;
}

export interface CreateBatchPayload {
  foodName: string;
  categoryId: string;
  supplierId: string;
  schoolId: string;
  orderId?: string | null;
  assignedDeliveryUserId?: string | null;
  originLocation: string;
  quantity: number;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  totalValueVnd: number;
  temperatureC?: number | null;
  expiryDate: string;
  certificateNumber: string;
  attachmentUrl?: string | null;
  ocrText?: string;
}
