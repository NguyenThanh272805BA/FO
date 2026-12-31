import {
  CheckCircle2,
  Eye,
  Loader2,
  MapPin,
  Navigation,
  QrCode,
  ThermometerSnowflake,
  Truck,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { Modal } from '@/components/ui/DialogPrimitives';
import { QrScannerModal } from '@/components/ui/QrScannerModal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { BATCH_STATUS_MAP } from '@/config/status-maps';
import { BatchDetailDrawer } from '@/features/batches/BatchDetailDrawer';
import { formatDateTimeVN, formatQuantity } from '@/lib/formatters';
import { enqueueOfflineAction } from '@/lib/offlineQueue';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState } from '@/types/api';
import type { FoodBatch } from '@/types/batch';
import type { AuthenticatedUser } from '@/types/role';

interface DeliveryWorkspaceProps {
  currentUser: AuthenticatedUser;
}

export function DeliveryWorkspace({ currentUser }: DeliveryWorkspaceProps) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'IN_TRANSIT' | 'ALL'>('IN_TRANSIT');
  const [state, setState] = useState<AsyncState<readonly FoodBatch[]>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });

  const [checkpointBatch, setCheckpointBatch] = useState<FoodBatch | null>(null);
  const [location, setLocation] = useState('');
  const [tempC, setTempC] = useState('2.8');
  const [notes, setNotes] = useState('Thùng bảo ôn kín niêm phong, nhiệt độ ổn định.');
  const [arrived, setArrived] = useState(false);
  const [attachmentUrl, setAttachmentUrl] = useState<string>('');
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [detailBatch, setDetailBatch] = useState<FoodBatch | null>(null);
  const [qrOpen, setQrOpen] = useState(false);

  const loadRoutes = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const res = await foodSupplyService.listBatches({
        search: '',
        status: tab === 'IN_TRANSIT' ? 'IN_TRANSIT' : 'ALL',
        schoolId: 'ALL',
        page: 1,
        pageSize: 20,
      });
      setState({
        status: res.items.length === 0 ? 'empty' : 'success',
        data: res.items,
        errorMessage: null,
      });
    } catch (error) {
      setState({
        status: 'error',
        data: null,
        errorMessage:
          error instanceof Error ? error.message : 'Lỗi tải lộ trình vận chuyển.',
      });
    }
  }, [tab]);

  useEffect(() => {
    void loadRoutes();
  }, [loadRoutes]);

  const handleQrDetected = async (batchCode: string) => {
    const localMatch = state.data?.find(
      (b) => b.batchCode.toUpperCase() === batchCode.toUpperCase(),
    );
    const target =
      localMatch ??
      (await foodSupplyService.getBatchByCode(batchCode).catch(() => null));
    if (!target) {
      showToast(`Không tìm thấy lô ${batchCode} trong tuyến giao hàng của bạn.`, 'error');
      return;
    }
    setTempC(String(target.temperatureC ?? 2.8));
    setLocation(`Cổng tiếp nhận bếp — ${target.schoolName}`);
    setArrived(true);
    setAttachmentUrl('');
    setNotes('Đã quét QR xác nhận bàn giao tới cổng bếp trường học.');
    setCheckpointBatch(target);
    showToast(`Đã quét mã ${target.batchCode} — sẵn sàng ghi mốc bàn giao.`, 'success');
  };

  const handleUploadProof = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const saved = await foodSupplyService.uploadFile(file, {
        visibility: 'PRIVATE',
        category: 'DELIVERY_PROOF',
      });
      setAttachmentUrl(saved.url);
      showToast('Đã đính kèm ảnh chụp bàn giao / đồng hồ nhiệt.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Lỗi tải ảnh.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveCheckpoint = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!checkpointBatch || !location.trim()) return;
    const payload = {
      location: location.trim(),
      temperatureC: Number(tempC) || 3.0,
      notes: notes.trim(),
      arrivedAtSchool: arrived,
      attachmentUrl: attachmentUrl || null,
    };
    if (!navigator.onLine) {
      enqueueOfflineAction({
        kind: 'delivery_checkpoint',
        label: `Mốc giao vận ${checkpointBatch.batchCode} (${payload.temperatureC}°C)`,
        batchId: checkpointBatch.id,
        payload,
      });
      showToast(
        'Đang ngoại tuyến: đã lưu mốc giao vận vào hàng đợi, sẽ tự đồng bộ khi có mạng.',
        'info',
      );
      setCheckpointBatch(null);
      setLocation('');
      setAttachmentUrl('');
      return;
    }
    setBusy(true);
    try {
      await foodSupplyService.addDeliveryCheckpoint(checkpointBatch.id, payload);
      showToast(
        arrived
          ? `Đã báo xe lạnh tới cổng bếp ${checkpointBatch.schoolName}.`
          : `Đã lưu mốc nhiệt độ lô ${checkpointBatch.batchCode}.`,
        'success',
      );
      setCheckpointBatch(null);
      setLocation('');
      setAttachmentUrl('');
      await loadRoutes();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Lỗi ghi chặng giao vận.';
      if (error instanceof TypeError || /fetch|network/i.test(msg)) {
        enqueueOfflineAction({
          kind: 'delivery_checkpoint',
          label: `Mốc giao vận ${checkpointBatch.batchCode} (${payload.temperatureC}°C)`,
          batchId: checkpointBatch.id,
          payload,
        });
        showToast(
          'Mất kết nối mạng: đã lưu tạm mốc giao vận vào hàng đợi ngoại tuyến.',
          'info',
        );
        setCheckpointBatch(null);
        setLocation('');
        setAttachmentUrl('');
      } else {
        showToast(msg, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5 text-[15px]">
      {/* Driver Vehicle Card */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md border border-[#BFDBFE] bg-[#DBEAFE] px-2.5 py-0.5 text-xs font-semibold text-[#1D4ED8]">
              <Truck className="h-3.5 w-3.5" aria-hidden="true" />
              Xe chuyên dụng chuỗi lạnh: {currentUser.vehiclePlate ?? '29C-884.12'}
            </span>
            <h2 className="mt-2 text-lg font-bold text-slate-900">
              Nhật ký Giao vận Thực phẩm Trường học
            </h2>
            <p className="text-xs text-slate-600">
              Cập nhật vị trí, nhiệt độ thùng lạnh theo ngưỡng từng nhóm thực phẩm và ảnh niêm phong lên chuỗi QR.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQrOpen(true)}
              className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              <QrCode className="h-4 w-4" aria-hidden="true" />
              <span>Quét QR bàn giao</span>
            </button>

            <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setTab('IN_TRANSIT')}
                className={`rounded-md px-3 py-1.5 ${
                  tab === 'IN_TRANSIT' ? 'bg-[#15803D] text-white' : 'text-slate-600'
                }`}
              >
                Chuyến đang giao
              </button>
              <button
                type="button"
                onClick={() => setTab('ALL')}
                className={`rounded-md px-3 py-1.5 ${
                  tab === 'ALL' ? 'bg-[#15803D] text-white' : 'text-slate-600'
                }`}
              >
                Lịch sử chuyến
              </button>
            </div>
          </div>
        </div>
      </section>

      {state.status === 'loading' ? <TableSkeleton rows={3} /> : null}
      {state.status === 'error' ? (
        <ErrorState
          message={state.errorMessage ?? 'Không thể tải chuyến giao hàng.'}
          onRetry={() => void loadRoutes()}
        />
      ) : null}
      {state.status === 'empty' ? (
        <EmptyState
          title="Không có chuyến hàng nào đang vận chuyển"
          description="Tất cả các lô hàng được phân công cho xe của bạn đã bàn giao tới cổng bếp các trường."
          actionLabel="Xem lịch sử chuyến của tôi"
          onAction={() => setTab('ALL')}
        />
      ) : null}

      {state.status === 'success' && state.data ? (
        <div className="space-y-4">
          {state.data.map((batch) => {
            const hasTempRange =
              batch.storageTempMin !== undefined &&
              batch.storageTempMin !== null &&
              batch.storageTempMax !== undefined &&
              batch.storageTempMax !== null;
            return (
              <article
                key={batch.id}
                className="rounded-xl border border-slate-200 bg-white p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-sm font-bold text-slate-900">
                        {batch.batchCode}
                      </span>
                      <StatusBadge config={BATCH_STATUS_MAP[batch.status]} />
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                        {batch.category}
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-slate-900">
                      {batch.foodName} • {formatQuantity(batch.quantity, batch.unit)}
                    </h3>
                  </div>
                  <div className="text-right">
                    {batch.temperatureC !== undefined ? (
                      <span className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1 text-sm font-bold text-[#1D4ED8] tabular-nums">
                        <ThermometerSnowflake className="h-4 w-4" aria-hidden="true" />
                        {batch.temperatureC}°C
                      </span>
                    ) : null}
                    {hasTempRange ? (
                      <p className="mt-1 text-[11px] font-medium text-slate-500 tabular-nums">
                        Ngưỡng chuẩn: {batch.storageTempMin}°C..{batch.storageTempMax}°C
                      </p>
                    ) : null}
                  </div>
                </div>

                <div className="space-y-2 rounded-lg border border-slate-100 bg-slate-50 p-3.5 text-xs text-slate-700">
                  <div className="flex items-start gap-2">
                    <MapPin
                      className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                      aria-hidden="true"
                    />
                    <div>
                      <span className="text-slate-500">Điểm lấy hàng: </span>
                      <strong>{batch.supplierName}</strong> ({batch.originLocation})
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Navigation
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]"
                      aria-hidden="true"
                    />
                    <div>
                      <span className="text-slate-500">Điểm giao nhận: </span>
                      <strong className="text-slate-900">{batch.schoolName}</strong>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    Xuất kho lúc: {formatDateTimeVN(batch.receivedDate)}
                  </p>
                </div>

                {/* Mobile Friendly Large Touch Buttons */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  <button
                    type="button"
                    onClick={() => {
                      setTempC(String(batch.temperatureC ?? 2.8));
                      setLocation(`Trên tuyến đường tới ${batch.schoolName}`);
                      setArrived(false);
                      setAttachmentUrl('');
                      setCheckpointBatch(batch);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <ThermometerSnowflake
                      className="h-4 w-4 text-[#1D4ED8]"
                      aria-hidden="true"
                    />
                    <span>Ghi nhiệt độ chặng</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTempC(String(batch.temperatureC ?? 3.0));
                      setLocation(`Cổng tiếp nhận bếp — ${batch.schoolName}`);
                      setArrived(true);
                      setAttachmentUrl('');
                      setNotes(
                        'Đã tới cổng bếp ăn trường học, chờ nhân viên bếp kiểm thực tiếp nhận.',
                      );
                      setCheckpointBatch(batch);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#166534]"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Báo đã tới cổng bếp</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDetailBatch(batch)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    <Eye className="h-4 w-4" aria-hidden="true" />
                    <span>Xem Timeline QR</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      ) : null}

      <Modal
        open={checkpointBatch !== null}
        onOpenChange={(open) => {
          if (!open) setCheckpointBatch(null);
        }}
        title={
          arrived
            ? `Xác nhận tới cổng bếp (${checkpointBatch?.batchCode ?? ''})`
            : `Ghi nhiệt độ & vị trí xe lạnh (${checkpointBatch?.batchCode ?? ''})`
        }
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveCheckpoint} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Vị trí hiện tại <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              type="text"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Nhiệt độ cảm biến thùng lạnh (°C) <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              type="number"
              step="0.1"
              value={tempC}
              onChange={(e) => setTempC(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
              {checkpointBatch?.storageTempMin !== undefined &&
              checkpointBatch?.storageTempMin !== null &&
              checkpointBatch?.storageTempMax !== undefined &&
              checkpointBatch?.storageTempMax !== null
                ? `Ngưỡng chuẩn nhóm ${checkpointBatch.category}: ${checkpointBatch.storageTempMin}°C đến ${checkpointBatch.storageTempMax}°C. Vượt ngưỡng sẽ kích hoạt cảnh báo AI.`
                : 'Hàng khô bảo quản kín ráo, nhiệt độ môi trường ≤ 32°C.'}
            </p>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Ghi chú giao vận</label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Ảnh chụp niêm phong thùng xe / đồng hồ nhiệt (tùy chọn)
            </label>
            <div className="mt-1 flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100">
                {uploading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                )}
                <span>{uploading ? 'Đang tải...' : 'Chụp / Tải ảnh'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleUploadProof(e)}
                  className="sr-only"
                />
              </label>
              {attachmentUrl ? (
                <span className="text-xs font-semibold text-[#15803D]">Đã đính kèm ảnh</span>
              ) : null}
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCheckpointBatch(null)}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy || uploading}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              <span>Lưu mốc hành trình</span>
            </button>
          </div>
        </form>
      </Modal>

      <QrScannerModal
        open={qrOpen}
        onOpenChange={setQrOpen}
        onDetected={(code) => void handleQrDetected(code)}
        title="Quét QR thùng hàng giao nhận"
        description="Quét tem QR trên thùng bảo ôn để ghi nhanh nhiệt độ hoặc xác nhận đã tới cổng bếp."
      />

      <BatchDetailDrawer
        batch={detailBatch}
        open={detailBatch !== null}
        onOpenChange={(open) => {
          if (!open) setDetailBatch(null);
        }}
        canVerifyAi={false}
        onVerifyDecision={async () => undefined}
      />
    </div>
  );
}
