import { AlertTriangle, Loader2 } from 'lucide-react';
import { Modal } from '@/components/ui/DialogPrimitives';

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  targetLabel?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => Promise<void> | void;
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  targetLabel,
  confirmLabel = 'Xác nhận xóa',
  cancelLabel = 'Hủy',
  danger = true,
  busy = false,
  onConfirm,
}: ConfirmDialogProps) {
  return (
    <Modal
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
      title={title}
      maxWidthClass="max-w-md"
    >
      <div className="space-y-4">
        <div
          className={`flex items-start gap-3 rounded-xl border p-3.5 text-sm ${
            danger
              ? 'border-red-200 bg-red-50/80 text-[#991B1B]'
              : 'border-amber-200 bg-amber-50/80 text-[#92400E]'
          }`}
        >
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div className="space-y-1">
            <p className="leading-relaxed">{description}</p>
            {targetLabel ? (
              <p className="break-words font-semibold text-slate-950">{targetLabel}</p>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-3">
          <button
            type="button"
            disabled={busy}
            onClick={() => onOpenChange(false)}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50 disabled:opacity-50"
          >
            {cancelLabel}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void onConfirm()}
            className={`fo-press-fx inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-semibold text-white disabled:opacity-60 ${
              danger
                ? 'bg-[#B91C1C] hover:bg-red-800'
                : 'bg-[#15803D] hover:bg-[#166534]'
            }`}
          >
            {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
            <span>{confirmLabel}</span>
          </button>
        </div>
      </div>
    </Modal>
  );
}
