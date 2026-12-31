import {
  AlertOctagon,
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  MapPin,
  QrCode,
  ScanText,
  ShieldAlert,
  Sparkles,
  ThermometerSnowflake,
  Upload,
} from 'lucide-react';
import { useState, type ChangeEvent } from 'react';
import { DetailDrawer } from '@/components/ui/DialogPrimitives';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AI_STATUS_MAP, BATCH_STATUS_MAP } from '@/config/status-maps';
import { RecallModal } from '@/features/recalls/RecallModal';
import {
  formatCurrencyVND,
  formatDateTimeVN,
  formatDateVN,
  formatQuantity,
} from '@/lib/formatters';
import { QrCodeSvg } from '@/lib/qrcode';
import { navigateTo } from '@/lib/router';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { FoodBatch } from '@/types/batch';

interface BatchDetailDrawerProps {
  batch: FoodBatch | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canVerifyAi: boolean;
  canEditOrOcr?: boolean;
  canInitiateRecall?: boolean;
  onBatchUpdated?: (updated: FoodBatch) => void;
  onVerifyDecision: (
    batchId: string,
    decision: 'CONFIRM_VALID' | 'REQUEST_RECHECK',
  ) => Promise<void>;
}

export function BatchDetailDrawer({
  batch,
  open,
  onOpenChange,
  canVerifyAi,
  canEditOrOcr = false,
  canInitiateRecall = false,
  onBatchUpdated,
  onVerifyDecision,
}: BatchDetailDrawerProps) {
  const { showToast } = useToast();
  const [submittingAction, setSubmittingAction] = useState<
    'CONFIRM_VALID' | 'REQUEST_RECHECK' | null
  >(null);
  const [ocrText, setOcrText] = useState('');
  const [runningOcr, setRunningOcr] = useState(false);
  const [recallOpen, setRecallOpen] = useState(false);

  if (!batch) {
    return null;
  }

  const tracePath = `/trace/${encodeURIComponent(batch.batchCode)}`;
  const traceUrl = `${window.location.origin}${tracePath}`;

  const handleAction = async (decision: 'CONFIRM_VALID' | 'REQUEST_RECHECK') => {
    setSubmittingAction(decision);
    try {
      await onVerifyDecision(batch.id, decision);
      showToast(
        decision === 'CONFIRM_VALID'
          ? `Đã xác nhận hợp lệ lô ${batch.batchCode}.`
          : `Đã đình chỉ / yêu cầu kiểm tra lại lô ${batch.batchCode}.`,
      );
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể lưu quyết định kiểm duyệt.',
        'error',
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleUploadAndOcr = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRunningOcr(true);
    try {
      const uploaded = await foodSupplyService.uploadFile(file);
      const combinedOcr = [ocrText.trim(), uploaded.extractedTextSnippet]
        .filter(Boolean)
        .join(' ');
      const updated = await foodSupplyService.runBatchOcrCheck(batch.id, {
        attachmentUrl: uploaded.url,
        ocrText: combinedOcr || undefined,
      });
      onBatchUpdated?.(updated);
      showToast('Đã tải chứng từ lên và chạy AI OCR đối soát thành công.');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Lỗi tải chứng từ OCR.',
        'error',
      );
    } finally {
      setRunningOcr(false);
      e.target.value = '';
    }
  };

  const handleRunOcrText = async () => {
    setRunningOcr(true);
    try {
      const updated = await foodSupplyService.runBatchOcrCheck(batch.id, {
        ocrText: ocrText.trim() || undefined,
      });
      onBatchUpdated?.(updated);
      showToast(`Đã chạy AI OCR đối soát lô ${batch.batchCode} (Độ tin cậy: ${updated.aiConfidence}%).`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể chạy AI OCR.',
        'error',
      );
    } finally {
      setRunningOcr(false);
    }
  };

  return (
    <DetailDrawer
      open={open}
      onOpenChange={onOpenChange}
      title={`Truy xuất lô ${batch.batchCode}`}
      subtitle={batch.foodName}
    >
      <div className="space-y-6">
        {batch.isRecalled ? (
          <div className="rounded-2xl border border-red-300 bg-red-50 p-4 text-xs text-[#B91C1C]">
            <div className="flex items-center gap-2 font-bold">
              <AlertOctagon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>CẢNH BÁO: LÔ HÀNG ĐÃ BỊ THU HỒI KHẨN CẤP</span>
            </div>
            <p className="mt-1">
              Lý do: <strong>{batch.recallReason ?? 'Đã đình chỉ lưu hành và khóa tồn kho.'}</strong>
            </p>
          </div>
        ) : null}

        {/* Real Scannable QR Stamp + Status Summary */}
        <div className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-[#F4F6F5] p-4">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <StatusBadge config={BATCH_STATUS_MAP[batch.status]} />
              <StatusBadge config={AI_STATUS_MAP[batch.aiStatus]} />
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
              <span className="inline-flex items-center gap-1 font-medium">
                <QrCode className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                Tem QR chuẩn:{' '}
                <strong className="font-mono text-slate-950">{batch.batchCode}</strong>
              </span>
              {batch.temperatureC !== undefined ? (
                <span className="inline-flex items-center gap-1 font-medium tabular-nums">
                  <ThermometerSnowflake className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                  Nhiệt độ: <strong className="text-slate-950">{batch.temperatureC}°C</strong>
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  onOpenChange(false);
                  navigateTo(tracePath);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Mở trang truy xuất công khai</span>
              </button>
              {canInitiateRecall || canVerifyAi ? (
                <button
                  type="button"
                  onClick={() => setRecallOpen(true)}
                  className="inline-flex items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-2.5 py-1 text-xs font-semibold text-[#B91C1C] hover:bg-red-100"
                >
                  <AlertOctagon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Truy vết & Thu hồi khẩn cấp</span>
                </button>
              ) : null}
            </div>
          </div>
          <QrCodeSvg value={traceUrl} size={86} />
        </div>

        {/* Core Metadata Grid */}
        <div className="grid grid-cols-2 gap-3 rounded-2xl border border-slate-200 bg-white p-4 text-sm">
          <div>
            <p className="text-xs text-slate-500">Số lượng nhập / Tồn kho</p>
            <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
              {formatQuantity(batch.quantity, batch.unit)}
              {batch.remainingQuantity !== undefined ? (
                <span className="ml-1 text-xs font-normal text-slate-500">
                  (tồn: {batch.remainingQuantity} {batch.unit})
                </span>
              ) : null}
            </p>
            {(batch.rejectedQuantity ?? 0) > 0 ? (
              <p className="mt-0.5 text-[11px] font-semibold text-[#B45309] tabular-nums">
                Thực nhận: {batch.acceptedQuantity ?? 0} • Trả lại: {batch.rejectedQuantity}{' '}
                {batch.unit}
              </p>
            ) : null}
          </div>
          <div>
            <p className="text-xs text-slate-500">Giá trị lô hàng</p>
            <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
              {formatCurrencyVND(batch.totalValueVnd)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Ngày tiếp nhận</p>
            <p className="mt-0.5 font-medium text-slate-900 tabular-nums">
              {formatDateTimeVN(batch.receivedDate)}
            </p>
          </div>
          <div>
            <p className="text-xs text-slate-500">Hạn sử dụng</p>
            <p className="mt-0.5 font-medium text-slate-900 tabular-nums">
              {formatDateVN(batch.expiryDate)}
            </p>
          </div>
          <div className="col-span-2">
            <p className="text-xs text-slate-500">Nguồn gốc & Nhà cung cấp</p>
            <p className="mt-0.5 font-medium text-slate-900">{batch.supplierName}</p>
            <p className="text-xs text-slate-500">{batch.originLocation}</p>
          </div>
          <div className="col-span-2">
            <p className="text-xs text-slate-500">Đơn vị tiếp nhận</p>
            <p className="mt-0.5 font-medium text-slate-900">{batch.schoolName}</p>
            {batch.storageTempMin !== null &&
            batch.storageTempMin !== undefined &&
            batch.storageTempMax !== null &&
            batch.storageTempMax !== undefined ? (
              <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                Ngưỡng nhiệt chuẩn ({batch.category}): {batch.storageTempMin}°C đến{' '}
                {batch.storageTempMax}°C
              </p>
            ) : null}
          </div>
        </div>

        {/* AI Verification & Live OCR Block */}
        <section className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <Sparkles className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <span>AI Kiểm tra chứng từ & Phát hiện bất thường</span>
            </div>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800 tabular-nums">
              Độ tin cậy: {batch.aiConfidence}%
            </span>
          </div>
          <p className="text-sm text-slate-700">{batch.aiSummary}</p>

          {batch.aiMismatchDetail ? (
            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3 text-xs">
              <p className="font-semibold text-[#B91C1C]">
                Chi tiết đối soát lệch: {batch.aiMismatchDetail.documentLabel}
              </p>
              <div className="mt-1.5 grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                <div>
                  <span className="text-slate-600">Kỳ vọng: </span>
                  <strong className="text-slate-900">
                    {batch.aiMismatchDetail.expectedValue}
                  </strong>
                </div>
                <div>
                  <span className="text-slate-600">Phát hiện: </span>
                  <strong className="text-[#B91C1C]">
                    {batch.aiMismatchDetail.detectedValue}
                  </strong>
                </div>
              </div>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              Mã chứng từ:{' '}
              <strong className="font-mono text-slate-900">
                {batch.certificateNumber}
              </strong>
            </span>
            {batch.attachmentUrl ? (
              <a
                href={batch.attachmentUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[#15803D] hover:underline"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Xem ảnh/PDF chứng từ</span>
              </a>
            ) : null}
          </div>

          {canEditOrOcr || canVerifyAi ? (
            <div className="space-y-2 rounded-xl border border-slate-200/80 bg-slate-50 p-3">
              <p className="text-xs font-semibold text-slate-800">
                Đối soát OCR chứng từ trực tiếp (Ảnh / PDF / Văn bản trích xuất)
              </p>
              <input
                type="text"
                value={ocrText}
                onChange={(e) => setOcrText(e.target.value)}
                placeholder="Nhập nội dung OCR trên tem/phiếu (VD: KD-TY-2026-99999 20/12/2026 30/12/2026)..."
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={runningOcr}
                  onClick={() => void handleRunOcrText()}
                  className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {runningOcr ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <ScanText className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>Chạy AI đối soát</span>
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100">
                  <Upload className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                  <span>Tải ảnh/PDF chứng từ</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    onChange={(e) => void handleUploadAndOcr(e)}
                    className="sr-only"
                  />
                </label>
              </div>
            </div>
          ) : null}

          {canVerifyAi ? (
            <div className="flex flex-wrap items-center gap-2 border-t border-slate-100 pt-3">
              <button
                type="button"
                disabled={submittingAction !== null}
                onClick={() => void handleAction('CONFIRM_VALID')}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
              >
                {submittingAction === 'CONFIRM_VALID' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Xác nhận đúng</span>
              </button>
              <button
                type="button"
                disabled={submittingAction !== null}
                onClick={() => void handleAction('REQUEST_RECHECK')}
                className="inline-flex items-center gap-1.5 rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-red-50 disabled:opacity-60"
              >
                {submittingAction === 'REQUEST_RECHECK' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                ) : (
                  <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                )}
                <span>Yêu cầu kiểm tra lại</span>
              </button>
            </div>
          ) : null}
        </section>

        {/* Supply Chain Traceability Timeline */}
        <section>
          <h3 className="mb-3 text-sm font-semibold text-slate-900">
            Nhật ký truy xuất nguồn gốc chuỗi cung ứng
          </h3>
          <ol className="relative ml-2.5 space-y-5 border-l border-slate-200 pl-5">
            {batch.traceabilitySteps.map((step) => {
              const dotColor =
                step.status === 'ALERT'
                  ? 'bg-[#B91C1C] ring-red-100'
                  : step.status === 'IN_PROGRESS'
                    ? 'bg-[#1D4ED8] ring-blue-100'
                    : 'bg-[#15803D] ring-green-100';

              return (
                <li key={step.id} className="relative">
                  <span
                    className={`absolute -left-[26px] top-1.5 h-3 w-3 rounded-full ring-4 ${dotColor}`}
                    aria-hidden="true"
                  />
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-slate-900">{step.stageName}</p>
                    <time className="text-xs text-slate-500 tabular-nums">
                      {formatDateTimeVN(step.timestamp)}
                    </time>
                  </div>
                  <p className="mt-0.5 text-xs font-medium text-slate-700">
                    {step.actorName} • {step.actorRole}
                  </p>
                  <p className="mt-1 flex items-center gap-1 text-xs text-slate-600">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span>{step.location}</span>
                  </p>
                  <p className="mt-1 text-xs text-slate-600">{step.notes}</p>
                  <div className="mt-1.5 flex flex-wrap items-center gap-2">
                    {step.documentCode ? (
                      <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] text-slate-700">
                        <FileText className="h-3 w-3" aria-hidden="true" />
                        <span>{step.documentCode}</span>
                      </span>
                    ) : null}
                    {step.attachmentUrl ? (
                      <a
                        href={step.attachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D] hover:underline"
                      >
                        <ExternalLink className="h-3 w-3" aria-hidden="true" />
                        <span>Tệp đính kèm</span>
                      </a>
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </div>

      <RecallModal
        batchCode={batch.batchCode}
        open={recallOpen}
        onOpenChange={setRecallOpen}
        canInitiateRecall={canInitiateRecall || canVerifyAi}
        onRecallTriggered={async () => {
          const refreshed = await foodSupplyService.getBatchByCode(batch.batchCode);
          onBatchUpdated?.(refreshed);
        }}
      />
    </DetailDrawer>
  );
}
