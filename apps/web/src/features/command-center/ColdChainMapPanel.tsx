import {
  Activity,
  AlertTriangle,
  MapPin,
  Pause,
  Play,
  Radio,
  RefreshCw,
  ThermometerSnowflake,
  Truck,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { useToast } from '@/components/ui/ToastProvider';
import { formatDateTimeVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState } from '@/types/api';
import type {
  CommandMapPayload,
  CommandMapRoute,
  RealtimeEventPayload,
} from '@/types/enterprise';
import type { AuthenticatedUser } from '@/types/role';

const MAP_W = 820;
const MAP_H = 440;
const LAT_MIN = 20.955;
const LAT_MAX = 21.24;
const LNG_MIN = 105.59;
const LNG_MAX = 105.89;

function project(lat: number, lng: number): { x: number; y: number } {
  const x = 44 + ((lng - LNG_MIN) / (LNG_MAX - LNG_MIN)) * (MAP_W - 88);
  const y = MAP_H - 36 - ((lat - LAT_MIN) / (LAT_MAX - LAT_MIN)) * (MAP_H - 72);
  return {
    x: Math.max(24, Math.min(MAP_W - 24, x)),
    y: Math.max(24, Math.min(MAP_H - 24, y)),
  };
}

export function ColdChainMapPanel({
  selectedSchoolId,
  currentUser,
  liveEvents,
  sseConnected,
}: {
  selectedSchoolId: string;
  currentUser: AuthenticatedUser;
  liveEvents: readonly RealtimeEventPayload[];
  sseConnected: boolean;
}) {
  const { showToast } = useToast();
  const [state, setState] = useState<AsyncState<CommandMapPayload>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });
  const [selectedBatchId, setSelectedBatchId] = useState<string | null>(null);
  const [replayIndex, setReplayIndex] = useState<number>(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [simulating, setSimulating] = useState(false);

  const load = useCallback(async () => {
    setState((prev) =>
      prev.status === 'success' ? prev : { status: 'loading', data: null, errorMessage: null },
    );
    try {
      const data = await foodSupplyService.getCommandMap(selectedSchoolId);
      setState({ status: 'success', data, errorMessage: null });
      if (data.activeRoutes.length > 0) {
        setSelectedBatchId((prev) =>
          prev && data.activeRoutes.some((r) => r.batchId === prev)
            ? prev
            : data.activeRoutes[0].batchId,
        );
      }
    } catch (err) {
      setState({
        status: 'error',
        data: null,
        errorMessage:
          err instanceof Error ? err.message : 'Không thể tải bản đồ chuỗi lạnh.',
      });
    }
  }, [selectedSchoolId]);

  useEffect(() => {
    void load();
  }, [load]);

  // Reload map when a live delivery or temperature alert arrives
  useEffect(() => {
    if (liveEvents.length === 0) return;
    const latest = liveEvents[0];
    if (latest.type === 'DELIVERY_CHECKPOINT' || latest.type === 'TEMP_ALERT') {
      void load();
    }
  }, [liveEvents, load]);

  const activeRoute: CommandMapRoute | null = useMemo(() => {
    if (!state.data) return null;
    return (
      state.data.activeRoutes.find((r) => r.batchId === selectedBatchId) ??
      state.data.activeRoutes[0] ??
      null
    );
  }, [state.data, selectedBatchId]);

  useEffect(() => {
    if (!activeRoute) return;
    setReplayIndex(Math.max(0, activeRoute.points.length - 1));
    setIsPlaying(false);
  }, [activeRoute?.batchId, activeRoute?.points.length]);

  useEffect(() => {
    if (!isPlaying || !activeRoute || activeRoute.points.length <= 1) return;
    const timer = window.setInterval(() => {
      setReplayIndex((prev) => {
        if (prev + 1 >= activeRoute.points.length) {
          setIsPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 1100);
    return () => window.clearInterval(timer);
  }, [isPlaying, activeRoute]);

  const canSimulate =
    currentUser.role === 'REGULATOR' ||
    currentUser.role === 'INSPECTOR' ||
    currentUser.role === 'SYSTEM_ADMIN' ||
    currentUser.role === 'SCHOOL_ADMIN' ||
    currentUser.role === 'KITCHEN_STAFF';

  const handleSimulateTempPing = async (highTemp: boolean) => {
    if (!activeRoute) return;
    setSimulating(true);
    try {
      const nextTemp = highTemp ? 12.6 : 2.8;
      await foodSupplyService.sendTelemetryPing({
        batchId: activeRoute.batchId,
        lat: activeRoute.latestLat - 0.004,
        lng: activeRoute.latestLng + 0.005,
        speedKmh: highTemp ? 12 : 38,
        temperatureC: nextTemp,
        locationLabel: highTemp
          ? 'Cảnh báo giả lập: Mở cửa thùng bảo ôn đột ngột'
          : 'Điểm kiểm soát chuỗi lạnh đạt chuẩn',
        vehiclePlate: activeRoute.vehiclePlate,
      });
      showToast(
        highTemp
          ? `Đã phát cảnh báo nhiệt độ ${nextTemp}°C qua SSE.`
          : `Đã cập nhật tọa độ & nhiệt độ ${nextTemp}°C.`,
        highTemp ? 'error' : 'success',
      );
      await load();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể gửi điểm đo GPS.',
        'error',
      );
    } finally {
      setSimulating(false);
    }
  };

  if (state.status === 'loading') return <TableSkeleton rows={5} />;
  if (state.status === 'error' || !state.data) {
    return (
      <ErrorState
        message={state.errorMessage ?? 'Không thể tải dữ liệu bản đồ.'}
        onRetry={() => void load()}
      />
    );
  }

  const data = state.data;
  const displayedEvents =
    liveEvents.length > 0 ? liveEvents : data.recentEvents;

  const riverPath = (() => {
    const pts = [
      project(21.17, 105.75),
      project(21.12, 105.815),
      project(21.08, 105.84),
      project(21.045, 105.862),
      project(21.0, 105.875),
      project(20.96, 105.885),
    ];
    return pts.map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
  })();

  const activePoint =
    activeRoute && activeRoute.points.length > 0
      ? activeRoute.points[Math.min(replayIndex, activeRoute.points.length - 1)]
      : null;

  // Temperature curve SVG math
  const curveChart = (() => {
    if (!activeRoute || activeRoute.points.length === 0) return null;
    const temps = activeRoute.points.map((p) => p.temperatureC);
    const minT = Math.min(...temps, activeRoute.storageTempMin ?? 0) - 1;
    const maxT = Math.max(...temps, activeRoute.storageTempMax ?? 10) + 1;
    const span = Math.max(1, maxT - minT);
    const w = 460;
    const h = 110;
    const coords = activeRoute.points.map((p, idx) => {
      const x =
        activeRoute.points.length === 1
          ? w / 2
          : 28 + (idx / (activeRoute.points.length - 1)) * (w - 56);
      const y = h - 22 - ((p.temperatureC - minT) / span) * (h - 36);
      return { x, y, point: p, idx };
    });
    const pathD = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const thresholdY =
      activeRoute.storageTempMax !== null
        ? h - 22 - ((activeRoute.storageTempMax - minT) / span) * (h - 36)
        : null;
    return { w, h, coords, pathD, thresholdY, maxThreshold: activeRoute.storageTempMax };
  })();

  return (
    <div className="space-y-5">
      {/* Compact KPI Row */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200/80 bg-white/85 p-3.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Kết nối SSE</span>
            <Radio
              className={`h-4 w-4 ${sseConnected ? 'text-[#15803D]' : 'text-amber-600'}`}
              aria-hidden="true"
            />
          </div>
          <p className="mt-1 text-base font-bold text-slate-950">
            {sseConnected ? 'Trực tuyến' : 'Đang nối lại'}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white/85 p-3.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Xe đang giám sát</span>
            <Truck className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-xl font-bold tabular-nums text-slate-950">
            {data.stats.totalTrackedVehicles}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white/85 p-3.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Tuyến cảnh báo lạnh</span>
            <ThermometerSnowflake className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#B91C1C]">
            {data.stats.activeWarningRoutes}
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200/80 bg-white/85 p-3.5">
          <div className="flex items-center justify-between text-xs font-medium text-slate-600">
            <span>Sự cố đang mở</span>
            <AlertTriangle className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
          </div>
          <p className="mt-1 text-xl font-bold tabular-nums text-[#B45309]">
            {data.stats.openIncidentsCount}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Interactive Hanoi Spatial Map */}
        <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4 xl:col-span-8">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-950">
                Bản đồ Giám sát Chuỗi lạnh Hà Nội (Live GPS + Route Replay)
              </h3>
              <p className="text-xs text-slate-600">
                Chọn tuyến vận chuyển để phát lại hành trình và đối chiếu đường cong nhiệt độ thùng lạnh
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {canSimulate && activeRoute ? (
                <>
                  <button
                    type="button"
                    disabled={simulating}
                    onClick={() => void handleSimulateTempPing(false)}
                    className="fo-press-fx inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-[#15803D] hover:bg-emerald-100 disabled:opacity-50"
                  >
                    <Activity className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Gửi GPS đạt chuẩn</span>
                  </button>
                  <button
                    type="button"
                    disabled={simulating}
                    onClick={() => void handleSimulateTempPing(true)}
                    className="fo-press-fx inline-flex items-center gap-1 rounded-xl border border-red-200 bg-red-50 px-2.5 py-1.5 text-[11.5px] font-semibold text-[#B91C1C] hover:bg-red-100 disabled:opacity-50"
                  >
                    <ThermometerSnowflake className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Mô phỏng tăng nhiệt</span>
                  </button>
                </>
              ) : null}
              <button
                type="button"
                onClick={() => void load()}
                aria-label="Làm mới bản đồ"
                className="fo-press-fx inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-[11.5px] font-semibold text-slate-800 hover:bg-slate-50"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Làm mới</span>
              </button>
            </div>
          </div>

          <div className="w-full overflow-hidden rounded-2xl border border-emerald-100 bg-gradient-to-br from-[#F0FDF4] via-[#ECFDF5] to-[#F8FAFC]">
            <svg
              viewBox={`0 0 ${MAP_W} ${MAP_H}`}
              preserveAspectRatio="xMidYMid meet"
              className="block h-auto w-full"
              role="img"
              aria-label="Bản đồ chuỗi lạnh trường học và nhà cung cấp khu vực Hà Nội"
            >
              {/* Subtle Grid */}
              {Array.from({ length: 8 }).map((_, i) => (
                <line
                  key={`gx-${i}`}
                  x1={i * 110 + 40}
                  y1={0}
                  x2={i * 110 + 40}
                  y2={MAP_H}
                  stroke="#CBD5E1"
                  strokeOpacity={0.35}
                  strokeDasharray="4 6"
                />
              ))}
              {Array.from({ length: 5 }).map((_, i) => (
                <line
                  key={`gy-${i}`}
                  x1={0}
                  y1={i * 95 + 30}
                  x2={MAP_W}
                  y2={i * 95 + 30}
                  stroke="#CBD5E1"
                  strokeOpacity={0.35}
                  strokeDasharray="4 6"
                />
              ))}

              {/* Red River silhouette */}
              <path
                d={riverPath}
                fill="none"
                stroke="#38BDF8"
                strokeWidth={22}
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity={0.22}
              />
              <text
                x={660}
                y={220}
                fill="#0284C7"
                fontSize={11}
                fontWeight={600}
                opacity={0.65}
              >
                Sông Hồng
              </text>

              {/* District Labels */}
              {[
                { label: 'Sóc Sơn', lat: 21.225, lng: 105.84 },
                { label: 'Mê Linh', lat: 21.18, lng: 105.72 },
                { label: 'Bắc Từ Liêm', lat: 21.08, lng: 105.755 },
                { label: 'Tây Hồ', lat: 21.06, lng: 105.838 },
                { label: 'Cầu Giấy', lat: 21.028, lng: 105.77 },
                { label: 'Thanh Xuân', lat: 20.992, lng: 105.785 },
                { label: 'Hoàng Mai', lat: 20.968, lng: 105.832 },
                { label: 'Thạch Thất', lat: 21.04, lng: 105.62 },
              ].map((d) => {
                const p = project(d.lat, d.lng);
                return (
                  <text
                    key={d.label}
                    x={p.x}
                    y={p.y}
                    fill="#475569"
                    fontSize={10.5}
                    fontWeight={600}
                    opacity={0.7}
                    textAnchor="middle"
                  >
                    {d.label}
                  </text>
                );
              })}

              {/* All route polylines */}
              {data.activeRoutes.map((route) => {
                const isSelected = activeRoute?.batchId === route.batchId;
                const dPath = route.points
                  .map((pt, i) => {
                    const pr = project(pt.lat, pt.lng);
                    return `${i === 0 ? 'M' : 'L'} ${pr.x.toFixed(1)} ${pr.y.toFixed(1)}`;
                  })
                  .join(' ');
                const strokeColor = route.hasWarning ? '#DC2626' : '#15803D';
                return (
                  <g
                    key={route.batchId}
                    className="cursor-pointer"
                    onClick={() => setSelectedBatchId(route.batchId)}
                  >
                    <path
                      d={dPath}
                      fill="none"
                      stroke={strokeColor}
                      strokeWidth={isSelected ? 4 : 2}
                      strokeOpacity={isSelected ? 0.9 : 0.35}
                      strokeDasharray={isSelected ? '8 5' : undefined}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {route.points.map((pt) => {
                      const pr = project(pt.lat, pt.lng);
                      if (!isSelected) return null;
                      return (
                        <circle
                          key={pt.id}
                          cx={pr.x}
                          cy={pr.y}
                          r={pt.status === 'WARNING' ? 5 : 3.5}
                          fill={pt.status === 'WARNING' ? '#DC2626' : '#16A34A'}
                          stroke="#FFFFFF"
                          strokeWidth={1.5}
                        />
                      );
                    })}
                  </g>
                );
              })}

              {/* Suppliers (blue diamond/square markers) */}
              {data.suppliers.map((sup) => {
                const p = project(sup.lat, sup.lng);
                return (
                  <g key={sup.id}>
                    <rect
                      x={p.x - 6}
                      y={p.y - 6}
                      width={12}
                      height={12}
                      rx={3}
                      transform={`rotate(45 ${p.x} ${p.y})`}
                      fill={sup.status === 'WARNING' ? '#D97706' : '#1D4ED8'}
                      stroke="#FFFFFF"
                      strokeWidth={2}
                    />
                    <text
                      x={p.x + 11}
                      y={p.y + 3}
                      fill="#0F172A"
                      fontSize={9.5}
                      fontWeight={700}
                    >
                      {sup.code}
                    </text>
                  </g>
                );
              })}

              {/* Schools (emerald circle markers + hotspot rings) */}
              {data.schools.map((sch) => {
                const p = project(sch.lat, sch.lng);
                const hasHotspot =
                  sch.anomalyCount > 0 || sch.openIncidents > 0 || sch.tempWarnings > 0;
                return (
                  <g key={sch.id}>
                    {hasHotspot ? (
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={16}
                        fill="#EF4444"
                        opacity={0.18}
                      />
                    ) : null}
                    <circle
                      cx={p.x}
                      cy={p.y}
                      r={8}
                      fill={hasHotspot ? '#DC2626' : '#15803D'}
                      stroke="#FFFFFF"
                      strokeWidth={2.5}
                    />
                    <text
                      x={p.x}
                      y={p.y + 20}
                      fill="#0F172A"
                      fontSize={10}
                      fontWeight={700}
                      textAnchor="middle"
                    >
                      {sch.code}
                    </text>
                  </g>
                );
              })}

              {/* Active Replay Truck Marker */}
              {activeRoute && activePoint
                ? (() => {
                    const p = project(activePoint.lat, activePoint.lng);
                    const isWarn = activePoint.status === 'WARNING';
                    return (
                      <g>
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={18}
                          fill={isWarn ? '#DC2626' : '#16A34A'}
                          opacity={0.2}
                        />
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={10}
                          fill="#FFFFFF"
                          stroke={isWarn ? '#DC2626' : '#15803D'}
                          strokeWidth={3}
                        />
                        <rect
                          x={p.x + 12}
                          y={p.y - 16}
                          width={76}
                          height={22}
                          rx={8}
                          fill={isWarn ? '#991B1B' : '#14532D'}
                        />
                        <text
                          x={p.x + 50}
                          y={p.y - 2}
                          fill="#FFFFFF"
                          fontSize={10.5}
                          fontWeight={700}
                          textAnchor="middle"
                        >
                          {activePoint.temperatureC}°C • {activePoint.speedKmh}km/h
                        </text>
                      </g>
                    );
                  })()
                : null}
            </svg>
          </div>

          {/* Map Legend */}
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-medium text-slate-700">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#15803D]" /> Trường an toàn
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-[#DC2626]" /> Điểm nóng / Cảnh báo
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rotate-45 rounded-[2px] bg-[#1D4ED8]" /> Nhà cung cấp
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-5 border-t-2 border-dashed border-[#15803D]" /> Lộ trình đang phát lại
            </span>
          </div>

          {/* Route Replay Controls + Temperature Curve */}
          {activeRoute && activePoint ? (
            <div className="mt-4 space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/75 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-950">
                    Phát lại tuyến: <span className="font-mono">{activeRoute.batchCode}</span> —{' '}
                    {activeRoute.foodName}
                  </p>
                  <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11.5px] text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                      {activePoint.locationLabel}
                    </span>
                    <span className="tabular-nums">
                      ({formatDateTimeVN(activePoint.recordedAt)})
                    </span>
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!isPlaying && replayIndex >= activeRoute.points.length - 1) {
                        setReplayIndex(0);
                      }
                      setIsPlaying((prev) => !prev);
                    }}
                    className="fo-press-fx inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#166534]"
                  >
                    {isPlaying ? (
                      <>
                        <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Tạm dừng</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Phát lại</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <span className="whitespace-nowrap text-[11px] font-semibold tabular-nums text-slate-600">
                  Chặng {replayIndex + 1}/{activeRoute.points.length}
                </span>
                <input
                  type="range"
                  min={0}
                  max={Math.max(0, activeRoute.points.length - 1)}
                  value={replayIndex}
                  onChange={(e) => {
                    setIsPlaying(false);
                    setReplayIndex(Number(e.target.value));
                  }}
                  aria-label="Thanh thời gian phát lại hành trình xe lạnh"
                  className="h-2 flex-1 accent-[#15803D]"
                />
                <span
                  className={`whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                    activePoint.status === 'WARNING'
                      ? 'bg-[#FEE2E2] text-[#B91C1C]'
                      : 'bg-[#DCFCE7] text-[#15803D]'
                  }`}
                >
                  {activePoint.temperatureC}°C
                </span>
              </div>

              {curveChart ? (
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-white p-2">
                  <svg
                    viewBox={`0 0 ${curveChart.w} ${curveChart.h}`}
                    preserveAspectRatio="xMidYMid meet"
                    className="block h-auto w-full"
                    role="img"
                    aria-label="Biểu đồ nhiệt độ theo chặng hành trình"
                  >
                    {curveChart.thresholdY !== null ? (
                      <g>
                        <line
                          x1={20}
                          y1={curveChart.thresholdY}
                          x2={curveChart.w - 20}
                          y2={curveChart.thresholdY}
                          stroke="#DC2626"
                          strokeDasharray="4 4"
                          strokeWidth={1.2}
                        />
                        <text
                          x={curveChart.w - 22}
                          y={curveChart.thresholdY - 4}
                          fill="#B91C1C"
                          fontSize={9.5}
                          textAnchor="end"
                        >
                          Ngưỡng max {curveChart.maxThreshold}°C
                        </text>
                      </g>
                    ) : null}
                    <path
                      d={curveChart.pathD}
                      fill="none"
                      stroke="#15803D"
                      strokeWidth={2.5}
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    {curveChart.coords.map((c) => {
                      const active = c.idx === replayIndex;
                      return (
                        <g
                          key={c.point.id}
                          className="cursor-pointer"
                          onClick={() => {
                            setIsPlaying(false);
                            setReplayIndex(c.idx);
                          }}
                        >
                          <circle
                            cx={c.x}
                            cy={c.y}
                            r={active ? 6 : 3.5}
                            fill={c.point.status === 'WARNING' ? '#DC2626' : '#15803D'}
                            stroke="#FFFFFF"
                            strokeWidth={1.5}
                          />
                          <text
                            x={c.x}
                            y={curveChart.h - 6}
                            fill="#475569"
                            fontSize={9}
                            textAnchor="middle"
                          >
                            {c.point.temperatureC}°
                          </text>
                        </g>
                      );
                    })}
                  </svg>
                </div>
              ) : null}
            </div>
          ) : null}
        </section>

        {/* Right Sidebar: Tracked Routes + Live SSE Event Stream */}
        <div className="space-y-4 xl:col-span-4">
          <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4">
            <h3 className="mb-2.5 text-sm font-bold text-slate-950">
              Danh sách tuyến xe lạnh ({data.activeRoutes.length})
            </h3>
            <div className="space-y-2">
              {data.activeRoutes.map((route) => {
                const isSelected = activeRoute?.batchId === route.batchId;
                return (
                  <button
                    key={route.batchId}
                    type="button"
                    onClick={() => setSelectedBatchId(route.batchId)}
                    className={`w-full rounded-xl border p-3 text-left transition ${
                      isSelected
                        ? 'border-[#15803D] bg-emerald-50/75 shadow-sm'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-bold text-slate-950">
                        {route.batchCode}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                          route.hasWarning
                            ? 'bg-[#FEE2E2] text-[#B91C1C]'
                            : 'bg-[#DCFCE7] text-[#15803D]'
                        }`}
                      >
                        {route.latestTempC}°C
                      </span>
                    </div>
                    <p className="mt-1 break-words text-xs font-semibold text-slate-800">
                      {route.foodName}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-600">
                      Xe {route.vehiclePlate} → {route.schoolName}
                    </p>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4">
            <div className="mb-2.5 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-950">
                Luồng sự kiện thời gian thực (SSE)
              </h3>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-semibold ${
                  sseConnected
                    ? 'bg-[#DCFCE7] text-[#15803D]'
                    : 'bg-[#FEF3C7] text-[#B45309]'
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {sseConnected ? 'LIVE' : 'WAIT'}
              </span>
            </div>
            {displayedEvents.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">
                Chưa có sự kiện mới phát sinh trong phiên làm việc. Thử gửi điểm GPS hoặc mô phỏng tăng nhiệt.
              </p>
            ) : (
              <ul className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {displayedEvents.slice(0, 12).map((evt) => (
                  <li
                    key={evt.id}
                    className={`rounded-xl border p-2.5 text-xs ${
                      evt.severity === 'CRITICAL'
                        ? 'border-red-200 bg-red-50/90 text-[#991B1B]'
                        : evt.severity === 'WARNING'
                          ? 'border-amber-200 bg-amber-50/90 text-[#92400E]'
                          : 'border-slate-200 bg-slate-50/90 text-slate-800'
                    }`}
                  >
                    <p className="font-bold">{evt.title}</p>
                    <p className="mt-0.5 opacity-90">{evt.message}</p>
                    <p className="mt-1 font-mono text-[10px] opacity-70 tabular-nums">
                      {formatDateTimeVN(evt.timestamp)}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
