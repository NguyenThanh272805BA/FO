import { ChevronLeft, ChevronRight, Eye, Trash2 } from 'lucide-react';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AI_STATUS_MAP, BATCH_STATUS_MAP } from '@/config/status-maps';
import { formatCurrencyVND, formatDateVN, formatQuantity } from '@/lib/formatters';
import type { FoodBatch } from '@/types/batch';

interface BatchTableProps {
  items: readonly FoodBatch[];
  total: number;
  page: number;
  pageSize: number;
  onPageChange: (nextPage: number) => void;
  onViewDetail: (batch: FoodBatch) => void;
  canDelete: boolean;
  onRequestDelete: (batch: FoodBatch) => void;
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
}: BatchTableProps) {
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
      <div className="overflow-x-auto">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="sticky top-0 z-10 border-b border-slate-200 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
            <tr>
              <th className="whitespace-nowrap px-4 py-3">Mã lô</th>
              <th className="min-w-[220px] max-w-[300px] px-4 py-3">Thực phẩm & Chứng từ</th>
              <th className="min-w-[220px] max-w-[300px] px-4 py-3">Nhà cung cấp / Trường</th>
              <th className="whitespace-nowrap px-4 py-3 text-right">Số lượng</th>
              <th className="whitespace-nowrap px-4 py-3 text-right">Giá trị</th>
              <th className="whitespace-nowrap px-4 py-3">Ngày nhận / HSD</th>
              <th className="whitespace-nowrap px-4 py-3">Trạng thái & AI</th>
              <th className="sticky right-0 bg-slate-50 px-4 py-3 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {items.map((batch) => (
              <tr key={batch.id} className="align-top transition-colors hover:bg-slate-50/70">
                <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                  {batch.batchCode}
                </td>
                <td className="min-w-[220px] max-w-[300px] px-4 py-3">
                  <div className="break-words font-medium leading-snug text-slate-900">
                    {batch.foodName}
                  </div>
                  <div className="mt-1 break-words text-xs leading-snug text-slate-500 tabular-nums">
                    {batch.category} • {batch.certificateNumber}
                  </div>
                </td>
                <td className="min-w-[220px] max-w-[300px] px-4 py-3">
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
              ))}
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
