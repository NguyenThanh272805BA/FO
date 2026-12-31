import {
  CheckCircle2,
  ClipboardCheck,
  ExternalLink,
  FileBadge2,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent, type CSSProperties, type FormEvent } from 'react';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/DialogPrimitives';
import { useToast } from '@/components/ui/ToastProvider';
import { hasPermission } from '@/config/rbac';
import { formatDateVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type {
  AuditChecklistItem,
  ComplianceDocumentRecord,
  InspectionAuditRecord,
} from '@/types/api';
import type { SchoolRecord } from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

const DOC_TYPE_LABELS: Record<ComplianceDocumentRecord['docType'], string> = {
  ATTP_CERT: 'Giấy chứng nhận ATTP',
  CONTRACT: 'Hợp đồng cung ứng',
  STAFF_HEALTH: 'Giấy khám sức khỏe',
  STAFF_TRAINING: 'Chứng nhận tập huấn ATTP',
};

const DEFAULT_CHECKLIST: AuditChecklistItem[] = [
  { criterion: 'Vệ sinh khu sơ chế sống–chín & dụng cụ', score: 24, maxScore: 25, note: '' },
  { criterion: 'Nhiệt độ kho lạnh & tủ lưu mẫu 24h', score: 24, maxScore: 25, note: '' },
  { criterion: 'Hồ sơ kiểm thực 3 bước & truy xuất QR', score: 23, maxScore: 25, note: '' },
  { criterion: 'Trang bị bảo hộ & giấy khám sức khỏe tổ bếp', score: 24, maxScore: 25, note: '' },
];

export function GovernancePage({
  currentUser,
  selectedSchoolId,
  schools,
}: {
  currentUser: AuthenticatedUser;
  selectedSchoolId: string;
  schools: readonly SchoolRecord[];
}) {
  const { showToast } = useToast();
  const [tab, setTab] = useState<'docs' | 'audits'>('docs');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [docs, setDocs] = useState<readonly ComplianceDocumentRecord[]>([]);
  const [audits, setAudits] = useState<readonly InspectionAuditRecord[]>([]);

  // Doc modal
  const [docModalOpen, setDocModalOpen] = useState(false);
  const [docType, setDocType] = useState<ComplianceDocumentRecord['docType']>('STAFF_HEALTH');
  const [docTitle, setDocTitle] = useState('');
  const [docHolder, setDocHolder] = useState('');
  const [docNumber, setDocNumber] = useState('');
  const [docSchoolId, setDocSchoolId] = useState(
    currentUser.schoolId ?? (selectedSchoolId !== 'ALL' ? selectedSchoolId : schools[0]?.id ?? 'sch-01'),
  );
  const [issuedDate, setIssuedDate] = useState('2026-08-01');
  const [expiryDate, setExpiryDate] = useState('2027-08-01');
  const [docAttachmentUrl, setDocAttachmentUrl] = useState('');
  const [docNotes, setDocNotes] = useState('');
  const [uploading, setUploading] = useState(false);

  // Audit modal
  const [auditModalOpen, setAuditModalOpen] = useState(false);
  const [auditSchoolId, setAuditSchoolId] = useState(
    selectedSchoolId !== 'ALL' ? selectedSchoolId : schools[0]?.id ?? 'sch-01',
  );
  const [auditType, setAuditType] = useState<'PERIODIC' | 'SURPRISE'>('PERIODIC');
  const [auditDate, setAuditDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [checklist, setChecklist] = useState<AuditChecklistItem[]>(DEFAULT_CHECKLIST);
  const [correctiveDeadline, setCorrectiveDeadline] = useState('2027-01-15');
  const [correctiveNote, setCorrectiveNote] = useState('');

  const [docToDelete, setDocToDelete] = useState<ComplianceDocumentRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const canManageDocs =
    hasPermission(currentUser, 'school:manage') ||
    hasPermission(currentUser, 'user:manage') ||
    hasPermission(currentUser, 'menu:publish') ||
    hasPermission(currentUser, 'batch:verify_ai');
  const canCreateAudit =
    hasPermission(currentUser, 'batch:verify_ai') ||
    hasPermission(currentUser, 'school:manage');
  const canResolveCorrective =
    canCreateAudit || hasPermission(currentUser, 'menu:publish');

  useEffect(() => {
    const fallback =
      currentUser.schoolId ??
      (selectedSchoolId !== 'ALL' ? selectedSchoolId : schools[0]?.id ?? 'sch-01');
    setDocSchoolId(fallback);
    setAuditSchoolId(fallback);
  }, [currentUser.schoolId, selectedSchoolId, schools]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [docList, auditList] = await Promise.all([
        foodSupplyService.listComplianceDocs({ schoolId: selectedSchoolId }),
        foodSupplyService.listInspectionAudits(selectedSchoolId),
      ]);
      setDocs(docList);
      setAudits(auditList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu pháp lý & thanh tra.');
    } finally {
      setLoading(false);
    }
  }, [selectedSchoolId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleUploadDoc = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const saved = await foodSupplyService.uploadFile(file, {
        visibility: 'PRIVATE',
        category: 'DOCUMENT',
      });
      setDocAttachmentUrl(saved.url);
      showToast('Đã tải tệp hồ sơ bảo mật (/uploads/private).');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể tải tệp.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSaveDoc = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!docTitle.trim() || !docNumber.trim()) {
      showToast('Vui lòng nhập tiêu đề và số hiệu giấy tờ.', 'error');
      return;
    }
    setBusy(true);
    try {
      await foodSupplyService.createComplianceDoc({
        schoolId: currentUser.schoolId ?? docSchoolId,
        docType,
        title: docTitle.trim(),
        holderName: docHolder.trim() || undefined,
        docNumber: docNumber.trim(),
        issuedDate,
        expiryDate,
        attachmentUrl: docAttachmentUrl || null,
        notes: docNotes.trim() || undefined,
      });
      showToast('Đã lưu hồ sơ pháp lý / khám sức khỏe.');
      setDocModalOpen(false);
      setDocTitle('');
      setDocHolder('');
      setDocNumber('');
      setDocAttachmentUrl('');
      setDocNotes('');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi lưu hồ sơ.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAudit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    try {
      const created = await foodSupplyService.createInspectionAudit({
        schoolId: auditSchoolId,
        auditType,
        auditDate,
        checklist,
        correctiveDeadline: correctiveDeadline || undefined,
        correctiveNote: correctiveNote.trim() || undefined,
      });
      showToast(`Đã lập biên bản thanh tra ${created.auditCode} (${created.totalScore}/${created.maxScore} điểm).`);
      setAuditModalOpen(false);
      setCorrectiveNote('');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể lập biên bản.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleResolveCorrective = async (audit: InspectionAuditRecord) => {
    setBusy(true);
    try {
      await foodSupplyService.updateInspectionCorrective(audit.id, {
        correctiveStatus: 'RESOLVED',
        correctiveNote: 'Đơn vị đã hoàn tất khắc phục và xác nhận đạt yêu cầu.',
      });
      showToast(`Đã đóng yêu cầu khắc phục cho biên bản ${audit.auditCode}.`);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi cập nhật.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteDoc = async () => {
    if (!docToDelete) return;
    setBusy(true);
    try {
      await foodSupplyService.deleteComplianceDoc(docToDelete.id);
      showToast('Đã xóa hồ sơ pháp lý.', 'info');
      setDocToDelete(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <TableSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={() => void loadData()} />;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <FileBadge2 className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-950">
              Hồ sơ Pháp lý Bếp ăn & Sổ Biên bản Thanh tra
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            Theo dõi hạn giấy chứng nhận ATTP, khám sức khỏe nhân viên bếp và kết quả thanh tra định kỳ/đột xuất.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          {tab === 'docs' && canManageDocs ? (
            <button
              type="button"
              onClick={() => setDocModalOpen(true)}
              className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Thêm hồ sơ pháp lý</span>
            </button>
          ) : null}
          {tab === 'audits' && canCreateAudit ? (
            <button
              type="button"
              onClick={() => {
                setChecklist(DEFAULT_CHECKLIST.map((c) => ({ ...c })));
                setAuditModalOpen(true);
              }}
              className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Lập biên bản thanh tra</span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('docs')}
          className={`fo-press-fx inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
            tab === 'docs'
              ? 'bg-[#15803D] text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
          }`}
        >
          <FileBadge2 className="h-4 w-4" aria-hidden="true" />
          <span>Hồ sơ Pháp lý & Khám sức khỏe ({docs.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setTab('audits')}
          className={`fo-press-fx inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
            tab === 'audits'
              ? 'bg-[#15803D] text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
          }`}
        >
          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
          <span>Biên bản Thanh tra ({audits.length})</span>
        </button>
      </div>

      {tab === 'docs' ? (
        docs.length === 0 ? (
          <EmptyState
            title="Chưa có hồ sơ pháp lý nào"
            description="Lưu trữ giấy ATTP, hợp đồng và giấy khám sức khỏe nhân viên bếp để tự động cảnh báo trước 30 ngày hết hạn."
          />
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {docs.map((doc, docIdx) => {
              const badgeCls =
                doc.expiryStatus === 'EXPIRED'
                  ? 'bg-[#FEE2E2] text-[#B91C1C]'
                  : doc.expiryStatus === 'EXPIRING_SOON'
                    ? 'bg-[#FEF3C7] text-[#B45309]'
                    : 'bg-[#DCFCE7] text-[#15803D]';
              const badgeText =
                doc.expiryStatus === 'EXPIRED'
                  ? 'Đã hết hạn'
                  : doc.expiryStatus === 'EXPIRING_SOON'
                    ? `Sắp hết hạn (${doc.daysUntilExpiry} ngày)`
                    : 'Còn hiệu lực';

              return (
                <article
                  key={doc.id}
                  className="fo-card-3d-lift animate-fo-3d-enter flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
                  style={{ '--stagger-i': docIdx } as CSSProperties}
                >
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {DOC_TYPE_LABELS[doc.docType]}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${badgeCls}`}>
                        {badgeText}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-slate-950 break-words">{doc.title}</h4>
                    <p className="text-xs text-slate-600">
                      Số hiệu: <strong className="font-mono text-slate-900">{doc.docNumber}</strong>
                      {doc.holderName ? ` • Chủ thể: ${doc.holderName}` : ''}
                    </p>
                    <p className="text-xs text-slate-600 tabular-nums">
                      Hiệu lực: {formatDateVN(doc.issuedDate)} –{' '}
                      <strong className="text-slate-900">{formatDateVN(doc.expiryDate)}</strong>
                    </p>
                    {doc.notes ? <p className="text-xs text-slate-500">{doc.notes}</p> : null}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
                    {doc.attachmentUrl ? (
                      <a
                        href={doc.attachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Mở tệp đính kèm</span>
                      </a>
                    ) : (
                      <span className="text-[11px] text-slate-400">Chưa có tệp scan</span>
                    )}
                    {canManageDocs ? (
                      <button
                        type="button"
                        onClick={() => setDocToDelete(doc)}
                        className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-1 text-xs font-semibold text-[#B91C1C] hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Xóa</span>
                      </button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )
      ) : audits.length === 0 ? (
        <EmptyState
          title="Chưa có biên bản thanh tra nào"
          description="Cơ quan quản lý và Đoàn giám sát có thể lập biên bản kiểm tra định kỳ hoặc đột xuất tại đây."
        />
      ) : (
        <div className="space-y-3">
          {audits.map((a, aIdx) => {
            const concStyle =
              a.conclusion === 'PASS'
                ? 'bg-[#DCFCE7] text-[#15803D]'
                : a.conclusion === 'CONDITIONAL'
                  ? 'bg-[#FEF3C7] text-[#B45309]'
                  : 'bg-[#FEE2E2] text-[#B91C1C]';
            const concLabel =
              a.conclusion === 'PASS'
                ? 'Đạt chuẩn'
                : a.conclusion === 'CONDITIONAL'
                  ? 'Đạt có điều kiện'
                  : 'Không đạt';
            return (
              <article
                key={a.id}
                className="fo-card-3d-lift animate-fo-3d-enter rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
                style={{ '--stagger-i': aIdx } as CSSProperties}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-950">
                        {a.auditCode}
                      </span>
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-700">
                        {a.auditType === 'SURPRISE' ? 'Đột xuất' : 'Định kỳ'}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${concStyle}`}>
                        {concLabel} ({a.totalScore}/{a.maxScore} điểm)
                      </span>
                    </div>
                    <h4 className="mt-1 text-sm font-bold text-slate-950">{a.schoolName}</h4>
                    <p className="text-xs text-slate-600 tabular-nums">
                      Ngày kiểm tra: {formatDateVN(a.auditDate)} • Trưởng đoàn: {a.inspectorName}
                    </p>
                  </div>
                  {a.correctiveStatus === 'OPEN' && canResolveCorrective ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleResolveCorrective(a)}
                      className="fo-press-fx inline-flex items-center gap-1 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Xác nhận đã khắc phục</span>
                    </button>
                  ) : null}
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {a.checklist.map((item, idx) => (
                    <div
                      key={`${a.id}-${idx}`}
                      className="flex items-start justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900">{item.criterion}</p>
                        {item.note ? <p className="text-[11px] text-slate-600">{item.note}</p> : null}
                      </div>
                      <span className="shrink-0 font-bold tabular-nums text-slate-900">
                        {item.score}/{item.maxScore}
                      </span>
                    </div>
                  ))}
                </div>

                {a.correctiveStatus !== 'NONE' ? (
                  <div
                    className={`rounded-lg border px-3 py-2 text-xs ${
                      a.correctiveStatus === 'OPEN'
                        ? 'border-amber-200 bg-amber-50 text-[#92400E]'
                        : 'border-emerald-200 bg-emerald-50 text-[#14532D]'
                    }`}
                  >
                    <strong>
                      {a.correctiveStatus === 'OPEN'
                        ? 'Cần khắc phục:'
                        : 'Đã khắc phục xong:'}
                    </strong>{' '}
                    {a.correctiveNote ?? 'Theo kết luận biên bản.'}
                    {a.correctiveDeadline && a.correctiveStatus === 'OPEN'
                      ? ` (Hạn: ${formatDateVN(a.correctiveDeadline)})`
                      : ''}
                  </div>
                ) : null}
              </article>
            );
          })}
        </div>
      )}

      {/* Modal: Add Compliance Doc */}
      <Modal
        open={docModalOpen}
        onOpenChange={setDocModalOpen}
        title="Thêm hồ sơ pháp lý / Khám sức khỏe"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveDoc} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <select
              value={docType}
              onChange={(e) =>
                setDocType(e.target.value as ComplianceDocumentRecord['docType'])
              }
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="ATTP_CERT">Giấy chứng nhận ATTP</option>
              <option value="CONTRACT">Hợp đồng cung ứng</option>
              <option value="STAFF_HEALTH">Giấy khám sức khỏe</option>
              <option value="STAFF_TRAINING">Tập huấn kiến thức ATTP</option>
            </select>
            {!currentUser.schoolId ? (
              <select
                value={docSchoolId}
                onChange={(e) => setDocSchoolId(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            ) : null}
          </div>
          <input
            type="text"
            value={docTitle}
            onChange={(e) => setDocTitle(e.target.value)}
            placeholder="Tên giấy tờ *"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <input
              type="text"
              value={docNumber}
              onChange={(e) => setDocNumber(e.target.value)}
              placeholder="Số hiệu văn bản *"
              className="rounded-lg border border-slate-300 px-3 py-2 font-mono text-sm"
            />
            <input
              type="text"
              value={docHolder}
              onChange={(e) => setDocHolder(e.target.value)}
              placeholder="Chủ thể / Tên nhân viên"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Ngày cấp</label>
              <input
                type="date"
                value={issuedDate}
                onChange={(e) => setIssuedDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Ngày hết hạn</label>
              <input
                type="date"
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
              />
            </div>
          </div>
          <div className="flex items-center gap-2">
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100">
              {uploading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
              )}
              <span>Đính kèm PDF/ảnh (Bảo mật)</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,application/pdf"
                onChange={(e) => void handleUploadDoc(e)}
                className="sr-only"
              />
            </label>
            {docAttachmentUrl ? (
              <span className="text-xs font-semibold text-[#15803D]">Đã tải tệp</span>
            ) : null}
          </div>
          <textarea
            rows={2}
            value={docNotes}
            onChange={(e) => setDocNotes(e.target.value)}
            placeholder="Ghi chú thêm"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setDocModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy || uploading}
              className="rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white"
            >
              Lưu hồ sơ
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Create Inspection Audit */}
      <Modal
        open={auditModalOpen}
        onOpenChange={setAuditModalOpen}
        title="Lập biên bản thanh tra trường học"
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveAudit} className="space-y-3.5">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <select
              value={auditSchoolId}
              onChange={(e) => setAuditSchoolId(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={auditType}
              onChange={(e) => setAuditType(e.target.value as 'PERIODIC' | 'SURPRISE')}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="PERIODIC">Kiểm tra định kỳ</option>
              <option value="SURPRISE">Kiểm tra đột xuất</option>
            </select>
            <input
              type="date"
              value={auditDate}
              onChange={(e) => setAuditDate(e.target.value)}
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
            />
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-bold text-slate-800">
              Chấm điểm tiêu chí (tự động xếp loại Đạt ≥ 85% / Có điều kiện ≥ 65%)
            </p>
            {checklist.map((item, idx) => (
              <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-12 sm:items-center">
                <span className="text-xs font-medium text-slate-800 sm:col-span-6">
                  {item.criterion}
                </span>
                <input
                  type="number"
                  min={0}
                  max={item.maxScore}
                  value={item.score}
                  onChange={(e) =>
                    setChecklist((prev) =>
                      prev.map((c, i) => {
                        if (i !== idx) return c;
                        const raw = Number(e.target.value);
                        const clamped = Number.isFinite(raw)
                          ? Math.max(0, Math.min(c.maxScore, raw))
                          : 0;
                        return { ...c, score: clamped };
                      }),
                    )
                  }
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs tabular-nums sm:col-span-2"
                />
                <input
                  type="text"
                  value={item.note ?? ''}
                  onChange={(e) =>
                    setChecklist((prev) =>
                      prev.map((c, i) => (i === idx ? { ...c, note: e.target.value } : c)),
                    )
                  }
                  placeholder="Ghi chú"
                  className="rounded border border-slate-300 bg-white px-2 py-1 text-xs sm:col-span-4"
                />
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-600">
                Hạn khắc phục (nếu có)
              </label>
              <input
                type="date"
                value={correctiveDeadline}
                onChange={(e) => setCorrectiveDeadline(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">
                Kiến nghị / Yêu cầu khắc phục
              </label>
              <input
                type="text"
                value={correctiveNote}
                onChange={(e) => setCorrectiveNote(e.target.value)}
                placeholder="VD: Bổ sung tem truy xuất kho rau..."
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAuditModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white"
            >
              Lưu biên bản
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={docToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setDocToDelete(null);
        }}
        title="Xác nhận xóa hồ sơ pháp lý"
        description="Bạn chắc chắn muốn xóa vĩnh viễn hồ sơ này?"
        targetLabel={docToDelete?.title}
        busy={busy}
        onConfirm={handleDeleteDoc}
      />
    </div>
  );
}
