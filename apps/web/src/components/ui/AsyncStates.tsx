import { AlertCircle, Inbox, Plus, RefreshCw } from 'lucide-react';

export function TableSkeleton({ rows = 4 }: { rows?: number }) {
  return (
    <div
      className="space-y-3 rounded-[20px] border border-slate-200/80 bg-white/90 p-5 shadow-sm"
      aria-busy="true"
      aria-label="Đang tải dữ liệu"
    >
      <div className="h-4 w-48 animate-pulse rounded bg-slate-200" />
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={`skeleton-row-${index}`}
          className="grid grid-cols-12 gap-3 border-t border-slate-100 pt-3"
        >
          <div className="col-span-2 h-4 animate-pulse rounded bg-slate-200" />
          <div className="col-span-4 h-4 animate-pulse rounded bg-slate-100" />
          <div className="col-span-3 h-4 animate-pulse rounded bg-slate-100" />
          <div className="col-span-3 h-4 animate-pulse rounded bg-slate-200" />
        </div>
      ))}
    </div>
  );
}

interface EmptyStateProps {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center rounded-[20px] border border-slate-200/80 bg-white/90 px-6 py-12 text-center shadow-sm">
      <div className="mb-3 rounded-[14px] border border-slate-200/80 bg-slate-50 p-3 text-slate-500">
        <Inbox className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 max-w-md text-sm text-slate-600">{description}</p>
      {actionLabel && onAction ? (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex items-center gap-1.5 rounded-[12px] bg-brand-700 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors hover:bg-brand-800"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{actionLabel}</span>
        </button>
      ) : null}
    </div>
  );
}

interface ErrorStateProps {
  message: string;
  onRetry: () => void;
}

export function ErrorState({ message, onRetry }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-[20px] border border-red-200/80 bg-red-50/75 px-6 py-10 text-center"
    >
      <div className="mb-3 rounded-[14px] border border-red-200 bg-white p-2.5 text-[#B91C1C]">
        <AlertCircle className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-semibold text-slate-900">Đã xảy ra lỗi tải dữ liệu</h3>
      <p className="mt-1 max-w-md text-sm text-slate-600">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex items-center gap-1.5 rounded-[12px] border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 shadow-sm transition-colors hover:bg-slate-50"
      >
        <RefreshCw className="h-4 w-4" aria-hidden="true" />
        <span>Thử lại</span>
      </button>
    </div>
  );
}
