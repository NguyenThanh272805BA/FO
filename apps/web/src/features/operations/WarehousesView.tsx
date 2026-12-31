import { AlertTriangle, CheckCircle2, History, PackageMinus, Plus, ThermometerSnowflake, Warehouse } from 'lucide-react';
import { useCallback, useEffect, useState, type CSSProperties, type FormEvent } from 'react';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { Modal } from '@/components/ui/DialogPrimitives';
import { PaginationBar } from '@/components/ui/PaginationBar';
import { TemperatureTrendSvgChart } from '@/components/ui/TrendCharts';
import { useToast } from '@/components/ui/ToastProvider';
import { hasPermission } from '@/config/rbac';
import { formatDateTimeVN, formatQuantity } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState, PaginatedResult } from '@/types/api';
import type { InventoryMovementRecord, InventoryStockItem, SchoolRecord, WarehouseCheckLogRecord, WarehouseRecord } from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

const STORAGE_TYPE_LABELS: Record<WarehouseRecord['storageType'], string> = {
  COLD: 'Kho lạnh / Mát',
  DRY: 'Kho khô',
  SAMPLE_24H: 'Tủ lưu mẫu 24h',
};

interface WarehouseBundle {
  warehouses: readonly WarehouseRecord[];
  stock: readonly InventoryStockItem[];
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
  const [movementPage, setMovementPage] = useState(1);
  const [movementData, setMovementData] =
    useState<PaginatedResult<InventoryMovementRecord> | null>(null);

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

  const loadMovements = useCallback(async () => {
    try {
      const res = await foodSupplyService.listInventoryMovementsPaginated({
        schoolId,
        page: movementPage,
        pageSize: 10,
      });
      setMovementData(res);
    } catch {
      setMovementData(null);
    }
  }, [schoolId, movementPage]);

  const load = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const [warehouses, inv] = await Promise.all([
        foodSupplyService.listWarehouses(schoolId),
        foodSupplyService.getInventoryStock(schoolId),
      ]);
      setState({
        status: warehouses.length === 0 && inv.stock.length === 0 ? 'empty' : 'success',
        data: { warehouses, stock: inv.stock },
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

  useEffect(() => {
    void loadMovements();
  }, [loadMovements]);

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
      setMovementPage(1);
      await Promise.all([load(), loadMovements()]);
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

  const { warehouses, stock } = state.data;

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
        {warehouses.map((wh, whIdx) => (
          <div
            key={wh.id}
            className="fo-card-3d-lift animate-fo-3d-enter flex h-full flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4"
            style={{ '--stagger-i': whIdx } as CSSProperties}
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

      {/* Recent Inventory Movements (Server-side Paginated) */}
      {movementData && movementData.items.length > 0 ? (
        <section className="space-y-2.5">
          <h3 className="text-sm font-bold text-slate-900">
            Thẻ kho — Lịch sử Nhập / Xuất chế biến & Điều chỉnh ({movementData.total} phiếu)
          </h3>
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            <div className="overflow-x-auto">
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
                  {movementData.items.map((mv) => (
                    <tr key={mv.id}>
                      <td className="whitespace-nowrap px-4 py-2.5 text-slate-600 tabular-nums">
                        {formatDateTimeVN(mv.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-2.5 font-semibold">
                        {mv.movementType === 'IN' ? (
                          <span className="text-[#15803D]">+ Nhập kho</span>
                        ) : mv.movementType === 'ADJUST' ? (
                          <span className="text-[#B91C1C]">! Khóa / Điều chỉnh</span>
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
                      <td className="px-4 py-2.5 text-slate-500 break-words">{mv.notes ?? '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <PaginationBar
              page={movementData.page}
              pageSize={movementData.pageSize}
              total={movementData.total}
              onPageChange={setMovementPage}
              itemLabel="phiếu kho"
            />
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
        maxWidthClass="max-w-2xl"
      >
        {loadingLogs ? (
          <TableSkeleton rows={3} />
        ) : logs.length === 0 ? (
          <p className="text-sm text-slate-500">Chưa có bản ghi lịch sử đo nhiệt độ nào.</p>
        ) : (
          <div className="space-y-4">
            <TemperatureTrendSvgChart
              points={[...logs]
                .reverse()
                .slice(-14)
                .map((lg, idx) => ({
                  label: `#${idx + 1}`,
                  timestamp: lg.checkedAt,
                  tempC: lg.temperatureC,
                  status: lg.status === 'WARNING' ? 'WARNING' : 'NORMAL',
                }))}
              safeMin={logsWarehouse?.storageType === 'DRY' ? 15 : 0}
              safeMax={logsWarehouse?.storageType === 'DRY' ? 30 : 8}
              title={`Biểu đồ nhiệt độ — ${logsWarehouse?.name ?? ''}`}
            />
            <div className="max-h-72 overflow-y-auto rounded-lg border border-slate-200">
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
