import { AlertTriangle, Plus, Printer, Search } from 'lucide-react';
import type { BatchStatus } from '@/types/batch';

export type BatchExpiryFilter = 'ALL' | 'EXPIRING_48H' | 'EXPIRED';

interface BatchToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  statusFilter: BatchStatus | 'ALL';
  onStatusFilterChange: (value: BatchStatus | 'ALL') => void;
  fromDate: string;
  onFromDateChange: (value: string) => void;
  toDate: string;
  onToDateChange: (value: string) => void;
  expiryFilter: BatchExpiryFilter;
  onExpiryFilterChange: (value: BatchExpiryFilter) => void;
  selectedCount: number;
  onOpenPrintQr: () => void;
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
  fromDate,
  onFromDateChange,
  toDate,
  onToDateChange,
  expiryFilter,
  onExpiryFilterChange,
  selectedCount,
  onOpenPrintQr,
  canCreate,
  onOpenCreate,
  simulateError,
  onToggleSimulateError,
}: BatchToolbarProps) {
  return (
    <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <div className="relative min-w-[200px] flex-1 max-w-sm">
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
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-base sm:text-sm text-slate-900 placeholder:text-slate-400"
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
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm text-slate-700"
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
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors ${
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

        <div className="flex flex-wrap items-center gap-2">
          {selectedCount > 0 ? (
            <button
              type="button"
              onClick={onOpenPrintQr}
              className="fo-press-fx inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#15803D] bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#15803D] hover:bg-emerald-100"
            >
              <Printer className="h-4 w-4" aria-hidden="true" />
              <span>In tem QR ({selectedCount})</span>
            </button>
          ) : null}

          {canCreate ? (
            <button
              type="button"
              onClick={onOpenCreate}
              className="fo-press-fx inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-sm font-medium text-white hover:bg-[#166534] transition-colors"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Tạo lô hàng mới</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Advanced Filters: Received Date Range & Expiry Filter */}
      <div className="grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3 sm:flex sm:flex-wrap sm:items-end">
        <div className="min-w-0">
          <label htmlFor="batch-from-date" className="block text-[11px] font-semibold text-slate-600">
            Ngày nhận từ
          </label>
          <input
            id="batch-from-date"
            type="date"
            value={fromDate}
            onChange={(e) => onFromDateChange(e.target.value)}
            className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:w-auto sm:text-xs tabular-nums"
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="batch-to-date" className="block text-[11px] font-semibold text-slate-600">
            Đến ngày
          </label>
          <input
            id="batch-to-date"
            type="date"
            value={toDate}
            onChange={(e) => onToDateChange(e.target.value)}
            className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:w-auto sm:text-xs tabular-nums"
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="batch-expiry-filter" className="block text-[11px] font-semibold text-slate-600">
            Lọc hạn sử dụng
          </label>
          <select
            id="batch-expiry-filter"
            value={expiryFilter}
            onChange={(e) => onExpiryFilterChange(e.target.value as BatchExpiryFilter)}
            className="mt-0.5 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-base sm:w-auto sm:text-xs text-slate-800"
          >
            <option value="ALL">Tất cả hạn dùng</option>
            <option value="EXPIRING_48H">Sắp hết hạn (≤ 48 giờ)</option>
            <option value="EXPIRED">Đã quá hạn</option>
          </select>
        </div>
        {fromDate || toDate || expiryFilter !== 'ALL' ? (
          <button
            type="button"
            onClick={() => {
              onFromDateChange('');
              onToDateChange('');
              onExpiryFilterChange('ALL');
            }}
            className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            Xóa lọc nâng cao
          </button>
        ) : null}
      </div>
    </div>
  );
}
