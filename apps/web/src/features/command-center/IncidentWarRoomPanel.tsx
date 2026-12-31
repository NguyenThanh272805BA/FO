import {
  AlertOctagon,
  CheckCircle2,
  Plus,
  Printer,
  ShieldAlert,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/DialogPrimitives';
import { OfficialPrintHeader } from '@/components/ui/OfficialPrintHeader';
import { useToast } from '@/components/ui/ToastProvider';
import { formatDateTimeVN, formatDateVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState } from '@/types/api';
import type {
  FoodIncidentRecord,
  IncidentTraceGraph,
  TraceGraphNode,
} from '@/types/enterprise';
import type { SchoolRecord } from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

const GRAPH_W = 920;
const GRAPH_H = 420;
const LAYER_X = [90, 275, 465, 650, 825];
const LAYER_LABELS = [
  'Ca nghi ngờ',
  'Món ăn bữa đó',
  'Lô nguyên liệu',
  'Nhà cung cấp',
  'Liên đới ±72h',
];

function nodeStyle(status: TraceGraphNode['status']): {
  fill: string;
  stroke: string;
  text: string;
} {
  switch (status) {
    case 'CRITICAL':
      return { fill: '#FEE2E2', stroke: '#DC2626', text: '#991B1B' };
    case 'LOCKED':
      return { fill: '#1E293B', stroke: '#0F172A', text: '#FFFFFF' };
    case 'WARNING':
      return { fill: '#FEF3C7', stroke: '#D97706', text: '#92400E' };
    default:
      return { fill: '#DCFCE7', stroke: '#15803D', text: '#14532D' };
  }
}

export function IncidentWarRoomPanel({
  selectedSchoolId,
  currentUser,
  schools,
}: {
  selectedSchoolId: string;
  currentUser: AuthenticatedUser;
  schools: readonly SchoolRecord[];
}) {
  const { showToast } = useToast();
  const [listState, setListState] = useState<AsyncState<readonly FoodIncidentRecord[]>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [graphState, setGraphState] = useState<AsyncState<IncidentTraceGraph>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });
  const [selectedNode, setSelectedNode] = useState<TraceGraphNode | null>(null);
  const [lockdownOpen, setLockdownOpen] = useState(false);
  const [lockdownBusy, setLockdownBusy] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);
  const [availableBatches, setAvailableBatches] = useState<
    Array<{ id: string; batchCode: string; foodName: string }>
  >([]);

  // New incident form
  const [formSchoolId, setFormSchoolId] = useState(
    currentUser.schoolId ?? (selectedSchoolId !== 'ALL' ? selectedSchoolId : schools[0]?.id ?? 'sch-01'),
  );
  const [formMealDate, setFormMealDate] = useState('2026-12-24');
  const [formClasses, setFormClasses] = useState('4A2, 4A3');
  const [formCount, setFormCount] = useState('4');
  const [formSeverity, setFormSeverity] = useState<'MEDIUM' | 'HIGH' | 'CRITICAL'>('HIGH');
  const [formSymptoms, setFormSymptoms] = useState('');
  const [formBatchId, setFormBatchId] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadList = useCallback(async () => {
    setListState({ status: 'loading', data: null, errorMessage: null });
    try {
      const items = await foodSupplyService.listIncidents(selectedSchoolId);
      setListState({ status: 'success', data: items, errorMessage: null });
      if (items.length > 0) {
        setSelectedId((prev) =>
          prev && items.some((i) => i.id === prev) ? prev : items[0].id,
        );
      } else {
        setSelectedId(null);
      }
    } catch (err) {
      setListState({
        status: 'error',
        data: null,
        errorMessage:
          err instanceof Error ? err.message : 'Không thể tải danh sách sự cố.',
      });
    }
  }, [selectedSchoolId]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  const loadGraph = useCallback(async (incidentId: string) => {
    setGraphState({ status: 'loading', data: null, errorMessage: null });
    try {
      const g = await foodSupplyService.getIncidentTraceGraph(incidentId);
      setGraphState({ status: 'success', data: g, errorMessage: null });
      setSelectedNode(g.nodes[0] ?? null);
    } catch (err) {
      setGraphState({
        status: 'error',
        data: null,
        errorMessage:
          err instanceof Error ? err.message : 'Không thể dựng đồ thị truy vết.',
      });
    }
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    void loadGraph(selectedId);
  }, [selectedId, loadGraph]);

  useEffect(() => {
    if (!createOpen) return;
    void foodSupplyService
      .listBatches({
        search: '',
        status: 'ALL',
        schoolId: formSchoolId,
        aiAlertOnly: false,
        page: 1,
        pageSize: 30,
      })
      .then((res) => {
        setAvailableBatches(
          res.items.map((b) => ({ id: b.id, batchCode: b.batchCode, foodName: b.foodName })),
        );
        if (res.items.length > 0 && !formBatchId) {
          setFormBatchId(res.items[0].id);
        }
      })
      .catch(() => {
        setAvailableBatches([]);
      });
  }, [createOpen, formSchoolId, formBatchId]);

  const positionedNodes = useMemo(() => {
    if (!graphState.data) return new Map<string, { x: number; y: number; node: TraceGraphNode }>();
    const byLayer = new Map<number, TraceGraphNode[]>();
    for (const n of graphState.data.nodes) {
      const arr = byLayer.get(n.layer) ?? [];
      arr.push(n);
      byLayer.set(n.layer, arr);
    }
    const map = new Map<string, { x: number; y: number; node: TraceGraphNode }>();
    for (const [layer, nodes] of byLayer.entries()) {
      const x = LAYER_X[layer] ?? 100;
      const topPad = 70;
      const usableH = GRAPH_H - 110;
      nodes.forEach((node, idx) => {
        const y =
          nodes.length === 1
            ? GRAPH_H / 2 + 12
            : topPad + (idx / (nodes.length - 1)) * usableH;
        map.set(node.id, { x, y, node });
      });
    }
    return map;
  }, [graphState.data]);

  const handleLockdown = async () => {
    if (!selectedId) return;
    setLockdownBusy(true);
    try {
      await foodSupplyService.lockdownIncident(selectedId);
      showToast(
        'Đã kích hoạt phong tỏa đa trường: khóa tồn kho liên đới, niêm phong mẫu lưu 24h và phát cảnh báo.',
        'success',
      );
      setLockdownOpen(false);
      await loadList();
      await loadGraph(selectedId);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể thực hiện phong tỏa.',
        'error',
      );
    } finally {
      setLockdownBusy(false);
    }
  };

  const handleCreateIncident = async () => {
    if (formSymptoms.trim().length < 5) {
      showToast('Vui lòng nhập mô tả triệu chứng tối thiểu 5 ký tự.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const created = await foodSupplyService.createIncident({
        schoolId: formSchoolId,
        mealDate: formMealDate,
        affectedClasses: formClasses
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
        affectedCount: Number(formCount) || 1,
        symptoms: formSymptoms.trim(),
        severity: formSeverity,
        suspectedBatchIds: formBatchId ? [formBatchId] : [],
      });
      showToast(`Đã ghi nhận sự cố ${created.incidentCode}.`, 'success');
      setCreateOpen(false);
      setFormSymptoms('');
      await loadList();
      setSelectedId(created.id);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể ghi nhận sự cố.',
        'error',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const canLockdown =
    currentUser.role === 'REGULATOR' ||
    currentUser.role === 'INSPECTOR' ||
    currentUser.role === 'SCHOOL_ADMIN' ||
    currentUser.role === 'SYSTEM_ADMIN';

  if (listState.status === 'loading') return <TableSkeleton rows={4} />;
  if (listState.status === 'error' || !listState.data) {
    return (
      <ErrorState
        message={listState.errorMessage ?? 'Lỗi tải Phòng Điều hành Khủng hoảng.'}
        onRetry={() => void loadList()}
      />
    );
  }

  const incidents = listState.data;
  const activeGraph = graphState.data;

  return (
    <div className="space-y-5">
      <div className="hidden print:block">
        <OfficialPrintHeader
          title="HỒ SƠ ĐIỀU TRA & TRUY VẾT SỰ CỐ AN TOÀN THỰC PHẨM LIÊN NGÀNH"
          subtitle={
            activeGraph
              ? `Mã sự cố: ${activeGraph.incident.incidentCode} • ${activeGraph.incident.schoolName}`
              : 'Phòng Điều hành Khủng hoảng FO'
          }
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
        <div>
          <h3 className="text-sm font-bold text-slate-950">
            Phòng Điều hành Khủng hoảng & Đồ thị Truy vết Đa trường (±72h)
          </h3>
          <p className="text-xs text-slate-600">
            Tự động dựng mạng liên kết: Ca bệnh → Món ăn → Lô nguyên liệu → Nhà cung cấp → Các trường cùng nhập đợt
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="fo-press-fx inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
          >
            <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            <span>In hồ sơ liên ngành</span>
          </button>
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="fo-press-fx inline-flex items-center gap-1.5 rounded-xl bg-[#B91C1C] px-3.5 py-2 text-xs font-semibold text-white hover:bg-red-800"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Báo cáo sự cố mới</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left list of incidents */}
        <section className="space-y-2.5 xl:col-span-3 print:hidden">
          {incidents.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-5 text-center text-xs text-slate-600">
              Chưa có sự cố nào được ghi nhận.
            </div>
          ) : (
            incidents.map((inc) => {
              const isActive = inc.id === selectedId;
              return (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => setSelectedId(inc.id)}
                  className={`w-full rounded-2xl border p-3.5 text-left transition ${
                    isActive
                      ? 'border-red-400 bg-red-50/85 shadow-sm'
                      : 'border-slate-200 bg-white/90 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-slate-950">
                      {inc.incidentCode}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                        inc.status === 'CONTAINED'
                          ? 'bg-slate-900 text-white'
                          : inc.status === 'RESOLVED'
                            ? 'bg-[#DCFCE7] text-[#15803D]'
                            : 'bg-[#FEE2E2] text-[#B91C1C]'
                      }`}
                    >
                      {inc.status === 'CONTAINED'
                        ? 'Đã phong tỏa'
                        : inc.status === 'RESOLVED'
                          ? 'Đã đóng'
                          : 'Đang điều tra'}
                    </span>
                  </div>
                  <p className="mt-1 break-words text-xs font-semibold text-slate-900">
                    {inc.schoolName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                    {inc.affectedCount} ca • Ngày ăn {formatDateVN(inc.mealDate)}
                  </p>
                </button>
              );
            })
          )}
        </section>

        {/* Right: Interactive 5-layer SVG Trace Graph */}
        <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white/90 p-4 xl:col-span-9">
          {graphState.status === 'loading' ? (
            <TableSkeleton rows={3} />
          ) : graphState.status === 'error' || !activeGraph ? (
            <ErrorState
              message={graphState.errorMessage ?? 'Chọn sự cố để xem đồ thị truy vết.'}
              onRetry={() => (selectedId ? void loadGraph(selectedId) : void loadList())}
            />
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <ShieldAlert className="h-4 w-4 text-[#B91C1C]" aria-hidden="true" />
                    <h4 className="font-mono text-sm font-bold text-slate-950">
                      {activeGraph.incident.incidentCode}
                    </h4>
                    <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-[11px] font-bold text-[#B91C1C]">
                      {activeGraph.incident.severity}
                    </span>
                    {activeGraph.incident.lockdownApplied ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white">
                        <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                        Đã phong tỏa đa trường
                      </span>
                    ) : null}
                  </div>
                  <p className="mt-1 text-xs text-slate-700">
                    {activeGraph.incident.symptoms}
                  </p>
                </div>

                {canLockdown && !activeGraph.incident.lockdownApplied ? (
                  <button
                    type="button"
                    onClick={() => setLockdownOpen(true)}
                    className="fo-press-fx inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-b from-red-600 to-[#B91C1C] px-4 py-2 text-xs font-bold text-white shadow-sm hover:from-red-700 hover:to-red-900 print:hidden"
                  >
                    <AlertOctagon className="h-4 w-4" aria-hidden="true" />
                    <span>Phong tỏa đa trường (1-click)</span>
                  </button>
                ) : null}
              </div>

              {/* Impact metrics */}
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">
                  <span className="text-slate-600">Lô liên đới</span>
                  <p className="text-lg font-bold tabular-nums text-slate-950">
                    {activeGraph.candidateLockdownBatchIds.length}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">
                  <span className="text-slate-600">Trường cùng đợt ±72h</span>
                  <p className="text-lg font-bold tabular-nums text-[#B45309]">
                    {activeGraph.impactSummary.siblingSchoolCount}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">
                  <span className="text-slate-600">Suất ăn ước tính</span>
                  <p className="text-lg font-bold tabular-nums text-slate-950">
                    {activeGraph.impactSummary.totalAffectedServingsEstimate.toLocaleString('vi-VN')}
                  </p>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 text-xs">
                  <span className="text-slate-600">Mẫu lưu 24h giữ</span>
                  <p className="text-lg font-bold tabular-nums text-[#15803D]">
                    {activeGraph.impactSummary.heldSampleCount}/{activeGraph.candidateSampleIds.length}
                  </p>
                </div>
              </div>

              {/* Interactive SVG Node-Link Graph */}
              <div className="w-full overflow-hidden rounded-2xl border border-slate-200 bg-gradient-to-br from-slate-50 via-white to-red-50/30">
                <svg
                  viewBox={`0 0 ${GRAPH_W} ${GRAPH_H}`}
                  preserveAspectRatio="xMidYMid meet"
                  className="block h-auto w-full"
                  role="img"
                  aria-label="Đồ thị truy vết nguồn gốc đa trường"
                >
                  {/* Column Headers */}
                  {LAYER_LABELS.map((lbl, idx) => (
                    <g key={lbl}>
                      <line
                        x1={LAYER_X[idx]}
                        y1={36}
                        x2={LAYER_X[idx]}
                        y2={GRAPH_H - 16}
                        stroke="#E2E8F0"
                        strokeDasharray="3 5"
                      />
                      <text
                        x={LAYER_X[idx]}
                        y={22}
                        fill="#475569"
                        fontSize={11}
                        fontWeight={700}
                        textAnchor="middle"
                      >
                        {lbl}
                      </text>
                    </g>
                  ))}

                  {/* Edges */}
                  {activeGraph.edges.map((edge, idx) => {
                    const fromPos = positionedNodes.get(edge.from);
                    const toPos = positionedNodes.get(edge.to);
                    if (!fromPos || !toPos) return null;
                    const midX = (fromPos.x + toPos.x) / 2;
                    return (
                      <path
                        key={`${edge.from}-${edge.to}-${idx}`}
                        d={`M ${fromPos.x + 62} ${fromPos.y} C ${midX} ${fromPos.y}, ${midX} ${toPos.y}, ${toPos.x - 62} ${toPos.y}`}
                        fill="none"
                        stroke={edge.critical ? '#DC2626' : '#94A3B8'}
                        strokeWidth={edge.critical ? 2.4 : 1.5}
                        strokeOpacity={edge.critical ? 0.85 : 0.65}
                      />
                    );
                  })}

                  {/* Nodes */}
                  {[...positionedNodes.values()].map(({ x, y, node }) => {
                    const st = nodeStyle(node.status);
                    const isPicked = selectedNode?.id === node.id;
                    const shortLabel =
                      node.label.length > 20 ? `${node.label.slice(0, 19)}…` : node.label;
                    const shortSub =
                      node.sublabel.length > 22
                        ? `${node.sublabel.slice(0, 21)}…`
                        : node.sublabel;
                    return (
                      <g
                        key={node.id}
                        className="cursor-pointer"
                        onClick={() => setSelectedNode(node)}
                      >
                        <rect
                          x={x - 64}
                          y={y - 24}
                          width={128}
                          height={48}
                          rx={12}
                          fill={st.fill}
                          stroke={isPicked ? '#0F172A' : st.stroke}
                          strokeWidth={isPicked ? 2.8 : 1.6}
                        />
                        <text
                          x={x}
                          y={y - 3}
                          fill={st.text}
                          fontSize={10.5}
                          fontWeight={700}
                          textAnchor="middle"
                        >
                          {shortLabel}
                        </text>
                        <text
                          x={x}
                          y={y + 13}
                          fill={st.text}
                          fontSize={9}
                          opacity={0.85}
                          textAnchor="middle"
                        >
                          {shortSub}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              {selectedNode ? (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs">
                  <p className="font-bold text-slate-950">
                    Nút đang chọn: {selectedNode.label}
                  </p>
                  <p className="mt-0.5 text-slate-700">{selectedNode.sublabel}</p>
                </div>
              ) : null}

              {activeGraph.incident.lockdownSummary ? (
                <div className="rounded-xl border border-slate-800 bg-slate-900 p-3.5 text-xs text-white">
                  <p className="font-bold">
                    Biên bản phong tỏa ({formatDateTimeVN(activeGraph.incident.lockdownSummary.executedAt)})
                  </p>
                  <p className="mt-1 text-slate-200">
                    Thực hiện bởi {activeGraph.incident.lockdownSummary.executedBy}. Đã khóa{' '}
                    <strong>{activeGraph.incident.lockdownSummary.lockedBatchCodes.join(', ') || '0 lô'}</strong>{' '}
                    (tổng {activeGraph.incident.lockdownSummary.totalLockedQuantity} đơn vị) và giữ niêm phong{' '}
                    <strong>{activeGraph.incident.lockdownSummary.heldSampleCodes.join(', ') || '0 mẫu'}</strong>.
                  </p>
                </div>
              ) : null}
            </>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={lockdownOpen}
        onOpenChange={setLockdownOpen}
        title="Xác nhận phong tỏa khẩn cấp đa trường?"
        description={
          activeGraph
            ? `Hệ thống sẽ lập tức khóa ${activeGraph.candidateLockdownBatchIds.length} lô nguyên liệu liên đới trên toàn chuỗi (tồn kho FEFO về 0), chuyển mẫu lưu 24h sang trạng thái NIÊM PHONG ĐIỀU TRA, niêm phong vào Sổ cái ECDSA và gửi cảnh báo tới tất cả trường bị ảnh hưởng.`
            : ''
        }
        confirmLabel="Kích hoạt phong tỏa ngay"
        danger={true}
        busy={lockdownBusy}
        onConfirm={() => void handleLockdown()}
      />

      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Báo cáo sự cố nghi ngờ ngộ độc thực phẩm"
        description="Hệ thống tự động dựng đồ thị truy vết chéo 72 giờ ngay sau khi ghi nhận."
      >
        <div className="space-y-3 text-sm">
          {!currentUser.schoolId ? (
            <label className="block">
              <span className="text-xs font-semibold text-slate-800">Trường học *</span>
              <select
                value={formSchoolId}
                onChange={(e) => setFormSchoolId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-950"
              >
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-slate-800">Ngày bữa ăn *</span>
              <input
                type="date"
                value={formMealDate}
                onChange={(e) => setFormMealDate(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-800">Mức độ nghiêm trọng</span>
              <select
                value={formSeverity}
                onChange={(e) =>
                  setFormSeverity(e.target.value as 'MEDIUM' | 'HIGH' | 'CRITICAL')
                }
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                <option value="MEDIUM">Trung bình</option>
                <option value="HIGH">Cao</option>
                <option value="CRITICAL">Khẩn cấp (Critical)</option>
              </select>
            </label>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="text-xs font-semibold text-slate-800">Các lớp ảnh hưởng</span>
              <input
                type="text"
                value={formClasses}
                onChange={(e) => setFormClasses(e.target.value)}
                placeholder="4A2, 4A3"
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-800">Số học sinh có dấu hiệu</span>
              <input
                type="number"
                min={1}
                value={formCount}
                onChange={(e) => setFormCount(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-xs font-semibold text-slate-800">Lô thực phẩm nghi ngờ ban đầu</span>
            <select
              value={formBatchId}
              onChange={(e) => setFormBatchId(e.target.value)}
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">Tự động dò theo thực đơn ngày ăn</option>
              {availableBatches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.batchCode} — {b.foodName}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-semibold text-slate-800">Triệu chứng & diễn biến *</span>
            <textarea
              rows={3}
              value={formSymptoms}
              onChange={(e) => setFormSymptoms(e.target.value)}
              placeholder="Mô tả triệu chứng, thời gian khởi phát sau bữa ăn..."
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={() => void handleCreateIncident()}
              className="rounded-xl bg-[#B91C1C] px-4 py-2 text-xs font-semibold text-white hover:bg-red-800 disabled:opacity-50"
            >
              {submitting ? 'Đang tạo...' : 'Ghi nhận & Dựng đồ thị'}
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
