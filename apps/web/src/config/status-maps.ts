import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  ShieldAlert,
  Sparkles,
  Truck,
  XCircle,
  type LucideIcon,
} from 'lucide-react';
import type { AiVerificationStatus, BatchStatus } from '@/types/batch';
import type { OrderStatus } from '@/types/order';

export interface StatusStyleConfig {
  label: string;
  badgeClass: string;
  icon: LucideIcon;
}

export const BATCH_STATUS_MAP: Record<BatchStatus, StatusStyleConfig> = {
  VALID: {
    label: 'Hợp lệ / Đạt chuẩn',
    badgeClass: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
    icon: CheckCircle2,
  },
  IN_TRANSIT: {
    label: 'Đang vận chuyển',
    badgeClass: 'bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]',
    icon: Truck,
  },
  REVIEW_NEEDED: {
    label: 'Cần rà soát',
    badgeClass: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
    icon: AlertTriangle,
  },
  ANOMALY: {
    label: 'Bất thường / Sai lệch',
    badgeClass: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
    icon: ShieldAlert,
  },
};

export const AI_STATUS_MAP: Record<AiVerificationStatus, StatusStyleConfig> = {
  VERIFIED: {
    label: 'AI: Hợp lệ',
    badgeClass: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
    icon: CheckCircle2,
  },
  ANALYZING: {
    label: 'AI: Đang phân tích',
    badgeClass: 'bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]',
    icon: Sparkles,
  },
  WARNING: {
    label: 'AI: Cảnh báo bất thường',
    badgeClass: 'bg-[#FEF3C7] text-[#B45309] border-[#FDE68A]',
    icon: AlertTriangle,
  },
  REJECTED: {
    label: 'AI: Sai lệch chứng từ',
    badgeClass: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
    icon: XCircle,
  },
};

export const ORDER_STATUS_MAP: Record<OrderStatus, StatusStyleConfig> = {
  PENDING: {
    label: 'Chờ duyệt',
    badgeClass: 'bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]',
    icon: Clock,
  },
  APPROVED: {
    label: 'Đã duyệt',
    badgeClass: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
    icon: CheckCircle2,
  },
  DELIVERING: {
    label: 'Đang giao nhận',
    badgeClass: 'bg-[#DBEAFE] text-[#1D4ED8] border-[#BFDBFE]',
    icon: Truck,
  },
  COMPLETED: {
    label: 'Đã tiếp nhận',
    badgeClass: 'bg-[#DCFCE7] text-[#15803D] border-[#BBF7D0]',
    icon: CheckCircle2,
  },
  REJECTED: {
    label: 'Từ chối',
    badgeClass: 'bg-[#FEE2E2] text-[#B91C1C] border-[#FECACA]',
    icon: XCircle,
  },
};
