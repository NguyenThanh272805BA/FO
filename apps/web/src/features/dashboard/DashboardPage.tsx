import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronRight,
  PackageCheck,
  Sparkles,
  ThermometerSnowflake,
  Utensils,
} from 'lucide-react';
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { EmptyState, ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { AnimatedNumber, TiltCard3D } from '@/components/ui/Motion3D';
import { StatusBadge } from '@/components/ui/StatusBadge';
import {
  TemperatureTrendSvgChart,
  WeeklySupplyBarChart,
  type TempPoint,
} from '@/components/ui/TrendCharts';
import { AI_STATUS_MAP, BATCH_STATUS_MAP } from '@/config/status-maps';
import { formatDateTimeVN, formatQuantity } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState, DashboardSummary } from '@/types/api';
import type { FoodBatch } from '@/types/batch';
import type { NavSectionId } from '@/types/role';

interface DashboardPageProps {
  selectedSchoolId: string;
  onNavigate: (section: NavSectionId) => void;
}

interface DashboardPayload {
  summary: DashboardSummary;
  alerts: readonly FoodBatch[];
  recentBatches: readonly FoodBatch[];
  tempPoints: readonly TempPoint[];
  tempWarehouseName: string | null;
}

export function DashboardPage({ selectedSchoolId, onNavigate }: DashboardPageProps) {
  const [state, setState] = useState<AsyncState<DashboardPayload>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });

  const loadDashboard = useCallback(async () => {
    setState((prev) => ({ ...prev, status: 'loading', errorMessage: null }));
    try {
      const [summary, batchesRes, warehouses] = await Promise.all([
        foodSupplyService.getDashboardSummary(selectedSchoolId),
        foodSupplyService.listBatches({
          search: '',
          status: 'ALL',
          schoolId: selectedSchoolId,
          page: 1,
          pageSize: 10,
        }),
        foodSupplyService.listWarehouses(selectedSchoolId).catch(() => []),
      ]);
      const coldWh =
        warehouses.find((w) => w.storageType === 'COLD' || w.storageType === 'SAMPLE_24H') ??
        warehouses[0] ??
        null;
      const whLogs = coldWh
        ? await foodSupplyService.listWarehouseLogs(coldWh.id).catch(() => [])
        : [];
      const tempPoints: TempPoint[] = [...whLogs]
        .reverse()
        .slice(-12)
        .map((lg, idx) => ({
          label: `#${idx + 1}`,
          timestamp: lg.checkedAt,
          tempC: lg.temperatureC,
          status: lg.status === 'WARNING' ? 'WARNING' : 'NORMAL',
        }));

      const alerts = batchesRes.items.filter(
        (b) => b.status === 'ANOMALY' || b.status === 'REVIEW_NEEDED' || b.aiStatus === 'WARNING',
      );
      setState({
        status: batchesRes.items.length === 0 ? 'empty' : 'success',
        data: {
          summary,
          alerts,
          recentBatches: batchesRes.items.slice(0, 4),
          tempPoints,
          tempWarehouseName: coldWh?.name ?? null,
        },
        errorMessage: null,
      });
    } catch (error) {
      setState({
        status: 'error',
        data: null,
        errorMessage: error instanceof Error ? error.message : 'Không thể tải dữ liệu tổng quan.',
      });
    }
  }, [selectedSchoolId]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  if (state.status === 'loading') {
    return (
      <div className="space-y-4">
        <div className="h-6 w-64 animate-pulse rounded bg-slate-200" />
        <TableSkeleton rows={4} />
      </div>
    );
  }

  if (state.status === 'error') {
    return (
      <ErrorState
        message={state.errorMessage ?? 'Lỗi tải bảng điều khiển.'}
        onRetry={() => void loadDashboard()}
      />
    );
  }

  if (state.status === 'empty' || !state.data) {
    return (
      <EmptyState
        title="Chưa có dữ liệu giám sát cho trường đã chọn"
        description="Hệ thống chưa ghi nhận lô hàng phát sinh trong ngày cho bộ lọc hiện tại."
        actionLabel="Mở danh sách lô hàng"
        onAction={() => onNavigate('batches')}
      />
    );
  }

  const { summary, alerts, recentBatches, tempPoints, tempWarehouseName } = state.data;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-tight text-slate-900">
            Trung tâm Giám sát & Truy xuất Chuỗi cung ứng
          </h2>
          <p className="mt-0.5 text-sm text-slate-600">
            Kiểm soát toàn bộ hành trình thực phẩm từ trang trại, kiểm chứng từ AI đến bữa ăn học sinh.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('parent-portal')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Utensils className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <span>Xem giao diện Phụ huynh</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('batches')}
            className="inline-flex items-center gap-1.5 rounded-md bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534] transition-colors"
          >
            <span>Kiểm tra lô hàng</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Row 1: Crystal-clear 5-Stage Supply Chain Pipeline */}
      <section className="rounded-lg border border-slate-200 bg-white p-4 sm:p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Luồng nghiệp vụ giám sát hôm nay (Nhấn từng chặng để kiểm tra)
          </h3>
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
            <span className="relative flex h-2 w-2" aria-hidden="true">
              <span className="animate-fo-ping-soft absolute inline-flex h-full w-full rounded-full bg-[#16A34A]" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[#15803D]" />
            </span>
            <ThermometerSnowflake className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="tabular-nums">
              Chuỗi lạnh đạt <AnimatedNumber value={summary.coldChainCompliantPercent} suffix="%" />
            </span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2.5 md:grid-cols-5">
          {summary.pipelineStages.map((stage, idx) => {
            const badgeBorder =
              stage.status === 'WARN'
                ? 'border-amber-300 bg-[#FEF3C7]/55 hover:border-amber-400'
                : stage.status === 'ACTIVE'
                  ? 'border-blue-200 bg-[#DBEAFE]/45 hover:border-blue-300'
                  : 'border-slate-200 bg-slate-50/80 hover:border-[#15803D]';

            const numBadge =
              stage.status === 'WARN'
                ? 'bg-[#B45309] text-white'
                : stage.status === 'ACTIVE'
                  ? 'bg-[#1D4ED8] text-white'
                  : 'bg-[#15803D] text-white';

            return (
              <TiltCard3D
                key={stage.stepNumber}
                maxTilt={7}
                className={`animate-fo-3d-enter rounded-xl border transition-colors ${badgeBorder}`}
                style={{ '--stagger-i': idx } as CSSProperties}
              >
                <button
                  type="button"
                  onClick={() => onNavigate(stage.targetSection)}
                  className="group relative z-10 flex h-full w-full flex-col justify-between p-3.5 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-[11px] font-bold shadow-sm tabular-nums ${numBadge}`}
                    >
                      {stage.stepNumber}
                    </span>
                    {idx < summary.pipelineStages.length - 1 ? (
                      <ChevronRight
                        className="hidden h-4 w-4 text-slate-400 transition-transform duration-200 group-hover:translate-x-0.5 md:block"
                        aria-hidden="true"
                      />
                    ) : null}
                  </div>
                  <div className="mt-2.5">
                    <p className="text-xs font-semibold text-slate-700">{stage.title}</p>
                    <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                      {stage.metric}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500">{stage.subtitle}</p>
                  </div>
                </button>
              </TiltCard3D>
            );
          })}
        </div>
      </section>

      {/* Row 2: Analytics & Compliance Hierarchy */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left: 7-Day Trend Bar Chart */}
        <section className="rounded-lg border border-slate-200 bg-white p-5 lg:col-span-7">
          <WeeklySupplyBarChart data={summary.weeklyTrend} />
        </section>

        {/* Right: Category Breakdown & Lead Metrics */}
        <section className="flex flex-col justify-between rounded-lg border border-slate-200 bg-white p-5 lg:col-span-5">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">
                Tuân thủ theo nhóm thực phẩm
              </h3>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[#15803D] tabular-nums">
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                TB: <AnimatedNumber value={summary.compliantRate} suffix="%" />
              </span>
            </div>
            <div className="mt-4 space-y-3">
              {summary.categoryBreakdown.map((item) => (
                <div key={item.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">{item.category}</span>
                    <span className="text-slate-600 tabular-nums">
                      {item.totalKgOrUnits} •{' '}
                      <strong className="text-slate-900">{item.compliancePercent}%</strong>
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-700 ease-out ${
                        item.compliancePercent < 90 ? 'bg-gradient-to-r from-[#B45309] to-[#F59E0B]' : 'bg-gradient-to-r from-[#15803D] to-[#22C55E]'
                      }`}
                      style={{ width: `${item.compliancePercent}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 text-xs">
            <div>
              <p className="text-slate-500">Trường kết nối</p>
              <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                <AnimatedNumber value={summary.activeSchoolsCount} suffix=" trường" />
              </p>
            </div>
            <div>
              <p className="text-slate-500">Suất ăn minh bạch/ngày</p>
              <p className="mt-0.5 text-lg font-bold text-slate-900 tabular-nums">
                <AnimatedNumber value={summary.dailyServingsCount} suffix=" suất" />
              </p>
            </div>
          </div>
        </section>
      </div>

      {/* Row 2.5: Cold Chain Temperature Trend Chart */}
      {tempWarehouseName ? (
        <section className="rounded-lg border border-slate-200 bg-white p-5">
          <TemperatureTrendSvgChart
            points={tempPoints}
            safeMin={0}
            safeMax={8}
            title={`Xu hướng nhiệt độ chuỗi lạnh — ${tempWarehouseName}`}
          />
        </section>
      ) : null}

      {/* Row 3: Actionable AI Anomaly Alerts with Evidence Diff */}
      <section className="rounded-lg border border-amber-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-100 bg-[#FEF3C7]/35 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              Cảnh báo AI phát hiện sai lệch chứng từ ({alerts.length} lô cần xử lý)
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('batches')}
            className="text-xs font-semibold text-[#B45309] hover:underline"
          >
            Mở danh sách đối soát
          </button>
        </div>

        {alerts.length === 0 ? (
          <div className="px-5 py-6 text-sm text-slate-600">
            Tất cả lô hàng đều đạt chuẩn đối soát chứng từ AI.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {alerts.map((alertBatch) => (
              <div
                key={alertBatch.id}
                className="flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between"
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                      {alertBatch.batchCode}
                    </span>
                    <StatusBadge config={AI_STATUS_MAP[alertBatch.aiStatus]} />
                    <span className="text-xs font-medium text-slate-500">
                      {alertBatch.schoolName}
                    </span>
                  </div>
                  <p className="text-sm font-semibold text-slate-900">{alertBatch.foodName}</p>
                  <p className="text-xs text-slate-600">{alertBatch.aiSummary}</p>

                  {alertBatch.aiMismatchDetail ? (
                    <div className="mt-2 inline-grid grid-cols-1 gap-2 rounded-md border border-slate-200 bg-slate-50 px-3 py-2 text-xs sm:grid-cols-2">
                      <div>
                        <span className="text-slate-500">Khai báo chuẩn: </span>
                        <span className="font-semibold text-slate-900">
                          {alertBatch.aiMismatchDetail.expectedValue}
                        </span>
                      </div>
                      <div>
                        <span className="text-slate-500">AI phát hiện: </span>
                        <span className="font-semibold text-[#B91C1C]">
                          {alertBatch.aiMismatchDetail.detectedValue}
                        </span>
                      </div>
                    </div>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate('batches')}
                  className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 lg:self-center"
                >
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Đối soát & Duyệt ngay</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Row 4: Recent Shipments Quick Table */}
      <section className="rounded-lg border border-slate-200 bg-white">
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <PackageCheck className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <h3 className="text-sm font-semibold text-slate-900">
              Lô hàng tiếp nhận gần nhất
            </h3>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('batches')}
            className="text-xs font-semibold text-[#15803D] hover:underline"
          >
            Xem toàn bộ
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
              <tr>
                <th className="px-5 py-2.5">Mã lô</th>
                <th className="px-5 py-2.5">Thực phẩm</th>
                <th className="px-5 py-2.5">Trường học</th>
                <th className="px-5 py-2.5 text-right">Khối lượng</th>
                <th className="px-5 py-2.5">Thời gian</th>
                <th className="px-5 py-2.5">Trạng thái</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {recentBatches.map((batch) => (
                <tr key={batch.id} className="align-top hover:bg-slate-50/70">
                  <td className="whitespace-nowrap px-5 py-3 font-mono text-xs font-semibold text-slate-900 tabular-nums">
                    {batch.batchCode}
                  </td>
                  <td className="min-w-[180px] max-w-[280px] break-words px-5 py-3 font-medium leading-snug text-slate-900">
                    {batch.foodName}
                  </td>
                  <td className="min-w-[180px] max-w-[280px] break-words px-5 py-3 leading-snug text-slate-600">
                    {batch.schoolName}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-right font-medium tabular-nums">
                    {formatQuantity(batch.quantity, batch.unit)}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3 text-xs text-slate-600 tabular-nums">
                    {formatDateTimeVN(batch.receivedDate)}
                  </td>
                  <td className="whitespace-nowrap px-5 py-3">
                    <StatusBadge config={BATCH_STATUS_MAP[batch.status]} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
