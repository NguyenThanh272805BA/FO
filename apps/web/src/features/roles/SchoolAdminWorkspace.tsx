import {
  BellPlus,
  Building2,
  CheckCircle2,
  ClipboardCheck,
  ClipboardList,
  GraduationCap,
  Loader2,
  MessageSquare,
  Plus,
  Reply,
  Sparkles,
  Star,
  Trash2,
  Upload,
  UtensilsCrossed,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { Modal } from '@/components/ui/DialogPrimitives';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import { ORDER_STATUS_MAP } from '@/config/status-maps';
import { KitchenCompliancePanels } from '@/features/kitchen/KitchenCompliancePanels';
import { StudentAllergyPanel } from '@/features/students/StudentAllergyPanel';
import { formatCurrencyVND, formatDateTimeVN, formatDateVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState } from '@/types/api';
import type { ParentPortalPayload } from '@/types/menu';
import type { FoodCategoryRecord, PurchaseOrder, SupplierRecord } from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

interface SchoolAdminWorkspaceProps {
  currentUser: AuthenticatedUser;
  suppliers: readonly SupplierRecord[];
  categories?: readonly FoodCategoryRecord[];
}

interface SchoolBundle {
  orders: readonly PurchaseOrder[];
  portal: ParentPortalPayload;
}

interface DraftOrderItemRow {
  categoryId: string;
  foodName: string;
  quantity: string;
  unit: 'kg' | 'lít' | 'suất' | 'lô';
  unitPriceVnd: string;
}

export function SchoolAdminWorkspace({
  currentUser,
  suppliers,
  categories = [],
}: SchoolAdminWorkspaceProps) {
  const { showToast } = useToast();
  const schoolId = currentUser.schoolId ?? 'sch-01';
  const [activeTab, setActiveTab] = useState<'overview' | 'students' | 'compliance'>(
    'overview',
  );
  const [complianceDate, setComplianceDate] = useState('2026-12-24');
  const [state, setState] = useState<AsyncState<SchoolBundle>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });

  // Create order modal with multi-row order_items
  const [createOrderOpen, setCreateOrderOpen] = useState(false);
  const [supplierId, setSupplierId] = useState(suppliers[0]?.id ?? '');
  const [deliveryDate, setDeliveryDate] = useState('2026-12-26');
  const [orderNotes, setOrderNotes] = useState('');
  const [orderItems, setOrderItems] = useState<DraftOrderItemRow[]>([
    {
      categoryId: categories[0]?.id ?? '',
      foodName: 'Thịt thăn heo sạch VietGAP',
      quantity: '85',
      unit: 'kg',
      unitPriceVnd: '135000',
    },
    {
      categoryId: categories[1]?.id ?? categories[0]?.id ?? '',
      foodName: 'Cải ngọt hữu cơ Đông Anh',
      quantity: '60',
      unit: 'kg',
      unitPriceVnd: '28000',
    },
  ]);

  // Reject order confirmation modal
  const [orderToReject, setOrderToReject] = useState<PurchaseOrder | null>(null);

  // Menu governance modal
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [menuServings, setMenuServings] = useState('980');
  const [dispatchTime, setDispatchTime] = useState('10:45');
  const [sampleCabinetTempC, setSampleCabinetTempC] = useState('3.2');
  const [mealPhotoUrl, setMealPhotoUrl] = useState('');
  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  // Reply to parent feedback
  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState('');

  // Send notification to parents
  const [notiTitle, setNotiTitle] = useState('');
  const [notiMessage, setNotiMessage] = useState('');
  const [notiSeverity, setNotiSeverity] = useState<'INFO' | 'GOOD' | 'ALERT'>('GOOD');
  const [busy, setBusy] = useState(false);

  const loadSchoolData = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const [orders, portal] = await Promise.all([
        foodSupplyService.listOrders({ schoolId }),
        foodSupplyService.getParentPortalData(schoolId),
      ]);
      if (portal.menu) {
        setMenuServings(String(portal.menu.totalServings));
        setDispatchTime(portal.menu.dispatchTime ?? '10:45');
        setSampleCabinetTempC(
          portal.menu.sampleCabinetTempC !== undefined &&
            portal.menu.sampleCabinetTempC !== null
            ? String(portal.menu.sampleCabinetTempC)
            : '3.2',
        );
        setMealPhotoUrl(portal.menu.mealPhotoUrl ?? '');
      }
      setState({
        status: 'success',
        data: { orders, portal },
        errorMessage: null,
      });
    } catch (error) {
      setState({
        status: 'error',
        data: null,
        errorMessage:
          error instanceof Error ? error.message : 'Lỗi tải dữ liệu trường học.',
      });
    }
  }, [schoolId]);

  useEffect(() => {
    void loadSchoolData();
  }, [loadSchoolData]);

  const handleApproveOrder = async (orderId: string) => {
    setBusy(true);
    try {
      await foodSupplyService.updateOrderStatus(orderId, 'APPROVED');
      showToast('Đã phê duyệt đơn đặt hàng gửi sang Nhà cung cấp.', 'success');
      await loadSchoolData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Lỗi duyệt đơn.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRejectOrder = async () => {
    if (!orderToReject) return;
    setBusy(true);
    try {
      await foodSupplyService.updateOrderStatus(orderToReject.id, 'REJECTED');
      showToast(`Đã từ chối đơn hàng ${orderToReject.orderCode}.`, 'info');
      setOrderToReject(null);
      await loadSchoolData();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Không thể từ chối đơn hàng.',
        'error',
      );
    } finally {
      setBusy(false);
    }
  };

  const computedOrderTotal = orderItems.reduce((sum, row) => {
    const q = Number(row.quantity) || 0;
    const p = Number(row.unitPriceVnd) || 0;
    return sum + Math.round(q * p);
  }, 0);

  const handleCreateOrder = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const validRows = orderItems.filter(
      (r) => r.foodName.trim().length >= 2 && Number(r.quantity) > 0 && Number(r.unitPriceVnd) > 0,
    );
    if (!supplierId || !deliveryDate || validRows.length === 0) {
      showToast('Vui lòng thêm ít nhất 1 mặt hàng hợp lệ có số lượng & đơn giá.', 'error');
      return;
    }
    setBusy(true);
    try {
      await foodSupplyService.createOrder({
        schoolId,
        supplierId,
        deliveryDate: new Date(`${deliveryDate}T06:00:00`).toISOString(),
        notes: orderNotes.trim(),
        items: validRows.map((r) => ({
          categoryId: r.categoryId || null,
          foodName: r.foodName.trim(),
          quantity: Number(r.quantity),
          unit: r.unit,
          unitPriceVnd: Number(r.unitPriceVnd),
        })),
      });
      showToast('Đã tạo đơn đặt hàng kèm danh mục mặt hàng chi tiết.', 'success');
      setOrderNotes('');
      setCreateOrderOpen(false);
      await loadSchoolData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Lỗi tạo đơn hàng.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleMenuPublish = async (
    menuId: string,
    nextStatus: 'DRAFT' | 'PUBLISHED',
  ) => {
    setBusy(true);
    try {
      await foodSupplyService.updateMenuStatus(menuId, nextStatus);
      showToast(
        nextStatus === 'PUBLISHED'
          ? 'Đã phê duyệt & công bố thực đơn lên Cổng Phụ huynh.'
          : 'Đã chuyển thực đơn về bản nháp nội bộ.',
        'success',
      );
      await loadSchoolData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Lỗi cập nhật thực đơn.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleMealPhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingPhoto(true);
    try {
      const saved = await foodSupplyService.uploadFile(file, {
        visibility: 'PUBLIC',
        category: 'MEAL_PHOTO',
      });
      setMealPhotoUrl(saved.url);
      showToast('Đã tải ảnh khay ăn thực tế lên máy chủ.', 'success');
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Không thể tải ảnh.', 'error');
    } finally {
      setUploadingPhoto(false);
      e.target.value = '';
    }
  };

  const handleSaveMenuGovernance = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const currentMenu = state.data?.portal.menu;
    const targetDate = currentMenu
      ? currentMenu.date.slice(0, 10)
      : new Date().toISOString().slice(0, 10);
    setBusy(true);
    try {
      await foodSupplyService.upsertDailyMenu({
        schoolId,
        menuDate: targetDate,
        gradeGroup: currentMenu?.gradeGroup ?? 'Khối Tiểu học (Lớp 1 - Lớp 5)',
        totalServings: Number(menuServings) || 950,
        dispatchTime: dispatchTime.trim() || '10:45',
        sampleCabinetTempC:
          sampleCabinetTempC !== '' ? Number(sampleCabinetTempC) : null,
        mealPhotoUrl: mealPhotoUrl || null,
        status: 'PUBLISHED',
      });
      showToast('Đã cập nhật tình hình tổ chức bữa ăn & chạy đối soát AI khay ăn.', 'success');
      setMenuModalOpen(false);
      await loadSchoolData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Lỗi lưu thông tin bữa ăn.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSendReply = async (feedbackId: string) => {
    if (replyDraft.trim().length < 3) {
      showToast('Vui lòng nhập nội dung phản hồi tối thiểu 3 ký tự.', 'error');
      return;
    }
    setBusy(true);
    try {
      await foodSupplyService.replyToFeedback(feedbackId, replyDraft.trim());
      showToast('Đã gửi phản hồi chính thức tới Phụ huynh.', 'success');
      setReplyingId(null);
      setReplyDraft('');
      await loadSchoolData();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Không thể gửi phản hồi.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleSendNotification = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!notiTitle.trim() || !notiMessage.trim()) return;
    setBusy(true);
    try {
      await foodSupplyService.createParentNotification({
        schoolId,
        title: notiTitle.trim(),
        message: notiMessage.trim(),
        severity: notiSeverity,
      });
      setNotiTitle('');
      setNotiMessage('');
      showToast('Đã đăng thông báo mới lên Cổng Minh bạch Phụ huynh.', 'success');
      await loadSchoolData();
    } finally {
      setBusy(false);
    }
  };

  if (state.status === 'loading') return <TableSkeleton rows={4} />;
  if (state.status === 'error' || !state.data) {
    return (
      <ErrorState
        message={state.errorMessage ?? 'Không thể tải dữ liệu trường học.'}
        onRetry={() => void loadSchoolData()}
      />
    );
  }

  const { orders, portal } = state.data;
  const pendingOrders = orders.filter((o) => o.status === 'PENDING');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">
              Điều hành Bán trú — {currentUser.schoolName ?? currentUser.organization}
            </h2>
          </div>
          <p className="mt-0.5 text-sm text-slate-600">
            Phê duyệt đơn đặt hàng theo mặt hàng, kiểm duyệt công bố thực đơn ngày và phản hồi hai chiều với phụ huynh.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setMenuModalOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <UtensilsCrossed className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <span>Cập nhật Tổ chức Bữa ăn & Ảnh khay mẫu</span>
          </button>
          <button
            type="button"
            onClick={() => setCreateOrderOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tạo đơn đặt thực phẩm</span>
          </button>
        </div>
      </div>

      {/* School Governance Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className={`fo-press-fx inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold ${
              activeTab === 'overview'
                ? 'bg-[#15803D] text-white shadow-sm'
                : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
            }`}
          >
            <Building2 className="h-4 w-4" aria-hidden="true" />
            <span>Điều hành đơn hàng & Thực đơn</span>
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
                ? ` (${portal.allergyAlerts?.length})`
                : ''}
            </span>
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
        </div>

        {activeTab === 'compliance' ? (
          <input
            type="date"
            aria-label="Chọn ngày xem sổ kiểm thực"
            value={complianceDate}
            onChange={(e) => setComplianceDate(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 tabular-nums"
          />
        ) : null}
      </div>

      {activeTab === 'students' ? (
        <StudentAllergyPanel
          schoolId={schoolId}
          canManage={true}
          allergyAlerts={portal.allergyAlerts ?? []}
        />
      ) : activeTab === 'compliance' ? (
        <KitchenCompliancePanels
          schoolId={schoolId}
          selectedDate={complianceDate}
          menuId={portal.menu?.id ?? null}
          batches={[]}
          dishes={portal.menu?.dishes ?? []}
          canEdit={true}
        />
      ) : (
        <>
      {/* School KPI Summary + Daily Menu Governance */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium leading-snug text-slate-500">
                Thực đơn bán trú hôm nay
              </p>
              {portal.menu ? (
                <span
                  className={`shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-[11px] font-bold ${
                    portal.menu.status === 'DRAFT'
                      ? 'bg-[#FEF3C7] text-[#B45309]'
                      : 'bg-[#DCFCE7] text-[#15803D]'
                  }`}
                >
                  {portal.menu.status === 'DRAFT' ? 'BẢN NHÁP' : 'ĐÃ CÔNG BỐ'}
                </span>
              ) : null}
            </div>
            <p className="mt-1.5 text-2xl font-bold text-slate-900 tabular-nums">
              {portal.menu
                ? new Intl.NumberFormat('vi-VN').format(portal.menu.totalServings)
                : '0'}{' '}
              suất
            </p>
          </div>
          {portal.menu ? (
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2">
              <span className="text-xs text-slate-600">
                {portal.menu.dishes.length} món • Ngày {formatDateVN(portal.menu.date)}
              </span>
              <button
                type="button"
                disabled={busy}
                onClick={() =>
                  void handleToggleMenuPublish(
                    portal.menu!.id,
                    portal.menu!.status === 'DRAFT' ? 'PUBLISHED' : 'DRAFT',
                  )
                }
                className="text-xs font-semibold text-[#15803D] hover:underline"
              >
                {portal.menu.status === 'DRAFT' ? 'Duyệt công bố ngay' : 'Chuyển về nháp'}
              </button>
            </div>
          ) : (
            <p className="mt-2.5 border-t border-slate-100 pt-2 text-xs text-slate-500">
              Chưa lên thực đơn
            </p>
          )}
        </div>

        <div className="flex h-full flex-col justify-between rounded-xl border border-amber-200 bg-[#FEF3C7]/35 p-4">
          <div>
            <p className="text-xs font-semibold leading-snug text-[#B45309]">
              Đơn hàng chờ BGH phê duyệt
            </p>
            <p className="mt-1.5 text-2xl font-bold text-[#B45309] tabular-nums">
              {pendingOrders.length} đơn
            </p>
          </div>
          <p className="mt-2.5 border-t border-amber-200/60 pt-2 text-xs leading-snug text-slate-700">
            Cần duyệt trước khi gửi Nhà cung cấp
          </p>
        </div>

        <div className="flex h-full flex-col justify-between rounded-xl border border-slate-200 bg-white p-4">
          <div>
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs font-medium leading-snug text-slate-500">
                AI Đánh giá Khay ăn & Dinh dưỡng
              </p>
              <Sparkles className="h-4 w-4 shrink-0 text-[#15803D]" aria-hidden="true" />
            </div>
            <p className="mt-1.5 text-lg font-bold leading-snug text-slate-900 tabular-nums">
              {portal.menu?.aiMealReview
                ? `${portal.menu.aiMealReview.totalCalories} kcal (${portal.menu.aiMealReview.traceabilityCoveragePercent}% QR)`
                : 'Đang chờ cập nhật'}
            </p>
          </div>
          <p className="mt-2.5 break-words border-t border-slate-100 pt-2 text-xs leading-snug text-slate-600">
            {portal.menu?.aiMealReview?.summary ??
              `${portal.feedbacks.length} lượt phản hồi từ phụ huynh`}
          </p>
        </div>
      </div>

      {/* Purchase Orders Approval Table */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <ClipboardList className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              Đơn đặt hàng thực phẩm của trường ({orders.length})
            </h3>
          </div>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Mã đơn</th>
                <th className="px-4 py-3">Nhà cung cấp & Mặt hàng</th>
                <th className="px-4 py-3">Ngày giao</th>
                <th className="px-4 py-3 text-right">Giá trị</th>
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3 text-right">Phê duyệt BGH</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {orders.map((ord) => (
                <tr key={ord.id} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                    {ord.orderCode}
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{ord.supplierName}</div>
                    {ord.items && ord.items.length > 0 ? (
                      <div className="mt-0.5 text-xs text-slate-600">
                        {ord.items
                          .map((it) => `${it.foodName} (${it.quantity}${it.unit})`)
                          .join(' • ')}
                      </div>
                    ) : ord.notes ? (
                      <div className="text-xs text-slate-500">{ord.notes}</div>
                    ) : null}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-600 tabular-nums">
                    {formatDateTimeVN(ord.deliveryDate)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums">
                    {formatCurrencyVND(ord.totalAmountVnd)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    <StatusBadge config={ORDER_STATUS_MAP[ord.status]} />
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right">
                    {ord.status === 'PENDING' ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleApproveOrder(ord.id)}
                          className="inline-flex items-center gap-1 rounded bg-[#15803D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                        >
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Duyệt đơn</span>
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setOrderToReject(ord)}
                          className="inline-flex items-center gap-1 rounded border border-red-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#B91C1C] hover:bg-red-50"
                        >
                          <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Từ chối</span>
                        </button>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-500">Đã khóa luồng</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Two-Column Bottom: Broadcast to Parents + 2-Way Parent Feedback Inbox */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-5">
          <div className="flex items-center gap-2">
            <BellPlus className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              Phát hành Thông báo tới Phụ huynh học sinh
            </h3>
          </div>
          <form onSubmit={handleSendNotification} className="mt-4 space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Tiêu đề thông báo <span className="text-[#B91C1C]">*</span>
              </label>
              <input
                type="text"
                value={notiTitle}
                onChange={(e) => setNotiTitle(e.target.value)}
                placeholder="VD: Hoàn tất kiểm thực bữa trưa & công bố mã lô nguyên liệu"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Loại thông báo</label>
              <select
                value={notiSeverity}
                onChange={(e) => setNotiSeverity(e.target.value as 'INFO' | 'GOOD' | 'ALERT')}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="GOOD">Tin tốt / Đạt chuẩn kiểm thực</option>
                <option value="INFO">Thông tin thực đơn thường kỳ</option>
                <option value="ALERT">Lưu ý dị ứng / Thay đổi món ăn</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Nội dung chi tiết <span className="text-[#B91C1C]">*</span>
              </label>
              <textarea
                rows={3}
                value={notiMessage}
                onChange={(e) => setNotiMessage(e.target.value)}
                placeholder="Nhập thông tin gửi tới phụ huynh toàn trường..."
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end">
              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#15803D] px-4 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
              >
                {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" /> : null}
                <span>Đăng thông báo</span>
              </button>
            </div>
          </form>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 lg:col-span-7">
          <div className="flex items-center gap-2">
            <MessageSquare className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              Hộp thư Đánh giá & Đối thoại 2 chiều với Phụ huynh ({portal.feedbacks.length})
            </h3>
          </div>
          {portal.feedbacks.length === 0 ? (
            <p className="mt-4 text-sm text-slate-500">Chưa có đánh giá nào từ phụ huynh.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {portal.feedbacks.map((fb) => (
                <li
                  key={fb.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-sm space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900">{fb.parentName}</span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-600 tabular-nums">
                      <Star
                        className="h-3.5 w-3.5 fill-amber-400 text-amber-500"
                        aria-hidden="true"
                      />
                      {fb.rating}/5 • {formatDateTimeVN(fb.createdAt)}
                    </span>
                  </div>
                  <p className="text-slate-800">{fb.comment}</p>

                  {fb.replyText ? (
                    <div className="rounded-md border border-[#BBF7D0] bg-[#DCFCE7]/50 px-3 py-2 text-xs text-slate-800">
                      <div className="font-semibold text-[#15803D]">
                        Phản hồi từ {fb.repliedBy ?? 'Ban giám hiệu'} •{' '}
                        {fb.repliedAt ? formatDateTimeVN(fb.repliedAt) : ''}
                      </div>
                      <p className="mt-0.5">{fb.replyText}</p>
                    </div>
                  ) : null}

                  {replyingId === fb.id ? (
                    <div className="space-y-2 pt-1">
                      <textarea
                        rows={2}
                        value={replyDraft}
                        onChange={(e) => setReplyDraft(e.target.value)}
                        placeholder="Nhập nội dung phản hồi chính thức của Nhà trường..."
                        className="w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            setReplyingId(null);
                            setReplyDraft('');
                          }}
                          className="rounded border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleSendReply(fb.id)}
                          className="rounded bg-[#15803D] px-3 py-1 text-xs font-semibold text-white hover:bg-[#166534]"
                        >
                          Gửi trả lời
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setReplyingId(fb.id);
                          setReplyDraft(fb.replyText ?? '');
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] hover:underline"
                      >
                        <Reply className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{fb.replyText ? 'Cập nhật phản hồi' : 'Phản hồi phụ huynh'}</span>
                      </button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
        </>
      )}

      {/* Create Order Modal with Multi-Item Lines */}
      <Modal
        open={createOrderOpen}
        onOpenChange={setCreateOrderOpen}
        title="Tạo đơn đặt hàng thực phẩm theo danh mục mặt hàng"
        maxWidthClass="max-w-2xl"
      >
        <form onSubmit={handleCreateOrder} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Chọn Nhà cung cấp <span className="text-[#B91C1C]">*</span>
              </label>
              <select
                value={supplierId}
                onChange={(e) => setSupplierId(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {suppliers.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} (Tuân thủ {s.complianceRate}%)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Ngày giao dự kiến</label>
              <input
                type="date"
                value={deliveryDate}
                onChange={(e) => setDeliveryDate(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          {/* Order Items Table */}
          <div className="space-y-2 border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Chi tiết mặt hàng đặt mua ({orderItems.length} dòng)
              </span>
              <button
                type="button"
                onClick={() =>
                  setOrderItems((prev) => [
                    ...prev,
                    {
                      categoryId: categories[0]?.id ?? '',
                      foodName: '',
                      quantity: '50',
                      unit: 'kg',
                      unitPriceVnd: '45000',
                    },
                  ])
                }
                className="text-xs font-semibold text-[#15803D] hover:underline"
              >
                + Thêm dòng mặt hàng
              </button>
            </div>

            <div className="space-y-2">
              {orderItems.map((row, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 gap-2 rounded-lg border border-slate-200 bg-slate-50 p-2.5 sm:grid-cols-12"
                >
                  <input
                    type="text"
                    value={row.foodName}
                    onChange={(e) =>
                      setOrderItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, foodName: e.target.value } : r)),
                      )
                    }
                    placeholder="Tên thực phẩm *"
                    className="rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs sm:col-span-5"
                  />
                  <input
                    type="number"
                    min={1}
                    value={row.quantity}
                    onChange={(e) =>
                      setOrderItems((prev) =>
                        prev.map((r, i) => (i === idx ? { ...r, quantity: e.target.value } : r)),
                      )
                    }
                    placeholder="SL"
                    className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums sm:col-span-2"
                  />
                  <select
                    aria-label="Đơn vị"
                    value={row.unit}
                    onChange={(e) =>
                      setOrderItems((prev) =>
                        prev.map((r, i) =>
                          i === idx
                            ? { ...r, unit: e.target.value as DraftOrderItemRow['unit'] }
                            : r,
                        ),
                      )
                    }
                    className="rounded border border-slate-300 bg-white px-2 py-1.5 text-xs sm:col-span-2"
                  >
                    <option value="kg">kg</option>
                    <option value="lít">lít</option>
                    <option value="suất">suất</option>
                    <option value="lô">lô</option>
                  </select>
                  <div className="flex items-center gap-1 sm:col-span-3">
                    <input
                      type="number"
                      min={1000}
                      step={1000}
                      value={row.unitPriceVnd}
                      onChange={(e) =>
                        setOrderItems((prev) =>
                          prev.map((r, i) =>
                            i === idx ? { ...r, unitPriceVnd: e.target.value } : r,
                          ),
                        )
                      }
                      placeholder="Đơn giá VND"
                      className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
                    />
                    {orderItems.length > 1 ? (
                      <button
                        type="button"
                        aria-label="Xóa dòng"
                        onClick={() =>
                          setOrderItems((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="rounded p-1 text-[#B91C1C] hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex items-center justify-between pt-1 text-xs">
              <span className="text-slate-600">Tổng giá trị đơn hàng tự động tính:</span>
              <strong className="text-sm font-bold text-[#15803D] tabular-nums">
                {formatCurrencyVND(computedOrderTotal)}
              </strong>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Yêu cầu giao nhận & Kiểm thực
            </label>
            <input
              type="text"
              value={orderNotes}
              onChange={(e) => setOrderNotes(e.target.value)}
              placeholder="VD: Giao trước 06h30 sáng tại cổng bếp, kèm bản gốc giấy kiểm dịch..."
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setCreateOrderOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              Lưu đơn đặt hàng
            </button>
          </div>
        </form>
      </Modal>

      {/* Menu Organization & AI Meal Tray Photo Modal */}
      <Modal
        open={menuModalOpen}
        onOpenChange={setMenuModalOpen}
        title="Cập nhật Tình hình Tổ chức Bữa ăn & Ảnh khay ăn thực tế"
        description="Hệ thống AI sẽ tự động phân tích cân đối dinh dưỡng và tỷ lệ nguyên liệu có mã QR."
      >
        <form onSubmit={handleSaveMenuGovernance} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Số suất phục vụ</label>
              <input
                type="number"
                value={menuServings}
                onChange={(e) => setMenuServings(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Giờ chia suất</label>
              <input
                type="text"
                value={dispatchTime}
                onChange={(e) => setDispatchTime(e.target.value)}
                placeholder="10:45"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Nhiệt độ tủ mẫu 24h (°C)
              </label>
              <input
                type="number"
                step="0.1"
                value={sampleCabinetTempC}
                onChange={(e) => setSampleCabinetTempC(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700">
              Ảnh chụp khay ăn thực tế hôm nay (công khai cho Phụ huynh & AI kiểm duyệt)
            </label>
            <div className="mt-1.5 flex flex-wrap items-center gap-3">
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100">
                {uploadingPhoto ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                ) : (
                  <Upload className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                )}
                <span>{uploadingPhoto ? 'Đang tải ảnh...' : 'Tải ảnh khay ăn (JPG/PNG)'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => void handleMealPhotoUpload(e)}
                  className="sr-only"
                />
              </label>
              {mealPhotoUrl ? (
                <span className="text-xs font-semibold text-[#15803D]">
                  Đã gắn ảnh khay ăn thực tế
                </span>
              ) : null}
            </div>
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setMenuModalOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy || uploadingPhoto}
              className="rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              Lưu & Công bố lên Cổng Phụ huynh
            </button>
          </div>
        </form>
      </Modal>

      {/* Reject Order Confirm Modal */}
      <Modal
        open={orderToReject !== null}
        onOpenChange={(open) => {
          if (!open) setOrderToReject(null);
        }}
        title="Xác nhận từ chối đơn đặt hàng"
        maxWidthClass="max-w-md"
      >
        {orderToReject ? (
          <div className="space-y-4 text-sm">
            <p className="text-slate-700">
              Bạn có chắc chắn muốn từ chối đơn đặt hàng{' '}
              <strong className="font-mono">{orderToReject.orderCode}</strong> gửi tới{' '}
              <strong>{orderToReject.supplierName}</strong>?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOrderToReject(null)}
                className="rounded-md border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void handleConfirmRejectOrder()}
                className="rounded-md bg-[#B91C1C] px-3.5 py-2 text-sm font-semibold text-white hover:bg-red-800"
              >
                Xác nhận từ chối
              </button>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
