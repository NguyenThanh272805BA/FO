import {
  CheckCircle2,
  ClipboardCheck,
  Clock,
  FlaskConical,
  Loader2,
  Plus,
  Printer,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/DialogPrimitives';
import {
  OfficialPrintHeader,
  OfficialPrintSignatures,
} from '@/components/ui/OfficialPrintHeader';
import { useToast } from '@/components/ui/ToastProvider';
import { formatDateTimeVN, formatDateVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { FoodSampleRecord, KitchenInspectionRecord } from '@/types/api';
import type { FoodBatch } from '@/types/batch';
import type { MealDish } from '@/types/menu';

interface KitchenCompliancePanelsProps {
  schoolId: string;
  selectedDate: string;
  menuId?: string | null;
  batches: readonly FoodBatch[];
  dishes: readonly MealDish[];
  canEdit: boolean;
}

const STEP_LABELS: Record<1 | 2 | 3, { short: string; title: string; desc: string }> = {
  1: {
    short: 'Bước 1',
    title: 'Kiểm tra trước khi chế biến (Nguyên liệu đầu vào)',
    desc: 'Kiểm tra nguồn gốc, chứng từ, hạn dùng, nhiệt độ bảo quản và cảm quan nguyên liệu.',
  },
  2: {
    short: 'Bước 2',
    title: 'Kiểm tra trong quá trình chế biến',
    desc: 'Kiểm soát vệ sinh khu sơ chế sống–chín, dụng cụ, nhân sự và nhiệt độ tâm món ≥ 75°C.',
  },
  3: {
    short: 'Bước 3',
    title: 'Kiểm tra trước khi ăn & chia suất',
    desc: 'Đánh giá cảm quan thành phẩm, vệ sinh khay chia suất và thời gian hoàn tất chế biến.',
  },
};

export function KitchenCompliancePanels({
  schoolId,
  selectedDate,
  menuId,
  batches,
  dishes,
  canEdit,
}: KitchenCompliancePanelsProps) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [inspections, setInspections] = useState<readonly KitchenInspectionRecord[]>([]);
  const [samples, setSamples] = useState<readonly FoodSampleRecord[]>([]);

  // Inspection Modal
  const [inspModalOpen, setInspModalOpen] = useState(false);
  const [stepNumber, setStepNumber] = useState<1 | 2 | 3>(1);
  const [batchId, setBatchId] = useState('');
  const [dishName, setDishName] = useState('');
  const [checkTime, setCheckTime] = useState('06:30');
  const [sensoryResult, setSensoryResult] = useState<'PASS' | 'FAIL'>('PASS');
  const [hygieneStatus, setHygieneStatus] = useState<'PASS' | 'FAIL'>('PASS');
  const [tempC, setTempC] = useState('4.0');
  const [approverName, setApproverName] = useState('');
  const [inspNotes, setInspNotes] = useState('');

  // Sample Modal
  const [sampleModalOpen, setSampleModalOpen] = useState(false);
  const [sampleDishName, setSampleDishName] = useState('');
  const [samplePeriod, setSamplePeriod] = useState<'Bữa trưa' | 'Bữa phụ chiều'>('Bữa trưa');
  const [weightGrams, setWeightGrams] = useState('150');
  const [sealCode, setSealCode] = useState('');
  const [cabinetTempC, setCabinetTempC] = useState('3.8');
  const [sampleNotes, setSampleNotes] = useState('');

  const [busy, setBusy] = useState(false);
  const [inspectionToDelete, setInspectionToDelete] =
    useState<KitchenInspectionRecord | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [inspList, sampleList] = await Promise.all([
        foodSupplyService.listKitchenInspections({ schoolId, date: selectedDate }),
        foodSupplyService.listFoodSamples({ schoolId, date: selectedDate }),
      ]);
      setInspections(inspList);
      setSamples(sampleList);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể tải Sổ kiểm thực & Lưu mẫu 24h.',
      );
    } finally {
      setLoading(false);
    }
  }, [schoolId, selectedDate]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const openNewInspection = (step: 1 | 2 | 3) => {
    setStepNumber(step);
    setCheckTime(step === 1 ? '06:30' : step === 2 ? '09:30' : '10:50');
    setTempC(step === 1 ? '3.5' : step === 2 ? '90.0' : '68.0');
    setBatchId('');
    setDishName(dishes[0]?.name ?? '');
    setSensoryResult('PASS');
    setHygieneStatus('PASS');
    setInspNotes('');
    setInspModalOpen(true);
  };

  const openNewSample = () => {
    const dtCompact = selectedDate.replace(/-/g, '').slice(4);
    const nextIdx = String(samples.length + 1).padStart(2, '0');
    setSampleDishName(dishes[samples.length]?.name ?? dishes[0]?.name ?? '');
    setSamplePeriod(dishes[samples.length]?.mealPeriod ?? 'Bữa trưa');
    setWeightGrams('150');
    setSealCode(`LM-${dtCompact}-${nextIdx}`);
    setCabinetTempC('3.8');
    setSampleNotes('Hộp inox tiệt trùng, niêm phong giấy có chữ ký Bếp trưởng và Y tế.');
    setSampleModalOpen(true);
  };

  const handleSaveInspection = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (inspNotes.trim().length < 3) {
      showToast('Vui lòng nhập nhận xét kiểm thực tối thiểu 3 ký tự.', 'error');
      return;
    }
    setBusy(true);
    try {
      await foodSupplyService.createKitchenInspection({
        schoolId,
        menuId: menuId ?? null,
        inspectionDate: selectedDate,
        stepNumber,
        batchId: batchId || null,
        dishName: dishName.trim() || null,
        checkTime,
        sensoryResult,
        tempC: tempC.trim() ? Number(tempC) : null,
        hygieneStatus,
        notes: inspNotes.trim(),
        approverName: approverName.trim() || null,
      });
      showToast(`Đã ghi nhận Bước ${stepNumber} vào Sổ Kiểm thực 3 bước.`, 'success');
      setInspModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi lưu phiếu kiểm thực.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteInspection = async () => {
    if (!inspectionToDelete) return;
    setBusy(true);
    try {
      await foodSupplyService.deleteKitchenInspection(inspectionToDelete.id);
      showToast('Đã xóa dòng ghi sổ kiểm thực.', 'info');
      setInspectionToDelete(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa phiếu.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveSample = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!sampleDishName.trim() || !sealCode.trim()) {
      showToast('Vui lòng nhập tên món và mã niêm phong mẫu lưu.', 'error');
      return;
    }
    setBusy(true);
    try {
      await foodSupplyService.createFoodSample({
        schoolId,
        menuId: menuId ?? null,
        sampleDate: selectedDate,
        dishName: sampleDishName.trim(),
        mealPeriod: samplePeriod,
        weightGrams: Math.max(50, Number(weightGrams) || 150),
        sealCode: sealCode.trim(),
        cabinetTempC: cabinetTempC.trim() ? Number(cabinetTempC) : 3.8,
        notes: sampleNotes.trim() || null,
      });
      showToast(`Đã niêm phong mẫu lưu 24h (${sealCode.trim()}).`, 'success');
      setSampleModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi lưu mẫu thực phẩm.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleUpdateSampleStatus = async (
    sample: FoodSampleRecord,
    status: 'DESTROYED' | 'INCIDENT_HELD',
  ) => {
    setBusy(true);
    try {
      await foodSupplyService.updateFoodSampleStatus(sample.id, {
        status,
        notes:
          status === 'DESTROYED'
            ? 'Đã đủ 24 giờ, không ghi nhận sự cố sức khỏe học sinh, tiến hành hủy mẫu.'
            : 'Niêm phong giữ mẫu phục vụ thanh tra / xét nghiệm sự cố.',
      });
      showToast(
        status === 'DESTROYED'
          ? `Đã xác nhận hủy mẫu ${sample.sealCode} sau 24h.`
          : `Đã chuyển mẫu ${sample.sealCode} sang chế độ NIÊM PHONG SỰ CỐ.`,
        status === 'DESTROYED' ? 'success' : 'info',
      );
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi cập nhật trạng thái mẫu.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <TableSkeleton rows={4} />;
  if (error) return <ErrorState message={error} onRetry={() => void loadData()} />;

  const doneSteps = new Set(inspections.map((i) => i.stepNumber));

  return (
    <div className="space-y-6">
      <OfficialPrintHeader
        title="Sổ kiểm thực ba bước & theo dõi lưu mẫu thức ăn 24 giờ"
        subtitle={`Theo Quyết định 1246/QĐ-BYT của Bộ Y tế — Ngày ${formatDateVN(selectedDate)}`}
        documentCode="SKT-1246-BYT"
        reportDate={selectedDate}
      />

      {/* Section 1: Sổ Kiểm thực 3 bước theo QĐ 1246/QĐ-BYT */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5">
          <div>
            <div className="flex items-center gap-2">
              <ClipboardCheck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-950">
                Sổ Kiểm thực 3 bước (QĐ 1246/QĐ-BYT) — Ngày {formatDateVN(selectedDate)}
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Hoàn thành {doneSteps.size}/3 bước kiểm thực bắt buộc của Bộ Y tế.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>In sổ chuẩn Bộ Y tế</span>
            </button>
            {canEdit ? (
              <button
                type="button"
                onClick={() =>
                  openNewInspection(
                    !doneSteps.has(1) ? 1 : !doneSteps.has(2) ? 2 : 3,
                  )
                }
                className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Ghi sổ kiểm thực</span>
              </button>
            ) : null}
          </div>
        </div>

        {/* 3-Step Visual Stepper */}
        <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-slate-50/70 p-4 md:grid-cols-3">
          {([1, 2, 3] as const).map((step) => {
            const stepItems = inspections.filter((i) => i.stepNumber === step);
            const hasFail = stepItems.some(
              (i) => i.sensoryResult === 'FAIL' || i.hygieneStatus === 'FAIL',
            );
            const isDone = stepItems.length > 0;
            return (
              <div
                key={step}
                className={`flex flex-col justify-between rounded-xl border p-3.5 ${
                  hasFail
                    ? 'border-red-200 bg-red-50/70'
                    : isDone
                      ? 'border-emerald-200 bg-[#DCFCE7]/40'
                      : 'border-slate-200 bg-white'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        hasFail
                          ? 'bg-red-100 text-[#B91C1C]'
                          : isDone
                            ? 'bg-[#DCFCE7] text-[#15803D]'
                            : 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {STEP_LABELS[step].short}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-600 tabular-nums">
                      {isDone ? `${stepItems.length} phiếu` : 'Chưa ghi'}
                    </span>
                  </div>
                  <p className="mt-1.5 text-xs font-bold text-slate-950 leading-snug">
                    {STEP_LABELS[step].title}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-600 leading-snug">
                    {STEP_LABELS[step].desc}
                  </p>
                </div>
                {canEdit ? (
                  <button
                    type="button"
                    onClick={() => openNewInspection(step)}
                    className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    + Ghi {STEP_LABELS[step].short}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Inspection Table */}
        {inspections.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="Chưa có bản ghi kiểm thực cho ngày này"
              description="Ghi nhận đủ 3 bước kiểm thực (trước chế biến, trong chế biến, trước khi ăn) để sẵn sàng cho thanh tra VSATTP."
              actionLabel={canEdit ? 'Ghi Bước 1 ngay' : undefined}
              onAction={canEdit ? () => openNewInspection(1) : undefined}
            />
          </div>
        ) : (
          <>
            {/* Mobile Card View (< md) */}
            <div className="divide-y divide-slate-100 md:hidden">
              {inspections.map((item) => (
                <article key={item.id} className="space-y-2 p-4 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 font-bold text-slate-900">
                        Bước {item.stepNumber}
                      </span>
                      <span className="font-semibold text-slate-700 tabular-nums">
                        {item.checkTime}
                      </span>
                    </div>
                    {canEdit ? (
                      <button
                        type="button"
                        disabled={busy}
                        aria-label="Xóa phiếu kiểm thực"
                        onClick={() => setInspectionToDelete(item)}
                        className="rounded-md border border-red-200 p-1.5 text-[#B91C1C] hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                  <div>
                    <p className="font-bold text-slate-950 break-words">
                      {item.dishName ?? 'Kiểm tra tổng thể khu bếp'}
                    </p>
                    {item.batchCode ? (
                      <span className="mt-0.5 inline-block rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#15803D]">
                        Lô {item.batchCode}
                      </span>
                    ) : null}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        item.sensoryResult === 'PASS'
                          ? 'bg-[#DCFCE7] text-[#15803D]'
                          : 'bg-[#FEE2E2] text-[#B91C1C]'
                      }`}
                    >
                      Cảm quan: {item.sensoryResult === 'PASS' ? 'Đạt' : 'Không đạt'}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                        item.hygieneStatus === 'PASS'
                          ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                          : 'bg-[#FEE2E2] text-[#B91C1C]'
                      }`}
                    >
                      Vệ sinh: {item.hygieneStatus === 'PASS' ? 'Đạt' : 'Chưa đạt'}
                    </span>
                    {item.tempC !== null ? (
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-800 tabular-nums">
                        {item.tempC}°C
                      </span>
                    ) : null}
                  </div>
                  <p className="text-slate-700 break-words leading-snug">{item.notes}</p>
                  <p className="text-[11px] text-slate-500">
                    Người kiểm: <strong className="text-slate-800">{item.inspectorName}</strong>
                    {item.approverName ? ` • Duyệt: ${item.approverName}` : ''}
                  </p>
                </article>
              ))}
            </div>

            {/* Desktop Table View (>= md) */}
            <div className="hidden overflow-x-auto md:block">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 text-[11px] font-bold uppercase tracking-wide text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Bước & Giờ</th>
                    <th className="px-4 py-2.5">Đối tượng kiểm tra</th>
                    <th className="px-4 py-2.5">Nhiệt độ & Cảm quan</th>
                    <th className="px-4 py-2.5">Nhận xét & Người ký</th>
                    {canEdit ? <th className="px-4 py-2.5 text-right print:hidden">Xóa</th> : null}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {inspections.map((item) => (
                    <tr key={item.id} className="align-top hover:bg-slate-50/70">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span className="inline-block rounded-full bg-slate-100 px-2 py-0.5 font-bold text-slate-900">
                          Bước {item.stepNumber}
                        </span>
                        <p className="mt-1 font-semibold text-slate-700 tabular-nums">
                          {item.checkTime}
                        </p>
                      </td>
                      <td className="px-4 py-3 min-w-[180px]">
                        <p className="font-semibold text-slate-950 break-words">
                          {item.dishName ?? 'Kiểm tra tổng thể khu bếp'}
                        </p>
                        {item.batchCode ? (
                          <span className="mt-0.5 inline-block rounded bg-emerald-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[#15803D]">
                            Lô {item.batchCode}
                          </span>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              item.sensoryResult === 'PASS'
                                ? 'bg-[#DCFCE7] text-[#15803D]'
                                : 'bg-[#FEE2E2] text-[#B91C1C]'
                            }`}
                          >
                            Cảm quan: {item.sensoryResult === 'PASS' ? 'Đạt' : 'Không đạt'}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${
                              item.hygieneStatus === 'PASS'
                                ? 'bg-[#DBEAFE] text-[#1D4ED8]'
                                : 'bg-[#FEE2E2] text-[#B91C1C]'
                            }`}
                          >
                            Vệ sinh: {item.hygieneStatus === 'PASS' ? 'Đạt' : 'Chưa đạt'}
                          </span>
                        </div>
                        {item.tempC !== null ? (
                          <p className="mt-1 font-semibold text-slate-800 tabular-nums">
                            Nhiệt độ đo: {item.tempC}°C
                          </p>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 min-w-[220px]">
                        <p className="text-slate-800 break-words leading-snug">{item.notes}</p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Người kiểm: <strong className="text-slate-800">{item.inspectorName}</strong>
                          {item.approverName ? ` • Duyệt: ${item.approverName}` : ''}
                        </p>
                      </td>
                      {canEdit ? (
                        <td className="px-4 py-3 text-right print:hidden">
                          <button
                            type="button"
                            disabled={busy}
                            aria-label="Xóa phiếu kiểm thực"
                            onClick={() => setInspectionToDelete(item)}
                            className="rounded-md border border-red-200 p-1.5 text-[#B91C1C] hover:bg-red-50"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </td>
                      ) : null}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Section 2: Sổ Lưu mẫu thức ăn 24 giờ theo từng món */}
      <section className="rounded-2xl border border-slate-200 bg-white overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-4 py-3.5 sm:px-5">
          <div>
            <div className="flex items-center gap-2">
              <FlaskConical className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-950">
                Sổ Lưu mẫu thức ăn 24 giờ theo từng món ({samples.length} mẫu)
              </h3>
            </div>
            <p className="mt-0.5 text-xs text-slate-600">
              Quy chuẩn QĐ 1246/QĐ-BYT: Thức ăn đặc ≥ 100g, canh/chất lỏng ≥ 150ml, bảo quản 2°C–8°C đủ 24 giờ.
            </p>
          </div>
          {canEdit ? (
            <button
              type="button"
              onClick={openNewSample}
              className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Niêm phong mẫu lưu mới</span>
            </button>
          ) : null}
        </div>

        {samples.length === 0 ? (
          <div className="p-5">
            <EmptyState
              title="Chưa có mẫu lưu 24 giờ cho ngày này"
              description="Lập mẫu niêm phong cho từng món trong bữa trưa và bữa phụ chiều trước khi chia suất cho học sinh."
              actionLabel={canEdit ? 'Tạo mẫu lưu đầu tiên' : undefined}
              onAction={canEdit ? openNewSample : undefined}
            />
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 p-4 md:grid-cols-2 xl:grid-cols-3">
            {samples.map((smp) => {
              const isUnderWeight = smp.weightGrams < 100;
              const statusStyle =
                smp.status === 'DESTROYED'
                  ? 'bg-slate-100 text-slate-700'
                  : smp.status === 'INCIDENT_HELD'
                    ? 'bg-[#FEE2E2] text-[#B91C1C]'
                    : 'bg-[#DCFCE7] text-[#15803D]';
              const statusText =
                smp.status === 'DESTROYED'
                  ? 'Đã hủy sau 24h'
                  : smp.status === 'INCIDENT_HELD'
                    ? 'Giữ mẫu sự cố'
                    : 'Đang niêm phong 24h';

              return (
                <article
                  key={smp.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-4 space-y-3"
                >
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-950">
                        {smp.sealCode}
                      </span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${statusStyle}`}>
                        {statusText}
                      </span>
                    </div>

                    <div>
                      <span className="text-[11px] font-semibold text-[#15803D]">
                        {smp.mealPeriod}
                      </span>
                      <h4 className="text-sm font-bold text-slate-950 break-words leading-snug">
                        {smp.dishName}
                      </h4>
                    </div>

                    <div className="grid grid-cols-2 gap-2 rounded-lg border border-slate-200 bg-white p-2.5 text-xs tabular-nums">
                      <div>
                        <span className="text-slate-500">Khối lượng</span>
                        <p className={`font-bold ${isUnderWeight ? 'text-[#B91C1C]' : 'text-slate-950'}`}>
                          {smp.weightGrams} g/ml
                        </p>
                      </div>
                      <div>
                        <span className="text-slate-500">Tủ mẫu</span>
                        <p className="font-bold text-[#1D4ED8]">{smp.cabinetTempC ?? 3.8}°C</p>
                      </div>
                    </div>

                    <div className="space-y-1 text-[11px] text-slate-600 tabular-nums">
                      <p className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5 shrink-0 text-[#15803D]" aria-hidden="true" />
                        <span>Niêm phong: {formatDateTimeVN(smp.sealedAt)}</span>
                      </p>
                      <p>Hạn hủy (24h): {formatDateTimeVN(smp.destroyDueAt)}</p>
                      <p>Người lưu: <strong className="text-slate-800">{smp.sealedBy}</strong></p>
                      {smp.destroyedAt ? (
                        <p className="text-slate-700">
                          Đã hủy lúc {formatDateTimeVN(smp.destroyedAt)} bởi {smp.destroyedBy}
                        </p>
                      ) : null}
                      {smp.notes ? (
                        <p className="pt-1 text-slate-700 break-words">{smp.notes}</p>
                      ) : null}
                    </div>
                  </div>

                  {canEdit && smp.status === 'SEALED' ? (
                    <div className="flex flex-wrap gap-2 border-t border-slate-200 pt-3">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleUpdateSampleStatus(smp, 'DESTROYED')}
                        className="fo-press-fx flex-1 inline-flex items-center justify-center gap-1 rounded-lg bg-[#15803D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Hủy mẫu sau 24h</span>
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void handleUpdateSampleStatus(smp, 'INCIDENT_HELD')}
                        className="fo-press-fx inline-flex items-center justify-center gap-1 rounded-lg border border-red-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-red-50"
                      >
                        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Giữ mẫu</span>
                      </button>
                    </div>
                  ) : null}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Modal: Ghi Sổ Kiểm thực 3 bước */}
      <Modal
        open={inspModalOpen}
        onOpenChange={setInspModalOpen}
        title={`Ghi Sổ Kiểm thực — ${STEP_LABELS[stepNumber].short}`}
        description={STEP_LABELS[stepNumber].title}
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveInspection} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Bước kiểm thực</label>
              <select
                value={stepNumber}
                onChange={(e) => setStepNumber(Number(e.target.value) as 1 | 2 | 3)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value={1}>Bước 1 — Trước chế biến</option>
                <option value={2}>Bước 2 — Trong chế biến</option>
                <option value={3}>Bước 3 — Trước khi ăn</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Giờ kiểm tra</label>
              <input
                type="time"
                value={checkTime}
                onChange={(e) => setCheckTime(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Nhiệt độ đo (°C)</label>
              <input
                type="number"
                step="0.1"
                value={tempC}
                onChange={(e) => setTempC(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Tên món ăn / Nhóm nguyên liệu
              </label>
              <input
                type="text"
                value={dishName}
                onChange={(e) => setDishName(e.target.value)}
                placeholder="VD: Thịt thăn rim & Canh bí đỏ"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Gắn mã lô nguyên liệu (tùy chọn)
              </label>
              <select
                value={batchId}
                onChange={(e) => setBatchId(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="">-- Không gắn lô cụ thể --</option>
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.batchCode} — {b.foodName}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Đánh giá cảm quan</label>
              <select
                value={sensoryResult}
                onChange={(e) => setSensoryResult(e.target.value as 'PASS' | 'FAIL')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="PASS">Đạt yêu cầu</option>
                <option value="FAIL">Không đạt</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Vệ sinh bếp/dụng cụ</label>
              <select
                value={hygieneStatus}
                onChange={(e) => setHygieneStatus(e.target.value as 'PASS' | 'FAIL')}
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="PASS">Đạt chuẩn</option>
                <option value="FAIL">Chưa đạt</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Người giám sát / ký duyệt</label>
              <input
                type="text"
                value={approverName}
                onChange={(e) => setApproverName(e.target.value)}
                placeholder="VD: Y tế học đường"
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Nội dung nhận xét kiểm thực <span className="text-[#B91C1C]">*</span>
            </label>
            <textarea
              rows={2}
              value={inspNotes}
              onChange={(e) => setInspNotes(e.target.value)}
              placeholder="VD: Nguyên liệu tươi sạch, nhiệt độ tâm món đạt 88°C, dụng cụ chia ăn tiệt trùng..."
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setInspModalOpen(false)}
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
              <span>Lưu vào Sổ Kiểm thực</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Tạo mẫu lưu 24 giờ */}
      <Modal
        open={sampleModalOpen}
        onOpenChange={setSampleModalOpen}
        title="Niêm phong mẫu lưu thức ăn 24 giờ"
        description="Tự động tính hạn hủy sau 24 giờ kể từ thời điểm niêm phong."
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveSample} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Tên món ăn cần lưu mẫu <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              type="text"
              value={sampleDishName}
              onChange={(e) => setSampleDishName(e.target.value)}
              placeholder="VD: Thịt thăn rim mắm nhĩ & Cơm gạo ST25"
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Bữa ăn</label>
              <select
                value={samplePeriod}
                onChange={(e) =>
                  setSamplePeriod(e.target.value as 'Bữa trưa' | 'Bữa phụ chiều')
                }
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="Bữa trưa">Bữa trưa</option>
                <option value="Bữa phụ chiều">Bữa phụ chiều</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Mã niêm phong <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                type="text"
                value={sealCode}
                onChange={(e) => setSealCode(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 font-mono text-base sm:text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Khối lượng mẫu (g hoặc ml) *
              </label>
              <input
                type="number"
                min="50"
                value={weightGrams}
                onChange={(e) => setWeightGrams(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Nhiệt độ tủ mẫu (°C)
              </label>
              <input
                type="number"
                step="0.1"
                value={cabinetTempC}
                onChange={(e) => setCabinetTempC(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">Ghi chú niêm phong</label>
            <textarea
              rows={2}
              value={sampleNotes}
              onChange={(e) => setSampleNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setSampleModalOpen(false)}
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
              <span>Xác nhận niêm phong</span>
            </button>
          </div>
        </form>
      </Modal>

      <OfficialPrintSignatures />

      <ConfirmDialog
        open={inspectionToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setInspectionToDelete(null);
        }}
        title="Xác nhận xóa dòng kiểm thực"
        description="Hành động này sẽ gỡ bản ghi khỏi Sổ kiểm thực 3 bước của ngày đã chọn và không thể hoàn tác."
        targetLabel={
          inspectionToDelete
            ? `Bước ${inspectionToDelete.stepNumber} (${inspectionToDelete.checkTime}) — ${inspectionToDelete.dishName ?? 'Kiểm tra tổng thể khu bếp'}`
            : undefined
        }
        busy={busy}
        onConfirm={() => handleConfirmDeleteInspection()}
      />
    </div>
  );
}
