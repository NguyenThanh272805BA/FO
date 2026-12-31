import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  GraduationCap,
  Loader2,
  PackageCheck,
  Plus,
  QrCode,
  ThermometerSnowflake,
  Trash2,
  Upload,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/DialogPrimitives';
import { QrScannerModal } from '@/components/ui/QrScannerModal';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { AI_STATUS_MAP, BATCH_STATUS_MAP } from '@/config/status-maps';
import { KitchenCompliancePanels } from '@/features/kitchen/KitchenCompliancePanels';
import { StudentAllergyPanel } from '@/features/students/StudentAllergyPanel';
import { formatDateTimeVN, formatDateVN, formatQuantity } from '@/lib/formatters';
import { enqueueOfflineAction } from '@/lib/offlineQueue';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState } from '@/types/api';
import type { FoodBatch } from '@/types/batch';
import type { MealDish, ParentPortalPayload } from '@/types/menu';
import type { WarehouseRecord } from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

interface KitchenWorkspaceProps {
  currentUser: AuthenticatedUser;
}

interface KitchenData {
  batches: readonly FoodBatch[];
  warehouses: readonly WarehouseRecord[];
  portal: ParentPortalPayload;
}

export function KitchenWorkspace({ currentUser }: KitchenWorkspaceProps) {
  const { showToast } = useToast();
  const schoolId = currentUser.schoolId ?? 'sch-01';
  const [activeTab, setActiveTab] = useState<'ops' | 'compliance' | 'students'>('ops');
  const [qrOpen, setQrOpen] = useState(false);
  const [selectedMenuDate, setSelectedMenuDate] = useState('2026-12-24');
  const [state, setState] = useState<AsyncState<KitchenData>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });

  // Intake inspection modal (supports partial delivery & discrepancy reconciliation)
  const [intakeBatch, setIntakeBatch] = useState<FoodBatch | null>(null);
  const [measuredTemp, setMeasuredTemp] = useState('3.2');
  const [acceptedQty, setAcceptedQty] = useState('');
  const [rejectionReason, setRejectionReason] = useState('');
  const [isPartialDelivery, setIsPartialDelivery] = useState(false);
  const [targetWarehouseId, setTargetWarehouseId] = useState('');
  const [intakeNotes, setIntakeNotes] = useState(
    'Bao bì nguyên niêm phong, cảm quan tươi tốt, đã trích mẫu lưu tủ 24h.',
  );
  const [intakeAttachmentUrl, setIntakeAttachmentUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);

  // Warehouse temp update modal
  const [checkingWarehouse, setCheckingWarehouse] = useState<WarehouseRecord | null>(null);
  const [whTemp, setWhTemp] = useState('3.5');
  const [whHumidity, setWhHumidity] = useState('65');

  // Add / Edit dish modal (supports multi-batch ingredients!)
  const [dishOpen, setDishOpen] = useState(false);
  const [editingDish, setEditingDish] = useState<MealDish | null>(null);
  const [dishName, setDishName] = useState('');
  const [mealPeriod, setMealPeriod] = useState<'Bữa trưa' | 'Bữa phụ chiều'>('Bữa trưa');
  const [calories, setCalories] = useState('420');
  const [proteinG, setProteinG] = useState('24');
  const [carbsG, setCarbsG] = useState('52');
  const [fatG, setFatG] = useState('12');
  const [dishDesc, setDishDesc] = useState('');
  const [dishImageUrl, setDishImageUrl] = useState('');
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [dishToDelete, setDishToDelete] = useState<MealDish | null>(null);

  const loadKitchen = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const [batchesRes, warehouses, portal] = await Promise.all([
        foodSupplyService.listBatches({
          search: '',
          status: 'ALL',
          schoolId,
          page: 1,
          pageSize: 30,
        }),
        foodSupplyService.listWarehouses(schoolId),
        foodSupplyService.getParentPortalData(schoolId, selectedMenuDate),
      ]);
      if (warehouses[0]) {
        setTargetWarehouseId((prev) => prev || warehouses[0].id);
      }
      const validBatches = batchesRes.items.filter((b) => b.status === 'VALID');
      if (validBatches[0]) {
        setSelectedBatchIds((prev) => (prev.length > 0 ? prev : [validBatches[0].id]));
      }
      setState({
        status: 'success',
        data: { batches: batchesRes.items, warehouses, portal },
        errorMessage: null,
      });
    } catch (error) {
      setState({
        status: 'error',
        data: null,
        errorMessage: error instanceof Error ? error.message : 'Lỗi tải dữ liệu bếp ăn.',
      });
    }
  }, [schoolId, selectedMenuDate]);

  useEffect(() => {
    void loadKitchen();
  }, [loadKitchen]);

  const handleFileUpload = async (
    e: ChangeEvent<HTMLInputElement>,
    setter: (url: string) => void,
    visibility: 'PUBLIC' | 'PRIVATE' = 'PRIVATE',
    category: 'MEAL_PHOTO' | 'INSPECTION' = 'INSPECTION',
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const saved = await foodSupplyService.uploadFile(file, { visibility, category });
      setter(saved.url);
      showToast('Đã tải ảnh lên hệ thống.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Không thể tải ảnh.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const openIntakeForBatch = (b: FoodBatch) => {
    setMeasuredTemp(String(b.temperatureC ?? 3.2));
    setAcceptedQty(String(b.quantity));
    setRejectionReason('');
    setIsPartialDelivery(false);
    setIntakeAttachmentUrl('');
    setIntakeBatch(b);
  };

  const handleQrBatchDetected = async (batchCode: string) => {
    const localMatch = state.data?.batches.find(
      (b) => b.batchCode.toUpperCase() === batchCode.toUpperCase(),
    );
    if (localMatch) {
      if (localMatch.status === 'IN_TRANSIT' || localMatch.status === 'REVIEW_NEEDED') {
        openIntakeForBatch(localMatch);
        showToast(`Đã quét mã ${localMatch.batchCode} — mở phiếu kiểm thực tiếp nhận.`, 'success');
      } else {
        showToast(
          `Lô ${localMatch.batchCode} (${localMatch.foodName}) hiện ở trạng thái ${BATCH_STATUS_MAP[localMatch.status].label}.`,
          'info',
        );
      }
      return;
    }
    try {
      const remote = await foodSupplyService.getBatchByCode(batchCode);
      if (remote.status === 'IN_TRANSIT' || remote.status === 'REVIEW_NEEDED') {
        openIntakeForBatch(remote);
      } else {
        showToast(`Đã tìm thấy lô ${remote.batchCode} (${remote.foodName}).`, 'info');
      }
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : `Không tìm thấy mã lô ${batchCode} tại bếp trường.`,
        'error',
      );
    }
  };

  const handleConfirmIntake = async (accepted: boolean) => {
    if (!intakeBatch) return;
    const parsedAccepted = Number(acceptedQty);
    const actualAccepted =
      accepted && Number.isFinite(parsedAccepted) && parsedAccepted >= 0
        ? Math.min(intakeBatch.quantity, parsedAccepted)
        : accepted
          ? intakeBatch.quantity
          : 0;
    const actualRejected = accepted
      ? Math.max(0, Math.round((intakeBatch.quantity - actualAccepted) * 100) / 100)
      : intakeBatch.quantity;

    if (accepted && actualRejected > 0 && rejectionReason.trim().length < 3) {
      showToast('Vui lòng nhập lý do chênh lệch / trả lại một phần hàng.', 'error');
      return;
    }

    setBusy(true);
    try {
      await foodSupplyService.receiveBatchAtKitchen(intakeBatch.id, {
        warehouseId: targetWarehouseId || null,
        measuredTempC: Number(measuredTemp) || 4.0,
        accepted,
        acceptedQuantity: actualAccepted,
        rejectedQuantity: actualRejected,
        rejectionReason: rejectionReason.trim() || null,
        isPartialDelivery,
        notes: intakeNotes,
        attachmentUrl: intakeAttachmentUrl || null,
      });
      showToast(
        accepted
          ? actualRejected > 0
            ? `Đã tiếp nhận một phần lô ${intakeBatch.batchCode} (${actualAccepted}/${intakeBatch.quantity} ${intakeBatch.unit}, trả lại ${actualRejected} ${intakeBatch.unit}).`
            : `Đã tiếp nhận lô ${intakeBatch.batchCode} nhập kho bếp & ghi tồn kho FEFO.`
          : `Đã lập biên bản từ chối lô ${intakeBatch.batchCode}.`,
        accepted ? 'success' : 'info',
      );
      setIntakeBatch(null);
      setIntakeAttachmentUrl('');
      await loadKitchen();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Không thể tiếp nhận lô hàng này.',
        'error',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleWarehouseUpdate = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!checkingWarehouse) return;
    const payload = {
      currentTempC: Number(whTemp),
      humidityPercent: Number(whHumidity),
    };
    if (!navigator.onLine) {
      enqueueOfflineAction({
        kind: 'warehouse_check',
        label: `Đo nhiệt độ ${checkingWarehouse.name} (${payload.currentTempC}°C)`,
        warehouseId: checkingWarehouse.id,
        payload,
      });
      showToast(
        'Đang ngoại tuyến: đã lưu bản ghi đo nhiệt độ vào hàng đợi đồng bộ.',
        'info',
      );
      setCheckingWarehouse(null);
      return;
    }
    setBusy(true);
    try {
      await foodSupplyService.updateWarehouseCheck(checkingWarehouse.id, payload);
      showToast(`Đã ghi nhận nhiệt độ ${checkingWarehouse.name}.`, 'success');
      setCheckingWarehouse(null);
      await loadKitchen();
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Lỗi cập nhật kho.';
      if (error instanceof TypeError || /fetch|network/i.test(msg)) {
        enqueueOfflineAction({
          kind: 'warehouse_check',
          label: `Đo nhiệt độ ${checkingWarehouse.name} (${payload.currentTempC}°C)`,
          warehouseId: checkingWarehouse.id,
          payload,
        });
        showToast(
          'Mất kết nối mạng: đã lưu tạm bản ghi nhiệt độ để tự đồng bộ khi có mạng.',
          'info',
        );
        setCheckingWarehouse(null);
      } else {
        showToast(msg, 'error');
      }
    } finally {
      setBusy(false);
    }
  };

  const openCreateDish = (validBatches: readonly FoodBatch[]) => {
    setEditingDish(null);
    setDishName('');
    setMealPeriod('Bữa trưa');
    setCalories('420');
    setProteinG('24');
    setCarbsG('52');
    setFatG('12');
    setDishDesc('');
    setDishImageUrl('');
    setSelectedBatchIds(validBatches[0] ? [validBatches[0].id] : []);
    setDishOpen(true);
  };

  const openEditDish = (dish: MealDish, allBatches: readonly FoodBatch[]) => {
    setEditingDish(dish);
    setDishName(dish.name);
    setMealPeriod(dish.mealPeriod);
    setCalories(String(dish.calories));
    setProteinG(String(dish.nutrition.proteinG));
    setCarbsG(String(dish.nutrition.carbsG));
    setFatG(String(dish.nutrition.fatG));
    setDishDesc(dish.description);
    setDishImageUrl(dish.imageUrl);
    const matchedIds = dish.ingredients
      .map((ing) => ing.batchId ?? allBatches.find((b) => b.batchCode === ing.batchCode)?.id)
      .filter((id): id is string => Boolean(id));
    setSelectedBatchIds(matchedIds);
    setDishOpen(true);
  };

  const toggleBatchSelection = (batchId: string) => {
    setSelectedBatchIds((prev) =>
      prev.includes(batchId) ? prev.filter((id) => id !== batchId) : [...prev, batchId],
    );
  };

  const handleSaveDish = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!dishName.trim() || selectedBatchIds.length === 0) {
      showToast('Vui lòng nhập tên món và chọn ít nhất 1 lô nguyên liệu đạt chuẩn.', 'error');
      return;
    }
    setBusy(true);
    try {
      if (editingDish) {
        await foodSupplyService.updateDish(editingDish.id, {
          name: dishName.trim(),
          mealPeriod,
          calories: Number(calories) || 380,
          proteinG: Number(proteinG) || 22,
          carbsG: Number(carbsG) || 48,
          fatG: Number(fatG) || 10,
          description:
            dishDesc.trim() ||
            'Chế biến tại bếp ăn bán trú từ nguyên liệu đạt chuẩn kiểm thực.',
          imageUrl: dishImageUrl || null,
          batchIds: selectedBatchIds,
        });
        showToast(`Đã cập nhật món "${dishName.trim()}".`, 'success');
      } else {
        await foodSupplyService.addDishToMenu({
          schoolId,
          menuDate: selectedMenuDate,
          name: dishName.trim(),
          mealPeriod,
          calories: Number(calories) || 380,
          proteinG: Number(proteinG) || 22,
          carbsG: Number(carbsG) || 48,
          fatG: Number(fatG) || 10,
          description:
            dishDesc.trim() ||
            'Chế biến tại bếp ăn bán trú từ nguyên liệu đạt chuẩn kiểm thực.',
          imageUrl: dishImageUrl || null,
          batchIds: selectedBatchIds,
        });
        showToast(
          `Đã công bố món "${dishName.trim()}" gắn ${selectedBatchIds.length} mã lô QR cho ngày ${formatDateVN(selectedMenuDate)}!`,
          'success',
        );
      }
      setDishOpen(false);
      await loadKitchen();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Lỗi lưu món ăn.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDeleteDish = async () => {
    if (!dishToDelete) return;
    setBusy(true);
    try {
      await foodSupplyService.deleteDish(dishToDelete.id);
      showToast(`Đã gỡ món "${dishToDelete.name}" khỏi thực đơn ngày.`, 'info');
      setDishToDelete(null);
      await loadKitchen();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Không thể xóa món.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (state.status === 'loading') return <TableSkeleton rows={4} />;
  if (state.status === 'error' || !state.data) {
    return (
      <ErrorState
        message={state.errorMessage ?? 'Lỗi tải bàn vận hành bếp.'}
        onRetry={() => void loadKitchen()}
      />
    );
  }

  const { batches, warehouses, portal } = state.data;
  const incomingBatches = batches.filter(
    (b) => b.status === 'IN_TRANSIT' || b.status === 'REVIEW_NEEDED',
  );
  const validBatches = batches.filter((b) => b.status === 'VALID');

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <UtensilsCrossed className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">
              Bàn Vận hành Bếp ăn, Kiểm thực 3 bước & Thực đơn Đa ngày
            </h2>
          </div>
          <p className="mt-0.5 text-sm text-slate-600">
            Đo nhiệt độ tiếp nhận theo ngưỡng danh mục, chặn nhập kho lô bất thường và gắn đa lô nguyên liệu cho từng món ăn.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs">
            <Calendar className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
            <input
              type="date"
              aria-label="Chọn ngày thực đơn"
              value={selectedMenuDate}
              onChange={(e) => setSelectedMenuDate(e.target.value)}
              className="font-semibold text-slate-900 tabular-nums focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-50"
          >
            <QrCode className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <span>Quét QR lô hàng</span>
          </button>
          <button
            type="button"
            onClick={() => openCreateDish(validBatches)}
            className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Thêm món vào Thực đơn</span>
          </button>
        </div>
      </div>

      {/* Kitchen Section Tabs (Mobile-friendly wrap) */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab('ops')}
          className={`fo-press-fx inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
            activeTab === 'ops'
              ? 'bg-[#15803D] text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
          }`}
        >
          <PackageCheck className="h-4 w-4" aria-hidden="true" />
          <span>Tiếp nhận, Thực đơn & Kho ({incomingBatches.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('compliance')}
          className={`fo-press-fx inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
            activeTab === 'compliance'
              ? 'bg-[#15803D] text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
          }`}
        >
          <ClipboardCheck className="h-4 w-4" aria-hidden="true" />
          <span>Sổ Kiểm thực 3 bước & Lưu mẫu 24h</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('students')}
          className={`fo-press-fx inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
            activeTab === 'students'
              ? 'bg-[#15803D] text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
          }`}
        >
          <GraduationCap className="h-4 w-4" aria-hidden="true" />
          <span>
            Học sinh & Dị ứng
            {(portal.allergyAlerts?.length ?? 0) > 0
              ? ` (${portal.allergyAlerts?.length} cảnh báo)`
              : ''}
          </span>
        </button>
      </div>

      {activeTab === 'compliance' ? (
        <KitchenCompliancePanels
          schoolId={schoolId}
          selectedDate={selectedMenuDate}
          menuId={portal.menu?.id ?? null}
          batches={batches}
          dishes={portal.menu?.dishes ?? []}
          canEdit
        />
      ) : activeTab === 'students' ? (
        <StudentAllergyPanel
          schoolId={schoolId}
          canManage={false}
          allergyAlerts={portal.allergyAlerts ?? []}
        />
      ) : (
        <>
          {(portal.allergyAlerts?.length ?? 0) > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/90 px-4 py-3 text-xs text-[#92400E]">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                <span>
                  Thực đơn ngày {formatDateVN(selectedMenuDate)} có{' '}
                  <strong>{portal.allergyAlerts?.length}</strong> lưu ý dị ứng học sinh cần tách suất riêng.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setActiveTab('students')}
                className="font-bold text-[#B45309] underline"
              >
                Xem chi tiết học sinh
              </button>
            </div>
          ) : null}

      {/* Incoming Batches awaiting Kitchen 3-Step Intake */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <PackageCheck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              Lô thực phẩm chờ Bếp kiểm thực tiếp nhận ({incomingBatches.length})
            </h3>
          </div>
        </div>
        {incomingBatches.length === 0 ? (
          <div className="p-5 text-sm text-slate-600">
            Tất cả các lô thực phẩm giao tới trường hôm nay đã được kiểm thực tiếp nhận xong.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {incomingBatches.map((b) => (
              <li
                key={b.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-4"
              >
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900">
                      {b.batchCode}
                    </span>
                    <StatusBadge config={BATCH_STATUS_MAP[b.status]} />
                    <StatusBadge config={AI_STATUS_MAP[b.aiStatus]} />
                  </div>
                  <p className="mt-1 text-sm font-semibold text-slate-900">
                    {b.foodName} • {formatQuantity(b.quantity, b.unit)}
                  </p>
                  <p className="text-xs text-slate-500">
                    Từ: {b.supplierName} • Chứng từ: {b.certificateNumber}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => openIntakeForBatch(b)}
                  className="rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
                >
                  Kiểm thực & Tiếp nhận
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Daily Menu Dishes Management */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Danh sách Món ăn ngày {formatDateVN(selectedMenuDate)} (
              {portal.menu?.dishes.length ?? 0} món)
            </h3>
            {portal.menu?.aiMealReview ? (
              <p className="text-xs text-[#15803D]">
                AI Dinh dưỡng: {portal.menu.aiMealReview.totalCalories} kcal • Độ phủ truy xuất QR:{' '}
                {portal.menu.aiMealReview.traceabilityCoveragePercent}%
              </p>
            ) : null}
          </div>
        </div>

        {!portal.menu || portal.menu.dishes.length === 0 ? (
          <div className="p-5 text-sm text-slate-600">
            Chưa có món ăn nào cho ngày {formatDateVN(selectedMenuDate)}. Nhấn &ldquo;Thêm món vào Thực đơn&rdquo; để khởi tạo.
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {portal.menu.dishes.map((dish) => (
              <li
                key={dish.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#DCFCE7] px-2 py-0.5 text-[11px] font-bold text-[#15803D]">
                      {dish.mealPeriod}
                    </span>
                    <h4 className="text-sm font-bold text-slate-900">{dish.name}</h4>
                    <span className="text-xs font-semibold text-slate-600 tabular-nums">
                      {dish.calories} kcal
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1.5">
                    {dish.ingredients.map((ing) => (
                      <span
                        key={ing.id}
                        className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700"
                      >
                        {ing.name} ({ing.batchCode})
                      </span>
                    ))}
                  </div>
                </div>

                <div className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEditDish(dish, batches)}
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Sửa món</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setDishToDelete(dish)}
                    aria-label={`Xóa món ${dish.name}`}
                    className="inline-flex items-center gap-1 rounded border border-red-200 bg-white px-2.5 py-1 text-xs font-medium text-[#B91C1C] hover:bg-red-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Cold Storage & 24h Sample Cabinet Check */}
      <section className="space-y-3">
        <h3 className="text-sm font-bold text-slate-900">
          Giám sát Kho thực phẩm & Tủ lưu mẫu thức ăn 24h của trường
        </h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {warehouses.map((wh) => (
            <div
              key={wh.id}
              className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-4 space-y-3"
            >
              <div>
                <span className="font-mono text-[11px] font-semibold text-slate-500">
                  {wh.code}
                </span>
                <h4 className="mt-0.5 text-sm font-bold text-slate-900">{wh.name}</h4>
                <div className="mt-2 flex items-center gap-3 text-xs tabular-nums">
                  <span className="inline-flex items-center gap-1 font-semibold text-slate-900">
                    <ThermometerSnowflake className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                    {wh.currentTempC ?? '—'}°C
                  </span>
                  <span className="text-slate-500">Độ ẩm: {wh.humidityPercent ?? '—'}%</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-500 tabular-nums">
                  Đo lúc: {formatDateTimeVN(wh.lastCheckedAt)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setWhTemp(String(wh.currentTempC ?? 3.5));
                  setWhHumidity(String(wh.humidityPercent ?? 62));
                  setCheckingWarehouse(wh);
                }}
                className="w-full rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100"
              >
                Ghi nhận nhiệt độ mới
              </button>
            </div>
          ))}
        </div>
      </section>
        </>
      )}

      <QrScannerModal
        open={qrOpen}
        onOpenChange={setQrOpen}
        onDetected={(code) => void handleQrBatchDetected(code)}
        title="Quét QR lô hàng tại Bếp ăn"
        description="Quét tem QR trên thùng nguyên liệu giao tới để mở nhanh phiếu kiểm thực tiếp nhận."
      />

      {/* Kitchen Intake Modal (with Partial Delivery & Discrepancy Reconciliation) */}
      <Modal
        open={intakeBatch !== null}
        onOpenChange={(open) => {
          if (!open) setIntakeBatch(null);
        }}
        title={`Kiểm thực tiếp nhận lô ${intakeBatch?.batchCode ?? ''}`}
        description="Bước 1: Đối soát nhiệt độ theo danh mục, chứng từ AI & cảm quan trước khi nhập kho FEFO."
      >
        {intakeBatch ? (
          <div className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700 space-y-1">
              <div>
                <strong>{intakeBatch.foodName}</strong> ({intakeBatch.quantity}{' '}
                {intakeBatch.unit}) — {intakeBatch.supplierName}
              </div>
              {intakeBatch.storageTempMin !== undefined &&
              intakeBatch.storageTempMin !== null &&
              intakeBatch.storageTempMax !== undefined &&
              intakeBatch.storageTempMax !== null ? (
                <div className="text-[#1D4ED8] font-medium tabular-nums">
                  Ngưỡng nhiệt độ chuẩn nhóm {intakeBatch.category}:{' '}
                  {intakeBatch.storageTempMin}°C..{intakeBatch.storageTempMax}°C
                </div>
              ) : null}
            </div>

            {intakeBatch.status === 'ANOMALY' || intakeBatch.aiStatus === 'REJECTED' ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-semibold text-[#B91C1C]">
                Lô hàng này đang bị đánh dấu BẤT THƯỜNG / TỪ CHỐI chứng từ. Hệ thống khóa nút Nhập kho cho tới khi Cán bộ Giám sát thẩm định lại.
              </div>
            ) : null}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Nhiệt độ đo thực tế tại bếp (°C) <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  type="number"
                  step="0.1"
                  value={measuredTemp}
                  onChange={(e) => setMeasuredTemp(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700">
                  Đưa vào kho bảo quản
                </label>
                <select
                  value={targetWarehouseId}
                  onChange={(e) => setTargetWarehouseId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {warehouses.map((w) => (
                    <option key={w.id} value={w.id}>
                      {w.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {/* Partial Delivery & Discrepancy Controls */}
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3 space-y-3">
              <p className="text-xs font-bold text-slate-800">
                Đối soát số lượng thực nhận & giao từng phần (Tổng lô giao: {intakeBatch.quantity}{' '}
                {intakeBatch.unit})
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Số lượng thực nhận đạt chuẩn ({intakeBatch.unit})
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max={intakeBatch.quantity}
                    value={acceptedQty}
                    onChange={(e) => setAcceptedQty(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Số lượng trả lại / chênh lệch
                  </label>
                  <div className="mt-1 rounded-md border border-slate-200 bg-white px-3 py-2 text-sm font-semibold tabular-nums text-slate-800">
                    {Math.max(
                      0,
                      Math.round((intakeBatch.quantity - (Number(acceptedQty) || 0)) * 100) / 100,
                    )}{' '}
                    {intakeBatch.unit}
                  </div>
                </div>
              </div>
              {Number(acceptedQty) < intakeBatch.quantity ? (
                <div>
                  <label className="block text-xs font-semibold text-[#B91C1C]">
                    Lý do chênh lệch / trả lại một phần *
                  </label>
                  <input
                    type="text"
                    value={rejectionReason}
                    onChange={(e) => setRejectionReason(e.target.value)}
                    placeholder="VD: Thiếu 5kg so với phiếu giao, 2 túi rau dập úa trả về..."
                    className="mt-1 w-full rounded-md border border-red-300 bg-white px-3 py-2 text-sm"
                  />
                </div>
              ) : null}
              {intakeBatch.orderId ? (
                <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-700">
                  <input
                    type="checkbox"
                    checked={isPartialDelivery}
                    onChange={(e) => setIsPartialDelivery(e.target.checked)}
                    className="h-4 w-4 accent-[#15803D]"
                  />
                  <span>Đơn đặt hàng còn giao đợt tiếp theo (giữ trạng thái Đang giao)</span>
                </label>
              ) : null}
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Biên bản cảm quan & Lưu mẫu 24h
              </label>
              <textarea
                rows={2}
                value={intakeNotes}
                onChange={(e) => setIntakeNotes(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100">
                <Upload className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                <span>Đính kèm ảnh kiểm thực tiếp nhận</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleFileUpload(e, setIntakeAttachmentUrl)}
                  className="sr-only"
                />
              </label>
              {intakeAttachmentUrl ? (
                <span className="text-xs font-semibold text-[#15803D]">Đã đính kèm ảnh</span>
              ) : null}
            </div>
            <div className="flex flex-wrap justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmIntake(false)}
                className="inline-flex items-center gap-1.5 rounded-md border border-red-300 bg-white px-3.5 py-2 text-xs font-semibold text-[#B91C1C] hover:bg-red-50"
              >
                <XCircle className="h-4 w-4" aria-hidden="true" />
                <span>Từ chối nhận lô</span>
              </button>
              <button
                type="button"
                disabled={
                  busy ||
                  uploading ||
                  intakeBatch.status === 'ANOMALY' ||
                  intakeBatch.aiStatus === 'REJECTED'
                }
                onClick={() => void handleConfirmIntake(true)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534] disabled:opacity-40"
              >
                {busy ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                )}
                <span>Đạt chuẩn — Nhập kho bếp</span>
              </button>
            </div>
          </div>
        ) : null}
      </Modal>

      {/* Warehouse Temp Modal */}
      <Modal
        open={checkingWarehouse !== null}
        onOpenChange={(open) => {
          if (!open) setCheckingWarehouse(null);
        }}
        title={`Ghi nhật ký nhiệt độ — ${checkingWarehouse?.name ?? ''}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleWarehouseUpdate} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Nhiệt độ (°C)</label>
              <input
                type="number"
                step="0.1"
                value={whTemp}
                onChange={(e) => setWhTemp(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Độ ẩm (%)</label>
              <input
                type="number"
                step="1"
                value={whHumidity}
                onChange={(e) => setWhHumidity(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCheckingWarehouse(null)}
              className="rounded-md border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              Cập nhật
            </button>
          </div>
        </form>
      </Modal>

      {/* Add / Edit Dish Modal with Multi-Batch Checkboxes */}
      <Modal
        open={dishOpen}
        onOpenChange={setDishOpen}
        title={
          editingDish
            ? `Chỉnh sửa món ăn — ${editingDish.name}`
            : `Thêm món ăn vào Thực đơn ngày ${formatDateVN(selectedMenuDate)}`
        }
        description="Chọn một hoặc nhiều lô nguyên liệu đạt chuẩn trong kho để tự động liên kết truy xuất QR cho Phụ huynh."
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveDish} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Tên món ăn <span className="text-[#B91C1C]">*</span>
            </label>
            <input
              type="text"
              value={dishName}
              onChange={(e) => setDishName(e.target.value)}
              placeholder="VD: Cá hồi áp chảo sốt cam & Bông cải xanh"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div className="col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Bữa ăn</label>
              <select
                value={mealPeriod}
                onChange={(e) =>
                  setMealPeriod(e.target.value as 'Bữa trưa' | 'Bữa phụ chiều')
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="Bữa trưa">Bữa trưa</option>
                <option value="Bữa phụ chiều">Bữa phụ chiều</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Kcal</label>
              <input
                type="number"
                value={calories}
                onChange={(e) => setCalories(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Đạm (g)</label>
              <input
                type="number"
                value={proteinG}
                onChange={(e) => setProteinG(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Béo (g)</label>
              <input
                type="number"
                value={fatG}
                onChange={(e) => setFatG(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-2.5 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700">
              Chọn các Lô nguyên liệu cấu thành món ăn ({selectedBatchIds.length} lô đã chọn){' '}
              <span className="text-[#B91C1C]">*</span>
            </span>
            <div className="mt-1.5 max-h-40 space-y-1.5 overflow-y-auto rounded-lg border border-slate-200 bg-slate-50 p-2.5">
              {(validBatches.length > 0 ? validBatches : batches).map((b) => {
                const checked = selectedBatchIds.includes(b.id);
                return (
                  <label
                    key={b.id}
                    className={`flex cursor-pointer items-start gap-2.5 rounded-md border px-2.5 py-2 text-xs ${
                      checked
                        ? 'border-[#15803D] bg-[#DCFCE7]/60 text-slate-900 font-semibold'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleBatchSelection(b.id)}
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 accent-[#15803D]"
                    />
                    <span className="shrink-0 font-mono font-bold text-[#15803D]">
                      {b.batchCode}
                    </span>
                    <span className="min-w-0 break-words leading-snug">
                      {b.foodName} ({b.originLocation})
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Mô tả dinh dưỡng</label>
              <input
                type="text"
                value={dishDesc}
                onChange={(e) => setDishDesc(e.target.value)}
                placeholder="Giàu Omega-3, chế biến ít muối..."
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Ảnh món ăn thực tế</label>
              <div className="mt-1 flex items-center gap-2">
                <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100">
                  <Upload className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                  <span>{uploading ? 'Đang tải...' : 'Tải ảnh món'}</span>
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) =>
                      void handleFileUpload(e, setDishImageUrl, 'PUBLIC', 'MEAL_PHOTO')
                    }
                    className="sr-only"
                  />
                </label>
                {dishImageUrl ? (
                  <span className="text-xs font-semibold text-[#15803D]">Đã có ảnh</span>
                ) : null}
              </div>
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setDishOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy || uploading}
              className="rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              {editingDish ? 'Lưu thay đổi món ăn' : 'Công bố lên Thực đơn'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        open={dishToDelete !== null}
        onOpenChange={(open) => {
          if (!open) setDishToDelete(null);
        }}
        title="Xác nhận gỡ món ăn khỏi thực đơn"
        description="Món ăn và liên kết truy xuất QR nguyên liệu của ngày này sẽ bị gỡ khỏi cổng phụ huynh."
        targetLabel={
          dishToDelete ? `${dishToDelete.name} (${dishToDelete.mealPeriod})` : undefined
        }
        confirmLabel="Gỡ món ăn"
        busy={busy}
        onConfirm={() => handleConfirmDeleteDish()}
      />
    </div>
  );
}
