import {
  AlertTriangle,
  BarChart3,
  Building2,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Download,
  Edit3,
  History,
  Loader2,
  PackageMinus,
  Plus,
  Printer,
  ShieldAlert,
  Sparkles,
  ThermometerSnowflake,
  Warehouse,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { Modal } from '@/components/ui/DialogPrimitives';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { useToast } from '@/components/ui/ToastProvider';
import {
  getAnomalyCategoryLabel,
  getAuditActionLabel,
  getEntityTypeLabel,
  getRoleLabel,
  hasPermission,
} from '@/config/rbac';
import { ORDER_STATUS_MAP } from '@/config/status-maps';
import { formatCurrencyVND, formatDateTimeVN, formatDateVN, formatQuantity } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type {
  AsyncState,
  AuditLogRecord,
  InterAgencyReport,
  SupplyAnomalyAlert,
} from '@/types/api';
import type {
  InventoryMovementRecord,
  InventoryStockItem,
  OrderStatus,
  PurchaseOrder,
  SchoolRecord,
  SupplierCertDetail,
  SupplierRecord,
  WarehouseCheckLogRecord,
  WarehouseRecord,
} from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

export function OrdersView({ currentUser }: { currentUser: AuthenticatedUser }) {
  const [state, setState] = useState<AsyncState<readonly PurchaseOrder[]>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });
  const [statusFilter, setStatusFilter] = useState<OrderStatus | 'ALL'>('ALL');
  const [expandedOrderId, setExpandedOrderId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const orders = await foodSupplyService.listOrders({
        schoolId: currentUser.schoolId ?? undefined,
        supplierId: currentUser.supplierId ?? undefined,
      });
      setState({
        status: orders.length === 0 ? 'empty' : 'success',
        data: orders,
        errorMessage: null,
      });
    } catch (error) {
      setState({
        status: 'error',
        data: null,
        errorMessage: error instanceof Error ? error.message : 'Lỗi tải đơn hàng.',
      });
    }
  }, [currentUser.schoolId, currentUser.supplierId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (state.status === 'loading') return <TableSkeleton rows={3} />;
  if (state.status === 'error') {
    return (
      <ErrorState
        message={state.errorMessage ?? 'Lỗi tải dữ liệu.'}
        onRetry={() => void load()}
      />
    );
  }
  if (state.status === 'empty' || !state.data) {
    return (
      <EmptyState
        title="Chưa có đơn hàng cung ứng"
        description="Các đơn đặt hàng thực phẩm giữa trường học và nhà cung cấp sẽ hiển thị tại đây."
      />
    );
  }

  const filtered =
    statusFilter === 'ALL'
      ? state.data
      : state.data.filter((o) => o.status === statusFilter);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ClipboardList className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900">
            Đơn đặt hàng Thực phẩm & Chi tiết Mặt hàng
          </h2>
        </div>

        <select
          aria-label="Lọc trạng thái đơn hàng"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as OrderStatus | 'ALL')}
          className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800"
        >
          <option value="ALL">Tất cả trạng thái ({state.data.length})</option>
          <option value="PENDING">Chờ BGH duyệt</option>
          <option value="APPROVED">Đã duyệt</option>
          <option value="DELIVERING">Đang giao hàng</option>
          <option value="COMPLETED">Đã hoàn tất</option>
          <option value="REJECTED">Đã từ chối</option>
        </select>
      </div>

      <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
        <table className="min-w-full border-collapse text-left text-sm">
          <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
            <tr>
              <th className="whitespace-nowrap px-3 py-3">Mã đơn</th>
              <th className="px-3 py-3">Trường học</th>
              <th className="px-3 py-3">Nhà cung cấp</th>
              <th className="whitespace-nowrap px-3 py-3">Giao dự kiến</th>
              <th className="whitespace-nowrap px-3 py-3 text-right">Số món</th>
              <th className="whitespace-nowrap px-3 py-3 text-right">Tổng tiền</th>
              <th className="whitespace-nowrap px-3 py-3">Trạng thái</th>
              <th className="whitespace-nowrap px-3 py-3 text-right">Chi tiết</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((ord) => {
              const isExpanded = expandedOrderId === ord.id;
              return (
                <OrderRowWithItems
                  key={ord.id}
                  order={ord}
                  expanded={isExpanded}
                  onToggle={() =>
                    setExpandedOrderId((prev) => (prev === ord.id ? null : ord.id))
                  }
                />
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function OrderRowWithItems({
  order,
  expanded,
  onToggle,
}: {
  order: PurchaseOrder;
  expanded: boolean;
  onToggle: () => void;
}) {
  const items = order.items ?? [];
  return (
    <>
      <tr className="align-top hover:bg-slate-50/70">
        <td className="whitespace-nowrap px-3 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
          {order.orderCode}
        </td>
        <td className="min-w-[155px] max-w-[220px] break-words px-3 py-3 font-medium leading-snug text-slate-900">
          {order.schoolName}
        </td>
        <td className="min-w-[155px] max-w-[220px] break-words px-3 py-3 leading-snug text-slate-700">
          {order.supplierName}
        </td>
        <td className="whitespace-nowrap px-3 py-3 text-xs text-slate-600 tabular-nums">
          {formatDateTimeVN(order.deliveryDate)}
        </td>
        <td className="whitespace-nowrap px-3 py-3 text-right text-xs font-semibold text-slate-700 tabular-nums">
          {items.length > 0 ? items.length : order.itemCount} mặt hàng
        </td>
        <td className="whitespace-nowrap px-3 py-3 text-right font-semibold text-slate-900 tabular-nums">
          {formatCurrencyVND(order.totalAmountVnd)}
        </td>
        <td className="whitespace-nowrap px-3 py-3">
          <StatusBadge config={ORDER_STATUS_MAP[order.status]} />
        </td>
        <td className="whitespace-nowrap px-3 py-3 text-right">
          <button
            type="button"
            onClick={onToggle}
            className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
          >
            <span>Mặt hàng</span>
            {expanded ? (
              <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>
        </td>
      </tr>
      {expanded ? (
        <tr className="bg-slate-50/80">
          <td colSpan={8} className="px-5 py-3.5">
            {order.notes ? (
              <p className="mb-2 text-xs text-slate-600">
                <strong className="text-slate-900">Ghi chú đơn:</strong> {order.notes}
              </p>
            ) : null}
            {items.length === 0 ? (
              <p className="text-xs text-slate-500">
                Đơn hàng này chưa có bảng chi tiết từng dòng mặt hàng.
              </p>
            ) : (
              <div className="overflow-x-auto rounded-lg border border-slate-200 bg-white">
                <table className="min-w-full text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-3 py-2">Tên thực phẩm</th>
                      <th className="px-3 py-2 text-right">Số lượng</th>
                      <th className="px-3 py-2 text-right">Đơn giá</th>
                      <th className="px-3 py-2 text-right">Thành tiền</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {items.map((it) => (
                      <tr key={it.id}>
                        <td className="px-3 py-2 font-medium text-slate-900">{it.foodName}</td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-800">
                          {formatQuantity(it.quantity, it.unit)}
                        </td>
                        <td className="px-3 py-2 text-right tabular-nums text-slate-600">
                          {formatCurrencyVND(it.unitPriceVnd)}
                        </td>
                        <td className="px-3 py-2 text-right font-semibold tabular-nums text-slate-900">
                          {formatCurrencyVND(it.lineTotalVnd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </td>
        </tr>
      ) : null}
    </>
  );
}

export function SuppliersView({
  currentUser,
  schools,
  onRefreshBootstrap,
}: {
  currentUser: AuthenticatedUser;
  schools: readonly SchoolRecord[];
  onRefreshBootstrap: () => Promise<void>;
}) {
  const { showToast } = useToast();
  const [state, setState] = useState<AsyncState<readonly SupplierRecord[]>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });

  // Supplier create/edit modal
  const [supplierModalOpen, setSupplierModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<SupplierRecord | null>(null);
  const [supCode, setSupCode] = useState('');
  const [supName, setSupName] = useState('');
  const [supTax, setSupTax] = useState('');
  const [supAddress, setSupAddress] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [certRows, setCertRows] = useState<SupplierCertDetail[]>([
    { name: 'VietGAP', code: 'VG-HN-2026-01', expiryDate: '2027-12-31' },
  ]);

  // School create/edit modal
  const [schoolModalOpen, setSchoolModalOpen] = useState(false);
  const [editingSchool, setEditingSchool] = useState<SchoolRecord | null>(null);
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [address, setAddress] = useState('');
  const [district, setDistrict] = useState('');
  const [students, setStudents] = useState('950');
  const [capacity, setCapacity] = useState('1100');
  const [schoolStatus, setSchoolStatus] = useState<'ACTIVE' | 'INACTIVE'>('ACTIVE');
  const [saving, setSaving] = useState(false);

  const canManageSupplier = hasPermission(currentUser, 'supplier:manage');
  const canManageSchool = hasPermission(currentUser, 'school:manage');

  const load = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const data = await foodSupplyService.listSuppliers();
      setState({
        status: data.length === 0 ? 'empty' : 'success',
        data,
        errorMessage: null,
      });
    } catch (error) {
      setState({
        status: 'error',
        data: null,
        errorMessage:
          error instanceof Error ? error.message : 'Lỗi tải danh sách nhà cung cấp.',
      });
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const openCreateSupplier = () => {
    setEditingSupplier(null);
    setSupCode('');
    setSupName('');
    setSupTax('');
    setSupAddress('');
    setSupPhone('');
    setCertRows([{ name: 'VietGAP', code: '', expiryDate: '2027-12-31' }]);
    setSupplierModalOpen(true);
  };

  const openEditSupplier = (sup: SupplierRecord) => {
    setEditingSupplier(sup);
    setSupCode(sup.code);
    setSupName(sup.name);
    setSupTax(sup.taxCode);
    setSupAddress(sup.address);
    setSupPhone(sup.phone);
    setCertRows(
      sup.certificationsDetail && sup.certificationsDetail.length > 0
        ? [...sup.certificationsDetail]
        : sup.certifications.map((c, idx) => ({
            name: c,
            code: `${sup.code}-C${idx + 1}`,
            expiryDate: '2027-06-30',
          })),
    );
    setSupplierModalOpen(true);
  };

  const handleSaveSupplier = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supName.trim() || !supTax.trim() || !supAddress.trim()) {
      showToast('Vui lòng nhập đủ tên đơn vị, mã số thuế và địa chỉ.', 'error');
      return;
    }
    setSaving(true);
    try {
      const validCerts = certRows.filter((c) => c.name.trim().length > 0);
      if (editingSupplier) {
        await foodSupplyService.updateSupplier(editingSupplier.id, {
          name: supName.trim(),
          taxCode: supTax.trim(),
          address: supAddress.trim(),
          phone: supPhone.trim(),
          certificationsDetail: validCerts,
          status: editingSupplier.status,
        });
        showToast(`Đã cập nhật nhà cung cấp ${supName.trim()}.`, 'success');
      } else {
        await foodSupplyService.createSupplier({
          code: supCode.trim() || `NCC-${Date.now().toString().slice(-4)}`,
          name: supName.trim(),
          taxCode: supTax.trim(),
          address: supAddress.trim(),
          phone: supPhone.trim(),
          certificationsDetail: validCerts,
        });
        showToast(`Đã thêm nhà cung cấp ${supName.trim()}.`, 'success');
      }
      setSupplierModalOpen(false);
      await load();
      await onRefreshBootstrap();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Không thể lưu nhà cung cấp.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const handleStatusChange = async (
    supplierId: string,
    status: 'ACTIVE' | 'WARNING' | 'SUSPENDED',
  ) => {
    try {
      await foodSupplyService.updateSupplierStatus(supplierId, status);
      showToast('Đã cập nhật trạng thái tuân thủ nhà cung cấp.', 'success');
      await load();
      await onRefreshBootstrap();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Lỗi cập nhật trạng thái.',
        'error',
      );
    }
  };

  const openCreateSchool = () => {
    setEditingSchool(null);
    setCode('');
    setName('');
    setAddress('');
    setDistrict('');
    setStudents('950');
    setCapacity('1100');
    setSchoolStatus('ACTIVE');
    setSchoolModalOpen(true);
  };

  const openEditSchool = (sch: SchoolRecord) => {
    setEditingSchool(sch);
    setCode(sch.code);
    setName(sch.name);
    setAddress(sch.address);
    setDistrict(sch.district);
    setStudents(String(sch.studentCount));
    setCapacity(String(sch.kitchenCapacity));
    setSchoolStatus(sch.status === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE');
    setSchoolModalOpen(true);
  };

  const handleSaveSchool = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!name.trim() || !address.trim() || !district.trim()) {
      showToast('Vui lòng nhập đầy đủ tên trường, quận/huyện và địa chỉ.', 'error');
      return;
    }
    setSaving(true);
    try {
      if (editingSchool) {
        await foodSupplyService.updateSchool(editingSchool.id, {
          name: name.trim(),
          address: address.trim(),
          district: district.trim(),
          studentCount: Number(students) || 800,
          kitchenCapacity: Number(capacity) || 1000,
          status: schoolStatus,
        });
        showToast(`Đã cập nhật thông tin ${name.trim()}.`, 'success');
      } else {
        if (!code.trim()) {
          showToast('Vui lòng nhập mã trường học.', 'error');
          setSaving(false);
          return;
        }
        await foodSupplyService.createSchool({
          code: code.trim(),
          name: name.trim(),
          address: address.trim(),
          district: district.trim(),
          studentCount: Number(students) || 800,
          kitchenCapacity: Number(capacity) || (Number(students) || 800) + 150,
        });
        showToast(`Đã thêm trường học ${name.trim()}.`, 'success');
      }
      setSchoolModalOpen(false);
      await onRefreshBootstrap();
    } catch (error) {
      showToast(
        error instanceof Error ? error.message : 'Không thể lưu trường học.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  if (state.status === 'loading') return <TableSkeleton rows={3} />;
  if (state.status === 'error') {
    return (
      <ErrorState
        message={state.errorMessage ?? 'Lỗi tải dữ liệu.'}
        onRetry={() => void load()}
      />
    );
  }

  return (
    <div className="space-y-6">
      {/* Suppliers Table */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Building2 className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">
              Quản lý Nhà cung cấp & Hạn Chứng nhận VSATTP
            </h2>
          </div>
          {canManageSupplier ? (
            <button
              type="button"
              onClick={openCreateSupplier}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Thêm Nhà cung cấp</span>
            </button>
          ) : null}
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Đơn vị cung ứng</th>
                <th className="px-4 py-3">Chứng nhận & Hiệu lực</th>
                <th className="px-4 py-3 text-right">Tuân thủ</th>
                <th className="px-4 py-3">Trạng thái</th>
                {canManageSupplier ? <th className="px-4 py-3 text-right">Thao tác</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(state.data ?? []).map((sup) => {
                const details = sup.certificationsDetail ?? [];
                return (
                  <tr key={sup.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{sup.name}</div>
                      <div className="font-mono text-xs text-slate-500">
                        {sup.code} • MST: {sup.taxCode} • {sup.phone}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {details.length > 0
                          ? details.map((cert) => {
                              const expired =
                                cert.expiryDate &&
                                new Date(cert.expiryDate).getTime() < Date.now();
                              return (
                                <span
                                  key={`${cert.name}-${cert.code}`}
                                  className={`rounded-md border px-2 py-0.5 text-xs font-medium tabular-nums ${
                                    expired
                                      ? 'border-red-200 bg-red-50 text-[#B91C1C]'
                                      : 'border-slate-200 bg-slate-50 text-slate-800'
                                  }`}
                                  title={`Mã: ${cert.code} — HSD: ${cert.expiryDate}`}
                                >
                                  {cert.name} (HSD: {formatDateVN(cert.expiryDate)})
                                </span>
                              );
                            })
                          : sup.certifications.map((cert) => (
                              <span
                                key={cert}
                                className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-700"
                              >
                                {cert}
                              </span>
                            ))}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums text-slate-900">
                      {sup.complianceRate}%
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold">
                      {sup.status === 'ACTIVE' ? (
                        <span className="rounded bg-[#DCFCE7] px-2 py-0.5 text-[#15803D]">
                          Đủ điều kiện
                        </span>
                      ) : sup.status === 'WARNING' ? (
                        <span className="rounded bg-[#FEF3C7] px-2 py-0.5 text-[#B45309]">
                          Nhắc nhở / Theo dõi
                        </span>
                      ) : (
                        <span className="rounded bg-[#FEE2E2] px-2 py-0.5 text-[#B91C1C]">
                          Tạm đình chỉ
                        </span>
                      )}
                    </td>
                    {canManageSupplier ? (
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditSupplier(sup)}
                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Sửa</span>
                          </button>
                          <select
                            aria-label={`Trạng thái ${sup.name}`}
                            value={sup.status}
                            onChange={(e) =>
                              void handleStatusChange(
                                sup.id,
                                e.target.value as 'ACTIVE' | 'WARNING' | 'SUSPENDED',
                              )
                            }
                            className="rounded border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800"
                          >
                            <option value="ACTIVE">Đủ điều kiện</option>
                            <option value="WARNING">Đặt cảnh báo</option>
                            <option value="SUSPENDED">Đình chỉ</option>
                          </select>
                        </div>
                      </td>
                    ) : null}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Schools Directory */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-bold text-slate-900">
            Danh sách Trường học kết nối trên địa bàn ({schools.length})
          </h3>
          {canManageSchool ? (
            <button
              type="button"
              onClick={openCreateSchool}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Thêm trường học mới</span>
            </button>
          ) : null}
        </div>
        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Mã trường</th>
                <th className="px-4 py-3">Tên trường học</th>
                <th className="px-4 py-3">Quận / Huyện</th>
                <th className="px-4 py-3 text-right">Học sinh bán trú</th>
                <th className="px-4 py-3 text-right">Công suất bếp</th>
                <th className="px-4 py-3">Trạng thái</th>
                {canManageSchool ? <th className="px-4 py-3 text-right">Thao tác</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {schools.map((sch) => (
                <tr key={sch.id} className="hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-semibold text-slate-900">
                    {sch.code}
                  </td>
                  <td className="px-4 py-3 font-medium text-slate-900">{sch.name}</td>
                  <td className="px-4 py-3 text-slate-600">{sch.district}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right font-semibold tabular-nums">
                    {new Intl.NumberFormat('vi-VN').format(sch.studentCount)} HS
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-slate-600 tabular-nums">
                    {new Intl.NumberFormat('vi-VN').format(sch.kitchenCapacity)} suất
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs font-semibold">
                    {sch.status === 'INACTIVE' ? (
                      <span className="rounded bg-slate-200 px-2 py-0.5 text-slate-700">
                        Tạm ngưng
                      </span>
                    ) : (
                      <span className="rounded bg-[#DCFCE7] px-2 py-0.5 text-[#15803D]">
                        Đang hoạt động
                      </span>
                    )}
                  </td>
                  {canManageSchool ? (
                    <td className="whitespace-nowrap px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openEditSchool(sch)}
                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-800 hover:bg-slate-50"
                      >
                        <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Chỉnh sửa</span>
                      </button>
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Supplier Modal */}
      <Modal
        open={supplierModalOpen}
        onOpenChange={setSupplierModalOpen}
        title={editingSupplier ? `Cập nhật ${editingSupplier.name}` : 'Thêm Nhà cung cấp mới'}
        maxWidthClass="max-w-xl"
      >
        <form onSubmit={handleSaveSupplier} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Mã NCC *</label>
              <input
                type="text"
                disabled={Boolean(editingSupplier)}
                value={supCode}
                onChange={(e) => setSupCode(e.target.value)}
                placeholder="VD: NCC-05"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Mã số thuế *</label>
              <input
                type="text"
                value={supTax}
                onChange={(e) => setSupTax(e.target.value)}
                placeholder="0108829104"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">
                Tên pháp nhân Nhà cung cấp *
              </label>
              <input
                type="text"
                value={supName}
                onChange={(e) => setSupName(e.target.value)}
                placeholder="Công ty CP Thực phẩm Sạch..."
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Điện thoại</label>
              <input
                type="text"
                value={supPhone}
                onChange={(e) => setSupPhone(e.target.value)}
                placeholder="0243 888 9999"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Địa chỉ *</label>
              <input
                type="text"
                value={supAddress}
                onChange={(e) => setSupAddress(e.target.value)}
                placeholder="Đông Anh, Hà Nội"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="space-y-2 border-t border-slate-200 pt-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Danh mục Chứng nhận (VietGAP / ISO 22000 / HACCP) & Ngày hết hạn
              </span>
              <button
                type="button"
                onClick={() =>
                  setCertRows((prev) => [
                    ...prev,
                    { name: '', code: '', expiryDate: '2027-12-31' },
                  ])
                }
                className="text-xs font-semibold text-[#15803D] hover:underline"
              >
                + Thêm chứng nhận
              </button>
            </div>
            {certRows.map((row, index) => (
              <div key={index} className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                <input
                  type="text"
                  value={row.name}
                  onChange={(e) =>
                    setCertRows((prev) =>
                      prev.map((r, i) => (i === index ? { ...r, name: e.target.value } : r)),
                    )
                  }
                  placeholder="Tên (VD: VietGAP)"
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <input
                  type="text"
                  value={row.code}
                  onChange={(e) =>
                    setCertRows((prev) =>
                      prev.map((r, i) => (i === index ? { ...r, code: e.target.value } : r)),
                    )
                  }
                  placeholder="Số giấy CN"
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs font-mono"
                />
                <input
                  type="date"
                  value={row.expiryDate}
                  onChange={(e) =>
                    setCertRows((prev) =>
                      prev.map((r, i) =>
                        i === index ? { ...r, expiryDate: e.target.value } : r,
                      ),
                    )
                  }
                  className="rounded border border-slate-300 px-2.5 py-1.5 text-xs tabular-nums"
                />
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setSupplierModalOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
              <span>Lưu Nhà cung cấp</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* School Modal */}
      <Modal
        open={schoolModalOpen}
        onOpenChange={setSchoolModalOpen}
        title={editingSchool ? `Cập nhật ${editingSchool.name}` : 'Thêm trường học mới'}
      >
        <form onSubmit={handleSaveSchool} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Mã trường *</label>
              <input
                type="text"
                disabled={Boolean(editingSchool)}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="VD: TH-KL-05"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Quận / Huyện *</label>
              <input
                type="text"
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="VD: Đống Đa"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Tên trường *</label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="VD: Trường Tiểu học Kim Liên"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Địa chỉ *</label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Số 17 Hoàng Tích Trí"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Số học sinh bán trú
              </label>
              <input
                type="number"
                value={students}
                onChange={(e) => setStudents(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Công suất bếp (suất)
              </label>
              <input
                type="number"
                value={capacity}
                onChange={(e) => setCapacity(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            {editingSchool ? (
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700">
                  Trạng thái kết nối
                </label>
                <select
                  value={schoolStatus}
                  onChange={(e) => setSchoolStatus(e.target.value as 'ACTIVE' | 'INACTIVE')}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  <option value="ACTIVE">Đang hoạt động</option>
                  <option value="INACTIVE">Tạm ngưng hoạt động</option>
                </select>
              </div>
            ) : null}
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setSchoolModalOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              Lưu trường học
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

const STORAGE_TYPE_LABELS: Record<WarehouseRecord['storageType'], string> = {
  COLD: 'Kho lạnh / Mát',
  DRY: 'Kho khô',
  SAMPLE_24H: 'Tủ lưu mẫu 24h',
};

interface WarehouseBundle {
  warehouses: readonly WarehouseRecord[];
  stock: readonly InventoryStockItem[];
  movements: readonly InventoryMovementRecord[];
}

export function WarehousesView({
  schoolId,
  currentUser,
  schools = [],
}: {
  schoolId?: string;
  currentUser?: AuthenticatedUser;
  schools?: readonly SchoolRecord[];
}) {
  const { showToast } = useToast();
  const [state, setState] = useState<AsyncState<WarehouseBundle>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });

  // Create / Edit warehouse
  const [whModalOpen, setWhModalOpen] = useState(false);
  const [editingWh, setEditingWh] = useState<WarehouseRecord | null>(null);
  const [whCode, setWhCode] = useState('');
  const [whName, setWhName] = useState('');
  const [whSchoolId, setWhSchoolId] = useState(
    (schoolId && schoolId !== 'ALL' ? schoolId : schools[0]?.id) ?? 'sch-01',
  );
  const [whType, setWhType] = useState<'COLD' | 'DRY' | 'SAMPLE_24H'>('COLD');
  const [whManager, setWhManager] = useState('');
  const [whInitTemp, setWhInitTemp] = useState('3.2');
  const [whInitHum, setWhInitHum] = useState('65');

  // Check logs history modal
  const [logsWarehouse, setLogsWarehouse] = useState<WarehouseRecord | null>(null);
  const [logs, setLogs] = useState<readonly WarehouseCheckLogRecord[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);

  // Quick check temperature modal
  const [checkingWh, setCheckingWh] = useState<WarehouseRecord | null>(null);
  const [checkTemp, setCheckTemp] = useState('3.4');
  const [checkHum, setCheckHum] = useState('62');
  const [checkNotes, setCheckNotes] = useState('');

  // FEFO Issue stock for cooking modal
  const [issuingItem, setIssuingItem] = useState<InventoryStockItem | null>(null);
  const [issueQty, setIssueQty] = useState('');
  const [issueNotes, setIssueNotes] = useState('Xuất kho chế biến thực đơn bán trú trong ngày');
  const [busy, setBusy] = useState(false);

  const canCheckWh = currentUser ? hasPermission(currentUser, 'warehouse:check') : false;
  const canManageSchool = currentUser ? hasPermission(currentUser, 'school:manage') : false;

  const load = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const [warehouses, inv] = await Promise.all([
        foodSupplyService.listWarehouses(schoolId),
        foodSupplyService.getInventoryStock(schoolId),
      ]);
      setState({
        status: warehouses.length === 0 && inv.stock.length === 0 ? 'empty' : 'success',
        data: { warehouses, stock: inv.stock, movements: inv.movements },
        errorMessage: null,
      });
    } catch (error) {
      setState({
        status: 'error',
        data: null,
        errorMessage: error instanceof Error ? error.message : 'Lỗi tải dữ liệu kho hàng.',
      });
    }
  }, [schoolId]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleOpenLogs = async (wh: WarehouseRecord) => {
    setLogsWarehouse(wh);
    setLoadingLogs(true);
    try {
      const list = await foodSupplyService.listWarehouseLogs(wh.id);
      setLogs(list);
    } catch {
      setLogs([]);
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleSaveWarehouse = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!whName.trim()) return;
    setBusy(true);
    try {
      if (editingWh) {
        await foodSupplyService.updateWarehouse(editingWh.id, {
          name: whName.trim(),
          storageType: whType,
          managerName: whManager.trim() || editingWh.managerName,
        });
        showToast(`Đã cập nhật điểm kho ${whName.trim()}.`, 'success');
      } else {
        await foodSupplyService.createWarehouse({
          code: whCode.trim() || `WH-${Date.now().toString().slice(-4)}`,
          name: whName.trim(),
          schoolId: whSchoolId,
          storageType: whType,
          currentTempC: Number(whInitTemp) || 3.5,
          humidityPercent: Number(whInitHum) || 65,
          managerName: whManager.trim() || currentUser?.fullName || 'Thủ kho bếp',
        });
        showToast(`Đã tạo điểm kho ${whName.trim()}.`, 'success');
      }
      setWhModalOpen(false);
      await load();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Không thể lưu điểm kho.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleRecordCheck = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!checkingWh) return;
    setBusy(true);
    try {
      await foodSupplyService.updateWarehouseCheck(checkingWh.id, {
        currentTempC: Number(checkTemp),
        humidityPercent: Number(checkHum),
        notes: checkNotes.trim() || undefined,
      });
      showToast(`Đã lưu nhật ký nhiệt độ ${checkingWh.name}.`, 'success');
      setCheckingWh(null);
      await load();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Lỗi ghi nhiệt độ.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleIssueStock = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!issuingItem) return;
    const qty = Number(issueQty);
    if (!Number.isFinite(qty) || qty <= 0) {
      showToast('Số lượng xuất chế biến phải lớn hơn 0.', 'error');
      return;
    }
    setBusy(true);
    try {
      await foodSupplyService.issueInventory({
        batchId: issuingItem.batchId,
        quantity: qty,
        notes: issueNotes.trim(),
      });
      showToast(
        `Đã xuất ${qty} ${issuingItem.unit} lô ${issuingItem.batchCode} để chế biến.`,
        'success',
      );
      setIssuingItem(null);
      await load();
    } catch (error) {
      showToast(error instanceof Error ? error.message : 'Không thể xuất kho.', 'error');
    } finally {
      setBusy(false);
    }
  };

  if (state.status === 'loading') return <TableSkeleton rows={3} />;
  if (state.status === 'error') {
    return (
      <ErrorState
        message={state.errorMessage ?? 'Lỗi tải dữ liệu.'}
        onRetry={() => void load()}
      />
    );
  }
  if (state.status === 'empty' || !state.data) {
    return (
      <EmptyState
        title="Chưa có điểm kho nào được khai báo"
        description="Hệ thống chưa có thông tin kho lạnh, kho khô hoặc tủ lưu mẫu cho đơn vị này."
      />
    );
  }

  const { warehouses, stock, movements } = state.data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Warehouse className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900">
            Kho hàng, tủ lưu mẫu & tồn kho
          </h2>
        </div>

        {canManageSchool || canCheckWh ? (
          <button
            type="button"
            onClick={() => {
              setEditingWh(null);
              setWhCode('');
              setWhName('');
              setWhManager(currentUser?.fullName ?? '');
              setWhModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Thêm điểm kho / Tủ mẫu</span>
          </button>
        ) : null}
      </div>

      {/* Warehouses Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {warehouses.map((wh) => (
          <div
            key={wh.id}
            className="flex h-full flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
          >
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 font-mono text-xs font-semibold text-slate-500">
                    <span className="whitespace-nowrap">{wh.code}</span>
                    <span aria-hidden="true">•</span>
                    <span className="whitespace-nowrap font-sans font-medium">
                      {STORAGE_TYPE_LABELS[wh.storageType]}
                    </span>
                  </div>
                  <h3 className="mt-0.5 text-balance break-words text-sm font-bold leading-snug text-slate-900">
                    {wh.name}
                  </h3>
                  <p className="mt-0.5 break-words text-xs leading-snug text-slate-600">
                    {wh.schoolName}
                  </p>
                </div>
                {wh.status === 'WARNING' ? (
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#FDE68A] bg-[#FEF3C7] px-2 py-0.5 text-xs font-medium text-[#B45309]">
                    <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                    Cảnh báo nhiệt độ
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md border border-[#BBF7D0] bg-[#DCFCE7] px-2 py-0.5 text-xs font-medium text-[#15803D]">
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Đạt chuẩn
                  </span>
                )}
              </div>

              <div className="grid grid-cols-2 gap-x-4 gap-y-2 rounded-lg bg-slate-50 p-3 text-xs">
                <div>
                  <p className="text-slate-500">Nhiệt độ</p>
                  <p className="mt-0.5 inline-flex items-center gap-1 font-semibold text-slate-900 tabular-nums">
                    <ThermometerSnowflake className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                    {wh.currentTempC !== null ? `${wh.currentTempC}°C` : '—'}
                  </p>
                </div>
                <div>
                  <p className="text-slate-500">Độ ẩm</p>
                  <p className="mt-0.5 font-semibold text-slate-900 tabular-nums">
                    {wh.humidityPercent !== null ? `${wh.humidityPercent}%` : '—'}
                  </p>
                </div>
                <div className="col-span-2 border-t border-slate-200/70 pt-2">
                  <p className="text-slate-500">Phụ trách</p>
                  <p className="mt-0.5 break-words font-medium leading-snug text-slate-800">
                    {wh.managerName}
                  </p>
                </div>
              </div>
            </div>

            <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2.5">
              <span className="text-[11px] text-slate-500 tabular-nums">
                Đo gần nhất: {formatDateTimeVN(wh.lastCheckedAt)}
              </span>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => void handleOpenLogs(wh)}
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <History className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Nhật ký đo</span>
                </button>
                {canCheckWh ? (
                  <button
                    type="button"
                    onClick={() => {
                      setCheckTemp(String(wh.currentTempC ?? 3.5));
                      setCheckHum(String(wh.humidityPercent ?? 62));
                      setCheckNotes('');
                      setCheckingWh(wh);
                    }}
                    className="rounded bg-[#15803D] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#166534]"
                  >
                    Đo nhiệt độ
                  </button>
                ) : null}
                {canManageSchool ? (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingWh(wh);
                      setWhCode(wh.code);
                      setWhName(wh.name);
                      setWhType(wh.storageType);
                      setWhManager(wh.managerName);
                      setWhSchoolId(wh.schoolId);
                      setWhModalOpen(true);
                    }}
                    className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Sửa
                  </button>
                ) : null}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* FEFO Inventory Stock Table */}
      <section className="space-y-3">
        <div>
          <h3 className="text-base font-bold text-slate-900">
            Tồn kho ưu tiên dùng trước
          </h3>
          <p className="text-xs text-slate-600">
            Lô có hạn sử dụng gần nhất được xếp lên đầu; cảnh báo vàng khi còn dưới 48 giờ.
          </p>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-4 py-3">Mã lô</th>
                <th className="px-4 py-3">Thực phẩm</th>
                <th className="px-4 py-3">Điểm kho</th>
                <th className="px-4 py-3 text-right">Tồn còn lại</th>
                <th className="px-4 py-3">Hạn sử dụng</th>
                {canCheckWh ? <th className="px-4 py-3 text-right">Xuất bếp</th> : null}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {stock.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500">
                    Chưa có lô thực phẩm tồn kho đạt chuẩn nào đang lưu trữ.
                  </td>
                </tr>
              ) : (
                stock.map((item) => (
                  <tr key={item.batchId} className="hover:bg-slate-50/70">
                    <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-bold text-slate-900">
                      {item.batchCode}
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-slate-900">{item.foodName}</div>
                      <div className="text-xs text-slate-500">{item.schoolName}</div>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-700">{item.warehouseName}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-right font-semibold text-slate-900 tabular-nums">
                      {formatQuantity(item.remainingQuantity, item.unit)}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        / {item.initialQuantity} {item.unit}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-xs tabular-nums">
                      <span
                        className={`inline-flex items-center gap-1 rounded px-2 py-0.5 font-semibold ${
                          item.nearExpiry
                            ? 'bg-[#FEF3C7] text-[#B45309]'
                            : 'bg-[#DCFCE7] text-[#15803D]'
                        }`}
                      >
                        {formatDateTimeVN(item.expiryDate)} (còn {item.hoursUntilExpiry}h)
                      </span>
                    </td>
                    {canCheckWh ? (
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <button
                          type="button"
                          disabled={item.remainingQuantity <= 0}
                          onClick={() => {
                            setIssuingItem(item);
                            setIssueQty(String(Math.min(20, item.remainingQuantity)));
                          }}
                          className="inline-flex items-center gap-1 rounded bg-slate-900 px-2.5 py-1 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                        >
                          <PackageMinus className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Xuất chế biến</span>
                        </button>
                      </td>
                    ) : null}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Recent Inventory Movements */}
      {movements.length > 0 ? (
        <section className="space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900">
            Thẻ kho — Lịch sử Nhập / Xuất chế biến gần đây
          </h3>
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="min-w-full border-collapse text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-4 py-2.5">Thời gian</th>
                  <th className="px-4 py-2.5">Loại phiếu</th>
                  <th className="px-4 py-2.5">Lô thực phẩm</th>
                  <th className="px-4 py-2.5 text-right">Khối lượng</th>
                  <th className="px-4 py-2.5">Người thực hiện</th>
                  <th className="px-4 py-2.5">Ghi chú</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {movements.slice(0, 10).map((mv) => (
                  <tr key={mv.id}>
                    <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 tabular-nums">
                      {formatDateTimeVN(mv.createdAt)}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 font-semibold">
                      {mv.movementType === 'IN' ? (
                        <span className="text-[#15803D]">+ Nhập kho</span>
                      ) : (
                        <span className="text-[#1D4ED8]">− Xuất nấu ăn</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900">
                      <span className="font-mono">{mv.batchCode}</span> • {mv.foodName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-2.5 text-right font-semibold tabular-nums">
                      {mv.quantity} {mv.unit}
                    </td>
                    <td className="px-4 py-2.5 text-slate-700">{mv.actorName}</td>
                    <td className="px-4 py-2.5 text-slate-500">{mv.notes ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : null}

      {/* Create/Edit Warehouse Modal */}
      <Modal
        open={whModalOpen}
        onOpenChange={setWhModalOpen}
        title={editingWh ? `Chỉnh sửa ${editingWh.name}` : 'Thêm Điểm kho / Tủ lưu mẫu 24h'}
      >
        <form onSubmit={handleSaveWarehouse} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Mã kho *</label>
              <input
                type="text"
                disabled={Boolean(editingWh)}
                value={whCode}
                onChange={(e) => setWhCode(e.target.value)}
                placeholder="VD: WH-DD-03"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Loại hình kho</label>
              <select
                value={whType}
                onChange={(e) =>
                  setWhType(e.target.value as 'COLD' | 'DRY' | 'SAMPLE_24H')
                }
                className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="COLD">Kho lạnh / Mát (0..8°C)</option>
                <option value="DRY">Kho thực phẩm khô</option>
                <option value="SAMPLE_24H">Tủ lưu mẫu thức ăn 24h</option>
              </select>
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700">Tên điểm kho *</label>
              <input
                type="text"
                value={whName}
                onChange={(e) => setWhName(e.target.value)}
                placeholder="VD: Tủ lưu mẫu thức ăn 24h Bếp Đông Đô"
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            {!editingWh && schools.length > 0 ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700">Trường học</label>
                <select
                  value={whSchoolId}
                  onChange={(e) => setWhSchoolId(e.target.value)}
                  className="mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {schools.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : null}
            <div>
              <label className="block text-xs font-semibold text-slate-700">Cán bộ phụ trách</label>
              <input
                type="text"
                value={whManager}
                onChange={(e) => setWhManager(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            {!editingWh ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">
                    Nhiệt độ ban đầu (°C)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    value={whInitTemp}
                    onChange={(e) => setWhInitTemp(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700">Độ ẩm (%)</label>
                  <input
                    type="number"
                    value={whInitHum}
                    onChange={(e) => setWhInitHum(e.target.value)}
                    className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </>
            ) : null}
          </div>
          <div className="flex justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={() => setWhModalOpen(false)}
              className="rounded-md border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              Lưu điểm kho
            </button>
          </div>
        </form>
      </Modal>

      {/* Check Temperature Modal */}
      <Modal
        open={checkingWh !== null}
        onOpenChange={(open) => {
          if (!open) setCheckingWh(null);
        }}
        title={`Ghi nhận nhiệt độ — ${checkingWh?.name ?? ''}`}
        maxWidthClass="max-w-md"
      >
        <form onSubmit={handleRecordCheck} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700">Nhiệt độ (°C)</label>
              <input
                type="number"
                step="0.1"
                value={checkTemp}
                onChange={(e) => setCheckTemp(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Độ ẩm (%)</label>
              <input
                type="number"
                value={checkHum}
                onChange={(e) => setCheckHum(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700">Ghi chú kiểm tra</label>
            <input
              type="text"
              value={checkNotes}
              onChange={(e) => setCheckNotes(e.target.value)}
              placeholder="VD: Thiết bị làm lạnh ổn định, niêm phong mẫu đầy đủ"
              className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCheckingWh(null)}
              className="rounded-md border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={busy}
              className="rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
            >
              Lưu nhật ký
            </button>
          </div>
        </form>
      </Modal>

      {/* Warehouse Logs History Modal */}
      <Modal
        open={logsWarehouse !== null}
        onOpenChange={(open) => {
          if (!open) setLogsWarehouse(null);
        }}
        title={`Lịch sử đo nhiệt độ — ${logsWarehouse?.name ?? ''}`}
        maxWidthClass="max-w-xl"
      >
        {loadingLogs ? (
          <TableSkeleton rows={3} />
        ) : logs.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có bản ghi lịch sử đo nhiệt độ nào.</p>
        ) : (
          <div className="max-h-80 overflow-y-auto rounded-lg border border-slate-200">
            <table className="min-w-full text-left text-xs">
              <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                <tr>
                  <th className="px-3 py-2">Thời điểm đo</th>
                  <th className="px-3 py-2 text-right">Nhiệt độ</th>
                  <th className="px-3 py-2 text-right">Độ ẩm</th>
                  <th className="px-3 py-2">Người đo</th>
                  <th className="px-3 py-2">Kết luận</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {logs.map((lg) => (
                  <tr key={lg.id}>
                    <td className="whitespace-nowrap px-3 py-2 tabular-nums text-slate-700">
                      {formatDateTimeVN(lg.checkedAt)}
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right font-semibold tabular-nums text-slate-900">
                      {lg.temperatureC}°C
                    </td>
                    <td className="whitespace-nowrap px-3 py-2 text-right tabular-nums text-slate-600">
                      {lg.humidityPercent}%
                    </td>
                    <td className="px-3 py-2 text-slate-700">{lg.checkedBy}</td>
                    <td className="whitespace-nowrap px-3 py-2 font-semibold">
                      {lg.status === 'WARNING' ? (
                        <span className="text-[#B45309]">Cảnh báo</span>
                      ) : (
                        <span className="text-[#15803D]">Đạt chuẩn</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Modal>

      {/* FEFO Issue Stock Modal */}
      <Modal
        open={issuingItem !== null}
        onOpenChange={(open) => {
          if (!open) setIssuingItem(null);
        }}
        title={`Xuất kho chế biến — ${issuingItem?.batchCode ?? ''}`}
        maxWidthClass="max-w-md"
      >
        {issuingItem ? (
          <form onSubmit={handleIssueStock} className="space-y-4 text-sm">
            <div className="rounded-lg bg-slate-50 p-3 text-xs text-slate-700">
              <strong>{issuingItem.foodName}</strong> • Tồn khả dụng:{' '}
              <strong className="tabular-nums text-[#15803D]">
                {issuingItem.remainingQuantity} {issuingItem.unit}
              </strong>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">
                Khối lượng xuất nấu ({issuingItem.unit}) *
              </label>
              <input
                type="number"
                step="0.1"
                min={0.1}
                max={issuingItem.remainingQuantity}
                value={issueQty}
                onChange={(e) => setIssueQty(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700">Mục đích xuất</label>
              <input
                type="text"
                value={issueNotes}
                onChange={(e) => setIssueNotes(e.target.value)}
                className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIssuingItem(null)}
                className="rounded-md border border-slate-300 px-3.5 py-2 text-sm font-medium text-slate-700"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
              >
                Xác nhận xuất kho
              </button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}

interface ReportBundle {
  report: InterAgencyReport;
  anomalies: readonly SupplyAnomalyAlert[];
  auditLogs: readonly AuditLogRecord[];
}

export function ReportsSummaryView({
  currentUser,
  selectedSchoolId,
  schools,
  suppliers,
}: {
  currentUser: AuthenticatedUser;
  selectedSchoolId: string;
  schools: readonly SchoolRecord[];
  suppliers: readonly SupplierRecord[];
}) {
  const [fromDate, setFromDate] = useState('2026-12-01');
  const [toDate, setToDate] = useState('2026-12-31');
  const [supplierFilter, setSupplierFilter] = useState('ALL');
  const [state, setState] = useState<AsyncState<ReportBundle>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });

  const canReadAudit = hasPermission(currentUser, 'audit:read');
  const canExport = hasPermission(currentUser, 'report:export');

  const loadReport = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const [report, aiRes, auditLogs] = await Promise.all([
        foodSupplyService.getReportSummary({
          fromDate,
          toDate,
          schoolId: selectedSchoolId,
          supplierId: supplierFilter,
        }),
        foodSupplyService.getAiAnomalies(selectedSchoolId),
        canReadAudit
          ? foodSupplyService.listAuditLogs(selectedSchoolId)
          : Promise.resolve([] as readonly AuditLogRecord[]),
      ]);
      setState({
        status: 'success',
        data: { report, anomalies: aiRes.alerts, auditLogs },
        errorMessage: null,
      });
    } catch (error) {
      setState({
        status: 'error',
        data: null,
        errorMessage:
          error instanceof Error ? error.message : 'Không thể tổng hợp báo cáo liên ngành.',
      });
    }
  }, [fromDate, toDate, selectedSchoolId, supplierFilter, canReadAudit]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  const exportUrl = foodSupplyService.getReportExportUrl({
    fromDate,
    toDate,
    schoolId: selectedSchoolId,
    supplierId: supplierFilter,
  });

  const activeSchoolLabel =
    selectedSchoolId === 'ALL'
      ? 'Toàn địa bàn'
      : (schools.find((s) => s.id === selectedSchoolId)?.name ?? selectedSchoolId);

  return (
    <div className="space-y-6">
      {/* Header + Export Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">
              Báo cáo tổng hợp liên ngành
            </h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            Phạm vi đang xem: <strong>{activeSchoolLabel}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport ? (
            <a
              href={exportUrl}
              download
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>Xuất file Excel / CSV</span>
            </a>
          ) : null}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>In hoặc lưu PDF</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-4">
        <div>
          <label className="block text-xs font-semibold text-slate-700">Từ ngày</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="mt-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Đến ngày</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="mt-1 rounded-md border border-slate-300 px-3 py-1.5 text-xs tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">Nhà cung cấp</label>
          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="mt-1 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs"
          >
            <option value="ALL">Tất cả Nhà cung cấp</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {state.status === 'loading' ? <TableSkeleton rows={4} /> : null}
      {state.status === 'error' ? (
        <ErrorState
          message={state.errorMessage ?? 'Lỗi tải báo cáo.'}
          onRetry={() => void loadReport()}
        />
      ) : null}

      {state.status === 'success' && state.data ? (
        <>
          {/* KPI Summary Cards */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Học sinh bán trú thụ hưởng</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {new Intl.NumberFormat('vi-VN').format(state.data.report.totalStudentsServed)} HS
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Tổng lô hàng kiểm định</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                {state.data.report.totalBatches} lô
              </p>
              <p className="mt-0.5 text-xs text-[#15803D] tabular-nums">
                Đạt chuẩn: {state.data.report.overallComplianceRate}%
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Giá trị cung ứng trong kỳ</p>
              <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {formatCurrencyVND(state.data.report.totalValueVnd)}
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs text-slate-500">Đánh giá TB Phụ huynh</p>
              <p className="mt-1 text-2xl font-bold text-[#15803D] tabular-nums">
                {state.data.report.averageParentRating}/5.0
              </p>
              <p className="mt-0.5 text-xs text-[#B45309] tabular-nums">
                {state.data.report.anomalyBatches} lô phát hiện bất thường
              </p>
            </div>
          </div>

          {/* Live AI Supply Chain Anomaly Detection */}
          <section className="rounded-xl border border-amber-200 bg-white">
            <div className="flex items-center gap-2 border-b border-amber-100 bg-[#FEF3C7]/40 px-5 py-3.5">
              <Sparkles className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900">
                Phân tích Bất thường Chuỗi cung ứng bằng AI ({state.data.anomalies.length} cảnh báo)
              </h3>
            </div>
            {state.data.anomalies.length === 0 ? (
              <p className="p-5 text-sm text-slate-600">
                Không phát hiện dị thường về chuỗi lạnh, giá cả hay chứng từ trong kỳ báo cáo.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {state.data.anomalies.map((al) => (
                  <li key={al.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                            al.severity === 'HIGH'
                              ? 'bg-[#FEE2E2] text-[#B91C1C]'
                              : 'bg-[#FEF3C7] text-[#B45309]'
                          }`}
                        >
                          {al.severity === 'HIGH' ? 'Rủi ro cao' : 'Cần rà soát'} · {getAnomalyCategoryLabel(al.category)}
                        </span>
                        <span className="font-mono text-xs font-semibold text-slate-800">
                          {al.entityCode}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-900">{al.title}</p>
                      <p className="text-xs text-slate-600">{al.description}</p>
                    </div>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {formatDateTimeVN(al.detectedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Supplier Risk & Compliance Breakdown */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-bold text-slate-900">
              Bảng Chấm điểm Tuân thủ & Điểm Rủi ro Nhà cung cấp
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="min-w-full border-collapse text-left text-sm">
                <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Nhà cung cấp</th>
                    <th className="px-4 py-3 text-right">Số lô giao</th>
                    <th className="px-4 py-3 text-right">Vi phạm</th>
                    <th className="px-4 py-3 text-right">Giá trị</th>
                    <th className="px-4 py-3 text-right">Tuân thủ</th>
                    <th className="px-4 py-3 text-right">Điểm rủi ro AI</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.data.report.supplierBreakdown.map((sup) => (
                    <tr key={sup.supplierId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {sup.supplierName}{' '}
                        <span className="font-mono text-xs text-slate-500">({sup.supplierCode})</span>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">{sup.batchCount}</td>
                      <td className="px-4 py-3 text-right font-semibold text-[#B91C1C] tabular-nums">
                        {sup.violationCount}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {formatCurrencyVND(sup.totalValueVnd)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#15803D] tabular-nums">
                        {sup.complianceRate}%
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        <span
                          className={`rounded px-2 py-0.5 text-xs font-bold ${
                            sup.riskScore >= 40
                              ? 'bg-[#FEE2E2] text-[#B91C1C]'
                              : sup.riskScore >= 20
                                ? 'bg-[#FEF3C7] text-[#B45309]'
                                : 'bg-[#DCFCE7] text-[#15803D]'
                          }`}
                        >
                          {sup.riskScore}/100
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Activity History Section */}
          {canReadAudit && state.data.auditLogs.length > 0 ? (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-slate-900">
                  Lịch sử thao tác hệ thống
                </h3>
              </div>
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="min-w-full border-collapse text-left text-xs">
                  <thead className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Thời gian</th>
                      <th className="px-4 py-2.5">Người thực hiện</th>
                      <th className="px-4 py-2.5">Vai trò</th>
                      <th className="px-4 py-2.5">Hành động</th>
                      <th className="px-4 py-2.5">Đối tượng liên quan</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {state.data.auditLogs.slice(0, 15).map((log) => (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 tabular-nums">
                          {formatDateTimeVN(log.createdAt)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">
                          {log.actorName}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">
                          {getRoleLabel(log.actorRole)}
                        </td>
                        <td className="px-4 py-2.5 font-semibold text-[#15803D]">
                          {getAuditActionLabel(log.action)}
                        </td>
                        <td className="px-4 py-2.5 text-slate-700">
                          {getEntityTypeLabel(log.entityType)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}
        </>
      ) : null}
    </div>
  );
}
