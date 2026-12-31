import {
  BarChart3,
  Download,
  FileSpreadsheet,
  Printer,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { AnimatedNumber } from '@/components/ui/Motion3D';
import {
  OfficialPrintHeader,
  OfficialPrintSignatures,
} from '@/components/ui/OfficialPrintHeader';
import { PaginationBar } from '@/components/ui/PaginationBar';
import {
  getAnomalyCategoryLabel,
  getAuditActionLabel,
  getEntityTypeLabel,
  getRoleLabel,
  hasPermission,
} from '@/config/rbac';
import { formatCurrencyVND, formatDateTimeVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type {
  AsyncState,
  AuditLogRecord,
  InterAgencyReport,
  PaginatedResult,
  SupplyAnomalyAlert,
} from '@/types/api';
import type { SchoolRecord, SupplierRecord } from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

interface ReportBundle {
  report: InterAgencyReport;
  anomalies: readonly SupplyAnomalyAlert[];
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

  const [auditPage, setAuditPage] = useState(1);
  const [auditData, setAuditData] = useState<PaginatedResult<AuditLogRecord> | null>(null);

  const canReadAudit = hasPermission(currentUser, 'audit:read');
  const canExport = hasPermission(currentUser, 'report:export');

  const loadReport = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const [report, aiRes] = await Promise.all([
        foodSupplyService.getReportSummary({
          fromDate,
          toDate,
          schoolId: selectedSchoolId,
          supplierId: supplierFilter,
        }),
        foodSupplyService.getAiAnomalies(selectedSchoolId),
      ]);
      setState({
        status: 'success',
        data: { report, anomalies: aiRes.alerts },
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
  }, [fromDate, toDate, selectedSchoolId, supplierFilter]);

  const loadAuditPage = useCallback(async () => {
    if (!canReadAudit) return;
    try {
      const res = await foodSupplyService.listAuditLogsPaginated({
        schoolId: selectedSchoolId,
        page: auditPage,
        pageSize: 10,
      });
      setAuditData(res);
    } catch {
      setAuditData(null);
    }
  }, [canReadAudit, selectedSchoolId, auditPage]);

  useEffect(() => {
    void loadReport();
  }, [loadReport]);

  useEffect(() => {
    void loadAuditPage();
  }, [loadAuditPage]);

  const exportUrl = foodSupplyService.getReportExportUrl({
    fromDate,
    toDate,
    schoolId: selectedSchoolId,
    supplierId: supplierFilter,
  });
  const exportXlsxUrl = foodSupplyService.getReportXlsxExportUrl({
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
      <OfficialPrintHeader
        title="Báo cáo tổng hợp kiểm tra an toàn thực phẩm liên ngành"
        subtitle={`Kỳ báo cáo: ${fromDate} đến ${toDate} • Đơn vị: ${activeSchoolLabel}`}
        schoolName={activeSchoolLabel}
        documentCode="BC-ATTP-FO"
        reportDate={toDate}
      />

      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <div className="flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-[#15803D]" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">Báo cáo tổng hợp liên ngành</h2>
          </div>
          <p className="mt-0.5 text-xs text-slate-600">
            Phạm vi đang xem: <strong>{activeSchoolLabel}</strong>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canExport ? (
            <>
              <a
                href={exportXlsxUrl}
                download
                className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#166534]"
              >
                <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                <span>Xuất Excel (.xlsx)</span>
              </a>
              <a
                href={exportUrl}
                download
                className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#15803D] hover:bg-emerald-100"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Xuất CSV</span>
              </a>
            </>
          ) : null}
          <button
            type="button"
            onClick={() => window.print()}
            className="fo-press-fx inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Printer className="h-4 w-4" aria-hidden="true" />
            <span>In hoặc lưu PDF</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:flex sm:flex-wrap sm:items-end">
        <div className="min-w-0">
          <label className="block text-xs font-semibold text-slate-700">Từ ngày</label>
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-base sm:w-auto sm:text-xs tabular-nums"
          />
        </div>
        <div className="min-w-0">
          <label className="block text-xs font-semibold text-slate-700">Đến ngày</label>
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-1.5 text-base sm:w-auto sm:text-xs tabular-nums"
          />
        </div>
        <div className="min-w-0 sm:max-w-[320px] sm:flex-1">
          <label className="block text-xs font-semibold text-slate-700">Nhà cung cấp</label>
          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="mt-1 w-full max-w-full rounded-md border border-slate-300 bg-white px-3 py-1.5 text-base sm:text-xs"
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
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div
              className="fo-card-3d-lift animate-fo-3d-enter rounded-xl border border-slate-200 bg-white p-4"
              style={{ '--stagger-i': 0 } as CSSProperties}
            >
              <p className="text-xs text-slate-500">Học sinh bán trú thụ hưởng</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                <AnimatedNumber value={state.data.report.totalStudentsServed} suffix=" HS" />
              </p>
            </div>
            <div
              className="fo-card-3d-lift animate-fo-3d-enter rounded-xl border border-slate-200 bg-white p-4"
              style={{ '--stagger-i': 1 } as CSSProperties}
            >
              <p className="text-xs text-slate-500">Tổng lô hàng kiểm định</p>
              <p className="mt-1 text-2xl font-bold text-slate-900 tabular-nums">
                <AnimatedNumber value={state.data.report.totalBatches} suffix=" lô" />
              </p>
              <p className="mt-0.5 text-xs text-[#15803D] tabular-nums">
                Đạt chuẩn: <AnimatedNumber value={state.data.report.overallComplianceRate} suffix="%" />
              </p>
            </div>
            <div
              className="fo-card-3d-lift animate-fo-3d-enter rounded-xl border border-slate-200 bg-white p-4"
              style={{ '--stagger-i': 2 } as CSSProperties}
            >
              <p className="text-xs text-slate-500">Giá trị cung ứng trong kỳ</p>
              <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">
                {formatCurrencyVND(state.data.report.totalValueVnd)}
              </p>
            </div>
            <div
              className="fo-card-3d-lift animate-fo-3d-enter rounded-xl border border-slate-200 bg-white p-4"
              style={{ '--stagger-i': 3 } as CSSProperties}
            >
              <p className="text-xs text-slate-500">Đánh giá TB Phụ huynh</p>
              <p className="mt-1 text-2xl font-bold text-[#15803D] tabular-nums">
                <AnimatedNumber value={state.data.report.averageParentRating} decimals={1} suffix="/5.0" />
              </p>
              <p className="mt-0.5 text-xs text-[#B45309] tabular-nums">
                <AnimatedNumber value={state.data.report.anomalyBatches} suffix=" lô phát hiện bất thường" />
              </p>
            </div>
          </div>

          <section className="rounded-xl border border-amber-200 bg-white">
            <div className="flex items-center gap-2 border-b border-amber-100 bg-[#FEF3C7]/40 px-5 py-3.5">
              <Sparkles className="h-4 w-4 text-[#B45309]" aria-hidden="true" />
              <h3 className="text-sm font-bold text-slate-900">
                Cảnh báo rủi ro chuỗi cung ứng ({state.data.anomalies.length} cảnh báo)
              </h3>
            </div>
            {state.data.anomalies.length === 0 ? (
              <p className="p-5 text-sm text-slate-600">
                Không phát hiện dị thường về chuỗi lạnh, giá cả hay chứng từ trong kỳ báo cáo.
              </p>
            ) : (
              <ul className="divide-y divide-slate-100">
                {state.data.anomalies.map((al) => (
                  <li
                    key={al.id}
                    className="flex flex-wrap items-start justify-between gap-3 px-5 py-3.5"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded px-2 py-0.5 text-[11px] font-bold ${
                            al.severity === 'HIGH'
                              ? 'bg-[#FEE2E2] text-[#B91C1C]'
                              : 'bg-[#FEF3C7] text-[#B45309]'
                          }`}
                        >
                          {al.severity === 'HIGH' ? 'Rủi ro cao' : 'Cần rà soát'} ·{' '}
                          {getAnomalyCategoryLabel(al.category)}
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
                    <th className="px-4 py-3 text-right">Điểm rủi ro</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {state.data.report.supplierBreakdown.map((sup) => (
                    <tr key={sup.supplierId} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-medium text-slate-900">
                        {sup.supplierName}{' '}
                        <span className="font-mono text-xs text-slate-500">
                          ({sup.supplierCode})
                        </span>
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

          {canReadAudit && auditData && auditData.items.length > 0 ? (
            <section className="space-y-2.5">
              <div className="flex items-center gap-2">
                <ShieldAlert className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                <h3 className="text-sm font-bold text-slate-900">
                  Lịch sử thao tác hệ thống ({auditData.total} bản ghi)
                </h3>
              </div>
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="overflow-x-auto">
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
                      {auditData.items.map((log) => (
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
                <PaginationBar
                  page={auditData.page}
                  pageSize={auditData.pageSize}
                  total={auditData.total}
                  onPageChange={setAuditPage}
                  itemLabel="nhật ký"
                />
              </div>
            </section>
          ) : null}
          <OfficialPrintSignatures />
        </>
      ) : null}
    </div>
  );
}
