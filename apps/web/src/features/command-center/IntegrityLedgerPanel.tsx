import {
  AlertOctagon,
  ChevronDown,
  ChevronUp,
  Fingerprint,
  Link2,
  ShieldCheck,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { useToast } from '@/components/ui/ToastProvider';
import { formatDateTimeVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState } from '@/types/api';
import type { LedgerRecordType, LedgerVerificationResult } from '@/types/enterprise';

const RECORD_TYPE_LABELS: Record<LedgerRecordType, string> = {
  TRACEABILITY_STEP: 'Chặng truy xuất',
  KITCHEN_INSPECTION: 'Kiểm thực 3 bước',
  FOOD_SAMPLE: 'Mẫu lưu 24 giờ',
  BATCH_RECALL: 'Lệnh thu hồi',
  INCIDENT_LOCKDOWN: 'Phong tỏa sự cố',
};

export function IntegrityLedgerPanel({
  selectedSchoolId,
}: {
  selectedSchoolId: string;
}) {
  const { showToast } = useToast();
  const [state, setState] = useState<AsyncState<LedgerVerificationResult>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });
  const [batchFilter, setBatchFilter] = useState('');
  const [expandedSeq, setExpandedSeq] = useState<number | null>(null);
  const [verifying, setVerifying] = useState(false);

  const runVerify = useCallback(
    async (notify = false) => {
      if (notify) setVerifying(true);
      try {
        const res = await foodSupplyService.verifyIntegrityLedger({
          schoolId: selectedSchoolId,
          batchCode: batchFilter.trim() || undefined,
        });
        setState({ status: 'success', data: res, errorMessage: null });
        if (notify) {
          showToast(
            res.intact
              ? `Kiểm toán hoàn tất: ${res.totalBlocks}/${res.totalBlocks} khối nguyên vẹn (SHA-256 + ECDSA).`
              : `CẢNH BÁO: Phát hiện ${res.tamperedBlocks} khối có dấu hiệu bị sửa đổi!`,
            res.intact ? 'success' : 'error',
          );
        }
      } catch (err) {
        setState({
          status: 'error',
          data: null,
          errorMessage:
            err instanceof Error ? err.message : 'Không thể kiểm toán sổ cái bất biến.',
        });
      } finally {
        setVerifying(false);
      }
    },
    [selectedSchoolId, batchFilter, showToast],
  );

  useEffect(() => {
    void runVerify(false);
  }, [runVerify]);

  if (state.status === 'loading') return <TableSkeleton rows={5} />;
  if (state.status === 'error' || !state.data) {
    return (
      <ErrorState
        message={state.errorMessage ?? 'Không thể đọc sổ cái mật mã.'}
        onRetry={() => void runVerify(true)}
      />
    );
  }

  const res = state.data;

  return (
    <div className="space-y-5">
      {/* Banner */}
      <div
        role={res.intact ? 'status' : 'alert'}
        className={`rounded-2xl border p-4 sm:p-5 ${
          res.intact
            ? 'border-emerald-200 bg-emerald-50/85 text-[#14532D]'
            : 'border-red-300 bg-red-50/95 text-[#991B1B]'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            {res.intact ? (
              <ShieldCheck className="mt-0.5 h-6 w-6 shrink-0 text-[#15803D]" aria-hidden="true" />
            ) : (
              <AlertOctagon className="mt-0.5 h-6 w-6 shrink-0 text-[#B91C1C]" aria-hidden="true" />
            )}
            <div>
              <h3 className="text-base font-bold">
                {res.intact
                  ? 'Chuỗi Sổ cái Bất biến Nguyên vẹn 100%'
                  : `Cảnh báo: Phát hiện ${res.tamperedBlocks} bản ghi bị giả mạo / thay đổi trái phép`}
              </h3>
              <p className="mt-0.5 text-xs opacity-90">
                Xác thực liên kết SHA-256 (prev_hash → entry_hash), chữ ký số {res.algorithm} và đối chiếu trực tiếp dữ liệu gốc SQLite.
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11.5px] font-medium">
                <span className="inline-flex items-center gap-1 font-mono">
                  <Fingerprint className="h-3.5 w-3.5" aria-hidden="true" />
                  Khóa: {res.publicKeyFingerprint}
                </span>
                <span className="tabular-nums">
                  Đã kiểm toán: <strong>{res.verifiedBlocks}/{res.totalBlocks}</strong> khối
                </span>
                <span className="tabular-nums">
                  Lúc: {formatDateTimeVN(res.verifiedAt)}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={verifying}
            onClick={() => void runVerify(true)}
            className="fo-press-fx inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#166534] disabled:opacity-50"
          >
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>{verifying ? 'Đang kiểm toán...' : 'Kiểm toán lại toàn chuỗi'}</span>
          </button>
        </div>

        {res.issues.length > 0 ? (
          <ul className="mt-3 space-y-1.5 border-t border-red-200 pt-3 text-xs">
            {res.issues.map((issue) => (
              <li
                key={`${issue.seqNo}-${issue.tamperType}`}
                className="rounded-lg bg-white/80 px-3 py-2 font-medium text-[#991B1B]"
              >
                <span className="font-mono font-bold">#{issue.seqNo}</span> [{issue.tamperType}]:{' '}
                {issue.message}
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      {/* Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="text"
          value={batchFilter}
          onChange={(e) => setBatchFilter(e.target.value)}
          placeholder="Lọc theo mã lô (VD: LO-2026-0891)..."
          aria-label="Lọc sổ cái theo mã lô"
          className="w-full max-w-xs rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20"
        />
        <span className="text-xs font-medium text-slate-600 tabular-nums">
          Hiển thị {res.blocks.length} khối
        </span>
      </div>

      {/* Block chain list */}
      <div className="space-y-2.5">
        {res.blocks.map((block) => {
          const isExpanded = expandedSeq === block.seqNo;
          return (
            <article
              key={block.id}
              className={`rounded-2xl border p-4 transition ${
                block.status === 'TAMPERED'
                  ? 'border-red-300 bg-red-50/75'
                  : 'border-slate-200/80 bg-white/90'
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-bold text-white tabular-nums">
                      #{block.seqNo}
                    </span>
                    <span className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-[11px] font-semibold text-slate-800">
                      {RECORD_TYPE_LABELS[block.recordType]}
                    </span>
                    {block.batchCode ? (
                      <span className="font-mono text-xs font-bold text-[#15803D]">
                        {block.batchCode}
                      </span>
                    ) : null}
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                        block.status === 'VERIFIED'
                          ? 'bg-[#DCFCE7] text-[#15803D]'
                          : 'bg-[#FEE2E2] text-[#B91C1C]'
                      }`}
                    >
                      {block.status === 'VERIFIED' ? 'ECDSA Hợp lệ' : 'Bị thay đổi'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-700">
                    Người ký: <strong>{block.actorName}</strong> •{' '}
                    <span className="tabular-nums">{formatDateTimeVN(block.createdAt)}</span>
                  </p>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px] text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Link2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                      prev: {block.prevHash.slice(0, 14)}…
                    </span>
                    <span>
                      hash: <strong className="text-slate-900">{block.entryHash.slice(0, 18)}…</strong>
                    </span>
                  </div>
                  {block.tamperReason ? (
                    <p className="text-xs font-semibold text-[#B91C1C]">
                      {block.tamperReason}
                    </p>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => setExpandedSeq(isExpanded ? null : block.seqNo)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <span>{isExpanded ? 'Ẩn chi tiết' : 'Xem payload'}</span>
                  {isExpanded ? (
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
              </div>

              {isExpanded ? (
                <pre className="mt-3 max-h-60 overflow-auto rounded-xl border border-slate-200 bg-slate-950 p-3 font-mono text-[11px] leading-relaxed text-emerald-300">
                  {JSON.stringify(
                    {
                      recordId: block.recordId,
                      payloadHash: block.payloadHash,
                      prevHash: block.prevHash,
                      entryHash: block.entryHash,
                      signaturePreview: `${block.signatureB64.slice(0, 48)}...`,
                      payloadSnapshot: block.payloadSnapshot,
                    },
                    null,
                    2,
                  )}
                </pre>
              ) : null}
            </article>
          );
        })}
      </div>
    </div>
  );
}
