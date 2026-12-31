import { Building2, ClipboardList, Loader2, PackageCheck, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/DialogPrimitives';
import { BATCH_STATUS_MAP, ORDER_STATUS_MAP } from '@/config/status-maps';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { QuickSearchResult } from '@/types/api';
import type { BatchStatus } from '@/types/batch';
import type { OrderStatus } from '@/types/order';
import type { NavSectionId } from '@/types/role';

const PARTNER_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  WARNING: 'Cần lưu ý',
  SUSPENDED: 'Tạm đình chỉ',
  INACTIVE: 'Ngưng hoạt động',
};

function formatQuickStatusLabel(kind: 'batch' | 'order' | 'partner', raw: string): string {
  if (kind === 'batch') {
    return BATCH_STATUS_MAP[raw as BatchStatus]?.label ?? raw;
  }
  if (kind === 'order') {
    return ORDER_STATUS_MAP[raw as OrderStatus]?.label ?? raw;
  }
  return PARTNER_STATUS_LABELS[raw] ?? raw;
}

interface QuickSearchModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  allowedSections: readonly NavSectionId[];
  onNavigate: (section: NavSectionId) => void;
}

export function QuickSearchModal({
  open,
  onOpenChange,
  allowedSections,
  onNavigate,
}: QuickSearchModalProps) {
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const [results, setResults] = useState<QuickSearchResult>({
    batches: [],
    orders: [],
    schools: [],
    suppliers: [],
  });

  useEffect(() => {
    if (!open) {
      setQuery('');
      setResults({ batches: [], orders: [], schools: [], suppliers: [] });
      return;
    }
    const timer = window.setTimeout(() => {
      if (query.trim().length < 2) {
        setResults({ batches: [], orders: [], schools: [], suppliers: [] });
        return;
      }
      setLoading(true);
      void foodSupplyService
        .quickSearch(query.trim())
        .then((res) => setResults(res))
        .catch(() => setResults({ batches: [], orders: [], schools: [], suppliers: [] }))
        .finally(() => setLoading(false));
    }, 220);
    return () => window.clearTimeout(timer);
  }, [open, query]);

  const canOpenSection = (sec: NavSectionId) => allowedSections.includes(sec);

  const visibleBatches = canOpenSection('batches') ? results.batches : [];
  const visibleOrders = canOpenSection('orders') ? results.orders : [];
  const visiblePartners = canOpenSection('suppliers')
    ? [...results.schools, ...results.suppliers]
    : [];

  const totalHits =
    visibleBatches.length + visibleOrders.length + visiblePartners.length;

  const jump = (section: NavSectionId) => {
    if (!canOpenSection(section)) return;
    onOpenChange(false);
    onNavigate(section);
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title="Tìm kiếm nhanh (Ctrl+K)"
      description="Nhập tối thiểu 2 ký tự để tra cứu mã lô, đơn đặt hàng, trường học hoặc nhà cung cấp."
      maxWidthClass="max-w-lg"
    >
      <div className="space-y-4">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="VD: LO-2026, DH-2026, Đồng Quê, Đông Đô..."
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pl-9 pr-4 text-base text-slate-950 focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 sm:text-sm"
          />
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
            <Loader2 className="h-4 w-4 animate-spin text-[#15803D]" aria-hidden="true" />
            <span>Đang tìm kiếm...</span>
          </div>
        ) : query.trim().length >= 2 && totalHits === 0 ? (
          <p className="py-6 text-center text-xs text-slate-500">
            Không tìm thấy dữ liệu phù hợp trong phạm vi quyền của bạn cho &ldquo;{query.trim()}&rdquo;.
          </p>
        ) : (
          <div className="max-h-72 space-y-3 overflow-y-auto">
            {visibleBatches.length > 0 ? (
              <div>
                <p className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-500">
                  <PackageCheck className="h-3.5 w-3.5 text-[#15803D]" aria-hidden="true" />
                  Lô thực phẩm
                </p>
                <ul className="space-y-1">
                  {visibleBatches.map((b) => (
                    <li key={b.id}>
                      <button
                        type="button"
                        onClick={() => jump('batches')}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs hover:border-[#15803D]"
                      >
                        <span className="truncate font-semibold text-slate-900">
                          <span className="mr-2 font-mono text-[#15803D]">{b.code}</span>
                          {b.label}
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-[10px] font-semibold text-slate-500">
                          {formatQuickStatusLabel('batch', b.meta)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {visibleOrders.length > 0 ? (
              <div>
                <p className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-500">
                  <ClipboardList className="h-3.5 w-3.5 text-[#1D4ED8]" aria-hidden="true" />
                  Đơn đặt hàng
                </p>
                <ul className="space-y-1">
                  {visibleOrders.map((o) => (
                    <li key={o.id}>
                      <button
                        type="button"
                        onClick={() => jump('orders')}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs hover:border-[#15803D]"
                      >
                        <span className="truncate font-semibold text-slate-900">
                          <span className="mr-2 font-mono text-[#1D4ED8]">{o.code}</span>
                          {o.label}
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-[10px] font-semibold text-slate-500">
                          {formatQuickStatusLabel('order', o.meta)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}

            {visiblePartners.length > 0 ? (
              <div>
                <p className="mb-1 flex items-center gap-1.5 text-[11px] font-bold uppercase text-slate-500">
                  <Building2 className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                  Trường học & Nhà cung cấp
                </p>
                <ul className="space-y-1">
                  {visiblePartners.map((item) => (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => jump('suppliers')}
                        className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-left text-xs hover:border-[#15803D]"
                      >
                        <span className="truncate font-semibold text-slate-900">
                          <span className="mr-2 font-mono text-slate-600">{item.code}</span>
                          {item.label}
                        </span>
                        <span className="shrink-0 whitespace-nowrap text-[10px] font-semibold text-slate-500">
                          {formatQuickStatusLabel('partner', item.meta)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        )}
      </div>
    </Modal>
  );
}
