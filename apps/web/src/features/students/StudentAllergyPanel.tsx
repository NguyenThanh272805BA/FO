import {
  AlertTriangle,
  Edit3,
  GraduationCap,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/DialogPrimitives';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { useToast } from '@/components/ui/ToastProvider';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { PaginatedResult } from '@/types/api';
import type { MenuAllergyAlert, StudentRecord } from '@/types/menu';
import { StudentImportModal } from './StudentImportModal';

const COMMON_ALLERGENS = [
  'Hải sản',
  'Sữa bò',
  'Đậu phộng',
  'Trứng gà',
  'Đậu nành',
  'Gluten',
] as const;

interface StudentAllergyPanelProps {
  schoolId: string;
  canManage: boolean;
  allergyAlerts?: readonly MenuAllergyAlert[];
}

export function StudentAllergyPanel({
  schoolId,
  canManage,
  allergyAlerts = [],
}: StudentAllergyPanelProps) {
  const { showToast } = useToast();
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<PaginatedResult<StudentRecord> | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<StudentRecord | null>(null);
  const [studentCode, setStudentCode] = useState('');
  const [fullName, setFullName] = useState('');
  const [className, setClassName] = useState('');
  const [gradeGroup, setGradeGroup] = useState('Khối 1 – 5 (Bán trú)');
  const [selectedAllergens, setSelectedAllergens] = useState<string[]>([]);
  const [customAllergen, setCustomAllergen] = useState('');
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [busy, setBusy] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [studentToDelete, setStudentToDelete] = useState<StudentRecord | null>(null);

  const loadStudents = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await foodSupplyService.listStudents({
        schoolId,
        search,
        page,
        pageSize: 8,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải danh sách học sinh.');
    } finally {
      setLoading(false);
    }
  }, [schoolId, search, page]);

  useEffect(() => {
    void loadStudents();
  }, [loadStudents]);

  const openCreate = () => {
    setEditing(null);
    setStudentCode('');
    setFullName('');
    setClassName('');
    setGradeGroup('Khối 1 – 5 (Bán trú)');
    setSelectedAllergens([]);
    setCustomAllergen('');
    setDietaryNotes('');
    setModalOpen(true);
  };

  const openEdit = (stu: StudentRecord) => {
    setEditing(stu);
    setStudentCode(stu.studentCode);
    setFullName(stu.fullName);
    setClassName(stu.className);
    setGradeGroup(stu.gradeGroup);
    setSelectedAllergens([...stu.allergens]);
    setCustomAllergen('');
    setDietaryNotes(stu.dietaryNotes ?? '');
    setModalOpen(true);
  };

  const toggleAllergen = (item: string) => {
    setSelectedAllergens((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item],
    );
  };

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const extra = customAllergen
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const mergedAllergens = [...new Set([...selectedAllergens, ...extra])];

    if (!fullName.trim() || !className.trim() || (!editing && !studentCode.trim())) {
      showToast('Vui lòng nhập đầy đủ mã học sinh, họ tên và lớp học.', 'error');
      return;
    }

    setBusy(true);
    try {
      if (editing) {
        await foodSupplyService.updateStudent(editing.id, {
          fullName: fullName.trim(),
          className: className.trim(),
          gradeGroup: gradeGroup.trim(),
          parentUserId: editing.parentUserId,
          allergens: mergedAllergens,
          dietaryNotes: dietaryNotes.trim() || null,
        });
        showToast(`Đã cập nhật hồ sơ dị ứng học sinh ${fullName.trim()}.`, 'success');
      } else {
        await foodSupplyService.createStudent({
          studentCode: studentCode.trim().toUpperCase(),
          fullName: fullName.trim(),
          schoolId,
          className: className.trim(),
          gradeGroup: gradeGroup.trim(),
          allergens: mergedAllergens,
          dietaryNotes: dietaryNotes.trim() || null,
        });
        showToast(`Đã thêm hồ sơ học sinh ${fullName.trim()}.`, 'success');
      }
      setModalOpen(false);
      await loadStudents();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi lưu hồ sơ học sinh.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!studentToDelete) return;
    setBusy(true);
    try {
      await foodSupplyService.deleteStudent(studentToDelete.id);
      showToast(`Đã xóa hồ sơ học sinh ${studentToDelete.fullName}.`, 'info');
      setStudentToDelete(null);
      await loadStudents();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa học sinh.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      {allergyAlerts.length > 0 ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/90 p-4 text-xs text-[#92400E] space-y-2">
          <div className="flex items-center gap-2 font-bold text-[#B45309]">
            <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>
              Cảnh báo dị ứng thực đơn ngày ({allergyAlerts.length} lưu ý cần chuẩn bị suất riêng)
            </span>
          </div>
          <ul className="space-y-1">
            {allergyAlerts.map((a, idx) => (
              <li key={`${a.studentId}-${a.dishId}-${idx}`} className="break-words">
                • Em <strong>{a.studentName}</strong> (Lớp {a.className}) dị ứng{' '}
                <strong className="text-[#B91C1C]">{a.matchedAllergens.join(', ')}</strong> —
                trùng với món <strong>{a.dishName}</strong>.
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5">
          <div>
            <div className="flex items-center gap-2">
              <GraduationCap className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-950">
                Hồ sơ Học sinh & Theo dõi Dị ứng Thực phẩm
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Hệ thống tự động đối chiếu thực đơn hằng ngày với danh sách dị ứng để nhắc bếp chuẩn bị suất ăn riêng.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Tìm tên, mã HS, lớp..."
                className="w-48 rounded-lg border border-slate-300 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900"
              />
            </div>
            {canManage ? (
              <>
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#15803D] hover:bg-emerald-100"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Nhập Excel/CSV</span>
                </button>
                <button
                  type="button"
                  onClick={openCreate}
                  className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Thêm học sinh</span>
                </button>
              </>
            ) : null}
          </div>
        </div>

        {loading ? (
          <div className="p-4">
            <TableSkeleton rows={3} />
          </div>
        ) : error ? (
          <div className="p-4">
            <ErrorState message={error} onRetry={() => void loadStudents()} />
          </div>
        ) : !data || data.items.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="Chưa có hồ sơ học sinh phù hợp"
              description="Thêm hồ sơ học sinh bán trú và ghi nhận dị ứng thực phẩm để hệ thống tự động cảnh báo theo thực đơn."
              actionLabel={canManage ? 'Thêm học sinh' : undefined}
              onAction={canManage ? openCreate : undefined}
            />
          </div>
        ) : (
          <>
            {/* Mobile Card View (< md) */}
            <div className="divide-y divide-slate-100 md:hidden">
              {data.items.map((stu) => (
                <article key={stu.id} className="space-y-2.5 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-[11px] font-semibold text-slate-500">
                        {stu.studentCode}
                      </span>
                      <p className="text-sm font-bold text-slate-950 break-words">
                        {stu.fullName}
                      </p>
                      {stu.parentName ? (
                        <p className="text-[11px] text-slate-500">PH: {stu.parentName}</p>
                      ) : null}
                    </div>
                    <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-900">
                      Lớp {stu.className}
                    </span>
                  </div>
                  <div>
                    {stu.allergens.length === 0 ? (
                      <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
                        Không ghi nhận dị ứng
                      </span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {stu.allergens.map((al) => (
                          <span
                            key={al}
                            className="rounded-full border border-red-200 bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-bold text-[#B91C1C]"
                          >
                            {al}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  {stu.dietaryNotes ? (
                    <p className="text-slate-700 break-words">{stu.dietaryNotes}</p>
                  ) : null}
                  {canManage ? (
                    <div className="flex items-center justify-end gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => openEdit(stu)}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-semibold text-slate-800 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sửa hồ sơ</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        aria-label={`Xóa học sinh ${stu.fullName}`}
                        onClick={() => setStudentToDelete(stu)}
                        className="rounded-md border border-red-200 p-1.5 text-[#B91C1C] hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </article>
              ))}
            </div>

            {/* Desktop Table View (>= md) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Mã HS & Họ tên</th>
                    <th className="px-4 py-2.5">Lớp & Khối</th>
                    <th className="px-4 py-2.5">Dị ứng thực phẩm</th>
                    <th className="px-4 py-2.5">Ghi chú chế độ ăn</th>
                    {canManage ? <th className="px-4 py-2.5 text-right">Thao tác</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.items.map((stu) => (
                    <tr key={stu.id} className="align-top hover:bg-slate-50/70">
                      <td className="px-4 py-3 min-w-[160px]">
                        <span className="font-mono text-[11px] font-semibold text-slate-500">
                          {stu.studentCode}
                        </span>
                        <p className="font-bold text-slate-950 break-words">{stu.fullName}</p>
                        {stu.parentName ? (
                          <p className="text-[11px] text-slate-500">PH: {stu.parentName}</p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="rounded-md bg-slate-100 px-2 py-0.5 font-bold text-slate-900">
                          Lớp {stu.className}
                        </span>
                        <p className="mt-1 text-[11px] text-slate-600">{stu.gradeGroup}</p>
                      </td>
                      <td className="px-4 py-3 min-w-[180px]">
                        {stu.allergens.length === 0 ? (
                          <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
                            Không ghi nhận dị ứng
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {stu.allergens.map((al) => (
                              <span
                                key={al}
                                className="rounded-full border border-red-200 bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-bold text-[#B91C1C]"
                              >
                                {al}
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 min-w-[200px] text-slate-700 break-words leading-snug">
                        {stu.dietaryNotes ?? '—'}
                      </td>
                      {canManage ? (
                        <td className="px-4 py-3 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEdit(stu)}
                              className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 font-semibold text-slate-800 hover:bg-slate-50"
                            >
                              <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Sửa</span>
                            </button>
                            <button
                              type="button"
                              disabled={busy}
                              aria-label={`Xóa học sinh ${stu.fullName}`}
                              onClick={() => setStudentToDelete(stu)}
                              className="rounded-md border border-red-200 p-1 text-[#B91C1C] hover:bg-red-50"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={data.page}
              pageSize={data.pageSize}
              total={data.total}
              onPageChange={setPage}
              itemLabel="học sinh"
            />
          </>
        )}
      </section>

      {/* Create / Edit Student Modal */}
      <Modal
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={editing ? `Cập nhật học sinh ${editing.fullName}` : 'Thêm hồ sơ học sinh bán trú'}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Mã học sinh <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                type="text"
                disabled={Boolean(editing)}
                value={studentCode}
                onChange={(e) => setStudentCode(e.target.value)}
                placeholder="VD: HS-DD-0405"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-base sm:text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Họ và tên học sinh <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="VD: Phạm Minh Khôi"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Lớp <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                type="text"
                value={className}
                onChange={(e) => setClassName(e.target.value)}
                placeholder="VD: 3A2"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Khối bán trú</label>
              <input
                type="text"
                value={gradeGroup}
                onChange={(e) => setGradeGroup(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700">
              Chọn các nhóm thực phẩm gây dị ứng (nếu có)
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {COMMON_ALLERGENS.map((item) => {
                const active = selectedAllergens.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() => toggleAllergen(item)}
                    className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-red-300 bg-[#FEE2E2] text-[#B91C1C]'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={customAllergen}
              onChange={(e) => setCustomAllergen(e.target.value)}
              placeholder="Thêm dị ứng khác (cách nhau dấu phẩy, VD: Kiwi, Mè đen)..."
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Ghi chú chế độ ăn thay thế cho bếp
            </label>
            <textarea
              rows={2}
              value={dietaryNotes}
              onChange={(e) => setDietaryNotes(e.target.value)}
              placeholder="VD: Thay cá biển bằng thịt thăn băm, không dùng sữa tươi bò..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              <span>Lưu hồ sơ học sinh</span>
            </button>
          </div>
        </form>
      </Modal>

      <StudentImportModal
        open={importOpen}
        onOpenChange={setImportOpen}
        schoolId={schoolId}
        onImported={async () => {
          setPage(1);
          await loadStudents();
        }}
      />

      <ConfirmDialog
        open={studentToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setStudentToDelete(null);
        }}
        title="Xác nhận xóa hồ sơ học sinh"
        description="Hồ sơ học sinh và thông tin cảnh báo dị ứng đi kèm sẽ bị xóa khỏi danh sách bán trú."
        targetLabel={
          studentToDelete
            ? `${studentToDelete.studentCode} — ${studentToDelete.fullName} (Lớp ${studentToDelete.className})`
            : undefined
        }
        busy={busy}
        onConfirm={() => handleConfirmDelete()}
      />
    </div>
  );
}
