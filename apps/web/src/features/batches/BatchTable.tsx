import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  Trash2,
} from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AI_STATUS_MAP, BATCH_STATUS_MAP } from '@/config/status-maps';
import { formatCurrencyVND, formatDateVN, formatQuantity } from '@/lib/formatters';
import type { FoodBatch } from '@/types/batch';

export type BatchSortColumn =
  | 'batch_code'
  | 'quantity'
  | 'total_value_vnd'
  | 'received_date'
  | 'expiry_date';

interface BatchTableProps {
  items: readonly FoodBatch[];
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  onViewDetail: (batch: FoodBatch) => void;
  canDelete: boolean;
  onRequestDelete: (batch: FoodBatch) => void;
  selectedIds: readonly string[];
  onToggleSelect: (id: string) => void;
  onToggleSelectAll: () => void;
  sortBy: BatchSortColumn;
  sortDir: 'asc' | 'desc';
  onSortChange: (col: BatchSortColumn) => void;
}

function SortIcon({
  column,
  activeSort,
  sortDir,
}: {
  column: BatchSortColumn;
  activeSort: BatchSortColumn;
  sortDir: 'asc' | 'desc';
}) {
  if (column !== activeSort) {
    return <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />;
  }
  return sortDir === 'asc' ? (
    <ArrowUp className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
  ) : (
    <ArrowDown className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
  );
}

export function BatchTable({
  items,
  total,
  page,
  pageSize,
  onPageChange,
  onViewDetail,
  canDelete,
  onRequestDelete,
  selectedIds,
  onToggleSelect,
  onToggleSelectAll,
  sortBy,
  sortDir,
  onSortChange,
}: BatchTableProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const allOnPageSelected =
    items.length > 0 && items.every((item) => selectedIds.includes(item.id));

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      {/* Mobile Card View (< md) */}
      <div className="divide-y divide-slate-100 md:hidden">
        <div className="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-700">
          <label className="inline-flex cursor-pointer items-center gap-2 font-semibold">
            <input
              type="checkbox"
              checked={allOnPageSelected}
              onChange={onToggleSelectAll}
              className="h-4 w-4 rounded accent-[#15803D]"
            />
            <span>Chọn trang này ({items.length})</span>
          </label>
          <div className="flex items-center gap-1.5">
            <select
              aria-label="Sắp xếp lô hàng"
              value={sortBy}
              onChange={(e) => onSortChange(e.target.value as BatchSortColumn)}
              className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium"
            >
              <option value="received_date">Ngày nhận</option>
              <option value="expiry_date">HSD</option>
              <option value="total_value_vnd">Giá trị</option>
              <option value="quantity">Số lượng</option>
              <option value="batch_code">Mã lô</option>
            </select>
            <button
              type="button"
              onClick={() => onSortChange(sortBy)}
              aria-label={sortDir === 'asc' ? 'Đang xếp tăng dần, nhấn để đảo chiều' : 'Đang xếp giảm dần, nhấn để đảo chiều'}
              className="inline-flex h-7 w-7 items-center justify-center rounded border border-slate-300 bg-white text-slate-700"
            >
              <SortIcon column={sortBy} activeSort={sortBy} sortDir={sortDir} />
            </button>
          </div>
        </div>

        {items.map((batch) => {
          const checked = selectedIds.includes(batch.id);
          return (
            <article
              key={batch.id}
              className={`space-y-2.5 p-4 ${checked ? 'bg-emerald-50/40' : 'bg-white'}`}
            >
              <div className="flex items-start justify-between gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2">
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => onToggleSelect(batch.id)}
                    aria-label={`Chọn lô ${batch.batchCode}`}
                    className="h-4 w-4 rounded accent-[#15803D]"
                  />
                  <span className="font-mono text-xs font-bold text-slate-950 tabular-nums">
                    {batch.batchCode}
                  </span>
                </label>
                <div className="flex flex-wrap justify-end gap-1">
                  <StatusBadge config={BATCH_STATUS_MAP[batch.status]} />
                  <StatusBadge config={AI_STATUS_MAP[batch.aiStatus]} />
                </div>
              </div>

              <div>
                <p className="break-words text-sm font-semibold leading-snug text-slate-950">
                  {batch.foodName}
                </p>
                <p className="mt-0.5 break-words text-xs text-slate-600">
                  {batch.supplierName} • {batch.schoolName}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs tabular-nums">
                <div>
                  <span className="text-slate-500">Số lượng</span>
                  <p className="font-semibold text-slate-900">
                    {formatQuantity(batch.quantity, batch.unit)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Giá trị</span>
                  <p className="font-semibold text-slate-900">
                    {formatCurrencyVND(batch.totalValueVnd)}
                  </p>
                </div>
                <div>
                  <span className="text-slate-500">Nhận</span>
                  <p className="text-slate-800">{formatDateVN(batch.receivedDate)}</p>
                </div>
                <div>
                  <span className="text-slate-500">HSD</span>
                  <p className="font-medium text-slate-800">{formatDateVN(batch.expiryDate)}</p>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onViewDetail(batch)}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Xem chi tiết & QR</span>
                </button>
                {canDelete ? (
                  <button
                    type="button"
                    onClick={() => onRequestDelete(batch)}
                    aria-label={`Xóa lô hàng ${batch.batchCode}`}
                    className="rounded-lg border border-red-200 bg-white p-2 text-[#B91C1C] hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>

      {/* Desktop Table View (>= md) */}
      <div className="hidden overflow-x-auto md:block">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
            <tr>
              <th className="w-10 px-3 py-3">
                <input
                  type="checkbox"
                  checked={allOnPageSelected}
                  onChange={onToggleSelectAll}
                  aria-label="Chọn tất cả lô trong trang"
                  className="h-4 w-4 rounded accent-[#15803D]"
                />
              </th>
              <th className="whitespace-nowrap px-4 py-3">
                <button
                  type="button"
                  onClick={() => onSortChange('batch_code')}
                  className="inline-flex items-center gap-1 hover:text-slate-950"
                >
                  <span>Mã lô</span>
                  <SortIcon column="batch_code" activeSort={sortBy} sortDir={sortDir} />
                </button>
              </th>
              <th className="min-w-[210px] max-w-[300px] px-4 py-3">Thực phẩm & Chứng từ</th>
              <th className="min-w-[200px] max-w-[280px] px-4 py-3">Nhà cung cấp / Trường</th>
              <th className="whitespace-nowrap px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => onSortChange('quantity')}
                  className="inline-flex items-center gap-1 hover:text-slate-950"
                >
                  <span>Số lượng</span>
                  <SortIcon column="quantity" activeSort={sortBy} sortDir={sortDir} />
                </button>
              </th>
              <th className="whitespace-nowrap px-4 py-3 text-right">
                <button
                  type="button"
                  onClick={() => onSortChange('total_value_vnd')}
                  className="inline-flex items-center gap-1 hover:text-slate-950"
                >
                  <span>Giá trị</span>
                  <SortIcon column="total_value_vnd" activeSort={sortBy} sortDir={sortDir} />
                </button>
              </th>
              <th className="whitespace-nowrap px-4 py-3">
                <div className="flex flex-col gap-0.5">
                  <button
                    type="button"
                    onClick={() => onSortChange('received_date')}
                    className="inline-flex items-center gap-1 hover:text-slate-950"
                  >
                    <span>Ngày nhận</span>
                    <SortIcon column="received_date" activeSort={sortBy} sortDir={sortDir} />
                  </button>
                  <button
                    type="button"
                    onClick={() => onSortChange('expiry_date')}
                    className="inline-flex items-center gap-1 text-[10px] font-medium hover:text-slate-950"
                  >
                    <span>/ HSD</span>
                    <SortIcon column="expiry_date" activeSort={sortBy} sortDir={sortDir} />
                  </button>
                </div>
              </th>
              <th className="whitespace-nowrap px-4 py-3">Trạng thái & AI</th>
              <th className="sticky right-0 bg-slate-50 px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((batch) => {
              const checked = selectedIds.includes(batch.id);
              return (
                <tr
                  key={batch.id}
                  className={`align-top transition-colors ${
                    checked ? 'bg-emerald-50/40' : 'hover:bg-slate-50/70'
                  }`}
                >
                  <td className="px-3 py-3">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => onToggleSelect(batch.id)}
                      aria-label={`Chọn lô ${batch.batchCode}`}
                      className="mt-0.5 h-4 w-4 rounded accent-[#15803D]"
                    />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {batch.batchCode}
                  </td>
                  <td className="min-w-[210px] max-w-[300px] px-4 py-3">
                    <div className="break-words font-medium leading-snug text-slate-900">
                      {batch.foodName}
                    </div>
                    <div className="mt-1 break-words text-xs leading-snug text-slate-500 tabular-nums">
                      {batch.category} • {batch.certificateNumber}
                    </div>
                  </td>
                  <td className="min-w-[200px] max-w-[280px] px-4 py-3">
                    <div className="break-words leading-snug text-slate-800">
                      {batch.supplierName}
                    </div>
                    <div className="mt-1 break-words text-xs leading-snug text-slate-500">
                      {batch.schoolName}
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-slate-900 tabular-nums">
                    {formatQuantity(batch.quantity, batch.unit)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-medium text-slate-900 tabular-nums">
                    {formatCurrencyVND(batch.totalValueVnd)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs leading-snug text-slate-600 tabular-nums">
                    <div>Nhận: {formatDateVN(batch.receivedDate)}</div>
                    <div className="mt-0.5 text-slate-500">HSD: {formatDateVN(batch.expiryDate)}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col items-start gap-1">
                      <StatusBadge config={BATCH_STATUS_MAP[batch.status]} />
                      <StatusBadge config={AI_STATUS_MAP[batch.aiStatus]} />
                    </div>
                  </td>
                  <td className="sticky right-0 whitespace-nowrap bg-white px-4 py-3 text-right">
                    <div className="inline-flex items-center justify-end gap-1">
                      <button
                        type="button"
                        onClick={() => onViewDetail(batch)}
                        aria-label={`Xem chi tiết truy xuất lô ${batch.batchCode}`}
                        title="Xem chi tiết & Truy xuất"
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Chi tiết</span>
                      </button>
                      {canDelete ? (
                        <button
                          type="button"
                          onClick={() => onRequestDelete(batch)}
                          aria-label={`Xóa lô hàng ${batch.batchCode}`}
                          title="Xóa lô hàng"
                          className="rounded-md border border-slate-200 bg-white p-1.5 text-slate-500 hover:border-red-200 hover:bg-red-50 hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      ) : null}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
        <span className="tabular-nums">
          Hiển thị {items.length} / {total} lô hàng
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Trang trước"
            className="inline-flex items-center rounded border border-slate-300 bg-white px-2 py-1 text-slate-700 disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="px-2 font-medium tabular-nums">
            Trang {page} / {totalPages}
          </span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Trang sau"
            className="inline-flex items-center rounded border border-slate-300 bg-white px-2 py-1 text-slate-700 disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  );
}
