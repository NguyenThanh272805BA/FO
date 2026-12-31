import {
  BellRing,
  CheckCircle2,
  Cpu,
  KeyRound,
  Plus,
  ShieldX,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useToast } from '@/components/ui/ToastProvider';
import { formatDateTimeVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type {
  IotSensorRecord,
  NotificationChannelRecord,
  NotificationDeliveryRecord,
  PasswordResetRequestRecord,
} from '@/types/api';
import type { SchoolRecord, WarehouseRecord } from '@/types/order';

const CHANNEL_TYPE_LABELS: Record<'EMAIL' | 'ZALO_OA' | 'WEBHOOK', string> = {
  EMAIL: 'Email',
  ZALO_OA: 'Zalo OA',
  WEBHOOK: 'Webhook',
};

const DELIVERY_STATUS_LABELS: Record<'SIMULATED' | 'SENT' | 'FAILED', string> = {
  SIMULATED: 'Mô phỏng',
  SENT: 'Đã gửi',
  FAILED: 'Thất bại',
};

export function AdminExtrasPanel({
  schools,
}: {
  schools: readonly SchoolRecord[];
}) {
  const { showToast } = useToast();
  const [requests, setRequests] = useState<readonly PasswordResetRequestRecord[]>([]);
  const [sensors, setSensors] = useState<readonly IotSensorRecord[]>([]);
  const [warehouses, setWarehouses] = useState<readonly WarehouseRecord[]>([]);
  const [channels, setChannels] = useState<readonly NotificationChannelRecord[]>([]);
  const [deliveries, setDeliveries] = useState<readonly NotificationDeliveryRecord[]>([]);

  const [sensorName, setSensorName] = useState('');
  const [sensorSchoolId, setSensorSchoolId] = useState(schools[0]?.id ?? 'sch-01');
  const [sensorWarehouseId, setSensorWarehouseId] = useState('');
  const [newApiKeyOnce, setNewApiKeyOnce] = useState<string | null>(null);

  const [chSchoolId, setChSchoolId] = useState(schools[0]?.id ?? 'sch-01');
  const [chType, setChType] = useState<'EMAIL' | 'ZALO_OA' | 'WEBHOOK'>('EMAIL');
  const [chEndpoint, setChEndpoint] = useState('');
  const [chEnabled, setChEnabled] = useState(true);
  const [sensorToRevoke, setSensorToRevoke] = useState<IotSensorRecord | null>(null);
  const [busy, setBusy] = useState(false);

  const filteredWarehouses = warehouses.filter((w) => w.schoolId === sensorSchoolId);

  useEffect(() => {
    if (filteredWarehouses.length === 0) {
      setSensorWarehouseId('');
      return;
    }
    if (!filteredWarehouses.some((w) => w.id === sensorWarehouseId)) {
      setSensorWarehouseId(filteredWarehouses[0].id);
    }
  }, [sensorSchoolId, warehouses, sensorWarehouseId, filteredWarehouses]);

  const loadAll = useCallback(async () => {
    try {
      const [reqList, sensorList, whList, chList, delList] = await Promise.all([
        foodSupplyService.listPasswordRequests(),
        foodSupplyService.listIotSensors(),
        foodSupplyService.listWarehouses('ALL'),
        foodSupplyService.listNotificationChannels(),
        foodSupplyService.listNotificationDeliveries(),
      ]);
      setRequests(reqList);
      setSensors(sensorList);
      setWarehouses(whList);
      if (whList[0]) setSensorWarehouseId((prev) => prev || whList[0].id);
      setChannels(chList);
      setDeliveries(delList);
    } catch {
      // ignore initial error if role lacks permission
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  const handleResolveReq = async (id: string, status: 'COMPLETED' | 'REJECTED') => {
    setBusy(true);
    try {
      await foodSupplyService.resolvePasswordRequest(id, status);
      showToast(status === 'COMPLETED' ? 'Đã đánh dấu hoàn tất.' : 'Đã từ chối yêu cầu.');
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể xử lý yêu cầu đặt lại mật khẩu.',
        'error',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleCreateSensor = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!sensorName.trim() || !sensorWarehouseId) return;
    setBusy(true);
    try {
      const res = await foodSupplyService.createIotSensor({
        name: sensorName.trim(),
        schoolId: sensorSchoolId,
        warehouseId: sensorWarehouseId,
      });
      setNewApiKeyOnce(res.plainApiKey);
      setSensorName('');
      showToast(`Đã đăng ký cảm biến ${res.sensor.sensorCode}. Hãy lưu lại API key.`);
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi tạo cảm biến.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmRevokeSensor = async () => {
    if (!sensorToRevoke) return;
    setBusy(true);
    try {
      await foodSupplyService.revokeIotSensor(sensorToRevoke.id);
      showToast(`Đã thu hồi khóa cảm biến ${sensorToRevoke.sensorCode}.`, 'info');
      setSensorToRevoke(null);
      await loadAll();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể thu hồi khóa cảm biến.',
        'error',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSaveChannel = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!chEndpoint.trim()) return;
    setBusy(true);
    try {
      await foodSupplyService.upsertNotificationChannel({
        schoolId: chSchoolId,
        channelType: chType,
        endpointOrAddress: chEndpoint.trim(),
        enabled: chEnabled,
      });
      showToast('Đã lưu cấu hình kênh thông báo ngoài.');
      setChEndpoint('');
      await loadAll();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Lỗi lưu kênh.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6 border-t border-slate-200 pt-6">
      {/* 1. Password Reset Requests Queue */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-950">
          <KeyRound className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          <span>Yêu cầu hỗ trợ đặt lại mật khẩu ({requests.filter((r) => r.status === 'PENDING').length} chờ xử lý)</span>
        </div>
        {requests.length === 0 ? (
          <p className="text-xs text-slate-500">Không có yêu cầu quên mật khẩu nào.</p>
        ) : (
          <ul className="divide-y divide-slate-100 text-xs">
            {requests.slice(0, 8).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div>
                  <span className="font-semibold text-slate-950">{r.identifierSubmitted}</span>
                  <span className="ml-2 text-slate-500 tabular-nums">
                    {formatDateTimeVN(r.createdAt)}
                  </span>
                  {r.reason ? <p className="text-slate-600">{r.reason}</p> : null}
                </div>
                {r.status === 'PENDING' ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleResolveReq(r.id, 'COMPLETED')}
                      className="inline-flex items-center gap-1 rounded bg-[#15803D] px-2.5 py-1 font-semibold text-white"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Hoàn tất
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleResolveReq(r.id, 'REJECTED')}
                      className="inline-flex items-center gap-1 rounded border border-red-200 px-2.5 py-1 font-semibold text-[#B91C1C]"
                    >
                      <XCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      Từ chối
                    </button>
                  </div>
                ) : (
                  <span className="rounded bg-slate-100 px-2 py-0.5 font-semibold text-slate-600">
                    {r.status === 'COMPLETED' ? 'Đã xử lý' : 'Đã từ chối'}
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 2. IoT Temperature Sensors */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-950">
          <Cpu className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
          <span>Cảm biến nhiệt độ IoT tự động ({sensors.length})</span>
        </div>

        <form onSubmit={handleCreateSensor} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            type="text"
            value={sensorName}
            onChange={(e) => setSensorName(e.target.value)}
            placeholder="Tên cảm biến mới..."
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <select
            value={sensorSchoolId}
            onChange={(e) => setSensorSchoolId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            aria-label="Chọn kho gắn cảm biến"
            value={sensorWarehouseId}
            onChange={(e) => setSensorWarehouseId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            {filteredWarehouses.length === 0 ? (
              <option value="">Trường này chưa có kho</option>
            ) : (
              filteredWarehouses.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))
            )}
          </select>
          <button
            type="submit"
            disabled={busy || !sensorWarehouseId}
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Đăng ký cảm biến
          </button>
        </form>

        {newApiKeyOnce ? (
          <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-[#92400E]">
            <strong>Khóa API cảm biến (chỉ hiển thị 1 lần):</strong>{' '}
            <code className="break-all font-mono font-bold text-slate-950">{newApiKeyOnce}</code>
          </div>
        ) : null}

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-slate-200 text-left text-xs">
            <thead className="bg-slate-50 font-semibold text-slate-600">
              <tr>
                <th className="px-3 py-2">Mã & Tên cảm biến</th>
                <th className="px-3 py-2">Kho gắn kết</th>
                <th className="px-3 py-2">Tiền tố khóa</th>
                <th className="px-3 py-2">Trạng thái</th>
                <th className="px-3 py-2 text-right">Thu hồi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sensors.map((s) => (
                <tr key={s.id}>
                  <td className="px-3 py-2">
                    <span className="font-mono font-bold">{s.sensorCode}</span> — {s.name}
                  </td>
                  <td className="px-3 py-2 text-slate-600">{s.warehouseName}</td>
                  <td className="px-3 py-2 font-mono text-slate-500">{s.keyPrefix}…</td>
                  <td className="px-3 py-2 font-semibold">
                    {s.status === 'ACTIVE' ? (
                      <span className="text-[#15803D]">Hoạt động</span>
                    ) : (
                      <span className="text-[#B91C1C]">Đã thu hồi</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    {s.status === 'ACTIVE' ? (
                      <button
                        type="button"
                        onClick={() => setSensorToRevoke(s)}
                        className="inline-flex items-center gap-1 rounded border border-red-200 px-2 py-0.5 font-semibold text-[#B91C1C]"
                      >
                        <ShieldX className="h-3 w-3" aria-hidden="true" />
                        Thu hồi
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. External Notification Channels (Email / Zalo OA / Webhook) */}
      <section className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex items-center gap-2 text-sm font-bold text-slate-950">
          <BellRing className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
          <span>Kênh đẩy thông báo ngoài (Email / Zalo OA / Webhook)</span>
        </div>

        <form onSubmit={handleSaveChannel} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <select
            value={chSchoolId}
            onChange={(e) => setChSchoolId(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            {schools.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={chType}
            onChange={(e) => setChType(e.target.value as 'EMAIL' | 'ZALO_OA' | 'WEBHOOK')}
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
          >
            <option value="EMAIL">Email</option>
            <option value="ZALO_OA">Zalo OA</option>
            <option value="WEBHOOK">Webhook</option>
          </select>
          <input
            type="text"
            value={chEndpoint}
            onChange={(e) => setChEndpoint(e.target.value)}
            placeholder="Địa chỉ email hoặc URL endpoint..."
            className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
          />
          <div className="flex items-center gap-2">
            <label className="flex items-center gap-1 text-xs font-medium text-slate-700">
              <input
                type="checkbox"
                checked={chEnabled}
                onChange={(e) => setChEnabled(e.target.checked)}
                className="accent-[#15803D]"
              />
              Bật
            </label>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 rounded-lg bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white"
            >
              Lưu kênh
            </button>
          </div>
        </form>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {channels.map((ch) => (
            <div
              key={ch.id}
              className="flex items-center justify-between rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
            >
              <div className="min-w-0">
                <span className="font-bold text-slate-900">
                  {CHANNEL_TYPE_LABELS[ch.channelType]}
                </span>
                <p className="truncate text-slate-600">{ch.endpointOrAddress}</p>
              </div>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  ch.enabled
                    ? 'bg-[#DCFCE7] text-[#15803D]'
                    : 'bg-slate-200 text-slate-600'
                }`}
              >
                {ch.enabled ? 'Đang bật' : 'Tắt'}
              </span>
            </div>
          ))}
        </div>

        {deliveries.length > 0 ? (
          <div className="pt-2">
            <p className="mb-1 text-[11px] font-semibold text-slate-500">
              Nhật ký phát tin gần đây ({deliveries.length})
            </p>
            <ul className="max-h-36 divide-y divide-slate-100 overflow-y-auto text-[11px]">
              {deliveries.slice(0, 6).map((d) => (
                <li key={d.id} className="flex flex-wrap justify-between gap-2 py-1.5">
                  <span className="font-medium text-slate-800">
                    [{CHANNEL_TYPE_LABELS[d.channelType]}] {d.title}
                  </span>
                  <span className="text-slate-500 tabular-nums">
                    {DELIVERY_STATUS_LABELS[d.status]} • {formatDateTimeVN(d.createdAt)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <ConfirmDialog
        open={sensorToRevoke !== null}
        onOpenChange={(open) => {
          if (!open) setSensorToRevoke(null);
        }}
        title="Xác nhận thu hồi khóa cảm biến IoT"
        description="Sau khi thu hồi, thiết bị cảm biến này sẽ không thể gửi dữ liệu nhiệt độ lên hệ thống."
        targetLabel={
          sensorToRevoke ? `${sensorToRevoke.sensorCode} — ${sensorToRevoke.name}` : undefined
        }
        confirmLabel="Thu hồi khóa"
        busy={busy}
        onConfirm={handleConfirmRevokeSensor}
      />
    </div>
  );
}
