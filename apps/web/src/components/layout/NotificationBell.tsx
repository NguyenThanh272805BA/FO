import { Bell, CheckCheck, Loader2, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { formatDateTimeVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { ProactiveAlertRecord } from '@/types/api';
import type { NavSectionId } from '@/types/role';

interface DropdownCoords {
  top: number;
  right: number;
  isMobile: boolean;
}

export function NotificationBell({
  onNavigate,
}: {
  onNavigate: (section: NavSectionId) => void;
}) {
  const btnRef = useRef<HTMLButtonElement | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<DropdownCoords>({
    top: 64,
    right: 16,
    isMobile: false,
  });
  const [loading, setLoading] = useState(false);
  const [alerts, setAlerts] = useState<readonly ProactiveAlertRecord[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const loadAlerts = useCallback(async () => {
    setLoading(true);
    try {
      const res = await foodSupplyService.getAlertCenter();
      setAlerts(res.alerts);
      setUnreadCount(res.unreadCount);
    } catch {
      // silent fail for header badge
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAlerts();
  }, [loadAlerts]);

  const updateCoords = useCallback(() => {
    const isMobile = window.innerWidth < 640;
    const rect = btnRef.current?.getBoundingClientRect();
    if (!rect) {
      setCoords({ top: 64, right: 16, isMobile });
      return;
    }
    setCoords({
      top: Math.min(window.innerHeight - 160, Math.round(rect.bottom + 8)),
      right: Math.max(12, Math.round(window.innerWidth - rect.right)),
      isMobile,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updateCoords();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    const onResize = () => updateCoords();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onResize, true);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onResize, true);
    };
  }, [open, updateCoords]);

  const handleOpenToggle = () => {
    const next = !open;
    if (next) {
      updateCoords();
      void loadAlerts();
    }
    setOpen(next);
  };

  const handleClickAlert = async (alert: ProactiveAlertRecord) => {
    if (!alert.isRead) {
      try {
        await foodSupplyService.markAlertRead(alert.key);
        setAlerts((prev) =>
          prev.map((a) => (a.key === alert.key ? { ...a, isRead: true } : a)),
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }
    setOpen(false);
    onNavigate(alert.targetSection);
  };

  const handleMarkAllRead = async () => {
    const keys = alerts.filter((a) => !a.isRead).map((a) => a.key);
    if (keys.length === 0) return;
    try {
      await foodSupplyService.markAllAlertsRead(keys);
      setAlerts((prev) => prev.map((a) => ({ ...a, isRead: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const dropdownPortal =
    open && typeof document !== 'undefined'
      ? createPortal(
          <>
            <div
              className="fixed inset-0 z-[65]"
              onClick={() => setOpen(false)}
              aria-hidden="true"
            />
            <div
              role="dialog"
              aria-label="Trung tâm thông báo"
              style={
                coords.isMobile
                  ? { top: `${coords.top}px`, left: '12px', right: '12px' }
                  : { top: `${coords.top}px`, right: `${coords.right}px`, width: '370px' }
              }
              className="fo-glass-light animate-fo-3d-enter fixed z-[70] max-h-[75vh] overflow-hidden rounded-2xl border border-slate-200/90 text-slate-950 shadow-2xl"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-4 py-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-950">Trung tâm thông báo</h3>
                  <p className="text-[11px] text-slate-600 tabular-nums">
                    {unreadCount} cảnh báo chưa đọc
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  {unreadCount > 0 ? (
                    <button
                      type="button"
                      onClick={() => void handleMarkAllRead()}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-[#15803D] hover:bg-emerald-100"
                    >
                      <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Đọc hết</span>
                    </button>
                  ) : null}
                  <button
                    type="button"
                    aria-label="Đóng thông báo"
                    onClick={() => setOpen(false)}
                    className="rounded-full p-1 text-slate-500 hover:bg-slate-100"
                  >
                    <X className="h-4 w-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div className="max-h-[380px] divide-y divide-slate-100 overflow-y-auto">
                {loading ? (
                  <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                    <Loader2 className="h-4 w-4 animate-spin text-[#15803D]" aria-hidden="true" />
                    <span>Đang cập nhật cảnh báo...</span>
                  </div>
                ) : alerts.length === 0 ? (
                  <div className="py-8 text-center text-xs text-slate-500">
                    Không có cảnh báo hoặc công việc tồn đọng.
                  </div>
                ) : (
                  alerts.map((al) => {
                    const badgeColor =
                      al.severity === 'HIGH'
                        ? 'bg-[#FEE2E2] text-[#B91C1C]'
                        : al.severity === 'MEDIUM'
                          ? 'bg-[#FEF3C7] text-[#B45309]'
                          : 'bg-[#DBEAFE] text-[#1D4ED8]';
                    return (
                      <button
                        key={al.key}
                        type="button"
                        onClick={() => void handleClickAlert(al)}
                        className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                          al.isRead ? 'opacity-70' : 'bg-emerald-50/30'
                        }`}
                      >
                        <span
                          className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                            al.isRead
                              ? 'bg-slate-300'
                              : al.severity === 'HIGH'
                                ? 'bg-[#B91C1C]'
                                : al.severity === 'MEDIUM'
                                  ? 'bg-[#B45309]'
                                  : 'bg-[#1D4ED8]'
                          }`}
                          aria-hidden="true"
                        />
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${badgeColor}`}
                            >
                              {al.severity === 'HIGH'
                                ? 'Khẩn'
                                : al.severity === 'MEDIUM'
                                  ? 'Cần xử lý'
                                  : 'Nhắc nhở'}
                            </span>
                            <span className="text-[10px] text-slate-500 tabular-nums">
                              {formatDateTimeVN(al.createdAt)}
                            </span>
                          </div>
                          <p className="break-words text-xs font-semibold text-slate-950">
                            {al.title}
                          </p>
                          <p className="break-words text-[11px] leading-snug text-slate-600">
                            {al.detail}
                          </p>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </>,
          document.body,
        )
      : null;

  return (
    <div className="relative">
      <button
        ref={btnRef}
        type="button"
        onClick={handleOpenToggle}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Thông báo cần xử lý (${unreadCount} chưa đọc)`}
        className="fo-bell-wrap fo-press-fx relative inline-flex h-9 w-9 items-center justify-center rounded-[12px] border border-slate-900/15 bg-white/80 text-slate-900 hover:bg-white"
      >
        <Bell className="fo-bell-icon h-4 w-4" aria-hidden="true" />
        {unreadCount > 0 ? (
          <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-[#B91C1C] px-1 text-[10px] font-bold text-white tabular-nums">
            <span
              aria-hidden="true"
              className="animate-fo-ping-soft absolute inset-0 rounded-full bg-[#DC2626]"
            />
            <span className="relative">{unreadCount > 99 ? '99+' : unreadCount}</span>
          </span>
        ) : null}
      </button>
      {dropdownPortal}
    </div>
  );
}
