import { useId, useState, type CSSProperties } from 'react';
import { formatDateTimeVN } from '@/lib/formatters';
import type { DailySupplyTrendPoint } from '@/types/api';

export function WeeklySupplyBarChart({
  data,
}: {
  data: readonly DailySupplyTrendPoint[];
}) {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const maxDayTotal = Math.max(
    1,
    ...data.map((d) => d.validCount + d.inTransitCount + d.alertCount),
  );

  const activePoint = hoveredIdx !== null ? data[hoveredIdx] : null;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Biểu đồ tiếp nhận & kiểm định lô hàng 7 ngày
          </h3>
          <p className="text-xs text-slate-500">
            {activePoint
              ? `${activePoint.dayLabel}: ${activePoint.validCount} đạt chuẩn · ${activePoint.inTransitCount} đang giao · ${activePoint.alertCount} cảnh báo`
              : 'Di chuột hoặc chạm vào cột để xem chi tiết từng ngày'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 text-xs text-slate-600">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#15803D]" aria-hidden="true" />
            Đạt chuẩn
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#1D4ED8]" aria-hidden="true" />
            Đang giao
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#B45309]" aria-hidden="true" />
            Cảnh báo
          </span>
        </div>
      </div>

      <div
        className="grid grid-cols-7 items-end gap-2 pt-2 sm:gap-3"
        role="img"
        aria-label="Biểu đồ lô hàng 7 ngày qua"
      >
        {data.map((point, idx) => {
          const total = point.validCount + point.inTransitCount + point.alertCount;
          const totalHeightPct = Math.max(
            total > 0 ? 16 : 8,
            Math.round((total / maxDayTotal) * 100),
          );
          const validPct = total > 0 ? (point.validCount / total) * 100 : 0;
          const transitPct = total > 0 ? (point.inTransitCount / total) * 100 : 0;
          const alertPct = total > 0 ? (point.alertCount / total) * 100 : 0;
          const isHovered = hoveredIdx === idx;

          return (
            <button
              key={point.dayLabel}
              type="button"
              onMouseEnter={() => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
              onFocus={() => setHoveredIdx(idx)}
              onBlur={() => setHoveredIdx(null)}
              onClick={() => setHoveredIdx(isHovered ? null : idx)}
              className="group flex flex-col items-center gap-1.5 rounded-lg p-1 focus:outline-none focus:ring-2 focus:ring-[#15803D]/30"
            >
              <span
                className={`text-[11px] font-semibold tabular-nums transition-all duration-200 ${
                  isHovered ? 'scale-110 text-[#15803D]' : 'text-slate-700'
                }`}
              >
                {total}
              </span>
              <div
                className={`relative flex h-36 w-full max-w-[44px] items-end rounded-lg p-1 transition-all duration-200 ${
                  isHovered
                    ? 'bg-emerald-100/85 shadow-inner ring-1 ring-emerald-300/70'
                    : 'bg-slate-100/90'
                }`}
              >
                {isHovered ? (
                  <div className="pointer-events-none absolute -top-9 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg border border-emerald-200 bg-white/95 px-2 py-0.5 text-[10px] font-bold text-slate-900 shadow-lg backdrop-blur-md tabular-nums">
                    {point.validCount}✓ · {point.inTransitCount}→ · {point.alertCount}!
                  </div>
                ) : null}
                <div
                  className="animate-fo-bar-grow relative flex w-full flex-col-reverse overflow-hidden rounded-md shadow-sm"
                  style={
                    {
                      height: `${totalHeightPct}%`,
                      '--bar-i': idx,
                    } as CSSProperties
                  }
                >
                  <div className="bg-gradient-to-t from-[#15803D] to-[#22C55E]" style={{ height: `${validPct}%` }} />
                  <div className="bg-gradient-to-t from-[#1D4ED8] to-[#3B82F6]" style={{ height: `${transitPct}%` }} />
                  <div className="bg-gradient-to-t from-[#B45309] to-[#F59E0B]" style={{ height: `${alertPct}%` }} />
                  <span
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-white/40"
                  />
                </div>
              </div>
              <span
                className={`text-[11px] font-medium tabular-nums ${
                  isHovered ? 'text-slate-950 font-semibold' : 'text-slate-600'
                }`}
              >
                {point.dayLabel}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export interface TempPoint {
  label: string;
  timestamp: string;
  tempC: number;
  status: 'NORMAL' | 'WARNING';
}

export function TemperatureTrendSvgChart({
  points,
  safeMin = 0,
  safeMax = 8,
  title = 'Biến thiên nhiệt độ bảo quản',
}: {
  points: readonly TempPoint[];
  safeMin?: number;
  safeMax?: number;
  title?: string;
}) {
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const gradId = useId().replace(/:/g, '');

  if (points.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
        Chưa có đủ dữ liệu điểm đo để vẽ biểu đồ nhiệt độ.
      </div>
    );
  }

  const width = 460;
  const height = 160;
  const padX = 34;
  const padY = 20;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;

  const temps = points.map((p) => p.tempC);
  const minT = Math.min(safeMin - 2, ...temps) - 0.5;
  const maxT = Math.max(safeMax + 2, ...temps) + 0.5;
  const rangeT = Math.max(1, maxT - minT);

  const toX = (i: number) =>
    points.length === 1 ? width / 2 : padX + (i / (points.length - 1)) * innerW;
  const toY = (t: number) => padY + (1 - (t - minT) / rangeT) * innerH;

  const bandTop = Math.max(padY, toY(safeMax));
  const bandBottom = Math.min(height - padY, toY(safeMin));
  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(p.tempC).toFixed(1)}`)
    .join(' ');
  const baselineY = height - padY;
  const areaPath =
    points.length > 1
      ? `${linePath} L ${toX(points.length - 1).toFixed(1)} ${baselineY.toFixed(1)} L ${toX(0).toFixed(1)} ${baselineY.toFixed(1)} Z`
      : '';

  const selected = activeIdx !== null ? points[activeIdx] : points[points.length - 1];

  return (
    <div className="space-y-2 rounded-xl border border-slate-200 bg-white p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-semibold text-slate-900">{title}</span>
        <span className="tabular-nums text-slate-600">
          Ngưỡng an toàn:{' '}
          <strong className="text-[#15803D]">
            {safeMin}°C – {safeMax}°C
          </strong>
        </span>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="h-36 w-full overflow-visible"
        role="img"
        aria-label={title}
      >
        <defs>
          <linearGradient id={`fo-temp-area-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1D4ED8" stopOpacity="0.22" />
            <stop offset="100%" stopColor="#1D4ED8" stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Safe threshold green band */}
        <rect
          x={padX}
          y={bandTop}
          width={innerW}
          height={Math.max(4, bandBottom - bandTop)}
          fill="#DCFCE7"
          fillOpacity="0.65"
          rx="4"
        />
        <line
          x1={padX}
          y1={bandTop}
          x2={width - padX}
          y2={bandTop}
          stroke="#15803D"
          strokeDasharray="4 4"
          strokeWidth="1"
          strokeOpacity="0.6"
        />
        <line
          x1={padX}
          y1={bandBottom}
          x2={width - padX}
          y2={bandBottom}
          stroke="#15803D"
          strokeDasharray="4 4"
          strokeWidth="1"
          strokeOpacity="0.6"
        />

        {/* Axis min/max labels */}
        <text x={padX - 6} y={bandTop + 4} textAnchor="end" fontSize="10" fill="#15803D">
          {safeMax}°
        </text>
        <text x={padX - 6} y={bandBottom + 4} textAnchor="end" fontSize="10" fill="#15803D">
          {safeMin}°
        </text>

        {/* Soft gradient area under curve */}
        {areaPath ? (
          <path d={areaPath} fill={`url(#fo-temp-area-${gradId})`} />
        ) : null}

        {/* Animated trend polyline */}
        <path
          d={linePath}
          pathLength={1000}
          fill="none"
          stroke="#1D4ED8"
          strokeWidth="2.4"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="animate-fo-path-draw"
        />

        {/* Interactive nodes with live pulse ring */}
        {points.map((p, i) => {
          const cx = toX(i);
          const cy = toY(p.tempC);
          const isWarn = p.status === 'WARNING' || p.tempC > safeMax || p.tempC < safeMin;
          const isSelected = activeIdx === i;
          return (
            <g
              key={`${p.timestamp}-${i}`}
              className="cursor-pointer"
              onMouseEnter={() => setActiveIdx(i)}
              onClick={() => setActiveIdx(i)}
            >
              <circle cx={cx} cy={cy} r={10} fill="transparent" />
              {isWarn || isSelected ? (
                <circle
                  cx={cx}
                  cy={cy}
                  r={6.5}
                  fill={isWarn ? '#B91C1C' : '#15803D'}
                  style={{
                    transformBox: 'fill-box',
                    transformOrigin: 'center',
                  }}
                  className="animate-fo-ping-soft"
                />
              ) : null}
              <circle
                cx={cx}
                cy={cy}
                r={isSelected ? 5.5 : 4}
                fill={isWarn ? '#B91C1C' : '#15803D'}
                stroke="#FFFFFF"
                strokeWidth="2"
              />
            </g>
          );
        })}
      </svg>

      {selected ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-[11px] text-slate-700 tabular-nums">
          <span>
            Điểm đo: <strong className="text-slate-950">{selected.label}</strong> (
            {formatDateTimeVN(selected.timestamp)})
          </span>
          <span
            className={`font-bold ${
              selected.status === 'WARNING' ||
              selected.tempC > safeMax ||
              selected.tempC < safeMin
                ? 'text-[#B91C1C]'
                : 'text-[#15803D]'
            }`}
          >
            {selected.tempC}°C (
            {selected.status === 'WARNING' ? 'Cảnh báo vượt ngưỡng' : 'Ổn định'})
          </span>
        </div>
      ) : null}
    </div>
  );
}
