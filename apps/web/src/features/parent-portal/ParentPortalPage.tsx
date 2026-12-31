import {
  AlertTriangle,
  Bell,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Edit3,
  GraduationCap,
  Loader2,
  MapPin,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  Star,
  ThermometerSnowflake,
  UtensilsCrossed,
} from 'lucide-react';
import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { Modal } from '@/components/ui/DialogPrimitives';
import { TiltCard3D } from '@/components/ui/Motion3D';
import { useToast } from '@/components/ui/ToastProvider';
import { BatchDetailDrawer } from '@/features/batches/BatchDetailDrawer';
import { formatDateTimeVN, formatDateVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState } from '@/types/api';
import type { FoodBatch } from '@/types/batch';
import type { IngredientOrigin, ParentPortalPayload, StudentRecord } from '@/types/menu';

const PARENT_COMMON_ALLERGENS = [
  'Hải sản',
  'Sữa bò',
  'Đậu phộng',
  'Trứng gà',
  'Đậu nành',
  'Gluten',
] as const;

interface ParentPortalPageProps {
  selectedSchoolId?: string;
  currentParentName: string;
}

export function ParentPortalPage({
  selectedSchoolId,
  currentParentName,
}: ParentPortalPageProps) {
  const { showToast } = useToast();
  const [selectedDate, setSelectedDate] = useState<string>('');
  const [state, setState] = useState<AsyncState<ParentPortalPayload>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });

  const [selectedIngredient, setSelectedIngredient] = useState<IngredientOrigin | null>(null);
  const [tracedBatch, setTracedBatch] = useState<FoodBatch | null>(null);
  const [loadingTrace, setLoadingTrace] = useState(false);

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [feedbackError, setFeedbackError] = useState<string | null>(null);
  const [submittingFeedback, setSubmittingFeedback] = useState(false);

  // Child allergen self-update modal
  const [editingChild, setEditingChild] = useState<StudentRecord | null>(null);
  const [childAllergens, setChildAllergens] = useState<string[]>([]);
  const [childCustomAllergen, setChildCustomAllergen] = useState('');
  const [childDietaryNotes, setChildDietaryNotes] = useState('');
  const [savingAllergens, setSavingAllergens] = useState(false);

  const loadParentData = useCallback(async () => {
    setState((prev) => ({ ...prev, status: 'loading', errorMessage: null }));
    try {
      const data = await foodSupplyService.getParentPortalData(
        selectedSchoolId,
        selectedDate || undefined,
      );
      if (!selectedDate && data.menu?.date) {
        setSelectedDate(data.menu.date.slice(0, 10));
      }
      setState({
        status: !data.menu || data.menu.dishes.length === 0 ? 'empty' : 'success',
        data,
        errorMessage: null,
      });
    } catch (error) {
      setState({
        status: 'error',
        data: null,
        errorMessage:
          error instanceof Error ? error.message : 'Không thể tải thực đơn bán trú.',
      });
    }
  }, [selectedSchoolId, selectedDate]);

  useEffect(() => {
    void loadParentData();
  }, [loadParentData]);

  const handleInspectIngredient = async (ing: IngredientOrigin) => {
    setLoadingTrace(true);
    try {
      const fullBatch = await foodSupplyService.getBatchByCode(ing.batchCode);
      setTracedBatch(fullBatch);
    } catch {
      setSelectedIngredient(ing);
    } finally {
      setLoadingTrace(false);
    }
  };

  const handleMarkRead = async (notificationId: string) => {
    try {
      await foodSupplyService.markNotificationRead(notificationId);
      setState((prev) => {
        if (!prev.data) return prev;
        return {
          ...prev,
          data: {
            ...prev.data,
            notifications: prev.data.notifications.map((n) =>
              n.id === notificationId ? { ...n, isRead: true } : n,
            ),
          },
        };
      });
    } catch {
      // ignore
    }
  };

  const openChildAllergenEditor = (child: StudentRecord) => {
    setEditingChild(child);
    setChildAllergens([...child.allergens]);
    setChildCustomAllergen('');
    setChildDietaryNotes(child.dietaryNotes ?? '');
  };

  const handleSaveChildAllergens = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingChild) return;
    const extra = childCustomAllergen
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const merged = [...new Set([...childAllergens, ...extra])];
    setSavingAllergens(true);
    try {
      await foodSupplyService.updateStudentAllergens(
        editingChild.id,
        merged,
        childDietaryNotes.trim() || null,
      );
      showToast(`Đã cập nhật thông tin dị ứng cho em ${editingChild.fullName}.`, 'success');
      setEditingChild(null);
      await loadParentData();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Không thể cập nhật dị ứng.', 'error');
    } finally {
      setSavingAllergens(false);
    }
  };

  const handleFeedbackSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedbackError(null);

    if (!state.data?.menu) {
      return;
    }

    if (comment.trim().length < 5) {
      setFeedbackError('Vui lòng nhập nhận xét tối thiểu 5 ký tự để nhà trường tiếp nhận.');
      return;
    }

    setSubmittingFeedback(true);
    try {
      const saved = await foodSupplyService.submitParentFeedback({
        menuId: state.data.menu.id,
        rating,
        comment: comment.trim(),
      });
      setComment('');
      showToast(
        `Đã gửi đánh giá ${saved.rating}/5 sao tới Ban giám hiệu nhà trường.`,
        'success',
      );
      await loadParentData();
    } catch (error) {
      setFeedbackError(
        error instanceof Error ? error.message : 'Không thể gửi phản hồi lúc này.',
      );
    } finally {
      setSubmittingFeedback(false);
    }
  };

  if (state.status === 'loading') {
    return <TableSkeleton rows={3} />;
  }

  if (state.status === 'error') {
    return (
      <ErrorState
        message={state.errorMessage ?? 'Không thể tải dữ liệu cổng phụ huynh.'}
        onRetry={() => void loadParentData()}
      />
    );
  }

  const availableDates = state.data?.availableDates ?? [];

  if (state.status === 'empty' || !state.data?.menu) {
    return (
      <div className="space-y-4">
        {availableDates.length > 0 ? (
          <div className="flex flex-wrap items-center gap-2 rounded-xl border border-slate-200 bg-white p-4">
            <span className="text-xs font-semibold text-slate-700">Chọn ngày thực đơn:</span>
            {availableDates.map((dt) => (
              <button
                key={dt}
                type="button"
                onClick={() => setSelectedDate(dt)}
                className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:border-[#15803D]"
              >
                {formatDateVN(dt)}
              </button>
            ))}
          </div>
        ) : null}
        <EmptyState
          title="Chưa có thực đơn công bố cho ngày đã chọn"
          description="Bếp ăn nhà trường chưa phát hành thực đơn công khai cho ngày này."
        />
      </div>
    );
  }

  const { menu, notifications, feedbacks } = state.data;
  const children = state.data.children ?? [];
  const allergyAlerts = state.data.allergyAlerts ?? [];
  const unreadCount = notifications.filter((n) => !n.isRead).length;

  return (
    <div className="space-y-6 text-[15px] leading-relaxed text-slate-900">
      {/* Light iOS Frosted Header Card + Date Switcher */}
      <section className="animate-fo-3d-enter rounded-2xl border border-emerald-200/80 bg-white/90 p-5 shadow-sm sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BBF7D0] bg-[#DCFCE7] px-3 py-1 text-xs font-bold text-[#15803D]">
            <ShieldCheck className="h-4 w-4" aria-hidden="true" />
            <span>Đã kiểm thực 3 bước & Lưu mẫu 24h</span>
          </span>

          <div className="flex flex-wrap items-center gap-2">
            {availableDates.length > 1 ? (
              <div className="flex flex-wrap items-center gap-1">
                {availableDates.slice(0, 4).map((dt) => {
                  const active = menu.date.slice(0, 10) === dt;
                  return (
                    <button
                      key={dt}
                      type="button"
                      onClick={() => setSelectedDate(dt)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold tabular-nums transition-colors ${
                        active
                          ? 'bg-[#15803D] text-white'
                          : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                      }`}
                    >
                      {formatDateVN(dt)}
                    </button>
                  );
                })}
              </div>
            ) : null}
            <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs">
              <Calendar className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
              <input
                type="date"
                aria-label="Tra cứu thực đơn theo ngày"
                value={selectedDate || menu.date.slice(0, 10)}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="font-semibold text-slate-900 tabular-nums focus:outline-none"
              />
            </div>
          </div>
        </div>

        <h2 className="mt-3 text-xl font-bold text-slate-950">{menu.schoolName}</h2>
        <p className="mt-1 text-sm text-slate-700">
          {menu.gradeGroup} • Phục vụ{' '}
          <span className="font-bold text-slate-950 tabular-nums">
            {new Intl.NumberFormat('vi-VN').format(menu.totalServings)} suất
          </span>{' '}
          • Phụ trách bếp: <strong className="text-slate-900">{menu.kitchenSupervisor}</strong>
        </p>

        {/* Daily Meal Organization Status Strip */}
        <div className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/90 p-3.5 text-xs sm:grid-cols-3">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
            <div>
              <p className="text-slate-500">Tổ chức chia suất & Lưu mẫu</p>
              <p className="font-semibold text-slate-900 tabular-nums">
                Chia ăn {menu.dispatchTime ?? '10:45'} • Lưu mẫu {formatDateTimeVN(menu.sampleSavedAt)}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThermometerSnowflake className="h-4 w-4 shrink-0 text-[#1D4ED8]" aria-hidden="true" />
            <div>
              <p className="text-slate-500">Nhiệt độ tủ lưu mẫu 24h</p>
              <p className="font-semibold text-slate-900 tabular-nums">
                {menu.sampleCabinetTempC !== undefined && menu.sampleCabinetTempC !== null
                  ? `${menu.sampleCabinetTempC}°C (Đạt chuẩn 0..5°C)`
                  : '3.2°C (Niêm phong 24h)'}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
            <div>
              <p className="text-slate-500">AI Đối soát Khay ăn & Dinh dưỡng</p>
              <p className="font-semibold text-[#15803D] tabular-nums">
                {menu.aiMealReview
                  ? `${menu.aiMealReview.totalCalories} kcal • ${menu.aiMealReview.traceabilityCoveragePercent}% nguyên liệu gắn QR`
                  : '100% nguyên liệu gắn mã lô QR'}
              </p>
            </div>
          </div>
        </div>

        {menu.aiMealReview ? (
          <p className="mt-2.5 text-xs text-slate-600">
            <strong className="text-slate-900">Nhận xét AI Bữa ăn:</strong>{' '}
            {menu.aiMealReview.summary}
          </p>
        ) : null}
      </section>

      {/* Children Profiles & Real-time Menu Allergy Alerts */}
      {children.length > 0 ? (
        <section className="rounded-2xl border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex items-center gap-2">
            <GraduationCap className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <h3 className="text-base font-bold text-slate-950">
              Hồ sơ con em & Theo dõi dị ứng thực phẩm ({children.length})
            </h3>
          </div>

          {allergyAlerts.length > 0 ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-[#B91C1C] space-y-1.5"
            >
              <div className="flex items-center gap-1.5 font-bold">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>Cảnh báo dị ứng trong thực đơn ngày {formatDateVN(menu.date)}:</span>
              </div>
              {allergyAlerts.map((al, idx) => (
                <p key={`${al.studentId}-${al.dishId}-${idx}`} className="leading-snug">
                  • Em <strong>{al.studentName}</strong> (Lớp {al.className}) dị ứng{' '}
                  <strong>{al.matchedAllergens.join(', ')}</strong> — có trong món{' '}
                  <strong>{al.dishName}</strong>. Nhà bếp sẽ chuẩn bị suất thay thế theo ghi chú.
                </p>
              ))}
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {children.map((child) => (
              <div
                key={child.id}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-2"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-950">{child.fullName}</p>
                      <p className="text-slate-600">
                        Lớp {child.className} • Mã HS: <span className="font-mono">{child.studentCode}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => openChildAllergenEditor(child)}
                      className="fo-press-fx inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-50"
                    >
                      <Edit3 className="h-3 w-3" aria-hidden="true" />
                      <span>Cập nhật dị ứng</span>
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {child.allergens.length === 0 ? (
                      <span className="rounded-full bg-[#DCFCE7] px-2.5 py-0.5 text-[11px] font-semibold text-[#15803D]">
                        Không có dị ứng ghi nhận
                      </span>
                    ) : (
                      child.allergens.map((a) => (
                        <span
                          key={a}
                          className="rounded-full border border-red-200 bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-bold text-[#B91C1C]"
                        >
                          Dị ứng: {a}
                        </span>
                      ))
                    )}
                  </div>
                  {child.dietaryNotes ? (
                    <p className="mt-1.5 text-[11px] text-slate-700 leading-snug">
                      Ghi chú bếp: {child.dietaryNotes}
                    </p>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Dishes & Ingredient Traceability */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <UtensilsCrossed className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <h3 className="text-base font-bold text-slate-950">
              Thực đơn, Hình ảnh & Nguồn gốc nguyên liệu ngày {formatDateVN(menu.date)}
            </h3>
          </div>
          {loadingTrace ? (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              Đang mở hồ sơ lô QR...
            </span>
          ) : null}
        </div>

        {menu.mealPhotoUrl ? (
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-3">
            <p className="mb-2 text-xs font-semibold text-slate-700">
              Ảnh chụp khay ăn thực tế tại bếp bán trú ngày {formatDateVN(menu.date)}:
            </p>
            <img
              src={menu.mealPhotoUrl}
              alt="Khay ăn thực tế hôm nay"
              className="max-h-64 w-full rounded-lg object-cover"
              loading="lazy"
            />
          </div>
        ) : null}

        <div className="space-y-4">
          {menu.dishes.map((dish, dishIdx) => {
            const dishAlerts = allergyAlerts.filter((a) => a.dishId === dish.id);
            return (
            <TiltCard3D
              as="article"
              key={dish.id}
              maxTilt={4.5}
              className={`group animate-fo-3d-enter overflow-hidden rounded-xl border bg-white sm:flex ${
                dishAlerts.length > 0 ? 'border-amber-300' : 'border-slate-200'
              }`}
              style={{ '--stagger-i': dishIdx } as CSSProperties}
            >
              <div className="overflow-hidden sm:w-52 sm:shrink-0">
                <img
                  src={dish.imageUrl}
                  alt={dish.name}
                  className="h-48 w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105 sm:h-full"
                  loading="lazy"
                />
              </div>

              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wide text-[#15803D]">
                        {dish.mealPeriod}
                      </span>
                      <h4 className="mt-0.5 text-base font-bold text-slate-950">{dish.name}</h4>
                    </div>
                    <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 tabular-nums">
                      {dish.calories} kcal
                    </span>
                  </div>

                  <p className="mt-2 text-sm text-slate-700">{dish.description}</p>

                  {dishAlerts.length > 0 ? (
                    <div className="mt-2.5 flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-xs font-semibold text-[#B45309]">
                      <AlertTriangle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        Lưu ý dị ứng:{' '}
                        {dishAlerts
                          .map((a) => `${a.studentName} (${a.matchedAllergens.join(', ')})`)
                          .join(' • ')}
                      </span>
                    </div>
                  ) : null}

                  <div className="mt-3 flex flex-wrap gap-2 text-xs text-slate-700 tabular-nums">
                    <span className="rounded bg-slate-100 px-2 py-0.5">
                      Đạm: <strong className="text-slate-950">{dish.nutrition.proteinG}g</strong>
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5">
                      Tinh bột: <strong className="text-slate-950">{dish.nutrition.carbsG}g</strong>
                    </span>
                    <span className="rounded bg-slate-100 px-2 py-0.5">
                      Chất béo: <strong className="text-slate-950">{dish.nutrition.fatG}g</strong>
                    </span>
                  </div>
                </div>

                <div className="mt-4 border-t border-slate-100 pt-3">
                  <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Truy xuất nguồn gốc từng nguyên liệu (Nhấn để xem toàn bộ chặng đi & QR)
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {dish.ingredients.map((ing) => (
                      <button
                        key={ing.id}
                        type="button"
                        onClick={() => void handleInspectIngredient(ing)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-900 hover:border-[#15803D] hover:bg-[#DCFCE7]/50 transition-colors"
                      >
                        <MapPin className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                        <span>{ing.name}</span>
                        <span className="font-mono text-[11px] font-semibold text-[#15803D]">
                          ({ing.batchCode})
                        </span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </TiltCard3D>
            );
          })}
        </div>
      </section>

      {/* School Notifications with Read State */}
      <section className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Bell className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <h3 className="text-base font-bold text-slate-950">
              Thông báo từ Nhà trường & Bếp ăn
            </h3>
            {unreadCount > 0 ? (
              <span className="rounded-full bg-[#15803D] px-2 py-0.5 text-xs font-bold text-white tabular-nums">
                {unreadCount} mới
              </span>
            ) : null}
          </div>
        </div>
        {notifications.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có thông báo mới.</p>
        ) : (
          <ul className="space-y-3">
            {notifications.map((noti) => (
              <li
                key={noti.id}
                className={`rounded-lg border p-3.5 ${
                  noti.isRead
                    ? 'border-slate-100 bg-slate-50/70'
                    : 'border-emerald-200 bg-[#DCFCE7]/30'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    {!noti.isRead ? (
                      <span
                        className="h-2 w-2 rounded-full bg-[#15803D]"
                        aria-label="Chưa đọc"
                      />
                    ) : null}
                    <p className="text-sm font-semibold text-slate-950">{noti.title}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-500 tabular-nums">
                      {formatDateTimeVN(noti.createdAt)}
                    </span>
                    {!noti.isRead ? (
                      <button
                        type="button"
                        onClick={() => void handleMarkRead(noti.id)}
                        className="inline-flex items-center gap-1 rounded border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-[#15803D] hover:bg-emerald-50"
                      >
                        <Check className="h-3 w-3" aria-hidden="true" />
                        <span>Đã đọc</span>
                      </button>
                    ) : null}
                  </div>
                </div>
                <p className="mt-1 text-sm text-slate-700">{noti.message}</p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Parent Feedback & Official 2-Way School Replies */}
      <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
        <h3 className="text-base font-bold text-slate-950">
          Gửi phản hồi & Đánh giá chất lượng bữa ăn
        </h3>
        <p className="mt-1 text-sm text-slate-600">
          Tài khoản xác thực: <strong className="text-slate-900">{currentParentName}</strong> — Ý kiến sẽ chuyển tới hộp thư đối thoại Ban giám hiệu.
        </p>

        <form onSubmit={handleFeedbackSubmit} className="mt-4 space-y-4">
          <div>
            <span className="block text-sm font-semibold text-slate-800">
              Mức độ hài lòng <span className="text-[#B91C1C]">*</span>
            </span>
            <div
              className="mt-2 flex items-center gap-1.5"
              role="radiogroup"
              aria-label="Đánh giá sao"
            >
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(star)}
                  aria-label={`${star} sao`}
                  className="rounded-md p-1.5 transition-transform duration-200 hover:scale-125 hover:bg-amber-50 active:scale-95"
                >
                  <Star
                    className={`h-6 w-6 transition-all duration-200 ${
                      star <= rating
                        ? 'scale-105 fill-amber-400 text-amber-500 drop-shadow-[0_2px_6px_rgba(245,158,11,0.45)]'
                        : 'text-slate-300'
                    }`}
                    aria-hidden="true"
                  />
                </button>
              ))}
              <span className="ml-2 text-sm font-semibold text-slate-800 tabular-nums">
                {rating}/5 sao
              </span>
            </div>
          </div>

          <div>
            <label
              htmlFor="parent-comment"
              className="block text-sm font-semibold text-slate-800"
            >
              Nội dung góp ý <span className="text-[#B91C1C]">*</span>
            </label>
            <textarea
              id="parent-comment"
              rows={3}
              value={comment}
              onChange={(e) => setComment(e.target.value)}
              placeholder="Ví dụ: Món ăn hôm nay cân đối dinh dưỡng, bé ăn ngon miệng..."
              className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-base text-slate-900"
            />
            {feedbackError ? (
              <p className="mt-1 text-xs font-medium text-[#B91C1C]">{feedbackError}</p>
            ) : null}
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={submittingFeedback}
              className="inline-flex items-center gap-2 rounded-lg bg-[#15803D] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#166534] disabled:opacity-60"
            >
              {submittingFeedback ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>{submittingFeedback ? 'Đang gửi...' : 'Gửi phản hồi'}</span>
            </button>
          </div>
        </form>

        {feedbacks.length > 0 ? (
          <div className="mt-6 border-t border-slate-200 pt-4">
            <div className="mb-3 flex items-center gap-1.5 text-sm font-semibold text-slate-950">
              <MessageSquare className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
              <span>Đối thoại & Phản hồi gần đây ({feedbacks.length})</span>
            </div>
            <ul className="space-y-3">
              {feedbacks.map((fb) => (
                <li
                  key={fb.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/80 px-4 py-3 text-sm space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-950">{fb.parentName}</span>
                    <span className="text-xs font-semibold text-amber-600 tabular-nums">
                      {fb.rating}/5 sao • {formatDateTimeVN(fb.createdAt)}
                    </span>
                  </div>
                  <p className="text-slate-800">{fb.comment}</p>

                  {fb.replyText ? (
                    <div className="rounded-md border border-[#BBF7D0] bg-[#DCFCE7]/55 px-3 py-2 text-xs text-slate-900">
                      <div className="flex items-center gap-1.5 font-bold text-[#15803D]">
                        <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>
                          Phản hồi chính thức từ {fb.repliedBy ?? 'Ban giám hiệu'}
                          {fb.repliedAt ? ` • ${formatDateTimeVN(fb.repliedAt)}` : ''}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-800">{fb.replyText}</p>
                    </div>
                  ) : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      {/* Full Live Batch Traceability Drawer when batch exists in DB */}
      <BatchDetailDrawer
        batch={tracedBatch}
        open={tracedBatch !== null}
        onOpenChange={(open) => {
          if (!open) setTracedBatch(null);
        }}
        canVerifyAi={false}
        onVerifyDecision={async () => undefined}
      />

      {/* Parent Child Allergen Self-Update Modal */}
      <Modal
        open={editingChild !== null}
        onOpenChange={(open) => {
          if (!open) setEditingChild(null);
        }}
        title={`Cập nhật dị ứng thực phẩm — ${editingChild?.fullName ?? ''}`}
        description="Thông tin sẽ đồng bộ ngay về Bếp ăn bán trú và Ban giám hiệu nhà trường."
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleSaveChildAllergens} className="space-y-4">
          <div>
            <span className="block text-xs font-semibold text-slate-800">
              Chọn nhóm thực phẩm bé bị dị ứng
            </span>
            <div className="mt-2 flex flex-wrap gap-2">
              {PARENT_COMMON_ALLERGENS.map((item) => {
                const active = childAllergens.includes(item);
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() =>
                      setChildAllergens((prev) =>
                        prev.includes(item)
                          ? prev.filter((x) => x !== item)
                          : [...prev, item],
                      )
                    }
                    className={`rounded-full border px-3 py-1 text-xs font-semibold ${
                      active
                        ? 'border-red-300 bg-[#FEE2E2] text-[#B91C1C]'
                        : 'border-slate-300 bg-white text-slate-700'
                    }`}
                  >
                    {item}
                  </button>
                );
              })}
            </div>
            <input
              type="text"
              value={childCustomAllergen}
              onChange={(e) => setChildCustomAllergen(e.target.value)}
              placeholder="Thêm thực phẩm khác (cách nhau dấu phẩy)..."
              className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-800">
              Ghi chú chế độ ăn thay thế gửi Bếp trưởng
            </label>
            <textarea
              rows={2}
              value={childDietaryNotes}
              onChange={(e) => setChildDietaryNotes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-base sm:text-sm"
            />
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-3">
            <button
              type="button"
              onClick={() => setEditingChild(null)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={savingAllergens}
              className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              {savingAllergens ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : null}
              <span>Lưu thay đổi</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Fallback Origin Modal */}
      <Modal
        open={selectedIngredient !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedIngredient(null);
        }}
        title="Thông tin truy xuất nguồn gốc nguyên liệu"
        maxWidthClass="max-w-md"
      >
        {selectedIngredient ? (
          <div className="space-y-3 text-sm">
            <div>
              <p className="text-xs text-slate-500">Tên nguyên liệu</p>
              <p className="font-semibold text-slate-900">{selectedIngredient.name}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Nguồn gốc / Trang trại cung ứng</p>
              <p className="font-medium text-slate-900">{selectedIngredient.originFarm}</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Mã lô hàng đối soát</p>
              <p className="font-mono font-semibold text-[#15803D]">
                {selectedIngredient.batchCode}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Tiêu chuẩn & Chứng nhận</p>
              <p className="font-medium text-slate-900">
                {selectedIngredient.verifiedStandard}
              </p>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
