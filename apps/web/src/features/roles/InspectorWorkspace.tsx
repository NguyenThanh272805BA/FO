import {
  AlertOctagon,
  CheckCircle2,
  ClipboardCheck,
  Eye,
  FileWarning,
  Loader2,
  ShieldAlert,
  Sparkles,
  ThermometerSnowflake,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AI_STATUS_MAP, BATCH_STATUS_MAP } from '@/config/status-maps';
import { BatchDetailDrawer } from '@/features/batches/BatchDetailDrawer';
import { RecallModal } from '@/features/recalls/RecallModal';
import { formatDateTimeVN, formatQuantity } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState, BatchRecallRecord } from '@/types/api';
import type { FoodBatch } from '@/types/batch';

interface InspectorWorkspaceProps {
  selectedSchoolId: string;
}

export function InspectorWorkspace({ selectedSchoolId }: InspectorWorkspaceProps) {
  const { showToast } = useToast();
  const [filterMode, setFilterMode] = useState<'ALERTS_ONLY' | 'ALL'>('ALERTS_ONLY');
  const [state, setState] = useState<AsyncState<readonly FoodBatch[]>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });
  const [recalls, setRecalls] = useState<readonly BatchRecallRecord[]>([]);
  const [recallTargetCode, setRecallTargetCode] = useState<string | null>(null);
  const [notesByBatch, setNotesByBatch] = useState<Record<string, string>>({});
  const [busyBatchId, setBusyBatchId] = useState<string | null>(null);
  const [drawerBatch, setDrawerBatch] = useState<FoodBatch | null>(null);

  const loadAuditQueue = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const [res, recallList] = await Promise.all([
        foodSupplyService.listBatches({
          search: '',
          status: 'ALL',
          schoolId: selectedSchoolId,
          aiAlertOnly: filterMode === 'ALERTS_ONLY',
          page: 1,
          pageSize: 25,
        }),
        foodSupplyService.listRecalls(selectedSchoolId),
      ]);
      setRecalls(recallList);
      setState({
        status: res.items.length === 0 ? 'empty' : 'success',
        data: res.items,
        errorMessage: null,
      });
    } catch (error) {
      setState({
        status: 'error',
        data: null,
        errorMessage: error instanceof Error ? error.message : 'Lỗi tải hàng đợi thanh tra.',
      });
    }
  }, [selectedSchoolId, filterMode]);

  const handleResolveRecall = async (recall: BatchRecallRecord) => {
    setBusyBatchId(recall.id);
    try {
      await foodSupplyService.resolveRecall(
        recall.id,
        'Đã hoàn tất thu hồi, niêm phong tiêu hủy và lập biên bản thanh tra.',
      );
      showToast(`Đã đóng sự cố thu hồi ${recall.recallCode}.`, 'success');
      await loadAuditQueue();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể đóng sự cố.', 'error');
    } finally {
      setBusyBatchId(null);
    }
  };

  useEffect(() => {
    void loadAuditQueue();
  }, [loadAuditQueue]);

  const handleAuditDecision = async (
    batchId: string,
    decision: 'CONFIRM_VALID' | 'REQUEST_RECHECK',
  ) => {
    setBusyBatchId(batchId);
    try {
      const note = notesByBatch[batchId];
      const updated = await foodSupplyService.updateBatchAiDecision(batchId, decision, note);
      if (drawerBatch?.id === batchId) {
        setDrawerBatch(updated);
      }
      await loadAuditQueue();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể cập nhật kết quả thanh tra.',
        'error',
      );
    } finally {
      setBusyBatchId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">
              Bàn Thanh tra Liên ngành & Đối soát Chứng từ AI
            </h2>
          </div>
          <p className="mt-0.5 text-sm text-slate-600">
            Rà soát các lô thực phẩm có dấu hiệu sai lệch tem nhãn, hạn sử dụng hoặc chứng nhận VSATTP/VietGAP.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 bg-white p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => setFilterMode('ALERTS_ONLY')}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              filterMode === 'ALERTS_ONLY'
                ? 'bg-[#15803D] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Cần thanh tra / Cảnh báo AI
          </button>
          <button
            type="button"
            onClick={() => setFilterMode('ALL')}
            className={`rounded-md px-3 py-1.5 transition-colors ${
              filterMode === 'ALL'
                ? 'bg-[#15803D] text-white'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Toàn bộ hồ sơ lô hàng
          </button>
        </div>
      </div>

      {recalls.length > 0 ? (
        <section className="rounded-2xl border border-red-200 bg-red-50/70 p-4 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#B91C1C]">
            <AlertOctagon className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Theo dõi Lệnh Thu hồi Khẩn cấp ({recalls.filter((r) => r.status === 'ACTIVE').length}{' '}
              đang kích hoạt / {recalls.length} tổng số)
            </span>
          </div>
          <div className="space-y-2">
            {recalls.map((rec) => (
              <div
                key={rec.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-red-200 bg-white p-3.5 text-xs"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-[#B91C1C]">{rec.recallCode}</span>
                    <span className="font-mono font-semibold text-slate-900">
                      Lô {rec.batchCode}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        rec.status === 'ACTIVE'
                          ? 'bg-[#FEE2E2] text-[#B91C1C]'
                          : 'bg-[#DCFCE7] text-[#15803D]'
                      }`}
                    >
                      {rec.status === 'ACTIVE' ? 'Đang thu hồi' : 'Đã xử lý xong'}
                    </span>
                  </div>
                  <p className="font-semibold text-slate-950">
                    {rec.foodName} — {rec.schoolName} (Đã khóa {rec.lockedQuantity} {rec.unit})
                  </p>
                  <p className="text-slate-700 break-words">Lý do: {rec.reason}</p>
                </div>
                {rec.status === 'ACTIVE' ? (
                  <button
                    type="button"
                    disabled={busyBatchId === rec.id}
                    onClick={() => void handleResolveRecall(rec)}
                    className="fo-press-fx rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                  >
                    Xác nhận đã xử lý xong
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {state.status === 'loading' ? <TableSkeleton rows={4} /> : null}
      {state.status === 'error' ? (
        <ErrorState
          message={state.errorMessage ?? 'Không thể tải dữ liệu thanh tra.'}
          onRetry={() => void loadAuditQueue()}
        />
      ) : null}
      {state.status === 'empty' ? (
        <EmptyState
          title="Không còn lô hàng nào tồn đọng cảnh báo"
          description="Tất cả các lô hàng trong phạm vi giám sát đã được đối soát chứng từ đạt chuẩn."
          actionLabel="Xem toàn bộ lô hàng"
          onAction={() => setFilterMode('ALL')}
        />
      ) : null}

      {state.status === 'success' && state.data ? (
        <div className="space-y-4">
          {state.data.map((batch) => {
            const isBusy = busyBatchId === batch.id;
            return (
              <article
                key={batch.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900 tabular-nums">
                        {batch.batchCode}
                      </span>
                      <StatusBadge config={BATCH_STATUS_MAP[batch.status]} />
                      <StatusBadge config={AI_STATUS_MAP[batch.aiStatus]} />
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 tabular-nums">
                        Độ tin cậy AI: {batch.aiConfidence}%
                      </span>
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-slate-900">
                      {batch.foodName} ({formatQuantity(batch.quantity, batch.unit)})
                    </h3>
                    <p className="text-xs text-slate-600">
                      NCC: <strong>{batch.supplierName}</strong> → Trường:{' '}
                      <strong>{batch.schoolName}</strong> • Chứng từ:{' '}
                      <span className="font-mono">{batch.certificateNumber}</span>
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {batch.temperatureC !== undefined ? (
                      <span className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-700 tabular-nums">
                        <ThermometerSnowflake
                          className="h-3.5 w-3.5 text-[#1D4ED8]"
                          aria-hidden="true"
                        />
                        {batch.temperatureC}°C
                      </span>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => setRecallTargetCode(batch.batchCode)}
                      className="inline-flex items-center gap-1 rounded-md border border-red-300 bg-red-50 px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-red-100"
                    >
                      <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Truy vết & Thu hồi</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrawerBatch(batch)}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Nhật ký QR</span>
                    </button>
                  </div>
                </div>

                {/* Split Evidence Comparison */}
                <div className="grid grid-cols-1 gap-3 lg:grid-cols-12">
                  <div className="rounded-lg border border-slate-200 bg-slate-50 p-3.5 text-xs lg:col-span-7 space-y-2">
                    <div className="flex items-center gap-1.5 font-semibold text-slate-900">
                      <Sparkles className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                      <span>Kết quả phân tích chứng từ của AI Engine</span>
                    </div>
                    <p className="text-slate-700">{batch.aiSummary}</p>

                    {batch.aiMismatchDetail ? (
                      <div className="grid grid-cols-1 gap-2 rounded border border-amber-200 bg-white p-2.5 sm:grid-cols-2">
                        <div>
                          <span className="text-slate-500">Hồ sơ khai báo:</span>
                          <p className="font-semibold text-slate-900">
                            {batch.aiMismatchDetail.expectedValue}
                          </p>
                        </div>
                        <div>
                          <span className="text-slate-500">Dữ liệu OCR phát hiện:</span>
                          <p className="font-semibold text-[#B91C1C]">
                            {batch.aiMismatchDetail.detectedValue}
                          </p>
                        </div>
                      </div>
                    ) : null}

                    <p className="text-[11px] text-slate-500 tabular-nums">
                      Cập nhật lần cuối: {formatDateTimeVN(batch.receivedDate)}
                    </p>
                  </div>

                  {/* Inspector Decision Form */}
                  <div className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-3.5 lg:col-span-5 space-y-3">
                    <div>
                      <label
                        htmlFor={`note-${batch.id}`}
                        className="block text-xs font-semibold text-slate-700"
                      >
                        Ghi chú biên bản thanh tra
                      </label>
                      <input
                        id={`note-${batch.id}`}
                        type="text"
                        value={notesByBatch[batch.id] ?? ''}
                        onChange={(e) =>
                          setNotesByBatch((prev) => ({
                            ...prev,
                            [batch.id]: e.target.value,
                          }))
                        }
                        placeholder="Nhập kết luận đối chiếu chứng từ gốc..."
                        className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-xs text-slate-900"
                      />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAuditDecision(batch.id, 'CONFIRM_VALID')}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#15803D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>Xác nhận đạt chuẩn</span>
                      </button>

                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleAuditDecision(batch.id, 'REQUEST_RECHECK')}
                        className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md border border-red-300 bg-white px-3 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-red-50 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        ) : (
                          <FileWarning className="h-3.5 w-3.5" aria-hidden="true" />
                        )}
                        <span>Đình chỉ / Kiểm tra lại</span>
                      </button>
                    </div>
                  </div>
                </div>

                {batch.inspectorNote ? (
                  <div className="flex items-center gap-2 rounded-md bg-slate-100 px-3 py-2 text-xs text-slate-700">
                    <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-slate-600" aria-hidden="true" />
                    <span>
                      <strong>Biên bản gần nhất:</strong> {batch.inspectorNote}
                    </span>
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      ) : null}

      <BatchDetailDrawer
        batch={drawerBatch}
        open={drawerBatch !== null}
        onOpenChange={(open) => {
          if (!open) setDrawerBatch(null);
        }}
        canVerifyAi={true}
        canInitiateRecall={true}
        onBatchUpdated={(updated) => {
          setDrawerBatch(updated);
          void loadAuditQueue();
        }}
        onVerifyDecision={async (id, decision) => {
          await handleAuditDecision(id, decision);
        }}
      />

      <RecallModal
        batchCode={recallTargetCode}
        open={recallTargetCode !== null}
        onOpenChange={(open) => {
          if (!open) setRecallTargetCode(null);
        }}
        canInitiateRecall={true}
        onRecallTriggered={async () => {
          await loadAuditQueue();
        }}
      />
    </div>
  );
}
