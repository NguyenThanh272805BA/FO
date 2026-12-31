import { Printer } from 'lucide-react';
import { useEffect } from 'react';
import { Modal } from '@/components/ui/DialogPrimitives';
import { formatDateVN, formatQuantity } from '@/lib/formatters';
import { QrCodeSvg } from '@/lib/qrcode';
import type { FoodBatch } from '@/types/batch';

interface BatchQrPrintModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  batches: readonly FoodBatch[];
}

export function BatchQrPrintModal({
  open,
  onOpenChange,
  batches,
}: BatchQrPrintModalProps) {
  useEffect(() => {
    if (!open) return;
    document.body.classList.add('fo-printing-qr');
    return () => {
      document.body.classList.remove('fo-printing-qr');
    };
  }, [open]);

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`In tem nhãn QR hàng loạt (${batches.length} lô)`}
      description="Bản in chuẩn khổ decal / A4 để dán lên thùng bảo ôn và khay bảo quản kho."
      maxWidthClass="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-[#14532D] print:hidden">
          <span>
            Nhấn <strong>In tem nhãn</strong> (chọn lưu PDF hoặc máy in tem nhiệt/A4).
          </span>
          <button
            type="button"
            onClick={() => window.print()}
            className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>In tem nhãn ({batches.length})</span>
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {batches.map((batch) => {
            const traceUrl = `${window.location.origin}/trace/${encodeURIComponent(batch.batchCode)}`;
            const tempLabel =
              batch.storageTempMin !== undefined &&
              batch.storageTempMin !== null &&
              batch.storageTempMax !== undefined &&
              batch.storageTempMax !== null
                ? `${batch.storageTempMin}°C – ${batch.storageTempMax}°C`
                : 'Bảo quản khô ráo';

            return (
              <div
                key={batch.id}
                className="flex items-start gap-3 rounded-xl border-2 border-dashed border-slate-300 bg-white p-3.5 text-slate-950 break-inside-avoid"
              >
                <div className="shrink-0">
                  <QrCodeSvg value={traceUrl} size={86} />
                </div>
                <div className="min-w-0 flex-1 space-y-1 text-[11px] leading-snug">
                  <p className="font-mono text-xs font-bold text-[#15803D]">
                    {batch.batchCode}
                  </p>
                  <p className="break-words font-bold text-slate-950">{batch.foodName}</p>
                  <p className="break-words text-slate-600">{batch.supplierName}</p>
                  <div className="pt-1 tabular-nums text-slate-700">
                    <div>
                      SL: <strong>{formatQuantity(batch.quantity, batch.unit)}</strong>
                    </div>
                    <div>
                      HSD: <strong>{formatDateVN(batch.expiryDate)}</strong>
                    </div>
                    <div>
                      Nhiệt chuẩn: <strong>{tempLabel}</strong>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </Modal>
  );
}
