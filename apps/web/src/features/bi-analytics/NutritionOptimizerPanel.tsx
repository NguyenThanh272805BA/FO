import {
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/ToastProvider';
import { formatCurrencyVND, formatDateVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState } from '@/types/api';
import type {
  NutritionAgeTier,
  NutritionWeekAudit,
  OptimizeWeekResult,
} from '@/types/enterprise';
import type { SchoolRecord } from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

const COMMON_ALLERGENS = ['Hải sản', 'Đậu phộng', 'Sữa bò', 'Trứng gà', 'Đậu nành'];

export function NutritionOptimizerPanel({
  currentUser,
  selectedSchoolId,
  schools,
}: {
  currentUser: AuthenticatedUser;
  selectedSchoolId: string;
  schools: readonly SchoolRecord[];
}) {
  const { showToast } = useToast();
  const [schoolId, setSchoolId] = useState(
    currentUser.schoolId ?? (selectedSchoolId !== 'ALL' ? selectedSchoolId : schools[0]?.id ?? 'sch-01'),
  );
  const [weekStart, setWeekStart] = useState('2026-12-21');
  const [ageTier, setAgeTier] = useState<NutritionAgeTier>('PRIMARY');
  const [targetBudget, setTargetBudget] = useState('35000');
  const [avoidAllergens, setAvoidAllergens] = useState<string[]>(['Hải sản']);

  const [auditState, setAuditState] = useState<AsyncState<NutritionWeekAudit>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });
  const [planResult, setPlanResult] = useState<OptimizeWeekResult | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const [applyConfirmOpen, setApplyConfirmOpen] = useState(false);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (currentUser.schoolId) {
      setSchoolId(currentUser.schoolId);
    } else if (selectedSchoolId !== 'ALL') {
      setSchoolId(selectedSchoolId);
    }
  }, [currentUser.schoolId, selectedSchoolId]);

  const loadAudit = useCallback(async () => {
    setAuditState({ status: 'loading', data: null, errorMessage: null });
    try {
      const res = await foodSupplyService.auditWeeklyNutrition({
        schoolId,
        weekStartDate: weekStart,
        ageTier,
      });
      setAuditState({ status: 'success', data: res, errorMessage: null });
    } catch (err) {
      setAuditState({
        status: 'error',
        data: null,
        errorMessage:
          err instanceof Error ? err.message : 'Không thể kiểm toán dinh dưỡng tuần.',
      });
    }
  }, [schoolId, weekStart, ageTier]);

  useEffect(() => {
    void loadAudit();
  }, [loadAudit]);

  const toggleAllergen = (a: string) => {
    setAvoidAllergens((prev) =>
      prev.includes(a) ? prev.filter((x) => x !== a) : [...prev, a],
    );
  };

  const canOptimize =
    currentUser.permissions.includes('menu:edit') ||
    currentUser.permissions.includes('menu:publish') ||
    currentUser.permissions.includes('school:manage') ||
    currentUser.permissions.includes('report:export') ||
    currentUser.permissions.includes('user:manage');

  const canApplyToPlanner =
    currentUser.permissions.includes('menu:edit') ||
    currentUser.permissions.includes('menu:publish');

  const handleGenerate = async (applyToPlanner: boolean) => {
    if (applyToPlanner) {
      setApplying(true);
    } else {
      setOptimizing(true);
    }
    try {
      const res = await foodSupplyService.optimizeWeeklyMenu({
        schoolId,
        weekStartDate: weekStart,
        ageTier,
        targetBudgetVnd: Number(targetBudget) || 35000,
        avoidAllergens,
        applyToPlanner,
      });
      setPlanResult(res);
      if (applyToPlanner) {
        setApplyConfirmOpen(false);
        showToast(
          `Đã áp dụng thực đơn tối ưu cho ${res.appliedMenusCount} ngày (trạng thái Nháp).`,
          'success',
        );
        await loadAudit();
      } else {
        showToast(
          `Đã đề xuất thực đơn tuần tối ưu (điểm phù hợp ${res.fitnessScore}/100).`,
          'success',
        );
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể tối ưu thực đơn tuần.',
        'error',
      );
    } finally {
      setOptimizing(false);
      setApplying(false);
    }
  };

  const audit = auditState.data;

  return (
    <div className="space-y-5">
      {/* Control Bar */}
      <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block">
            <span className="text-xs font-semibold text-slate-800">Trường học</span>
            <select
              value={schoolId}
              disabled={Boolean(currentUser.schoolId)}
              onChange={(e) => setSchoolId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950 disabled:bg-slate-100"
            >
              {schools.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-800">Tuần bắt đầu (Thứ Hai)</span>
            <input
              type="date"
              value={weekStart}
              onChange={(e) => setWeekStart(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-800">Cấp học (Chuẩn Bộ Y tế)</span>
            <select
              value={ageTier}
              onChange={(e) => setAgeTier(e.target.value as NutritionAgeTier)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="PRESCHOOL">Mầm non (3–5 tuổi • 615–726 kcal)</option>
              <option value="PRIMARY">Tiểu học (6–10 tuổi • 780–1.020 kcal)</option>
              <option value="SECONDARY">THCS (11–14 tuổi • 950–1.220 kcal)</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-800">Ngân sách tối đa / suất (₫)</span>
            <input
              type="number"
              min={15000}
              step={1000}
              value={targetBudget}
              onChange={(e) => setTargetBudget(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
            />
          </label>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200/80 pt-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-semibold text-slate-700">Tránh dị ứng:</span>
            {COMMON_ALLERGENS.map((a) => {
              const active = avoidAllergens.includes(a);
              return (
                <button
                  key={a}
                  type="button"
                  onClick={() => toggleAllergen(a)}
                  className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition ${
                    active
                      ? 'border-[#15803D] bg-[#DCFCE7] text-[#14532D]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {a}
                </button>
              );
            })}
          </div>

          {canOptimize ? (
            <button
              type="button"
              disabled={optimizing}
              onClick={() => void handleGenerate(false)}
              className="fo-press-fx inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#1EA853] to-[#15803D] px-4 py-2 text-xs font-bold text-white shadow-sm hover:from-[#16A34A] hover:to-[#166534] disabled:opacity-50"
            >
              <Wand2 className="h-4 w-4" aria-hidden="true" />
              <span>{optimizing ? 'Đang tối ưu...' : 'Tự động lập thực đơn tuần tối ưu'}</span>
            </button>
          ) : null}
        </div>
      </section>

      {/* Current Week MOH Audit */}
      {auditState.status === 'loading' ? (
        <TableSkeleton rows={4} />
      ) : auditState.status === 'error' || !audit ? (
        <ErrorState
          message={auditState.errorMessage ?? 'Lỗi kiểm toán dinh dưỡng.'}
          onRetry={() => void loadAudit()}
        />
      ) : (
        <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white/90 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-950">
                Kiểm toán Dinh dưỡng Thực đơn Hiện tại ({audit.standard.label} • {audit.standard.ageRange})
              </h3>
              <p className="text-xs text-slate-600">
                Chuẩn năng lượng: {audit.standard.minKcal}–{audit.standard.maxKcal} kcal/ngày • Đạm {audit.standard.proteinPctMin}–{audit.standard.proteinPctMax}% • Béo {audit.standard.fatPctMin}–{audit.standard.fatPctMax}%
              </p>
            </div>
            <span className="rounded-full bg-[#DCFCE7] px-3 py-1 text-sm font-bold tabular-nums text-[#14532D]">
              Điểm dinh dưỡng: {audit.nutritionScore}/100
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11.5px] text-slate-600">Năng lượng TB/ngày</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-950">
                {audit.averageKcal} kcal
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11.5px] text-slate-600">Chi phí ước tính/suất</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-950">
                {formatCurrencyVND(audit.averageCostPerServingVnd)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11.5px] text-slate-600">Món lặp 2 tuần</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#B45309]">
                {audit.repeatDishCount} lượt
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <p className="text-[11.5px] text-slate-600">Ngày trùng dị ứng HS</p>
              <p className="mt-0.5 text-lg font-bold tabular-nums text-[#B91C1C]">
                {audit.allergenConflictCount} ngày
              </p>
            </div>
          </div>

          {/* Macro P:L:G Stacked Bar */}
          {audit.averageKcal > 0 ? (
            <div className="space-y-1.5">
              <div className="flex flex-wrap justify-between text-xs font-semibold text-slate-800">
                <span>Cân đối năng lượng P : L : G trung bình</span>
                <span className="tabular-nums">
                  Đạm {audit.averageProteinPct}% • Béo {audit.averageFatPct}% • Bột đường {audit.averageCarbPct}%
                </span>
              </div>
              <div className="flex h-3.5 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  style={{ width: `${Math.min(100, audit.averageProteinPct)}%` }}
                  className="bg-[#15803D]"
                  title="Đạm (Protein)"
                />
                <div
                  style={{ width: `${Math.min(100, audit.averageFatPct)}%` }}
                  className="bg-[#D97706]"
                  title="Chất béo (Lipid)"
                />
                <div
                  style={{ width: `${Math.min(100, audit.averageCarbPct)}%` }}
                  className="bg-[#1D4ED8]"
                  title="Bột đường (Glucid)"
                />
              </div>
            </div>
          ) : null}

          <ul className="space-y-1.5 text-xs">
            {audit.recommendations.map((rec, idx) => (
              <li
                key={idx}
                className="flex items-start gap-2 rounded-xl border border-slate-200 bg-slate-50/90 px-3 py-2 text-slate-800"
              >
                {audit.nutritionScore >= 85 ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
                ) : (
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                )}
                <span>{rec}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Optimized Menu Proposal */}
      {planResult ? (
        <section className="space-y-4 rounded-2xl border-2 border-emerald-300 bg-emerald-50/60 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-[#14532D]">
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>
                  Đề xuất Thực đơn Tuần Tối ưu (Điểm phù hợp: {planResult.fitnessScore}/100)
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-700 tabular-nums">
                TB {planResult.averageKcal} kcal/ngày • P:{planResult.averageProteinPct}% / L:{planResult.averageFatPct}% / G:{planResult.averageCarbPct}% • Chi phí TB {formatCurrencyVND(planResult.averageCostPerServingVnd)}/suất
              </p>
            </div>
            {canApplyToPlanner ? (
              <button
                type="button"
                onClick={() => setApplyConfirmOpen(true)}
                className="fo-press-fx rounded-xl bg-[#15803D] px-4 py-2 text-xs font-bold text-white shadow-sm hover:bg-[#166534]"
              >
                Áp dụng vào Lịch tuần (Nháp)
              </button>
            ) : null}
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            {planResult.days.map((day) => (
              <div
                key={day.date}
                className="flex flex-col justify-between rounded-2xl border border-emerald-200 bg-white/95 p-3 text-xs"
              >
                <div>
                  <div className="flex items-center justify-between gap-1 border-b border-slate-100 pb-2">
                    <span className="font-bold text-slate-950">{day.dayLabel}</span>
                    <span className="font-mono text-[10.5px] text-slate-500 tabular-nums">
                      {formatDateVN(day.date)}
                    </span>
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {day.recipes.map((r) => (
                      <li key={r.id} className="leading-snug text-slate-800">
                        <span className="font-semibold">{r.name}</span>
                        <span className="block text-[10.5px] text-slate-500 tabular-nums">
                          {r.mealPeriod} • {r.calories} kcal
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div className="mt-3 space-y-1 border-t border-slate-100 pt-2 tabular-nums">
                  <div className="flex justify-between font-bold">
                    <span
                      className={
                        day.kcalStatus === 'OK' ? 'text-[#15803D]' : 'text-[#B45309]'
                      }
                    >
                      {day.totalKcal} kcal
                    </span>
                    <span className="text-slate-900">
                      {formatCurrencyVND(day.estimatedCostVnd)}
                    </span>
                  </div>
                  <p className="text-[10.5px] text-slate-600">
                    P {day.proteinPct}% • L {day.fatPct}% • G {day.carbPct}%
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <ConfirmDialog
        open={applyConfirmOpen}
        onOpenChange={setApplyConfirmOpen}
        title="Áp dụng thực đơn tối ưu vào Lịch tuần?"
        description={`Hệ thống sẽ ghi đè thực đơn nháp từ Thứ Hai (${formatDateVN(weekStart)}) đến Thứ Sáu theo đề xuất tối ưu trên. Bạn vẫn có thể kiểm tra và chỉnh sửa trước khi công bố cho phụ huynh.`}
        confirmLabel="Xác nhận áp dụng"
        danger={false}
        busy={applying}
        onConfirm={() => void handleGenerate(true)}
      />
    </div>
  );
}
