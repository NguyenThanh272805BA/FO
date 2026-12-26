import { QrCode } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { QrScannerModal } from '@/components/ui/QrScannerModal';
import { useToast } from '@/components/ui/ToastProvider';
import { hasPermission } from '@/config/rbac';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState, PaginatedResult } from '@/types/api';
import type { BatchStatus, CreateBatchPayload, FoodBatch } from '@/types/batch';
import type { FoodCategoryRecord, SchoolRecord, SupplierRecord } from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';
import { BatchDetailDrawer } from './BatchDetailDrawer';
import { BatchFormModal } from './BatchFormModal';
import { BatchTable } from './BatchTable';
import { BatchToolbar } from './BatchToolbar';
import { DeleteBatchDialog } from './DeleteBatchDialog';

interface BatchesPageProps {
  currentUser: AuthenticatedUser;
  selectedSchoolId: string;
  schools: readonly SchoolRecord[];
  suppliers: readonly SupplierRecord[];
  categories: readonly FoodCategoryRecord[];
}

export function BatchesPage({
  currentUser,
  selectedSchoolId,
  schools,
  suppliers,
  categories,
}: BatchesPageProps) {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<BatchStatus | 'ALL'>('ALL');
  const [page, setPage] = useState(1);
  const [simulateError, setSimulateError] = useState(false);

  const [state, setState] = useState<AsyncState<PaginatedResult<FoodBatch>>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });

  const [createOpen, setCreateOpen] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [selectedBatch, setSelectedBatch] = useState<FoodBatch | null>(null);
  const [batchToDelete, setBatchToDelete] = useState<FoodBatch | null>(null);

  const canCreate = hasPermission(currentUser, 'batch:create');
  const canVerifyAi = hasPermission(currentUser, 'batch:verify_ai');
  const canDelete = hasPermission(currentUser, 'batch:delete');
  const canInitiateRecall =
    canVerifyAi ||
    canDelete ||
    hasPermission(currentUser, 'menu:publish') ||
    hasPermission(currentUser, 'batch:receive');

  const effectiveSchoolId = currentUser.schoolId ?? selectedSchoolId;
  const effectiveSupplierId = currentUser.supplierId ?? 'ALL';

  const fetchBatches = useCallback(async () => {
    setState((prev) => ({ ...prev, status: 'loading', errorMessage: null }));
    try {
      const result = await foodSupplyService.listBatches(
        {
          search,
          status: statusFilter,
          schoolId: effectiveSchoolId,
          supplierId: effectiveSupplierId,
          page,
          pageSize: 6,
        },
        simulateError,
      );
      setState({
        status: result.items.length === 0 ? 'empty' : 'success',
        data: result,
        errorMessage: null,
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : 'Không thể tải danh sách lô hàng.';
      setState({
        status: 'error',
        data: null,
        errorMessage: message,
      });
    }
  }, [search, statusFilter, effectiveSchoolId, effectiveSupplierId, page, simulateError]);

  useEffect(() => {
    void fetchBatches();
  }, [fetchBatches]);

  const handleCreateBatch = async (payload: CreateBatchPayload) => {
    const created = await foodSupplyService.createBatch(payload);
    showToast(`Đã tạo lô ${created.batchCode} (${created.aiStatus}).`);
    setPage(1);
    await fetchBatches();
  };

  const handleVerifyDecision = async (
    batchId: string,
    decision: 'CONFIRM_VALID' | 'REQUEST_RECHECK',
  ) => {
    const updated = await foodSupplyService.updateBatchAiDecision(batchId, decision);
    setSelectedBatch(updated);
    await fetchBatches();
  };

  const handleDeleteBatch = async (batchId: string) => {
    await foodSupplyService.deleteBatch(batchId);
    await fetchBatches();
  };

  const handleQrDetected = async (batchCode: string) => {
    try {
      const found = await foodSupplyService.getBatchByCode(batchCode);
      setSelectedBatch(found);
      showToast(`Đã mở hồ sơ truy xuất lô ${found.batchCode}.`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : `Không tìm thấy lô ${batchCode}.`,
        'error',
      );
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Tra cứu Lô hàng & Nhật ký Truy xuất QR
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Phạm vi dữ liệu được lọc tự động theo quyền hạn của tài khoản đang đăng nhập.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setQrOpen(true)}
          className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50"
        >
          <QrCode className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          <span>Quét mã QR tra cứu nhanh</span>
        </button>
      </div>

      <BatchToolbar
        search={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        statusFilter={statusFilter}
        onStatusFilterChange={(val) => {
          setStatusFilter(val);
          setPage(1);
        }}
        canCreate={canCreate}
        onOpenCreate={() => setCreateOpen(true)}
        simulateError={simulateError}
        onToggleSimulateError={() => setSimulateError((prev) => !prev)}
      />

      {state.status === 'loading' ? <TableSkeleton rows={5} /> : null}

      {state.status === 'error' ? (
        <ErrorState
          message={state.errorMessage ?? 'Đã xảy ra lỗi không xác định.'}
          onRetry={() => {
            setSimulateError(false);
            void fetchBatches();
          }}
        />
      ) : null}

      {state.status === 'empty' ? (
        <EmptyState
          title="Chưa có lô hàng nào phù hợp"
          description="Chưa có lô hàng nào trong cơ sở dữ liệu cho phạm vi hoặc điều kiện lọc hiện tại."
          actionLabel={canCreate ? 'Tạo lô hàng mới' : undefined}
          onAction={canCreate ? () => setCreateOpen(true) : undefined}
        />
      ) : null}

      {state.status === 'success' && state.data ? (
        <BatchTable
          items={state.data.items}
          total={state.data.total}
          page={state.data.page}
          pageSize={state.data.pageSize}
          onPageChange={setPage}
          onViewDetail={(batch) => setSelectedBatch(batch)}
          canDelete={canDelete}
          onRequestDelete={(batch) => setBatchToDelete(batch)}
        />
      ) : null}

      <BatchFormModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        onSubmit={handleCreateBatch}
        schools={schools}
        suppliers={
          currentUser.supplierId
            ? suppliers.filter((s) => s.id === currentUser.supplierId)
            : suppliers
        }
        categories={categories}
      />

      <BatchDetailDrawer
        batch={selectedBatch}
        open={selectedBatch !== null}
        onOpenChange={(open) => {
          if (!open) {
            setSelectedBatch(null);
          }
        }}
        canVerifyAi={canVerifyAi}
        canEditOrOcr={canCreate || canVerifyAi}
        canInitiateRecall={canInitiateRecall}
        onBatchUpdated={(updated) => {
          setSelectedBatch(updated);
          void fetchBatches();
        }}
        onVerifyDecision={handleVerifyDecision}
      />

      <QrScannerModal
        open={qrOpen}
        onOpenChange={setQrOpen}
        onDetected={(code) => void handleQrDetected(code)}
      />

      <DeleteBatchDialog
        batch={batchToDelete}
        open={batchToDelete !== null}
        onOpenChange={(open) => {
          if (!open) {
            setBatchToDelete(null);
          }
        }}
        onConfirmDelete={handleDeleteBatch}
      />
    </div>
  );
}
