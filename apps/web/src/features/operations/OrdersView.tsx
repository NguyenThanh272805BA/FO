import {
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Search,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ORDER_STATUS_MAP } from '@/config/status-maps';
import { formatCurrencyVND, formatDateTimeVN, formatQuantity } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState, PaginatedResult } from '@/types/api';
import type { OrderStatus, PurchaseOrder } from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

export function OrdersView({ currentUser }: { currentUser: AuthenticatedUser }) {
  const [state, setState] = useState<AsyncState<PaginatedResult<PurchaseOrder>>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState((prev) => ({ ...prev, status: 'loading', errorMessage: null }));
    try {
      const res = await foodSupplyService.listOrdersPaginated({
        schoolId: currentUser.schoolId ?? undefined,
        supplierId: currentUser.supplierId ?? undefined,
        status: statusFilter,
        search,
        page,
        pageSize: 8,
      });
      setState({
        status: res.items.length === 0 ? 'empty' : 'success',
        data: res,
        errorMessage: null,
      });
    } catch (error) {
      setState({
        status: 'error',
        data: null,
        errorMessage: error instanceof Error ? error.message : 'Lỗi tải đơn hàng.',
      });
    }
  }, [currentUser.schoolId, currentUser.supplierId, statusFilter, search, page]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardList className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">
              Đơn đặt hàng & Đối soát thực nhận từng phần
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            Theo dõi tiến độ giao từng phần, chênh lệch trả hàng và giá trị thực nhận đối soát cuối tháng.
          </p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <div className="relative min-w-0 flex-1 sm:flex-none">
            <Search
              className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm mã đơn, trường, NCC..."
              className="w-full rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-base sm:w-52 sm:text-xs text-slate-900"
            />
          </div>

          <select
            aria-label="Lọc trạng thái đơn hàng"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as OrderStatus | 'ALL');
              setPage(1);
            }}
            className="w-full max-w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-base font-semibold text-slate-800 sm:w-auto sm:text-xs"
          >
            <option value="ALL">Tất cả trạng thái</option>
            <option value="PENDING">Chờ BGH duyệt</option>
            <option value="APPROVED">Đã duyệt</option>
            <option value="DELIVERING">Đang giao hàng</option>
            <option value="COMPLETED">Đã hoàn tất</option>
            <option value="REJECTED">Đã từ chối</option>
          </select>
        </div>
      </div>

      {state.status === 'loading' ? <TableSkeleton rows={4} /> : null}
      {state.status === 'error' ? (
        <ErrorState
          message={state.errorMessage ?? 'Lỗi tải dữ liệu.'}
          onRetry={() => void load()}
        />
      ) : null}
      {state.status === 'empty' ? (
        <EmptyState
          title="Chưa có đơn hàng cung ứng phù hợp"
          description="Thử thay đổi bộ lọc trạng thái hoặc từ khóa tìm kiếm."
        />
      ) : null}

      {state.status === 'success' && state.data ? (
        <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
          {/* Mobile Card View (< md) */}
          <div className="divide-y divide-slate-100 md:hidden">
            {state.data.items.map((ord) => {
              const items = ord.items ?? [];
              const pct = ord.fulfillmentPercent ?? (ord.status === 'COMPLETED' ? 100 : 0);
              const acceptedVal = ord.acceptedValueVnd ?? 0;
              const isExpanded = expandedOrderId === ord.id;
              return (
                <article key={ord.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-slate-950 tabular-nums">
                      {ord.orderCode}
                    </span>
                    <StatusBadge config={ORDER_STATUS_MAP[ord.status]} />
                  </div>
                  <div>
                    <p className="break-words text-sm font-semibold text-slate-950">
                      {ord.schoolName}
                    </p>
                    <p className="break-words text-xs text-slate-600">{ord.supplierName}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                      Giao dự kiến: {formatDateTimeVN(ord.deliveryDate)}
                    </p>
                  </div>
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-slate-50 p-2.5 text-xs tabular-nums">
                    <div>
                      <span className="text-slate-500">Tiến độ giao</span>
                      <div className="mt-1 flex items-center gap-1.5">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200">
                          <div
                            className={`h-full rounded-full ${
                              pct >= 100 ? 'bg-[#15803D]' : pct > 0 ? 'bg-[#1D4ED8]' : 'bg-slate-300'
                            }`}
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                        <span className="font-semibold text-slate-900">{pct}%</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <span className="text-slate-500">Giá trị đặt</span>
                      <p className="font-semibold text-slate-900">
                        {formatCurrencyVND(ord.totalAmountVnd)}
                      </p>
                      {acceptedVal > 0 ? (
                        <p className="text-[11px] font-medium text-[#15803D]">
                          Thực nhận: {formatCurrencyVND(acceptedVal)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedOrderId((prev) => (prev === ord.id ? null : ord.id))
                    }
                    className="inline-flex w-full items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <span>{isExpanded ? 'Ẩn đối soát chi tiết' : `Xem đối soát (${items.length || ord.itemCount} mặt hàng)`}</span>
                    {isExpanded ? (
                      <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                  </button>
                  {isExpanded ? (
                    <div className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs">
                      {ord.notes ? (
                        <p className="text-slate-700">
                          <strong className="text-slate-950">Ghi chú:</strong> {ord.notes}
                        </p>
                      ) : null}
                      {items.length === 0 ? (
                        <p className="text-slate-500">
                          Chưa có bảng chi tiết từng dòng mặt hàng.
                        </p>
                      ) : (
                        items.map((it) => (
                          <div
                            key={it.id}
                            className="rounded-md border border-slate-200 bg-white p-2.5 space-y-1 tabular-nums"
                          >
                            <p className="font-semibold text-slate-950">{it.foodName}</p>
                            <div className="flex flex-wrap justify-between gap-2 text-[11px] text-slate-700">
                              <span>Đặt: {formatQuantity(it.quantity, it.unit)}</span>
                              <span className="font-semibold text-[#15803D]">
                                Nhận: {formatQuantity(it.deliveredQuantity ?? 0, it.unit)}
                              </span>
                              {(it.rejectedQuantity ?? 0) > 0 ? (
                                <span className="font-semibold text-[#B91C1C]">
                                  Trả: {formatQuantity(it.rejectedQuantity ?? 0, it.unit)}
                                </span>
                              ) : null}
                            </div>
                            {it.discrepancyNote ? (
                              <p className="text-[11px] text-slate-600">{it.discrepancyNote}</p>
                            ) : null}
                          </div>
                        ))
                      )}
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>

          {/* Desktop Table View (>= md) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full border-collapse text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>
                  <th className="whitespace-nowrap px-3 py-3">Mã đơn</th>
                  <th className="px-3 py-3">Trường học</th>
                  <th className="px-3 py-3">Nhà cung cấp</th>
                  <th className="whitespace-nowrap px-3 py-3">Giao dự kiến</th>
                  <th className="whitespace-nowrap px-3 py-3">Tiến độ giao</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">Đặt / Thực nhận</th>
                  <th className="whitespace-nowrap px-3 py-3">Trạng thái</th>
                  <th className="whitespace-nowrap px-3 py-3 text-right">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {state.data.items.map((ord) => (
                  <OrderRowWithItems
                    key={ord.id}
                    order={ord}
                    expanded={expandedOrderId === ord.id}
                    onToggle={() =>
                      setExpandedOrderId((prev) => (prev === ord.id ? null : ord.id))
                    }
                  />
                ))}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={state.data.page}
            pageSize={state.data.pageSize}
            total={state.data.total}
            onPageChange={setPage}
            itemLabel="đơn hàng"
          />
        </div>
      ) : null}
    </div>
  );
}

function OrderRowWithItems({
  order,
  expanded,
  onToggle,
}: {
  order: PurchaseOrder;
  expanded: boolean;
  onToggle: () => void;
}) {
  const items = order.items ?? [];
  const pct = order.fulfillmentPercent ?? (order.status === 'COMPLETED' ? 100 : 0);
  const acceptedVal = order.acceptedValueVnd ?? 0;

  return (
    <>
      <tr className="align-top hover:bg-slate-50/70">
        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
          {order.orderCode}
        </td>
        <td className="min-w-[150px] max-w-[210px] break-words px-3 py-3 font-medium leading-snug text-slate-900">
          {order.schoolName}
        </td>
        <td className="min-w-[150px] max-w-[210px] break-words px-3 py-3 leading-snug text-slate-700">
          {order.supplierName}
        </td>
        <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-600 tabular-nums">
          {formatDateTimeVN(order.deliveryDate)}
        </td>
        <td className="min-w-[120px] px-3 py-3">
          <div className="flex items-center gap-2">
            <div className="h-2 w-16 overflow-hidden rounded-full bg-slate-200">
              <div
                className={`h-full rounded-full ${
                  pct >= 100 ? 'bg-[#15803D]' : pct > 0 ? 'bg-[#1D4ED8]' : 'bg-slate-300'
                }`}
                style={{ width: `${Math.min(100, pct)}%` }}
              />
            </div>
            <span className="text-xs font-semibold text-slate-800 tabular-nums">{pct}%</span>
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {items.length > 0 ? items.length : order.itemCount} mặt hàng
          </p>
        </td>
        <td className="whitespace-nowrap px-3 py-3 text-right tabular-nums">
          <p className="font-semibold text-slate-900">
            {formatCurrencyVND(order.totalAmountVnd)}
          </p>
          {acceptedVal > 0 ? (
            <p className="text-[11px] font-medium text-[#15803D]">
              Thực nhận: {formatCurrencyVND(acceptedVal)}
            </p>
          ) : null}
        </td>
        <td className="whitespace-nowrap px-3 py-3">
          <StatusBadge config={ORDER_STATUS_MAP[order.status]} />
        </td>
        <td className="whitespace-nowrap px-3 py-3 text-right">
          <button
            type="button"
            onClick={onToggle}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <span>Đối soát</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </td>
      </tr>
      {expanded ? (
        <tr className="bg-slate-50/80">
          <td colSpan={8} className="px-4 py-3.5">
            {order.notes ? (
              <p className="mb-2 text-xs text-slate-600">
                <strong className="text-slate-900">Ghi chú đơn:</strong> {order.notes}
              </p>
            ) : null}
            {items.length === 0 ? (
              <p className="text-xs text-slate-500">
                Đơn hàng này chưa có bảng chi tiết từng dòng mặt hàng.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="min-w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Tên thực phẩm</th>
                      <th className="px-3 py-2 text-right">SL Đặt</th>
                      <th className="px-3 py-2 text-right">SL Thực nhận</th>
                      <th className="px-3 py-2 text-right">Trả lại</th>
                      <th className="px-3 py-2 text-right">Đơn giá</th>
                      <th className="px-3 py-2 text-right">Thành tiền đặt</th>
                      <th className="px-3 py-2">Ghi chú chênh lệch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((it) => {
                      const delivered = it.deliveredQuantity ?? 0;
                      const rejected = it.rejectedQuantity ?? 0;
                      return (
                        <tr key={it.id} className="align-top">
                          <td className="px-3 py-2 font-medium text-slate-900">{it.foodName}</td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-800">
                            {formatQuantity(it.quantity, it.unit)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-[#15803D]">
                            {formatQuantity(delivered, it.unit)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-[#B91C1C]">
                            {rejected > 0 ? formatQuantity(rejected, it.unit) : '0'}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-600">
                            {formatCurrencyVND(it.unitPriceVnd)}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-slate-900">
                            {formatCurrencyVND(it.lineTotalVnd)}
                          </td>
                          <td className="min-w-[160px] break-words px-3 py-2 text-slate-600">
                            {it.discrepancyNote ?? '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </td>
        </tr>
      ) : null}
    </>
  );
}
