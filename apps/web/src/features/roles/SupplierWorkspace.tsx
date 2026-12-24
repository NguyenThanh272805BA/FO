import {
  ClipboardList,
  Edit3,
  Eye,
  PackagePlus,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AI_STATUS_MAP, BATCH_STATUS_MAP, ORDER_STATUS_MAP } from '@/config/status-maps';
import { BatchDetailDrawer } from '@/features/batches/BatchDetailDrawer';
import { BatchFormModal } from '@/features/batches/BatchFormModal';
import { formatCurrencyVND, formatDateTimeVN, formatDateVN, formatQuantity } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState } from '@/types/api';
import type { CreateBatchPayload, FoodBatch } from '@/types/batch';
import type {
  FoodCategoryRecord,
  PurchaseOrder,
  SchoolRecord,
  SupplierRecord,
} from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

interface SupplierWorkspaceProps {
  currentUser: AuthenticatedUser;
  schools: readonly SchoolRecord[];
  suppliers: readonly SupplierRecord[];
  categories: readonly FoodCategoryRecord[];
}

interface SupplierBundle {
  orders: readonly PurchaseOrder[];
  batches: readonly FoodBatch[];
}

export function SupplierWorkspace({
  currentUser,
  schools,
  suppliers,
  categories,
}: SupplierWorkspaceProps) {
  const { showToast } = useToast();
  const supplierId = currentUser.supplierId ?? suppliers[0]?.id ?? 'sup-01';
  const mySupplier = suppliers.find((s) => s.id === supplierId);

  const [state, setState] = useState<AsyncState<SupplierBundle>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [prefillOrder, setPrefillOrder] = useState<PurchaseOrder | null>(null);
  const [editingBatch, setEditingBatch] = useState<FoodBatch | null>(null);
  const [selectedBatch, setSelectedBatch] = useState<FoodBatch | null>(null);

  const loadSupplierPortal = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const [orders, batchesRes] = await Promise.all([
        foodSupplyService.listOrders({ supplierId }),
        foodSupplyService.listBatches({
          search: '',
          status: 'ALL',
          schoolId: 'ALL',
          supplierId,
          page: 1,
          pageSize: 30,
        }),
      ]);
      setState({
        status: 'success',
        data: { orders, batches: batchesRes.items },
        errorMessage: null,
      });
    } catch (error) {
      setState({
        status: 'error',
        data: null,
        errorMessage:
          error instanceof Error ? error.message : 'Lỗi tải cổng nhà cung cấp.',
      });
    }
  }, [supplierId]);

  useEffect(() => {
    void loadSupplierPortal();
  }, [loadSupplierPortal]);

  const handleSaveBatch = async (payload: CreateBatchPayload) => {
    if (editingBatch) {
      await foodSupplyService.updateBatch(editingBatch.id, payload);
      showToast(`Đã cập nhật hồ sơ lô ${editingBatch.batchCode} & chạy lại đối soát AI.`, 'success');
      setEditingBatch(null);
    } else {
      const created = await foodSupplyService.createBatch({
        ...payload,
        supplierId,
      });
      showToast(`Đã xuất kho lô ${created.batchCode} & khởi tạo mã QR truy xuất.`, 'success');
      setPrefillOrder(null);
    }
    await loadSupplierPortal();
  };

  if (state.status === 'loading') return <TableSkeleton rows={4} />;
  if (state.status === 'error' || !state.data) {
    return (
      <ErrorState
        message={state.errorMessage ?? 'Không thể tải dữ liệu nhà cung cấp.'}
        onRetry={() => void loadSupplierPortal()}
      />
    );
  }

  const { orders, batches } = state.data;
  const scopedSuppliers = mySupplier ? [mySupplier] : suppliers;

  return (
    <div className="space-y-6">
      {/* Supplier Identity & Compliance Banner */}
      <section className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-200 bg-white p-5">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md border border-[#BBF7D0] bg-[#DCFCE7] px-2.5 py-0.5 text-xs font-semibold text-[#15803D]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Hồ sơ VSATTP Đã xác thực
            </span>
            {mySupplier?.certificationsDetail && mySupplier.certificationsDetail.length > 0
              ? mySupplier.certificationsDetail.map((c) => (
                  <span
                    key={`${c.name}-${c.code}`}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-800 tabular-nums"
                  >
                    {c.name} (HSD: {formatDateVN(c.expiryDate)})
                  </span>
                ))
              : mySupplier?.certifications.map((c) => (
                  <span
                    key={c}
                    className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700"
                  >
                    {c}
                  </span>
                ))}
          </div>
          <h2 className="text-lg font-bold text-slate-900">
            {mySupplier?.name ?? currentUser.organization}
          </h2>
          <p className="text-xs text-slate-600 tabular-nums">
            Mã số thuế: {mySupplier?.taxCode ?? '—'} • Đang cung ứng{' '}
            {mySupplier?.activeSchools ?? 0} trường học • Điểm tuân thủ:{' '}
            <strong>{mySupplier?.complianceRate ?? 100}%</strong>
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setEditingBatch(null);
            setPrefillOrder(null);
            setBatchModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
        >
          <PackagePlus className="h-4 w-4" aria-hidden="true" />
          <span>Xuất kho Lô hàng mới & Gắn QR</span>
        </button>
      </section>

      {/* School Purchase Orders placed to this Supplier */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-200 px-5 py-3.5">
          <ClipboardList className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900">
            Đơn đặt hàng từ các Trường học gửi tới đơn vị ({orders.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Mã đơn</th>
                <th className="px-4 py-3">Trường đặt hàng & Mặt hàng</th>
                <th className="px-4 py-3">Lịch giao</th>
                <th className="px-4 py-3 text-right">Giá trị</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Xuất lô theo đơn</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                    {ord.orderCode}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{ord.schoolName}</div>
                    {ord.items && ord.items.length > 0 ? (
                      <div className="mt-0.5 text-xs text-slate-600">
                        {ord.items
                          .map((it) => `${it.foodName} (${it.quantity}${it.unit})`)
                          .join(' • ')}
                      </div>
                    ) : ord.notes ? (
                      <div className="text-xs text-slate-500">{ord.notes}</div>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600 tabular-nums">
                    {formatDateTimeVN(ord.deliveryDate)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums">
                    {formatCurrencyVND(ord.totalAmountVnd)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <StatusBadge config={ORDER_STATUS_MAP[ord.status]} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {ord.status === 'APPROVED' || ord.status === 'DELIVERING' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingBatch(null);
                          setPrefillOrder(ord);
                          setBatchModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                      >
                        <Truck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Xuất lô & Giao xe lạnh</span>
                      </button>
                    ) : ord.status === 'PENDING' ? (
                      <span className="text-xs text-slate-500">Chờ BGH trường duyệt</span>
                    ) : (
                      <span className="text-xs text-slate-500">Đã khép kín</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Batches Dispatched by This Supplier */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">
            Lô hàng đã xuất kho của đơn vị ({batches.length})
          </h3>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Mã lô QR</th>
                <th className="px-4 py-3">Thực phẩm</th>
                <th className="px-4 py-3">Giao tới trường</th>
                <th className="px-4 py-3 text-right">Khối lượng</th>
                <th className="px-4 py-3">Kết quả AI & Tiếp nhận</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {batches.map((b) => (
                <tr key={b.id} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-slate-900">
                    {b.batchCode}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{b.foodName}</td>
                  <td className="px-4 py-3 text-slate-600">{b.schoolName}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums">
                    {formatQuantity(b.quantity, b.unit)}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-wrap gap-1.5">
                      <StatusBadge config={BATCH_STATUS_MAP[b.status]} />
                      <StatusBadge config={AI_STATUS_MAP[b.aiStatus]} />
                    </div>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {b.status === 'IN_TRANSIT' || b.status === 'REVIEW_NEEDED' ? (
                        <button
                          type="button"
                          onClick={() => {
                            setPrefillOrder(null);
                            setEditingBatch(b);
                            setBatchModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                        >
                          <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Sửa chứng từ</span>
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => setSelectedBatch(b)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>QR & Hành trình</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <BatchFormModal
        open={batchModalOpen}
        onOpenChange={(open) => {
          setBatchModalOpen(open);
          if (!open) {
            setEditingBatch(null);
            setPrefillOrder(null);
          }
        }}
        onSubmit={handleSaveBatch}
        schools={schools}
        suppliers={scopedSuppliers}
        categories={categories}
        orders={orders}
        initialOrder={prefillOrder}
        editingBatch={editingBatch}
      />

      <BatchDetailDrawer
        batch={selectedBatch}
        open={selectedBatch !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedBatch(null);
        }}
        canVerifyAi={false}
        onVerifyDecision={async () => undefined}
        onBatchUpdated={(updated) => {
          setSelectedBatch(updated);
          void loadSupplierPortal();
        }}
      />
    </div>
  );
}
