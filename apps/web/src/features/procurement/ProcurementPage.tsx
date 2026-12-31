import {
  Award,
  CheckCircle2,
  Gavel,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Modal } from '@/components/ui/DialogPrimitives';
import { useToast } from '@/components/ui/ToastProvider';
import { formatCurrencyVND, formatDateVN } from '@/lib/formatters';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState } from '@/types/api';
import type {
  ProcurementTenderRecord,
  TenderBidRecord,
  TenderItemSpec,
} from '@/types/enterprise';
import type { FoodCategoryRecord, SchoolRecord } from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

export function ProcurementPage({
  currentUser,
  selectedSchoolId,
  schools,
  categories,
}: {
  currentUser: AuthenticatedUser;
  selectedSchoolId: string;
  schools: readonly SchoolRecord[];
  categories: readonly FoodCategoryRecord[];
}) {
  const { showToast } = useToast();
  const [state, setState] = useState<AsyncState<readonly ProcurementTenderRecord[]>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });
  const [selectedTenderId, setSelectedTenderId] = useState<string | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [awardTarget, setAwardTarget] = useState<{
    tender: ProcurementTenderRecord;
    bid: TenderBidRecord;
  } | null>(null);
  const [busy, setBusy] = useState(false);

  // Create Tender Form
  const [tSchoolId, setTSchoolId] = useState(
    currentUser.schoolId ?? (selectedSchoolId !== 'ALL' ? selectedSchoolId : schools[0]?.id ?? 'sch-01'),
  );
  const [tTitle, setTTitle] = useState('');
  const [tPeriod, setTPeriod] = useState('Quý II/2027 (01/04 – 30/06/2027)');
  const [tDeadline, setTDeadline] = useState('2027-03-15');
  const [tPriceWeight, setTPriceWeight] = useState('60');
  const [tItems, setTItems] = useState<TenderItemSpec[]>([
    {
      itemName: 'Thịt thăn lợn sinh học đạt chuẩn VietGAP',
      categoryId: categories[0]?.id ?? 'cat-meat',
      unit: 'kg',
      estimatedQty: 1000,
      ceilingPriceVnd: 155000,
    },
  ]);

  // Supplier Bid Form
  const [bidPrices, setBidPrices] = useState<Record<string, string>>({});
  const [bidNotes, setBidNotes] = useState('');

  const isSupplier = currentUser.role === 'SUPPLIER';
  const canCreateTender =
    currentUser.permissions.includes('order:approve') ||
    currentUser.permissions.includes('order:create') ||
    currentUser.permissions.includes('school:manage') ||
    currentUser.permissions.includes('user:manage');

  const load = useCallback(async () => {
    setState({ status: 'loading', data: null, errorMessage: null });
    try {
      const list = await foodSupplyService.listTenders({
        schoolId: isSupplier ? 'ALL' : selectedSchoolId,
      });
      setState({ status: 'success', data: list, errorMessage: null });
      if (list.length > 0) {
        setSelectedTenderId((prev) =>
          prev && list.some((t) => t.id === prev) ? prev : list[0].id,
        );
      }
    } catch (err) {
      setState({
        status: 'error',
        data: null,
        errorMessage:
          err instanceof Error ? err.message : 'Không thể tải danh sách gói chào giá.',
      });
    }
  }, [selectedSchoolId, isSupplier]);

  useEffect(() => {
    void load();
  }, [load]);

  const activeTender =
    state.data?.find((t) => t.id === selectedTenderId) ?? state.data?.[0] ?? null;

  useEffect(() => {
    if (!activeTender || !isSupplier) return;
    const ownBid = activeTender.bids.find((b) => b.isOwnBid);
    const nextPrices: Record<string, string> = {};
    for (const item of activeTender.items) {
      const prevLine = ownBid?.bidItems.find((bi) => bi.itemName === item.itemName);
      nextPrices[item.itemName] = String(prevLine?.unitPriceVnd ?? Math.round(item.ceilingPriceVnd * 0.94));
    }
    setBidPrices(nextPrices);
    setBidNotes(ownBid?.notes ?? '');
  }, [activeTender?.id, isSupplier]);

  const handleCreateTender = async () => {
    if (tTitle.trim().length < 4 || tItems.length === 0) {
      showToast('Vui lòng nhập tiêu đề gói chào giá và tối thiểu 1 mặt hàng.', 'error');
      return;
    }
    setBusy(true);
    try {
      const pW = Math.max(0, Math.min(100, Number(tPriceWeight) || 60));
      const created = await foodSupplyService.createTender({
        schoolId: tSchoolId,
        title: tTitle.trim(),
        periodLabel: tPeriod.trim(),
        deadlineDate: tDeadline,
        priceWeight: pW,
        slaWeight: 100 - pW,
        items: tItems,
      });
      showToast(`Đã mở gói mời chào giá ${created.tenderCode}.`, 'success');
      setCreateOpen(false);
      setTTitle('');
      await load();
      setSelectedTenderId(created.id);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể tạo gói chào giá.',
        'error',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleSubmitBid = async () => {
    if (!activeTender) return;
    setBusy(true);
    try {
      await foodSupplyService.submitTenderBid(activeTender.id, {
        prices: activeTender.items.map((it) => ({
          itemName: it.itemName,
          unitPriceVnd: Number(bidPrices[it.itemName] ?? it.ceilingPriceVnd) || it.ceilingPriceVnd,
        })),
        notes: bidNotes.trim() || undefined,
      });
      showToast('Đã nộp báo giá dự thầu thành công. Hệ thống đã tính điểm SLA & giá.', 'success');
      await load();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể nộp báo giá.',
        'error',
      );
    } finally {
      setBusy(false);
    }
  };

  const handleAwardConfirm = async () => {
    if (!awardTarget) return;
    setBusy(true);
    try {
      const res = await foodSupplyService.awardTender(
        awardTarget.tender.id,
        awardTarget.bid.id,
      );
      showToast(
        `Đã trao thầu cho ${awardTarget.bid.supplierName} và tự động đồng bộ ${res.createdContractsCount} mục bảng giá hợp đồng.`,
        'success',
      );
      setAwardTarget(null);
      await load();
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể trao thầu.',
        'error',
      );
    } finally {
      setBusy(false);
    }
  };

  if (state.status === 'loading') return <TableSkeleton rows={5} />;
  if (state.status === 'error' || !state.data) {
    return (
      <ErrorState
        message={state.errorMessage ?? 'Không thể tải phân hệ Mời chào giá.'}
        onRetry={() => void load()}
      />
    );
  }

  const tenders = state.data;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-[-0.02em] text-slate-950 sm:text-2xl">
            Cổng Mời Chào giá Cạnh tranh & Đánh giá SLA Nhà cung cấp
          </h2>
          <p className="mt-1 text-sm text-slate-700">
            Đấu thầu minh bạch theo trọng số Giá + Điểm SLA lịch sử; tự động cập nhật Bảng giá hợp đồng ngay khi trao thầu.
          </p>
        </div>
        {canCreateTender && !isSupplier ? (
          <button
            type="button"
            onClick={() => setCreateOpen(true)}
            className="fo-press-fx inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-b from-[#1EA853] to-[#15803D] px-4 py-2 text-xs font-bold text-white shadow-sm"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Mở gói chào giá mới</span>
          </button>
        ) : null}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        {/* Left tender list */}
        <section className="space-y-2.5 xl:col-span-4">
          {tenders.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white/80 p-6 text-center text-xs text-slate-600">
              Chưa có gói mời chào giá nào.
            </div>
          ) : (
            tenders.map((t) => {
              const active = activeTender?.id === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSelectedTenderId(t.id)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    active
                      ? 'border-[#15803D] bg-emerald-50/75 shadow-sm'
                      : 'border-slate-200 bg-white/90 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-slate-950">
                      {t.tenderCode}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10.5px] font-bold ${
                        t.status === 'AWARDED'
                          ? 'bg-[#DCFCE7] text-[#14532D]'
                          : t.status === 'CLOSED'
                            ? 'bg-slate-200 text-slate-700'
                            : 'bg-[#DBEAFE] text-[#1D4ED8]'
                      }`}
                    >
                      {t.status === 'AWARDED'
                        ? 'Đã trao thầu'
                        : t.status === 'CLOSED'
                          ? 'Đã đóng'
                          : 'Đang mở thầu'}
                    </span>
                  </div>
                  <p className="mt-1.5 break-words text-sm font-semibold text-slate-950">
                    {t.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-600">{t.schoolName}</p>
                  <div className="mt-2 flex flex-wrap justify-between gap-2 text-[11px] font-medium text-slate-600 tabular-nums">
                    <span>Hạn: {formatDateVN(t.deadlineDate)}</span>
                    <span>{t.bidCount} hồ sơ dự thầu</span>
                  </div>
                </button>
              );
            })
          )}
        </section>

        {/* Right tender detail / comparison matrix or supplier bid form */}
        <section className="space-y-4 rounded-2xl border border-slate-200/80 bg-white/90 p-4 xl:col-span-8">
          {!activeTender ? (
            <p className="py-10 text-center text-sm text-slate-500">
              Chọn một gói mời chào giá bên trái để xem chi tiết.
            </p>
          ) : (
            <>
              <div className="border-b border-slate-200 pb-3">
                <div className="flex flex-wrap items-center gap-2">
                  <Gavel className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                  <span className="font-mono text-xs font-bold text-[#15803D]">
                    {activeTender.tenderCode}
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                    Trọng số: Giá {activeTender.priceWeight}% / SLA {activeTender.slaWeight}%
                  </span>
                </div>
                <h3 className="mt-1.5 text-base font-bold text-slate-950">
                  {activeTender.title}
                </h3>
                <p className="mt-0.5 text-xs text-slate-600">
                  {activeTender.schoolName} • Kỳ cung ứng: {activeTender.periodLabel} • Hạn nộp:{' '}
                  {formatDateVN(activeTender.deadlineDate)}
                </p>
              </div>

              {activeTender.status === 'AWARDED' && activeTender.awardedSupplierName ? (
                <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs font-semibold text-[#14532D]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Đã trao thầu cho <strong>{activeTender.awardedSupplierName}</strong> và đồng bộ tự động vào Bảng giá hợp đồng.
                  </span>
                </div>
              ) : null}

              {/* Supplier Bid Submission Mode */}
              {isSupplier && activeTender.status === 'OPEN' ? (
                <div className="space-y-3 rounded-2xl border border-blue-200 bg-blue-50/50 p-4">
                  <h4 className="text-sm font-bold text-slate-950">
                    Nộp / Cập nhật Báo giá Dự thầu của Đơn vị
                  </h4>
                  <div className="space-y-2.5">
                    {activeTender.items.map((item) => {
                      const val = Number(bidPrices[item.itemName] ?? 0) || 0;
                      return (
                        <div
                          key={item.itemName}
                          className="grid grid-cols-1 items-center gap-2 rounded-xl border border-slate-200 bg-white p-3 sm:grid-cols-12"
                        >
                          <div className="sm:col-span-5">
                            <p className="text-xs font-semibold text-slate-950">
                              {item.itemName}
                            </p>
                            <p className="text-[11px] text-slate-500 tabular-nums">
                              SL: {item.estimatedQty.toLocaleString('vi-VN')} {item.unit} • Trần:{' '}
                              {formatCurrencyVND(item.ceilingPriceVnd)}
                            </p>
                          </div>
                          <div className="sm:col-span-4">
                            <input
                              type="number"
                              min={1}
                              value={bidPrices[item.itemName] ?? ''}
                              onChange={(e) =>
                                setBidPrices((prev) => ({
                                  ...prev,
                                  [item.itemName]: e.target.value,
                                }))
                              }
                              aria-label={`Đơn giá chào thầu ${item.itemName}`}
                              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold tabular-nums"
                            />
                          </div>
                          <div className="text-right text-xs font-bold tabular-nums text-[#15803D] sm:col-span-3">
                            {formatCurrencyVND(val * item.estimatedQty)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                  <textarea
                    rows={2}
                    value={bidNotes}
                    onChange={(e) => setBidNotes(e.target.value)}
                    placeholder="Cam kết bảo ôn, chứng từ VietGAP/ISO, chiết khấu..."
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSubmitBid()}
                      className="fo-press-fx inline-flex items-center gap-1.5 rounded-xl bg-[#15803D] px-4 py-2 text-xs font-bold text-white hover:bg-[#166534] disabled:opacity-50"
                    >
                      <Send className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{busy ? 'Đang gửi...' : 'Gửi báo giá dự thầu'}</span>
                    </button>
                  </div>
                </div>
              ) : null}

              {/* Side-by-side Bid Comparison Matrix */}
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Award className="h-4 w-4 text-[#15803D]" aria-hidden="true" />
                  <h4 className="text-sm font-bold text-slate-950">
                    Ma trận So sánh & Chấm điểm Tự động ({activeTender.bids.length} hồ sơ hiển thị)
                  </h4>
                </div>
                {activeTender.bids.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 p-5 text-center text-xs text-slate-500">
                    Chưa có hồ sơ dự thầu nào.
                  </p>
                ) : (
                  <div className="overflow-x-auto rounded-xl border border-slate-200">
                    <table className="w-full min-w-[640px] text-left text-xs">
                      <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-3 py-2.5">Nhà cung cấp</th>
                          <th className="px-2 py-2.5 text-right">Tổng giá chào</th>
                          <th className="px-2 py-2.5 text-right">Điểm giá</th>
                          <th className="px-2 py-2.5 text-right">Điểm SLA</th>
                          <th className="px-2 py-2.5 text-right">Tổng hợp</th>
                          <th className="px-3 py-2.5 text-center">Quyết định</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {activeTender.bids.map((bid, idx) => (
                          <tr
                            key={bid.id}
                            className={`align-top ${
                              idx === 0 && activeTender.status === 'OPEN'
                                ? 'bg-emerald-50/40'
                                : ''
                            }`}
                          >
                            <td className="px-3 py-3">
                              <p className="font-semibold text-slate-950">
                                {bid.supplierName}
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-500">
                                {bid.certificationsSnapshot.join(' • ')}
                              </p>
                              {bid.notes ? (
                                <p className="mt-1 text-[11px] italic text-slate-600">
                                  “{bid.notes}”
                                </p>
                              ) : null}
                            </td>
                            <td className="px-2 py-3 text-right font-bold tabular-nums text-slate-950">
                              {formatCurrencyVND(bid.totalBidVnd)}
                            </td>
                            <td className="px-2 py-3 text-right tabular-nums text-slate-800">
                              {bid.priceScore}
                            </td>
                            <td className="px-2 py-3 text-right tabular-nums text-[#1D4ED8] font-semibold">
                              {bid.slaScore}
                            </td>
                            <td className="px-2 py-3 text-right text-sm font-bold tabular-nums text-[#15803D]">
                              {bid.compositeScore}
                            </td>
                            <td className="px-3 py-3 text-center">
                              {bid.status === 'AWARDED' ? (
                                <span className="rounded-full bg-[#DCFCE7] px-2.5 py-1 text-[11px] font-bold text-[#14532D]">
                                  Trúng thầu
                                </span>
                              ) : bid.status === 'REJECTED' ? (
                                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600">
                                  Không chọn
                                </span>
                              ) : canCreateTender && !isSupplier && activeTender.status === 'OPEN' ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAwardTarget({ tender: activeTender, bid })
                                  }
                                  className="fo-press-fx whitespace-nowrap rounded-lg bg-[#15803D] px-3 py-1.5 text-[11px] font-bold text-white hover:bg-[#166534]"
                                >
                                  Trao thầu
                                </button>
                              ) : (
                                <span className="text-[11px] text-slate-500">Đang xét</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </section>
      </div>

      {/* Create Tender Modal */}
      <Modal
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="Mở gói mời chào giá cạnh tranh NCC"
        description="Các nhà cung cấp sẽ nộp báo giá trực tuyến (bảo mật giá kín khi đang mở thầu)."
      >
        <div className="space-y-3 text-sm">
          {!currentUser.schoolId ? (
            <label className="block">
              <span className="text-xs font-semibold text-slate-800">Trường học *</span>
              <select
                value={tSchoolId}
                onChange={(e) => setTSchoolId(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              >
                {schools.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
          ) : null}
          <label className="block">
            <span className="text-xs font-semibold text-slate-800">Tên gói chào giá *</span>
            <input
              type="text"
              value={tTitle}
              onChange={(e) => setTTitle(e.target.value)}
              placeholder="VD: Cung ứng thịt, rau củ sạch Quý II/2027"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            />
          </label>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="block">
              <span className="text-xs font-semibold text-slate-800">Kỳ áp dụng</span>
              <input
                type="text"
                value={tPeriod}
                onChange={(e) => setTPeriod(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-800">Hạn nộp báo giá</span>
              <input
                type="date"
                value={tDeadline}
                onChange={(e) => setTDeadline(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-800">Trọng số Giá (%)</span>
              <input
                type="number"
                min={10}
                max={90}
                value={tPriceWeight}
                onChange={(e) => setTPriceWeight(e.target.value)}
                className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm tabular-nums"
              />
            </label>
          </div>

          <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800">Danh mục mời thầu</span>
              <button
                type="button"
                onClick={() =>
                  setTItems((prev) => [
                    ...prev,
                    {
                      itemName: '',
                      categoryId: categories[0]?.id ?? 'cat-veg',
                      unit: 'kg',
                      estimatedQty: 500,
                      ceilingPriceVnd: 40000,
                    },
                  ])
                }
                className="text-xs font-semibold text-[#15803D] hover:underline"
              >
                + Thêm dòng
              </button>
            </div>
            {tItems.map((it, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2">
                <input
                  type="text"
                  value={it.itemName}
                  onChange={(e) =>
                    setTItems((prev) =>
                      prev.map((row, i) =>
                        i === idx ? { ...row, itemName: e.target.value } : row,
                      ),
                    )
                  }
                  placeholder="Tên thực phẩm"
                  className="col-span-5 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                />
                <input
                  type="number"
                  value={it.estimatedQty}
                  onChange={(e) =>
                    setTItems((prev) =>
                      prev.map((row, i) =>
                        i === idx
                          ? { ...row, estimatedQty: Number(e.target.value) || 0 }
                          : row,
                      ),
                    )
                  }
                  placeholder="SL"
                  className="col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
                />
                <input
                  type="number"
                  value={it.ceilingPriceVnd}
                  onChange={(e) =>
                    setTItems((prev) =>
                      prev.map((row, i) =>
                        i === idx
                          ? { ...row, ceilingPriceVnd: Number(e.target.value) || 0 }
                          : row,
                      ),
                    )
                  }
                  placeholder="Giá trần"
                  className="col-span-3 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs tabular-nums"
                />
                <button
                  type="button"
                  aria-label="Xóa dòng"
                  onClick={() =>
                    setTItems((prev) => prev.filter((_, i) => i !== idx))
                  }
                  className="col-span-1 flex items-center justify-center rounded-lg text-slate-500 hover:bg-red-50 hover:text-[#B91C1C]"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setCreateOpen(false)}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void handleCreateTender()}
              className="rounded-xl bg-[#15803D] px-4 py-2 text-xs font-bold text-white hover:bg-[#166534] disabled:opacity-50"
            >
              {busy ? 'Đang mở...' : 'Phát hành gói chào giá'}
            </button>
          </div>
        </div>
      </Modal>

      <ConfirmDialog
        open={awardTarget !== null}
        onOpenChange={(open) => {
          if (!open) setAwardTarget(null);
        }}
        title="Xác nhận trao thầu & đồng bộ bảng giá?"
        description={
          awardTarget
            ? `Trao gói ${awardTarget.tender.tenderCode} cho "${awardTarget.bid.supplierName}" (tổng giá ${formatCurrencyVND(awardTarget.bid.totalBidVnd)}, điểm tổng hợp ${awardTarget.bid.compositeScore}). Hệ thống sẽ tự động tạo ${awardTarget.bid.bidItems.length} dòng Bảng giá hợp đồng có hiệu lực 180 ngày.`
            : ''
        }
        confirmLabel="Xác nhận trao thầu"
        danger={false}
        busy={busy}
        onConfirm={() => void handleAwardConfirm()}
      />
    </div>
  );
}
