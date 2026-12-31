import { BarChart3, Download, FileSpreadsheet, Play } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { useToast } from '@/components/ui/ToastProvider';
import { formatCurrencyVND, formatDateVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState } from '@/types/api';
import type {
  CustomReportDatasetSchema,
  CustomReportResult,
  DemandForecastPayload,
} from '@/types/enterprise';

export function ForecastReportBuilderPanel({
  selectedSchoolId,
}: {
  selectedSchoolId: string;
}) {
  const { showToast } = useToast();
  const [horizonDays, setHorizonDays] = useState(7);
  const [forecastState, setForecastState] = useState<AsyncState<DemandForecastPayload>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });
  const [schemas, setSchemas] = useState<readonly CustomReportDatasetSchema[]>([]);
  const [dataset, setDataset] = useState<'batches' | 'orders' | 'inspections' | 'suppliers'>(
    'batches',
  );
  const [selectedColumns, setSelectedColumns] = useState<string[]>([]);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [reportResult, setReportResult] = useState<CustomReportResult | null>(null);
  const [running, setRunning] = useState(false);
  const [exporting, setExporting] = useState(false);

  const loadForecast = useCallback(async () => {
    setForecastState({ status: 'loading', data: null, errorMessage: null });
    try {
      const data = await foodSupplyService.getDemandForecast({
        schoolId: selectedSchoolId,
        horizonDays,
      });
      setForecastState({ status: 'success', data, errorMessage: null });
    } catch (err) {
      setForecastState({
        status: 'error',
        data: null,
        errorMessage:
          err instanceof Error ? err.message : 'Không thể tải dự báo nhu cầu.',
      });
    }
  }, [selectedSchoolId, horizonDays]);

  useEffect(() => {
    void loadForecast();
  }, [loadForecast]);

  useEffect(() => {
    void foodSupplyService
      .getCustomReportSchemas()
      .then((list) => {
        setSchemas(list);
        const first = list.find((s) => s.dataset === 'batches') ?? list[0];
        if (first) {
          setSelectedColumns(first.columns.slice(0, 6).map((c) => c.key));
        }
      })
      .catch(() => {
        setSchemas([]);
      });
  }, []);

  const currentSchema = schemas.find((s) => s.dataset === dataset) ?? null;

  const handleDatasetChange = (
    next: 'batches' | 'orders' | 'inspections' | 'suppliers',
  ) => {
    setDataset(next);
    const sc = schemas.find((s) => s.dataset === next);
    setSelectedColumns(sc ? sc.columns.slice(0, 6).map((c) => c.key) : []);
    setReportResult(null);
  };

  const toggleColumn = (key: string) => {
    setSelectedColumns((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleRunReport = async () => {
    if (selectedColumns.length === 0) {
      showToast('Vui lòng chọn ít nhất 1 cột dữ liệu.', 'error');
      return;
    }
    setRunning(true);
    try {
      const res = await foodSupplyService.runCustomReport({
        dataset,
        columns: selectedColumns,
        schoolId: selectedSchoolId,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      setReportResult(res);
      showToast(`Đã tạo báo cáo gồm ${res.totalRows} dòng dữ liệu.`, 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể chạy báo cáo tùy biến.',
        'error',
      );
    } finally {
      setRunning(false);
    }
  };

  const handleExportXlsx = async () => {
    if (selectedColumns.length === 0) {
      showToast('Vui lòng chọn ít nhất 1 cột dữ liệu.', 'error');
      return;
    }
    setExporting(true);
    try {
      await foodSupplyService.exportCustomReportXlsx({
        dataset,
        columns: selectedColumns,
        schoolId: selectedSchoolId,
        fromDate: fromDate || undefined,
        toDate: toDate || undefined,
      });
      showToast('Đã tải xuống tệp báo cáo Excel (.xlsx).', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể xuất tệp Excel.',
        'error',
      );
    } finally {
      setExporting(false);
    }
  };

  const forecast = forecastState.data;
  const maxPredicted = forecast
    ? Math.max(1, ...forecast.dailyPoints.map((p) => p.predictedServings))
    : 1;

  return (
    <div className="space-y-6">
      {/* Demand Forecast */}
      <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-950">
              Dự báo Nhu cầu Suất ăn & Nguyên liệu (Moving Average)
            </h3>
          </div>
          <div className="flex items-center gap-1.5">
            {[7, 15, 22].map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHorizonDays(h)}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                  horizonDays === h
                    ? 'bg-[#15803D] text-white'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {h} ngày học
              </button>
            ))}
          </div>
        </div>

        {forecastState.status === 'loading' ? (
          <TableSkeleton rows={3} />
        ) : forecastState.status === 'error' || !forecast ? (
          <ErrorState
            message={forecastState.errorMessage ?? 'Lỗi tải dự báo.'}
            onRetry={() => void loadForecast()}
          />
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11.5px] text-slate-600">TB suất ăn/ngày</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-950">
                  {forecast.historicalAvgServingsPerDay.toLocaleString('vi-VN')}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11.5px] text-slate-600">Tổng suất dự báo</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#15803D]">
                  {forecast.forecastTotalServings.toLocaleString('vi-VN')}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11.5px] text-slate-600">Xu hướng quân số</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-slate-950">
                  {forecast.trendPct >= 0 ? '+' : ''}
                  {forecast.trendPct}%
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="text-[11.5px] text-slate-600">Ngân sách dự kiến</p>
                <p className="mt-0.5 text-lg font-bold tabular-nums text-[#1D4ED8]">
                  {formatCurrencyVND(forecast.estimatedTotalBudgetVnd)}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-xs font-bold text-slate-900">Biểu đồ suất ăn dự kiến theo ngày</p>
                <div className="space-y-1.5">
                  {forecast.dailyPoints.slice(0, 10).map((pt) => (
                    <div key={pt.date} className="flex items-center gap-2 text-xs">
                      <span className="w-24 shrink-0 font-mono text-[11px] text-slate-600 tabular-nums">
                        {pt.dayLabel} {formatDateVN(pt.date).slice(0, 5)}
                      </span>
                      <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-200">
                        <div
                          style={{
                            width: `${Math.round((pt.predictedServings / maxPredicted) * 100)}%`,
                          }}
                          className="h-full rounded-full bg-gradient-to-r from-[#22C55E] to-[#15803D]"
                        />
                      </div>
                      <span className="w-16 shrink-0 text-right font-semibold tabular-nums text-slate-900">
                        {pt.predictedServings.toLocaleString('vi-VN')}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50/70 p-3">
                <p className="text-xs font-bold text-slate-900">
                  Dự trù khối lượng nguyên liệu chủ lực
                </p>
                <ul className="divide-y divide-slate-200/70 text-xs">
                  {forecast.ingredientForecast.slice(0, 6).map((ing) => (
                    <li
                      key={`${ing.itemName}-${ing.unit}`}
                      className="flex items-center justify-between gap-2 py-1.5"
                    >
                      <span className="font-medium text-slate-800">{ing.itemName}</span>
                      <span className="whitespace-nowrap font-semibold tabular-nums text-slate-950">
                        {ing.estimatedQuantity.toLocaleString('vi-VN')} {ing.unit}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Custom Report Builder */}
      <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-950">
              Trình Tự tạo Báo cáo Động (Custom Report Builder → .xlsx)
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <label className="block">
            <span className="text-xs font-semibold text-slate-800">Nguồn dữ liệu</span>
            <select
              value={dataset}
              onChange={(e) =>
                handleDatasetChange(
                  e.target.value as 'batches' | 'orders' | 'inspections' | 'suppliers',
                )
              }
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              {schemas.map((s) => (
                <option key={s.dataset} value={s.dataset}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-800">Từ ngày (tùy chọn)</span>
            <input
              type="date"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-800">Đến ngày (tùy chọn)</span>
            <input
              type="date"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
            />
          </label>
        </div>

        {currentSchema ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">Chọn cột:</span>
            {currentSchema.columns.map((col) => {
              const checked = selectedColumns.includes(col.key);
              return (
                <button
                  key={col.key}
                  type="button"
                  onClick={() => toggleColumn(col.key)}
                  className={`rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition ${
                    checked
                      ? 'border-[#15803D] bg-[#DCFCE7] text-[#14532D]'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {col.label}
                </button>
              );
            })}
          </div>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={running}
            onClick={() => void handleRunReport()}
            className="fo-press-fx inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-bold text-white hover:bg-[#166534] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{running ? 'Đang chạy...' : 'Xem trước báo cáo'}</span>
          </button>
          <button
            type="button"
            disabled={exporting}
            onClick={() => void handleExportXlsx()}
            className="fo-press-fx inline-flex items-center gap-1.5 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-bold text-[#14532D] hover:bg-emerald-100 disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{exporting ? 'Đang xuất...' : 'Xuất Excel (.xlsx)'}</span>
          </button>
        </div>

        {reportResult ? (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="bg-slate-50">
                <tr>
                  {reportResult.columns.map((c) => (
                    <th
                      key={c.key}
                      className="whitespace-nowrap px-3 py-2 font-semibold text-slate-700"
                    >
                      {c.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {reportResult.rows.slice(0, 25).map((r, i) => (
                  <tr key={i} className="hover:bg-slate-50/70">
                    {reportResult.columns.map((c) => (
                      <td key={c.key} className="px-3 py-2 text-slate-800 tabular-nums">
                        {r[c.key] === null || r[c.key] === undefined
                          ? '—'
                          : String(r[c.key])}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
            {reportResult.totalRows > 25 ? (
              <p className="border-t border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600">
                Hiển thị 25/{reportResult.totalRows} dòng đầu tiên. Nhấn Xuất Excel để tải toàn bộ.
              </p>
            ) : null}
          </div>
        ) : null}
      </section>
    </div>
  );
}
