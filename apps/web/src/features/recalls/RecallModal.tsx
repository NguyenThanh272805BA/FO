import {
  AlertOctagon,
  Building2,
  Loader2,
  ShieldAlert,
  UtensilsCrossed,
  Warehouse,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Modal } from '@/components/ui/DialogPrimitives';
import { useToast } from '@/components/ui/ToastProvider';
import { formatDateVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { BatchImpactReport } from '@/types/api';

interface RecallModalProps {
  batchCode: string | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  canInitiateRecall: boolean;
  onRecallTriggered?: () => Promise<void> | void;
}

export function RecallModal({
  batchCode,
  open,
  onOpenChange,
  canInitiateRecall,
  onRecallTriggered,
}: RecallModalProps) {
  const { showToast } = useToast();
  const [loading, setLoading] = useState(false);
  const [impact, setImpact] = useState<BatchImpactReport | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [severity, setSeverity] = useState<'HIGH' | 'CRITICAL'>('CRITICAL');
  const [reason, setReason] = useState('');
  const [notifyParents, setNotifyParents] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const loadImpact = useCallback(async () => {
    if (!batchCode) return;
    setLoading(true);
    setError(null);
    try {
      const data = await foodSupplyService.getBatchRecallImpact(batchCode);
      setImpact(data);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể truy vết tác động của lô hàng.',
      );
    } finally {
      setLoading(false);
    }
  }, [batchCode]);

  useEffect(() => {
    if (open && batchCode) {
      setReason('');
      setSeverity('CRITICAL');
      setNotifyParents(true);
      void loadImpact();
    } else {
      setImpact(null);
    }
  }, [open, batchCode, loadImpact]);

  const handleSubmitRecall = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!impact) return;
    if (reason.trim().length < 5) {
      setError('Vui lòng mô tả rõ nguyên nhân thu hồi (tối thiểu 5 ký tự).');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const created = await foodSupplyService.initiateRecall({
        batchIdOrCode: impact.batchId,
        severity,
        reason: reason.trim(),
        notifyParents,
      });
      showToast(
        `Đã kích hoạt lệnh thu hồi ${created.recallCode}, khóa ${created.lockedQuantity} ${created.unit} tồn kho!`,
        'info',
      );
      await onRecallTriggered?.();
      onOpenChange(false);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Không thể kích hoạt lệnh thu hồi.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Truy vết tác động & Thu hồi khẩn cấp — ${batchCode ?? ''}`}
      description="Truy vết 1 chạm toàn bộ trường học, kho, thực đơn, món ăn và lớp học liên quan đến lô thực phẩm."
      maxWidthClass="max-w-2xl"
    >
      {loading ? (
        <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-[#15803D]" aria-hidden="true" />
          <span>Đang truy vết phạm vi ảnh hưởng trên toàn chuỗi cung ứng...</span>
        </div>
      ) : error && !impact ? (
        <div className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-[#B91C1C]">
          {error}
        </div>
      ) : impact ? (
        <div className="space-y-4 text-sm">
          {impact.isRecalled ? (
            <div className="rounded-xl border border-red-300 bg-red-50 p-3.5 text-xs text-[#B91C1C]">
              <p className="font-bold">Lô hàng này đã bị thu hồi khẩn cấp trước đó</p>
              <p className="mt-1">Lý do: {impact.recallReason ?? 'Đã đình chỉ lưu hành.'}</p>
            </div>
          ) : null}

          {/* Impact Summary Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <Warehouse className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                <span>Tồn kho sẽ bị khóa</span>
              </div>
              <p className="mt-1 text-base font-bold text-slate-950 tabular-nums">
                {impact.remainingQuantity} {impact.unit}
              </p>
              <p className="text-[11px] text-slate-600 break-words">
                {impact.warehouseName ?? 'Chưa nhập kho cố định'}
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <Building2 className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                <span>Trường & Lớp liên quan</span>
              </div>
              <p className="mt-1 text-base font-bold text-slate-950 tabular-nums">
                {impact.affectedSchools.length} trường • {impact.affectedClasses.length} lớp
              </p>
              <p className="text-[11px] text-slate-600 break-words">
                {impact.affectedClasses.length > 0
                  ? impact.affectedClasses.join(', ')
                  : 'Chưa gắn danh sách lớp'}
              </p>
            </div>

            <div className="rounded-xl border border-red-200 bg-red-50/70 p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#B91C1C]">
                <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Suất ăn bị ảnh hưởng</span>
              </div>
              <p className="mt-1 text-base font-bold text-[#B91C1C] tabular-nums">
                {new Intl.NumberFormat('vi-VN').format(impact.estimatedAffectedServings)} suất
              </p>
              <p className="text-[11px] text-slate-700">
                Trên {impact.affectedMenus.length} thực đơn ngày
              </p>
            </div>
          </div>

          {/* Affected Menus Detail */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
            <h4 className="text-xs font-bold uppercase tracking-wide text-slate-600">
              Danh sách Thực đơn & Món ăn đã sử dụng lô {impact.batchCode}
            </h4>
            {impact.affectedMenus.length === 0 ? (
              <p className="text-xs text-slate-600">
                Lô nguyên liệu này chưa được gắn vào món ăn nào trong thực đơn bán trú.
              </p>
            ) : (
              <ul className="space-y-2">
                {impact.affectedMenus.map((m) => (
                  <li
                    key={m.menuId}
                    className="rounded-lg border border-amber-200 bg-amber-50/60 p-2.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <strong className="text-slate-950">
                        {m.schoolName} — {m.gradeGroup}
                      </strong>
                      <span className="font-semibold text-[#B45309] tabular-nums">
                        Ngày {formatDateVN(m.menuDate)} ({m.totalServings} suất)
                      </span>
                    </div>
                    <p className="mt-1 text-slate-700">
                      Món ăn dùng lô: <strong>{m.dishNames.join(' • ')}</strong>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Emergency Recall Form */}
          {canInitiateRecall && !impact.isRecalled ? (
            <form
              onSubmit={handleSubmitRecall}
              className="space-y-3 rounded-xl border border-red-200 bg-red-50/40 p-4"
            >
              <div className="flex items-center gap-2 text-xs font-bold text-[#B91C1C]">
                <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                <span>Kích hoạt lệnh thu hồi khẩn cấp (Khóa tồn kho & Chặn xuất nấu ngay)</span>
              </div>

              {error ? (
                <p className="rounded-lg border border-red-300 bg-white px-3 py-2 text-xs font-semibold text-[#B91C1C]">
                  {error}
                </p>
              ) : null}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold text-slate-800">
                    Mức độ khẩn cấp
                  </label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as 'HIGH' | 'CRITICAL')}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                  >
                    <option value="CRITICAL">Khẩn cấp nghiêm trọng (Ngưng dùng ngay)</option>
                    <option value="HIGH">Cảnh báo cao (Tạm giữ kiểm nghiệm)</option>
                  </select>
                </div>
                <div className="flex items-end">
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 w-full">
                    <input
                      type="checkbox"
                      checked={notifyParents}
                      onChange={(e) => setNotifyParents(e.target.checked)}
                      className="h-4 w-4 accent-[#B91C1C]"
                    />
                    <span>Tự động gửi thông báo cảnh báo tới trường & phụ huynh</span>
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-800">
                  Lý do thu hồi & chỉ đạo xử lý <span className="text-[#B91C1C]">*</span>
                </label>
                <textarea
                  rows={2}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="VD: Phát hiện dương tính test nhanh hàn the / mẫu thực phẩm có dấu hiệu biến chất..."
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base sm:text-sm"
                />
              </div>

              <div className="flex flex-wrap justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => onOpenChange(false)}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-60"
                >
                  {submitting ? (
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  )}
                  <span>Xác nhận kích hoạt thu hồi</span>
                </button>
              </div>
            </form>
          ) : (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => onOpenChange(false)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800"
              >
                Đóng
              </button>
            </div>
          )}
        </div>
      ) : null}
    </Modal>
  );
}
