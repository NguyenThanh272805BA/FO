import { Loader2 } from 'lucide-react';
import { useState } from 'react';
import { Modal } from '@/components/ui/DialogPrimitives';
import type { FoodBatch } from '@/types/batch';

interface DeleteBatchDialogProps {
  batch: FoodBatch | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirmDelete: (batchId: string) => Promise<void>;
}

export function DeleteBatchDialog({
  batch,
  open,
  onOpenChange,
  onConfirmDelete,
}: DeleteBatchDialogProps) {
  const [isDeleting, setIsDeleting] = useState(false);

  if (!batch) {
    return null;
  }

  const handleConfirm = async () => {
    setIsDeleting(true);
    try {
      await onConfirmDelete(batch.id);
      onOpenChange(false);
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Xác nhận xóa lô hàng"
      maxWidthClass="max-w-md"
    >
      <p className="text-sm text-slate-700">
        Bạn có chắc chắn muốn xóa lô hàng{' '}
        <span className="font-mono font-semibold text-slate-900">{batch.batchCode}</span> (
        <span className="font-medium text-slate-900">{batch.foodName}</span>)? Hành động này không
        thể hoàn tác.
      </p>
      <div className="mt-5 flex items-center justify-end gap-2">
        <button
          type="button"
          disabled={isDeleting}
          onClick={() => onOpenChange(false)}
          className="rounded-md border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          Hủy
        </button>
        <button
          type="button"
          disabled={isDeleting}
          onClick={handleConfirm}
          className="inline-flex items-center gap-1.5 rounded-md bg-[#B91C1C] px-3.5 py-2 text-sm font-medium text-white hover:bg-red-800 disabled:opacity-60"
        >
          {isDeleting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
          <span>{isDeleting ? 'Đang xóa...' : 'Xác nhận xóa'}</span>
        </button>
      </div>
    </Modal>
  );
}
