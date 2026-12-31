import { Award, TrendingUp } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { formatCurrencyVND, formatDateVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState } from '@/types/api';
import type { PriceAnomalyRow, SupplierScorecardRow } from '@/types/enterprise';

const GRADE_STYLE: Record<'A' | 'B' | 'C' | 'D', string> = {
  A: 'bg-[#DCFCE7] text-[#14532D] border-emerald-200',
  B: 'bg-[#DBEAFE] text-[#1D4ED8] border-blue-200',
  C: 'bg-[#FEF3C7] text-[#B45309] border-amber-200',
  D: 'bg-[#FEE2E2] text-[#B91C1C] border-red-200',
};

export function ScorecardPriceRadarPanel({
  selectedSchoolId,
}: {
  selectedSchoolId: string;
}) {
  const [state, setState] = useState<
    AsyncState<{
      scorecard: readonly SupplierScorecardRow[];
      radar: readonly PriceAnomalyRow[];
    }>
  >({ status: 'loading', data: null, errorMessage: null });

  const load = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const [scorecard, radar] = await Promise.all([
        foodSupplyService.getSupplierScorecard({ schoolId: selectedSchoolId }),
        foodSupplyService.getPriceAnomalyRadar(selectedSchoolId),
      ]);
      setState({ status: 'success', data: { scorecard, radar }, errorMessage: null });
    } catch (err) {
      setState({
        status: 'error',
        data: null,
        errorMessage:
          err instanceof Error ? err.message : 'Không thể tải dữ liệu phân tích BI.',
      });
    }
  }, [selectedSchoolId]);

  useEffect(() => {
    void load();
  }, [load]);

  if (state.status === 'loading') return <TableSkeleton rows={5} />;
  if (state.status === 'error' || !state.data) {
    return (
      <ErrorState
        message={state.errorMessage ?? 'Không thể tải bảng điểm NCC.'}
        onRetry={() => void load()}
      />
    );
  }

  const { scorecard, radar } = state.data;
  const anomalyCount = radar.filter((r) => r.flag === 'ANOMALY').length;

  return (
    <div className="space-y-6">
      {/* Supplier SLA Scorecard */}
      <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Award className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-950">
              Bảng điểm Đánh giá SLA Nhà cung cấp (Tự động tổng hợp)
            </h3>
          </div>
          <span className="text-xs text-slate-600">
            Xếp hạng theo tuân thủ, tỷ lệ giao đủ & vi phạm chuỗi lạnh
          </span>
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-2.5 pr-3">Nhà cung cấp</th>
                <th className="px-2 py-2.5 text-right">Lô / Đơn</th>
                <th className="px-2 py-2.5 text-right">Giao đủ</th>
                <th className="px-2 py-2.5 text-right">Từ chối</th>
                <th className="px-2 py-2.5 text-right">Vi phạm lạnh</th>
                <th className="px-2 py-2.5 text-right">Điểm SLA</th>
                <th className="py-2.5 pl-3 text-center">Hạng</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {scorecard.map((row) => (
                <tr key={row.supplierId} className="align-top hover:bg-slate-50/70">
                  <td className="py-3 pr-3">
                    <p className="font-semibold text-slate-950">{row.supplierName}</p>
                    <p className="font-mono text-[11px] text-slate-500">{row.supplierCode}</p>
                  </td>
                  <td className="px-2 py-3 text-right tabular-nums text-slate-800">
                    {row.batchCount} / {row.orderCount}
                  </td>
                  <td className="px-2 py-3 text-right font-semibold tabular-nums text-[#15803D]">
                    {row.fulfillmentRatePct}%
                  </td>
                  <td className="px-2 py-3 text-right tabular-nums text-slate-700">
                    {row.rejectionRatePct}%
                  </td>
                  <td
                    className={`px-2 py-3 text-right font-semibold tabular-nums ${
                      row.coldChainViolations > 0 ? 'text-[#B91C1C]' : 'text-slate-600'
                    }`}
                  >
                    {row.coldChainViolations}
                  </td>
                  <td className="px-2 py-3 text-right text-sm font-bold tabular-nums text-slate-950">
                    {row.slaScore}
                  </td>
                  <td className="py-3 pl-3 text-center">
                    <span
                      className={`inline-flex rounded-full border px-2.5 py-0.5 text-xs font-bold ${GRADE_STYLE[row.grade]}`}
                    >
                      {row.grade}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards */}
        <div className="space-y-2.5 md:hidden">
          {scorecard.map((row) => (
            <div
              key={row.supplierId}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="font-semibold text-slate-950">{row.supplierName}</p>
                  <p className="font-mono text-[11px] text-slate-500">{row.supplierCode}</p>
                </div>
                <span
                  className={`rounded-full border px-2 py-0.5 text-xs font-bold ${GRADE_STYLE[row.grade]}`}
                >
                  Hạng {row.grade}
                </span>
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2 tabular-nums">
                <div>
                  <span className="text-[10.5px] text-slate-500">Điểm SLA</span>
                  <p className="font-bold text-slate-950">{row.slaScore}</p>
                </div>
                <div>
                  <span className="text-[10.5px] text-slate-500">Giao đủ</span>
                  <p className="font-semibold text-[#15803D]">{row.fulfillmentRatePct}%</p>
                </div>
                <div>
                  <span className="text-[10.5px] text-slate-500">Vi phạm</span>
                  <p className="font-semibold text-[#B91C1C]">{row.coldChainViolations}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Price Anomaly Radar */}
      <section className="rounded-2xl border border-slate-200/80 bg-white/90 p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <TrendingUp className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
            <h3 className="text-sm font-bold text-slate-950">
              Radar Bất thường Giá (So sánh Giá HĐ & Bình quân Toàn thành phố)
            </h3>
          </div>
          <span className="rounded-full bg-[#FEE2E2] px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#B91C1C]">
            {anomalyCount} cảnh báo chênh giá ≥ +15%
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-xs">
            <thead>
              <tr className="border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <th className="py-2.5 pr-3">Mặt hàng / Đơn</th>
                <th className="px-2 py-2.5">Trường</th>
                <th className="px-2 py-2.5 text-right">Đơn giá mua</th>
                <th className="px-2 py-2.5 text-right">Giá hợp đồng</th>
                <th className="px-2 py-2.5 text-right">Chênh lệch</th>
                <th className="py-2.5 pl-3 text-center">Mức cảnh báo</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {radar.map((item) => (
                <tr key={item.orderItemId} className="align-top hover:bg-slate-50/70">
                  <td className="py-3 pr-3">
                    <p className="font-semibold text-slate-950">{item.foodName}</p>
                    <p className="font-mono text-[11px] text-slate-500">
                      {item.orderCode} • {formatDateVN(item.deliveryDate)}
                    </p>
                  </td>
                  <td className="px-2 py-3 text-slate-700">{item.schoolName}</td>
                  <td className="px-2 py-3 text-right font-semibold tabular-nums text-slate-950">
                    {formatCurrencyVND(item.unitPriceVnd)}/{item.unit}
                  </td>
                  <td className="px-2 py-3 text-right tabular-nums text-slate-700">
                    {item.contractPriceVnd
                      ? formatCurrencyVND(item.contractPriceVnd)
                      : `TB ${formatCurrencyVND(item.cityAvgPriceVnd)}`}
                  </td>
                  <td
                    className={`px-2 py-3 text-right font-bold tabular-nums ${
                      item.flag === 'ANOMALY'
                        ? 'text-[#B91C1C]'
                        : item.flag === 'ELEVATED'
                          ? 'text-[#B45309]'
                          : 'text-[#15803D]'
                    }`}
                  >
                    {item.variancePct > 0 ? '+' : ''}
                    {item.variancePct}%
                    {item.excessCostVnd > 0 ? (
                      <span className="block text-[10.5px] font-medium">
                        (+{formatCurrencyVND(item.excessCostVnd)})
                      </span>
                    ) : null}
                  </td>
                  <td className="py-3 pl-3 text-center">
                    <span
                      className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                        item.flag === 'ANOMALY'
                          ? 'bg-[#FEE2E2] text-[#B91C1C]'
                          : item.flag === 'ELEVATED'
                            ? 'bg-[#FEF3C7] text-[#B45309]'
                            : 'bg-[#DCFCE7] text-[#15803D]'
                      }`}
                    >
                      {item.flag === 'ANOMALY'
                        ? 'Bất thường'
                        : item.flag === 'ELEVATED'
                          ? 'Hơi cao'
                          : 'Bình thường'}
                    </span>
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
