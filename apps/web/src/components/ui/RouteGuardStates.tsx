import { ArrowLeft, FileQuestion, ShieldOff } from 'lucide-react';

export function NotFoundView({
  pathname,
  onBackHome,
}: {
  pathname: string;
  onBackHome: () => void;
}) {
  return (
    <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-slate-200/80 bg-white/80 p-8 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-700">
        <FileQuestion className="h-7 w-7" aria-hidden="true" />
      </div>
      <p className="mt-4 font-mono text-xs font-bold uppercase tracking-wider text-slate-500">
        Lỗi 404
      </p>
      <h2 className="mt-1 text-xl font-bold text-slate-950">
        Không tìm thấy trang bạn yêu cầu
      </h2>
      <p className="mt-2 max-w-md text-sm text-slate-600">
        Đường dẫn <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{pathname}</code>{' '}
        không tồn tại hoặc đã được thay đổi.
      </p>
      <button
        type="button"
        onClick={onBackHome}
        className="fo-press-fx mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Về màn hình chính</span>
      </button>
    </div>
  );
}

export function ForbiddenView({
  roleLabel,
  onBackHome,
}: {
  roleLabel: string;
  onBackHome: () => void;
}) {
  return (
    <div className="flex min-h-[360px] flex-col items-center justify-center rounded-2xl border border-amber-200 bg-amber-50/70 p-8 text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-amber-100 text-[#B45309]">
        <ShieldOff className="h-7 w-7" aria-hidden="true" />
      </div>
      <p className="mt-4 font-mono text-xs font-bold uppercase tracking-wider text-[#B45309]">
        Lỗi 403 — Giới hạn quyền truy cập
      </p>
      <h2 className="mt-1 text-xl font-bold text-slate-950">
        Tài khoản không có quyền truy cập khu vực này
      </h2>
      <p className="mt-2 max-w-md text-sm text-slate-700">
        Vai trò hiện tại của bạn là <strong>{roleLabel}</strong>. Vui lòng quay lại màn hình
        được cấp quyền hoặc liên hệ quản trị viên nếu cần mở rộng phân quyền.
      </p>
      <button
        type="button"
        onClick={onBackHome}
        className="fo-press-fx mt-5 inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534]"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        <span>Về màn hình chính</span>
      </button>
    </div>
  );
}
