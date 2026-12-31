import {
  AlertOctagon,
  ArrowLeft,
  ExternalLink,
  FileText,
  Lock,
  MapPin,
  QrCode,
  ShieldCheck,
  Sparkles,
  ThermometerSnowflake,
} from 'lucide-react';
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { EmeraldAmbientBackdrop } from '@/components/layout/EmeraldAmbientBackdrop';
import { ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { TiltCard3D } from '@/components/ui/Motion3D';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { AI_STATUS_MAP, BATCH_STATUS_MAP } from '@/config/status-maps';
import { formatDateTimeVN, formatDateVN, formatQuantity } from '@/lib/formatters';
import { QrCodeSvg } from '@/lib/qrcode';
import { navigateTo } from '@/lib/router';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState } from '@/types/api';
import type { PublicTracePayload } from '@/types/batch';

export function PublicTracePage({
  batchCode,
  isAuthenticated,
}: {
  batchCode: string;
  isAuthenticated: boolean;
}) {
  const [state, setState] = useState<AsyncState<PublicTracePayload>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });

  const load = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const trace = await foodSupplyService.getPublicTrace(batchCode);
      setState({ status: 'success', data: trace, errorMessage: null });
    } catch (err) {
      setState({
        status: 'error',
        data: null,
        errorMessage:
          err instanceof Error
            ? err.message
            : 'Không tìm thấy hồ sơ truy xuất nguồn gốc cho mã lô này.',
      });
    }
  }, [batchCode]);

  useEffect(() => {
    void load();
  }, [load]);

  const traceUrl = `${window.location.origin}/trace/${encodeURIComponent(batchCode)}`;

  return (
    <div className="relative isolate min-h-dvh px-3 py-6 text-slate-950 sm:px-6 sm:py-10">
      <EmeraldAmbientBackdrop fixed />

      <div className="relative z-10 mx-auto max-w-3xl space-y-5">
        <header className="fo-glass-chrome flex flex-wrap items-center justify-between gap-3 rounded-[24px] border px-5 py-3.5">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-[13px] bg-gradient-to-b from-[#22C55E] to-[#15803D] text-white shadow-sm">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-slate-950">
                Cổng Truy xuất Nguồn gốc QR — FO Traceability
              </h1>
              <p className="text-xs text-slate-700">
                Hồ sơ công khai minh bạch thực phẩm trường học
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigateTo(isAuthenticated ? '/batches' : '/login')}
            className="fo-press-fx inline-flex items-center gap-1.5 rounded-[12px] border border-slate-900/15 bg-white/85 px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-white"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{isAuthenticated ? 'Về bảng điều khiển' : 'Đăng nhập hệ thống'}</span>
          </button>
        </header>

        {state.status === 'loading' ? <TableSkeleton rows={4} /> : null}

        {state.status === 'error' || !state.data ? (
          state.status === 'error' ? (
            <ErrorState
              message={state.errorMessage ?? 'Không tìm thấy mã lô.'}
              onRetry={() => void load()}
            />
          ) : null
        ) : (
          <main className="fo-content-sheet animate-fo-page-enter space-y-6 rounded-[28px] p-5 sm:p-7">
            {state.data.isRecalled ? (
              <div
                role="alert"
                className="rounded-2xl border-2 border-red-300 bg-red-50 p-4 text-sm text-[#B91C1C]"
              >
                <div className="flex items-center gap-2 font-bold">
                  <AlertOctagon className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>CẢNH BÁO THU HỒI KHẨN CẤP LÔ THỰC PHẨM</span>
                </div>
                <p className="mt-1 text-xs leading-relaxed">
                  Lô thực phẩm này đã bị đình chỉ lưu hành và khóa tồn kho trên hệ thống. Lý do:{' '}
                  <strong>{state.data.recallReason ?? 'Phát hiện mất an toàn thực phẩm.'}</strong>
                </p>
              </div>
            ) : null}

            <TiltCard3D
              maxTilt={7}
              className="fo-qr-holo rounded-2xl border border-emerald-200/80 bg-gradient-to-br from-white/95 via-emerald-50/60 to-white/90 p-4 shadow-[0_16px_38px_-20px_rgba(21,128,61,0.35)]"
            >
              <div className="relative z-10 flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge config={BATCH_STATUS_MAP[state.data.status]} />
                    <StatusBadge config={AI_STATUS_MAP[state.data.aiStatus]} />
                  </div>
                  <h2 className="text-xl font-bold text-slate-950">
                    {state.data.foodName}
                  </h2>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-700">
                    <span className="inline-flex items-center gap-1 font-semibold">
                      <QrCode className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                      Mã lô: <strong className="font-mono">{state.data.batchCode}</strong>
                    </span>
                    <span>Nhóm: {state.data.category}</span>
                    {state.data.temperatureC !== undefined ? (
                      <span className="inline-flex items-center gap-1 font-semibold tabular-nums text-[#1D4ED8]">
                        <ThermometerSnowflake className="h-3.5 w-3.5" aria-hidden="true" />
                        {state.data.temperatureC}°C
                      </span>
                    ) : null}
                  </div>
                </div>

                <div className="rounded-xl border border-emerald-200 bg-white p-2 shadow-sm">
                  <QrCodeSvg value={traceUrl} size={92} />
                </div>
              </div>
            </TiltCard3D>

            <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-white/90 p-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-slate-500">Đơn vị cung ứng & Nguồn gốc</p>
                <p className="mt-0.5 font-semibold text-slate-950">
                  {state.data.supplierName}
                </p>
                <p className="text-xs text-slate-600">{state.data.originLocation}</p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Trường học tiếp nhận</p>
                <p className="mt-0.5 font-semibold text-slate-950">
                  {state.data.schoolName}
                </p>
                <p className="text-xs text-slate-600 tabular-nums">
                  Khối lượng: {formatQuantity(state.data.quantity, state.data.unit)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Thời gian ghi nhận</p>
                <p className="mt-0.5 font-medium text-slate-900 tabular-nums">
                  {formatDateTimeVN(state.data.receivedDate)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Hạn sử dụng</p>
                <p className="mt-0.5 font-medium text-slate-900 tabular-nums">
                  {formatDateVN(state.data.expiryDate)}
                </p>
              </div>
              <div className="sm:col-span-2">
                <p className="text-xs text-slate-500">Chứng từ kiểm định / VietGAP / VSATTP</p>
                <div className="mt-1 flex flex-wrap items-center gap-3">
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono text-xs font-semibold text-slate-900">
                    {state.data.certificateNumber}
                  </span>
                  {state.data.attachmentUrl ? (
                    <a
                      href={state.data.attachmentUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Xem tệp chứng từ đính kèm</span>
                    </a>
                  ) : null}
                </div>
              </div>
            </div>

            <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-950">
                  <Sparkles className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                  <span>Kết quả đối soát AI & Thanh tra</span>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-800 tabular-nums">
                  Độ tin cậy: {state.data.aiConfidence}%
                </span>
              </div>
              <p className="mt-2 text-sm text-slate-700">{state.data.aiSummary}</p>
            </section>

            {state.data.ledgerProof ? (
              <section
                className={`rounded-2xl border p-4 ${
                  state.data.ledgerProof.intact
                    ? 'border-emerald-200 bg-emerald-50/75 text-[#14532D]'
                    : 'border-red-300 bg-red-50/90 text-[#991B1B]'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-bold">
                    <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {state.data.ledgerProof.intact
                        ? 'Đã xác thực Sổ cái SHA-256 / ECDSA — Nguyên vẹn'
                        : 'Cảnh báo: Phát hiện dấu hiệu thay đổi dữ liệu sổ cái'}
                    </span>
                  </div>
                  <span className="rounded-full border border-current/25 bg-white/70 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums">
                    {state.data.ledgerProof.blockCount} khối đã niêm phong
                  </span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] opacity-90">
                  <span>
                    Thuật toán: <strong>{state.data.ledgerProof.algorithm}</strong>
                  </span>
                  <span>
                    Khóa ký: <strong className="font-mono">{state.data.ledgerProof.publicKeyFingerprint}</strong>
                  </span>
                  {state.data.ledgerProof.latestHash ? (
                    <span className="font-mono">
                      Hash: {state.data.ledgerProof.latestHash.slice(0, 18)}...
                    </span>
                  ) : null}
                </div>
              </section>
            ) : null}

            <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-5">
              <h3 className="mb-4 text-sm font-bold text-slate-950">
                Hành trình 5 chặng từ Nông trại đến Bếp ăn Trường học
              </h3>
              <ol className="relative ml-2.5 space-y-5 border-l border-slate-200 pl-5">
                {state.data.traceabilitySteps.map((step, idx) => {
                  const dotColor =
                    step.status === 'ALERT'
                      ? 'bg-[#B91C1C] ring-red-100'
                      : step.status === 'IN_PROGRESS'
                        ? 'bg-[#1D4ED8] ring-blue-100'
                        : 'bg-[#15803D] ring-green-100';
                  return (
                    <li
                      key={step.id}
                      className="animate-fo-3d-enter relative"
                      style={{ '--stagger-i': idx } as CSSProperties}
                    >
                      <span
                        className={`absolute -left-[26px] top-1.5 h-3 w-3 rounded-full ring-4 ${dotColor}`}
                        aria-hidden="true"
                      />
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-950">
                          {step.stageName}
                        </p>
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
                      <p className="mt-1 text-xs text-slate-700">{step.notes}</p>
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
                            <span>Ảnh/Biên bản</span>
                          </a>
                        ) : null}
                      </div>
                    </li>
                  );
                })}
              </ol>
            </section>
          </main>
        )}
      </div>
    </div>
  );
}
