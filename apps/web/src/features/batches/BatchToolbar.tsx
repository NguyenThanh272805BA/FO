import { AlertTriangle, Plus, Search } from 'lucide-react';
import type { BatchStatus } from '@/types/batch';

interface BatchToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  statusFilter: BatchStatus | 'ALL';
  onStatusFilterChange: (value: BatchStatus | 'ALL') => void;
  canCreate: boolean;
  onOpenCreate: () => void;
  simulateError: boolean;
  onToggleSimulateError: () => void;
}

export function BatchToolbar({
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  canCreate,
  onOpenCreate,
  simulateError,
  onToggleSimulateError,
}: BatchToolbarProps) {
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex flex-1 flex-wrap items-center gap-2.5">
        <div className="relative min-w-[220px] flex-1 max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Tìm mã lô, thực phẩm, nhà cung cấp..."
            aria-label="Tìm kiếm lô hàng"
            className="w-full rounded-md border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400"
          />
        </div>

        <div>
          <label htmlFor="batch-status-filter" className="sr-only">
            Lọc trạng thái lô hàng
          </label>
          <select
            id="batch-status-filter"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value as BatchStatus | 'ALL')}
            className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="VALID">Hợp lệ / Đạt chuẩn</option>
            <option value="IN_TRANSIT">Đang vận chuyển</option>
            <option value="REVIEW_NEEDED">Cần rà soát</option>
            <option value="ANOMALY">Bất thường / Sai lệch</option>
          </select>
        </div>

        <button
          type="button"
          onClick={onToggleSimulateError}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-2 text-xs font-medium transition-colors ${
            simulateError
              ? 'border-red-300 bg-red-50 text-[#B91C1C]'
              : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
          }`}
          title="Chế độ kiểm thử trạng thái lỗi API"
        >
          <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{simulateError ? 'Đang bật giả lập lỗi' : 'Kiểm thử lỗi'}</span>
        </button>
      </div>

      {canCreate ? (
        <button
          type="button"
          onClick={onOpenCreate}
          className="inline-flex items-center justify-center gap-1.5 rounded-md bg-brand-700 px-3.5 py-2 text-sm font-medium text-white hover:bg-brand-800 transition-colors"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Tạo lô hàng mới</span>
        </button>
      ) : null}
    </div>
  );
}
