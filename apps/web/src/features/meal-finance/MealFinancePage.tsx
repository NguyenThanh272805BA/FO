import {
  BookOpen,
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  Loader2,
  Plus,
  Receipt,
  ShoppingCart,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/DialogPrimitives';
import { useToast } from '@/components/ui/ToastProvider';
import { hasPermission } from '@/config/rbac';
import { formatCurrencyVND, formatDateVN, formatQuantity } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type {
  MealAttendanceRecord,
  MonthlyReconciliation,
  PriceContractRecord,
  ProcurementSuggestionResponse,
  RecipeRecord,
  WeeklyDayPlan,
} from '@/types/api';
import type { FoodCategoryRecord, SchoolRecord, SupplierRecord } from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

interface MealFinancePageProps {
  currentUser: AuthenticatedUser;
  selectedSchoolId: string;
  schools: readonly SchoolRecord[];
  suppliers: readonly SupplierRecord[];
  categories: readonly FoodCategoryRecord[];
}

export function MealFinancePage({
  currentUser,
  selectedSchoolId,
  schools,
  suppliers,
  categories,
}: MealFinancePageProps) {
  const { showToast } = useToast();
  const effectiveSchoolId =
    currentUser.schoolId ?? (selectedSchoolId !== 'ALL' ? selectedSchoolId : schools[0]?.id ?? 'sch-01');

  const [tab, setTab] = useState<'week' | 'recipes' | 'attendance' | 'finance'>('week');
  const [weekStart, setWeekStart] = useState('2026-12-21');
  const [month, setMonth] = useState('2026-12');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [weekDays, setWeekDays] = useState<readonly WeeklyDayPlan[]>([]);
  const [recipes, setRecipes] = useState<readonly RecipeRecord[]>([]);
  const [attendance, setAttendance] = useState<readonly MealAttendanceRecord[]>([]);
  const [contracts, setContracts] = useState<readonly PriceContractRecord[]>([]);
  const [reconciliation, setReconciliation] = useState<MonthlyReconciliation | null>(null);

  // Modals
  const [recipeModalOpen, setRecipeModalOpen] = useState(false);
  const [rcpName, setRcpName] = useState('');
  const [rcpPeriod, setRcpPeriod] = useState<'Bữa trưa' | 'Bữa phụ chiều'>('Bữa trưa');
  const [rcpCal, setRcpCal] = useState('450');
  const [rcpPro, setRcpPro] = useState('25');
  const [rcpCarb] = useState('55');
  const [rcpFat, setRcpFat] = useState('12');
  const [rcpAllergens, setRcpAllergens] = useState('');
  const [rcpIngName, setRcpIngName] = useState('');
  const [rcpIngQty, setRcpIngQty] = useState('10');
  const [rcpDesc, setRcpDesc] = useState('');

  const [addDayTarget, setAddDayTarget] = useState<WeeklyDayPlan | null>(null);
  const [chosenRecipeId, setChosenRecipeId] = useState('');
  const [cloneSourceWeek, setCloneSourceWeek] = useState('2026-12-21');
  const [cloneTargetWeek, setCloneTargetWeek] = useState('2026-12-28');
  const [cloneModalOpen, setCloneModalOpen] = useState(false);

  const [procurement, setProcurement] = useState<ProcurementSuggestionResponse | null>(null);
  const [procurementOpen, setProcurementOpen] = useState(false);

  const [attModalOpen, setAttModalOpen] = useState(false);
  const [attDate, setAttDate] = useState('2026-12-25');
  const [attGrade, setAttGrade] = useState('Khối 1 – 5 (Bán trú)');
  const [attEnrolled, setAttEnrolled] = useState('1240');
  const [attAbsent, setAttAbsent] = useState('18');
  const [attBudget, setAttBudget] = useState('35000');

  const [contractModalOpen, setContractModalOpen] = useState(false);
  const [ctrSupplierId, setCtrSupplierId] = useState(suppliers[0]?.id ?? '');
  const [ctrItem, setCtrItem] = useState('');
  const [ctrUnit, setCtrUnit] = useState<'kg' | 'lít' | 'suất' | 'lô'>('kg');
  const [ctrPrice, setCtrPrice] = useState('120000');
  const [ctrFrom, setCtrFrom] = useState('2026-09-01');
  const [ctrTo, setCtrTo] = useState('2027-05-31');

  const [deleteTarget, setDeleteTarget] = useState<
    | { kind: 'recipe'; id: string; label: string }
    | { kind: 'contract'; id: string; label: string }
    | null
  >(null);
  const [busy, setBusy] = useState(false);

  const canEditMenu =
    hasPermission(currentUser, 'menu:edit') || hasPermission(currentUser, 'menu:publish');
  const canPublishMenu = hasPermission(currentUser, 'menu:publish');
  const canManageContracts =
    hasPermission(currentUser, 'supplier:manage') ||
    hasPermission(currentUser, 'order:create') ||
    hasPermission(currentUser, 'order:approve');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [wk, rcp, att, ctr, rec] = await Promise.all([
        foodSupplyService.getWeeklyMenu(effectiveSchoolId, weekStart),
        foodSupplyService.listRecipes(effectiveSchoolId),
        foodSupplyService.listAttendance({ schoolId: effectiveSchoolId, month }),
        foodSupplyService.listPriceContracts({ schoolId: effectiveSchoolId }),
        foodSupplyService.getMonthlyReconciliation({
          month,
          schoolId: effectiveSchoolId,
        }),
      ]);
      setWeekDays(wk);
      setRecipes(rcp);
      if (rcp[0]) setChosenRecipeId((prev) => prev || rcp[0].id);
      setAttendance(att);
      setContracts(ctr);
      setReconciliation(rec);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Không thể tải dữ liệu thực đơn tuần & công nợ.');
    } finally {
      setLoading(false);
    }
  }, [effectiveSchoolId, weekStart, month]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSaveRecipe = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!rcpName.trim()) {
      showToast('Vui lòng nhập tên món ăn chuẩn.', 'error');
      return;
    }
    setBusy(true);
    try {
      await foodSupplyService.createRecipe({
        schoolId: effectiveSchoolId,
        name: rcpName.trim(),
        mealPeriod: rcpPeriod,
        calories: Number(rcpCal) || 400,
        proteinG: Number(rcpPro) || 20,
        carbsG: Number(rcpCarb) || 50,
        fatG: Number(rcpFat) || 10,
        allergenTags: rcpAllergens
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        ingredientsPer100: rcpIngName.trim()
          ? [
              {
                itemName: rcpIngName.trim(),
                quantityPer100: Number(rcpIngQty) || 10,
                unit: 'kg',
                categoryId: categories[0]?.id ?? null,
              },
            ]
          : [],
        description: rcpDesc.trim() || 'Món ăn bán trú theo thư viện chuẩn.',
      });
      showToast(`Đã thêm món "${rcpName.trim()}" vào thư viện.`);
      setRecipeModalOpen(false);
      setRcpName('');
      setRcpIngName('');
      setRcpDesc('');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi thêm món.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleAddRecipeToDay = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!addDayTarget || !chosenRecipeId) return;
    setBusy(true);
    try {
      const schoolStudentCount =
        schools.find((s) => s.id === effectiveSchoolId)?.studentCount ?? 1000;
      await foodSupplyService.addRecipeToWeekDay({
        schoolId: effectiveSchoolId,
        menuDate: addDayTarget.date,
        recipeId: chosenRecipeId,
        totalServings: addDayTarget.totalServings || schoolStudentCount,
      });
      showToast(`Đã thêm món vào thực đơn ngày ${formatDateVN(addDayTarget.date)}.`);
      setAddDayTarget(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi xếp thực đơn.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCloneWeek = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    try {
      const res = await foodSupplyService.cloneWeeklyMenu({
        schoolId: effectiveSchoolId,
        sourceWeekStart: cloneSourceWeek,
        targetWeekStart: cloneTargetWeek,
      });
      showToast(
        `Đã sao chép ${res.clonedMenus} ngày thực đơn (${res.clonedDishes} món) sang tuần mới.`,
      );
      setCloneModalOpen(false);
      setWeekStart(cloneTargetWeek);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể sao chép tuần.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishWeek = async () => {
    setBusy(true);
    try {
      const res = await foodSupplyService.publishWeeklyMenus({
        schoolId: effectiveSchoolId,
        weekStartDate: weekStart,
      });
      showToast(`Đã công bố ${res.publishedMenus} ngày thực đơn cho phụ huynh.`);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi công bố tuần.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleOpenProcurement = async () => {
    setBusy(true);
    try {
      const res = await foodSupplyService.getWeeklyProcurement(effectiveSchoolId, weekStart);
      setProcurement(res);
      setProcurementOpen(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể tính nhu cầu mua hàng.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateDraftOrderFromProcurement = async () => {
    if (!procurement || procurement.items.length === 0) return;
    const defaultSupplierId =
      procurement.items.find((i) => i.suggestedSupplierId)?.suggestedSupplierId ??
      suppliers[0]?.id;
    if (!defaultSupplierId) {
      showToast('Chưa có nhà cung cấp để lập đơn nháp.', 'error');
      return;
    }
    setBusy(true);
    try {
      const ord = await foodSupplyService.createOrder({
        schoolId: effectiveSchoolId,
        supplierId: defaultSupplierId,
        deliveryDate: `${weekStart}T06:00:00`,
        notes: `Tự động tổng hợp từ thực đơn tuần bắt đầu ${formatDateVN(weekStart)}`,
        items: procurement.items.map((it) => ({
          categoryId: it.categoryId,
          foodName: it.itemName,
          quantity: it.totalQuantity,
          unit: it.unit,
          unitPriceVnd: it.suggestedUnitPriceVnd || 50000,
        })),
      });
      showToast(`Đã sinh bản nháp đơn đặt hàng ${ord.orderCode} gửi Ban giám hiệu duyệt.`);
      setProcurementOpen(false);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể sinh đơn hàng.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveAttendance = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setBusy(true);
    try {
      await foodSupplyService.upsertAttendance({
        schoolId: effectiveSchoolId,
        attendanceDate: attDate,
        gradeGroup: attGrade.trim(),
        enrolledCount: Number(attEnrolled) || 0,
        absentCount: Number(attAbsent) || 0,
        unitMealBudgetVnd: Number(attBudget) || 35000,
      });
      showToast(`Đã chốt suất ăn ngày ${formatDateVN(attDate)}.`);
      setAttModalOpen(false);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi chốt suất ăn.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSaveContract = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!ctrItem.trim() || !ctrSupplierId) return;
    setBusy(true);
    try {
      await foodSupplyService.createPriceContract({
        supplierId: ctrSupplierId,
        schoolId: effectiveSchoolId,
        itemName: ctrItem.trim(),
        unit: ctrUnit,
        contractPriceVnd: Number(ctrPrice) || 0,
        effectiveFrom: ctrFrom,
        effectiveTo: ctrTo,
      });
      showToast('Đã thêm đơn giá hợp đồng.');
      setContractModalOpen(false);
      setCtrItem('');
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi lưu bảng giá.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      if (deleteTarget.kind === 'recipe') {
        await foodSupplyService.deleteRecipe(deleteTarget.id);
        showToast('Đã xóa món ăn chuẩn khỏi thư viện.', 'info');
      } else {
        await foodSupplyService.deletePriceContract(deleteTarget.id);
        showToast('Đã xóa dòng bảng giá hợp đồng.', 'info');
      }
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể xóa mục này.', 'error');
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
            <CalendarRange className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-950">
              Thực đơn Tuần, Chốt suất ăn & Đối soát Công nợ
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            Quản lý thư viện món chuẩn, sao chép lịch tuần, tự tính nhu cầu đặt hàng và theo dõi chi phí bình quân/suất ăn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            aria-label="Chọn tháng đối soát"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold tabular-nums text-slate-900"
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: 'week' as const, label: 'Thực đơn Tuần (T2–T6)', icon: CalendarRange },
          { id: 'recipes' as const, label: `Thư viện Món (${recipes.length})`, icon: BookOpen },
          { id: 'attendance' as const, label: `Chốt Suất ăn (${attendance.length})`, icon: ClipboardCheck },
          { id: 'finance' as const, label: 'Bảng giá & Công nợ tháng', icon: Receipt },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`fo-press-fx inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
                active
                  ? 'bg-[#15803D] text-white shadow-sm'
                  : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: WEEKLY MENU PLANNER */}
      {tab === 'week' ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50/80 p-3">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <label className="font-semibold text-slate-700">Ngày thứ Hai đầu tuần:</label>
              <input
                type="date"
                value={weekStart}
                onChange={(e) => setWeekStart(e.target.value)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 font-semibold tabular-nums"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleOpenProcurement()}
                className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-[#15803D] hover:bg-emerald-100"
              >
                <ShoppingCart className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Tính nhu cầu mua hàng</span>
              </button>
              {canEditMenu ? (
                <button
                  type="button"
                  onClick={() => {
                    setCloneSourceWeek(weekStart);
                    setCloneModalOpen(true);
                  }}
                  className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                >
                  <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Sao chép tuần</span>
                </button>
              ) : null}
              {canPublishMenu ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handlePublishWeek()}
                  className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Công bố cả tuần</span>
                </button>
              ) : null}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-5">
            {weekDays.map((day, dayIdx) => (
              <div
                key={day.date}
                className="fo-card-3d-lift animate-fo-3d-enter flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3"
                style={{ '--stagger-i': dayIdx } as CSSProperties}
              >
                <div>
                  <div className="flex items-start justify-between gap-2 border-b border-slate-100 pb-2">
                    <div>
                      <p className="text-xs font-bold text-slate-950">{day.dayLabel}</p>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {formatDateVN(day.date)}
                      </p>
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        day.status === 'PUBLISHED'
                          ? 'bg-[#DCFCE7] text-[#15803D]'
                          : day.status === 'DRAFT'
                            ? 'bg-[#FEF3C7] text-[#B45309]'
                            : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {day.status === 'PUBLISHED'
                        ? 'Đã công bố'
                        : day.status === 'DRAFT'
                          ? 'Bản nháp'
                          : 'Trống'}
                    </span>
                  </div>

                  {day.dishes.length === 0 ? (
                    <p className="py-4 text-center text-xs text-slate-400">
                      Chưa xếp món ăn
                    </p>
                  ) : (
                    <ul className="mt-2.5 space-y-2">
                      {day.dishes.map((d) => (
                        <li
                          key={d.id}
                          className="rounded-lg border border-slate-100 bg-slate-50/80 p-2 text-[11px]"
                        >
                          <span className="font-semibold text-[#15803D]">{d.mealPeriod}</span>
                          <p className="mt-0.5 font-semibold text-slate-900 break-words leading-snug">
                            {d.name}
                          </p>
                          <p className="text-slate-500 tabular-nums">{d.calories} kcal</p>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                {canEditMenu ? (
                  <button
                    type="button"
                    onClick={() => setAddDayTarget(day)}
                    className="w-full rounded-lg border border-dashed border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#15803D] hover:text-[#15803D]"
                  >
                    + Thêm từ thư viện
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* TAB 2: RECIPES LIBRARY */}
      {tab === 'recipes' ? (
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-600">
              Lưu sẵn hàm lượng dinh dưỡng, nhãn dị ứng và định lượng nguyên liệu cho 100 suất.
            </p>
            {canEditMenu ? (
              <button
                type="button"
                onClick={() => setRecipeModalOpen(true)}
                className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Thêm món chuẩn</span>
              </button>
            ) : null}
          </div>

          {recipes.length === 0 ? (
            <EmptyState
              title="Chưa có món ăn chuẩn nào"
              description="Thêm công thức chuẩn để tái sử dụng nhanh khi lập thực đơn tuần."
            />
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {recipes.map((r, rIdx) => (
                <article
                  key={r.id}
                  className="fo-card-3d-lift animate-fo-3d-enter flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 space-y-3"
                  style={{ '--stagger-i': rIdx } as CSSProperties}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="font-mono text-[11px] font-semibold text-slate-500">
                          {r.code} • {r.mealPeriod}
                        </span>
                        <h4 className="mt-0.5 text-sm font-bold text-slate-950">{r.name}</h4>
                      </div>
                      <span className="shrink-0 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-slate-800">
                        {r.calories} kcal
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-slate-600">{r.description}</p>
                    <div className="mt-2 flex flex-wrap gap-1.5 text-[11px] tabular-nums">
                      <span className="rounded bg-slate-100 px-2 py-0.5">Đạm {r.proteinG}g</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5">Bột {r.carbsG}g</span>
                      <span className="rounded bg-slate-100 px-2 py-0.5">Béo {r.fatG}g</span>
                      {r.allergenTags.map((tag) => (
                        <span
                          key={tag}
                          className="rounded-full bg-[#FEE2E2] px-2 py-0.5 font-bold text-[#B91C1C]"
                        >
                          Dị ứng: {tag}
                        </span>
                      ))}
                    </div>
                    {r.ingredientsPer100.length > 0 ? (
                      <div className="mt-2 rounded-lg bg-slate-50 p-2 text-[11px] text-slate-700">
                        <strong className="text-slate-900">Định lượng / 100 suất:</strong>{' '}
                        {r.ingredientsPer100
                          .map((i) => `${i.itemName} (${i.quantityPer100} ${i.unit})`)
                          .join(' · ')}
                      </div>
                    ) : null}
                  </div>
                  {canEditMenu ? (
                    <div className="flex justify-end border-t border-slate-100 pt-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDeleteTarget({ kind: 'recipe', id: r.id, label: r.name })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-red-200 px-2.5 py-1 text-xs font-semibold text-[#B91C1C] hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Xóa</span>
                      </button>
                    </div>
                  ) : null}
                </article>
              ))}
            </div>
          )}
        </section>
      ) : null}

      {/* TAB 3: DAILY MEAL ATTENDANCE */}
      {tab === 'attendance' ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-slate-600">
              Chốt suất ăn thực tế (Sĩ số − Học sinh nghỉ phép) làm cơ sở tính chi phí/suất cuối tháng.
            </p>
            {canEditMenu ? (
              <button
                type="button"
                onClick={() => setAttModalOpen(true)}
                className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Chốt suất ăn ngày</span>
              </button>
            ) : null}
          </div>

          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                <thead className="bg-slate-50 font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-2.5">Ngày</th>
                    <th className="px-4 py-2.5">Khối lớp</th>
                    <th className="px-4 py-2.5 text-right">Sĩ số</th>
                    <th className="px-4 py-2.5 text-right">Nghỉ phép</th>
                    <th className="px-4 py-2.5 text-right">Suất chốt</th>
                    <th className="px-4 py-2.5 text-right">Định mức/suất</th>
                    <th className="px-4 py-2.5">Người chốt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {attendance.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="px-4 py-6 text-center text-slate-500">
                        Chưa có dữ liệu chốt suất ăn trong tháng {month}.
                      </td>
                    </tr>
                  ) : (
                    attendance.map((a) => (
                      <tr key={a.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-4 py-2.5 font-semibold tabular-nums">
                          {formatDateVN(a.attendanceDate)}
                        </td>
                        <td className="px-4 py-2.5">{a.gradeGroup}</td>
                        <td className="px-4 py-2.5 text-right tabular-nums">{a.enrolledCount}</td>
                        <td className="px-4 py-2.5 text-right text-[#B45309] tabular-nums">
                          {a.absentCount}
                        </td>
                        <td className="px-4 py-2.5 text-right font-bold text-[#15803D] tabular-nums">
                          {a.confirmedServings}
                        </td>
                        <td className="px-4 py-2.5 text-right tabular-nums">
                          {formatCurrencyVND(a.unitMealBudgetVnd)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-600">{a.recordedBy}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      ) : null}

      {/* TAB 4: PRICE CONTRACTS & MONTHLY RECONCILIATION */}
      {tab === 'finance' ? (
        <section className="space-y-5">
          {reconciliation ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Tổng đặt hàng tháng {month}</p>
                <p className="mt-1 text-lg font-bold text-slate-950 tabular-nums">
                  {formatCurrencyVND(reconciliation.totalOrderedValueVnd)}
                </p>
              </div>
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4">
                <p className="text-xs text-[#15803D]">Thực nhận nghiệm thu</p>
                <p className="mt-1 text-lg font-bold text-[#15803D] tabular-nums">
                  {formatCurrencyVND(reconciliation.totalAcceptedValueVnd)}
                </p>
                <p className="text-[11px] text-[#B91C1C] tabular-nums">
                  Trả lại: {formatCurrencyVND(reconciliation.totalReturnedValueVnd)}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Tổng suất ăn đã chốt</p>
                <p className="mt-1 text-lg font-bold text-slate-950 tabular-nums">
                  {new Intl.NumberFormat('vi-VN').format(
                    reconciliation.totalConfirmedServings,
                  )}{' '}
                  suất
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-white p-4">
                <p className="text-xs text-slate-500">Chi phí TB / suất ăn</p>
                <p className="mt-1 text-lg font-bold text-[#1D4ED8] tabular-nums">
                  {formatCurrencyVND(reconciliation.averageActualCostPerMealVnd)}
                </p>
                <p className="text-[11px] text-slate-600 tabular-nums">
                  Định mức: {formatCurrencyVND(reconciliation.averageBudgetPerMealVnd)}
                </p>
              </div>
            </div>
          ) : null}

          {reconciliation ? (
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="border-b border-slate-200 px-4 py-3 text-sm font-bold text-slate-950">
                Bảng đối soát công nợ theo Nhà cung cấp — Tháng {month}
              </div>
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Nhà cung cấp</th>
                      <th className="px-4 py-2.5 text-right">Số đơn</th>
                      <th className="px-4 py-2.5 text-right">Giá trị đặt</th>
                      <th className="px-4 py-2.5 text-right">Thực nhận</th>
                      <th className="px-4 py-2.5 text-right">Trả lại</th>
                      <th className="px-4 py-2.5 text-right">Chênh lệch</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {reconciliation.supplierRows.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-4 py-6 text-center text-slate-500">
                          Chưa có đơn hàng phát sinh trong tháng {month}.
                        </td>
                      </tr>
                    ) : (
                      reconciliation.supplierRows.map((row) => (
                        <tr key={row.supplierId}>
                          <td className="px-4 py-2.5 font-semibold text-slate-950">
                            {row.supplierName}{' '}
                            <span className="font-mono text-slate-500">({row.supplierCode})</span>
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">{row.orderCount}</td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {formatCurrencyVND(row.orderedAmountVnd)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-[#15803D] tabular-nums">
                            {formatCurrencyVND(row.acceptedAmountVnd)}
                          </td>
                          <td className="px-4 py-2.5 text-right font-semibold text-[#B91C1C] tabular-nums">
                            {formatCurrencyVND(row.returnedAmountVnd)}
                          </td>
                          <td className="px-4 py-2.5 text-right tabular-nums">
                            {row.discrepancyCount} dòng
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          ) : null}

          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-950">
                Bảng giá hợp đồng theo Nhà cung cấp ({contracts.length})
              </h3>
              {canManageContracts ? (
                <button
                  type="button"
                  onClick={() => setContractModalOpen(true)}
                  className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Thêm đơn giá hợp đồng</span>
                </button>
              ) : null}
            </div>
            <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Mặt hàng</th>
                      <th className="px-4 py-2.5">Nhà cung cấp</th>
                      <th className="px-4 py-2.5 text-right">Đơn giá HĐ</th>
                      <th className="px-4 py-2.5">Hiệu lực</th>
                      {canManageContracts ? <th className="px-4 py-2.5 text-right">Xóa</th> : null}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {contracts.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-2.5 font-semibold text-slate-950">
                          {c.itemName} ({c.unit})
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">{c.supplierName}</td>
                        <td className="px-4 py-2.5 text-right font-bold text-[#15803D] tabular-nums">
                          {formatCurrencyVND(c.contractPriceVnd)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 tabular-nums">
                          {formatDateVN(c.effectiveFrom)} – {formatDateVN(c.effectiveTo)}
                        </td>
                        {canManageContracts ? (
                          <td className="px-4 py-2.5 text-right">
                            <button
                              type="button"
                              aria-label={`Xóa giá ${c.itemName}`}
                              onClick={() =>
                                setDeleteTarget({
                                  kind: 'contract',
                                  id: c.id,
                                  label: `${c.itemName} — ${c.supplierName}`,
                                })
                              }
                              className="rounded border border-red-200 p-1 text-[#B91C1C] hover:bg-red-50"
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
            </div>
          </div>
        </section>
      ) : null}

      {/* Modal: Add Recipe */}
      <Modal
        open={recipeModalOpen}
        onOpenChange={setRecipeModalOpen}
        title="Thêm món ăn chuẩn vào thư viện"
        maxWidthClass="max-w-lg"
      >
        <form onSubmit={handleSaveRecipe} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Tên món *</label>
            <input
              type="text"
              value={rcpName}
              onChange={(e) => setRcpName(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <select
              value={rcpPeriod}
              onChange={(e) => setRcpPeriod(e.target.value as 'Bữa trưa' | 'Bữa phụ chiều')}
              className="col-span-2 rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs"
            >
              <option value="Bữa trưa">Bữa trưa</option>
              <option value="Bữa phụ chiều">Bữa phụ chiều</option>
            </select>
            <input
              type="number"
              value={rcpCal}
              onChange={(e) => setRcpCal(e.target.value)}
              placeholder="Kcal"
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
            />
            <input
              type="number"
              value={rcpPro}
              onChange={(e) => setRcpPro(e.target.value)}
              placeholder="Đạm"
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
            />
            <input
              type="number"
              value={rcpFat}
              onChange={(e) => setRcpFat(e.target.value)}
              placeholder="Béo"
              className="rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <input
              type="text"
              value={rcpIngName}
              onChange={(e) => setRcpIngName(e.target.value)}
              placeholder="Nguyên liệu chính"
              className="sm:col-span-2 rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-xs"
            />
            <input
              type="number"
              step="0.5"
              value={rcpIngQty}
              onChange={(e) => setRcpIngQty(e.target.value)}
              placeholder="kg / 100 suất"
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
            />
          </div>
          <input
            type="text"
            value={rcpAllergens}
            onChange={(e) => setRcpAllergens(e.target.value)}
            placeholder="Nhãn dị ứng (cách nhau dấu phẩy, VD: Hải sản, Sữa bò)"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-xs"
          />
          <textarea
            rows={2}
            value={rcpDesc}
            onChange={(e) => setRcpDesc(e.target.value)}
            placeholder="Mô tả chế biến & dinh dưỡng"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-xs"
          />
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setRecipeModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              Lưu món chuẩn
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Add Recipe to Day */}
      <Modal
        open={addDayTarget !== null}
        onOpenChange={(open) => {
          if (!open) setAddDayTarget(null);
        }}
        title={`Thêm món cho ${addDayTarget?.dayLabel ?? ''} (${addDayTarget ? formatDateVN(addDayTarget.date) : ''})`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleAddRecipeToDay} className="space-y-4">
          {recipes.length === 0 ? (
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-[#92400E]">
              Thư viện món chuẩn đang trống. Hãy chuyển sang tab &ldquo;Thư viện Món&rdquo; để thêm công thức trước.
            </p>
          ) : (
            <select
              value={chosenRecipeId}
              onChange={(e) => setChosenRecipeId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm"
            >
              {recipes.map((r) => (
                <option key={r.id} value={r.id}>
                  [{r.mealPeriod}] {r.name} ({r.calories} kcal)
                </option>
              ))}
            </select>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setAddDayTarget(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy || recipes.length === 0 || !chosenRecipeId}
              className="rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white disabled:opacity-50"
            >
              Thêm vào lịch
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Clone Week */}
      <Modal
        open={cloneModalOpen}
        onOpenChange={setCloneModalOpen}
        title="Sao chép thực đơn tuần"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleCloneWeek} className="space-y-3.5">
          <div>
            <label className="block text-xs font-semibold text-slate-700">Tuần nguồn (Thứ 2)</label>
            <input
              type="date"
              value={cloneSourceWeek}
              onChange={(e) => setCloneSourceWeek(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Tuần đích (Thứ 2)</label>
            <input
              type="date"
              value={cloneTargetWeek}
              onChange={(e) => setCloneTargetWeek(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCloneModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white"
            >
              Sao chép ngay
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Weekly Procurement */}
      <Modal
        open={procurementOpen}
        onOpenChange={setProcurementOpen}
        title={`Dự toán nguyên liệu tuần ${formatDateVN(weekStart)}`}
        description="Tự động nhân định lượng/100 suất với số suất ăn và tra đơn giá hợp đồng hiện hành."
        maxWidthClass="max-w-2xl"
      >
        {procurement ? (
          <div className="space-y-4">
            {procurement.items.length === 0 ? (
              <p className="text-sm text-slate-600">
                Các món trong tuần này chưa khớp định lượng từ thư viện món chuẩn.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200">
                <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
                  <thead className="bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Nguyên liệu</th>
                      <th className="px-3 py-2 text-right">Cần mua</th>
                      <th className="px-3 py-2 text-right">Đơn giá HĐ</th>
                      <th className="px-3 py-2 text-right">Dự toán</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {procurement.items.map((it) => (
                      <tr key={`${it.itemName}-${it.unit}`}>
                        <td className="px-3 py-2 font-semibold text-slate-900">
                          {it.itemName}
                          {it.suggestedSupplierName ? (
                            <p className="text-[11px] font-normal text-slate-500">
                              Gợi ý NCC: {it.suggestedSupplierName}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {formatQuantity(it.totalQuantity, it.unit)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums">
                          {it.suggestedUnitPriceVnd > 0
                            ? formatCurrencyVND(it.suggestedUnitPriceVnd)
                            : 'Chưa có giá'}
                        </td>
                        <td className="px-3 py-2 text-right font-bold tabular-nums text-[#15803D]">
                          {formatCurrencyVND(it.estimatedLineTotalVnd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-3">
              <span className="text-sm font-bold text-slate-950 tabular-nums">
                Tổng dự toán: {formatCurrencyVND(procurement.estimatedGrandTotalVnd)}
              </span>
              {hasPermission(currentUser, 'order:create') && procurement.items.length > 0 ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handleCreateDraftOrderFromProcurement()}
                  className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                  <span>Tạo nháp Đơn đặt hàng</span>
                </button>
              ) : null}
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Modal: Daily Attendance */}
      <Modal
        open={attModalOpen}
        onOpenChange={setAttModalOpen}
        title="Chốt suất ăn bán trú hằng ngày"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveAttendance} className="space-y-3">
          <input
            type="date"
            value={attDate}
            onChange={(e) => setAttDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
          />
          <input
            type="text"
            value={attGrade}
            onChange={(e) => setAttGrade(e.target.value)}
            placeholder="Khối lớp"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Sĩ số</label>
              <input
                type="number"
                value={attEnrolled}
                onChange={(e) => setAttEnrolled(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Nghỉ phép</label>
              <input
                type="number"
                value={attAbsent}
                onChange={(e) => setAttAbsent(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="text-[11px] font-semibold text-slate-600">Định mức ₫</label>
              <input
                type="number"
                value={attBudget}
                onChange={(e) => setAttBudget(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setAttModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white"
            >
              Chốt số suất
            </button>
          </div>
        </form>
      </Modal>

      {/* Modal: Price Contract */}
      <Modal
        open={contractModalOpen}
        onOpenChange={setContractModalOpen}
        title="Thêm đơn giá hợp đồng NCC"
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveContract} className="space-y-3">
          <select
            value={ctrSupplierId}
            onChange={(e) => setCtrSupplierId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={ctrItem}
            onChange={(e) => setCtrItem(e.target.value)}
            placeholder="Tên mặt hàng theo hợp đồng *"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={ctrUnit}
              onChange={(e) => setCtrUnit(e.target.value as 'kg' | 'lít' | 'suất' | 'lô')}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="kg">kg</option>
              <option value="lít">lít</option>
              <option value="suất">suất</option>
              <option value="lô">lô</option>
            </select>
            <input
              type="number"
              value={ctrPrice}
              onChange={(e) => setCtrPrice(e.target.value)}
              placeholder="Đơn giá VND"
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm tabular-nums"
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <input
              type="date"
              value={ctrFrom}
              onChange={(e) => setCtrFrom(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
            />
            <input
              type="date"
              value={ctrTo}
              onChange={(e) => setCtrTo(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-2 text-xs tabular-nums"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setContractModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-lg bg-[#15803D] px-4 py-2 text-xs font-semibold text-white"
            >
              Lưu bảng giá
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Xác nhận xóa dữ liệu"
        description="Hành động này không thể hoàn tác. Bạn chắc chắn muốn xóa:"
        targetLabel={deleteTarget?.label}
        busy={busy}
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}
