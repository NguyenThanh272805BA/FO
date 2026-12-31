import { Lock, Radar, ShieldAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useToast } from '@/components/ui/ToastProvider';
import { ColdChainMapPanel } from '@/features/command-center/ColdChainMapPanel';
import { IncidentWarRoomPanel } from '@/features/command-center/IncidentWarRoomPanel';
import { IntegrityLedgerPanel } from '@/features/command-center/IntegrityLedgerPanel';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { RealtimeEventPayload } from '@/types/enterprise';
import type { SchoolRecord } from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

type CommandTab = 'map' | 'warroom' | 'ledger';

export function CommandCenterPage({
  currentUser,
  selectedSchoolId,
  schools,
}: {
  currentUser: AuthenticatedUser;
  selectedSchoolId: string;
  schools: readonly SchoolRecord[];
}) {
  const { showToast } = useToast();
  const [activeTab, setActiveTab] = useState<CommandTab>('map');
  const [sseConnected, setSseConnected] = useState(false);
  const [liveEvents, setLiveEvents] = useState<readonly RealtimeEventPayload[]>([]);

  useEffect(() => {
    const unsubscribe = foodSupplyService.subscribeRealtimeEvents(
      (evt) => {
        setLiveEvents((prev) => [evt, ...prev].slice(0, 25));
        if (evt.severity === 'CRITICAL') {
          showToast(`${evt.title}: ${evt.message}`, 'error');
        }
      },
      (connected) => setSseConnected(connected),
    );
    return unsubscribe;
  }, [showToast]);

  const tabs: ReadonlyArray<{
    id: CommandTab;
    label: string;
    icon: typeof Radar;
  }> = [
    { id: 'map', label: 'Bản đồ Chuỗi lạnh', icon: Radar },
    { id: 'warroom', label: 'Phòng Khủng hoảng (±72h)', icon: ShieldAlert },
    { id: 'ledger', label: 'Sổ cái Bất biến (ECDSA)', icon: Lock },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold tracking-[-0.02em] text-slate-950 sm:text-2xl">
            Trung tâm Giám sát, Khủng hoảng & Sổ cái Bất biến
          </h2>
          <p className="mt-1 text-sm text-slate-700">
            Theo dõi chuỗi lạnh trực tuyến qua SSE, truy vết liên trường khi có sự cố và kiểm toán chữ ký số ECDSA P-256.
          </p>
        </div>
      </div>

      <div
        role="tablist"
        aria-label="Phân hệ trung tâm điều hành"
        className="flex flex-wrap gap-2 rounded-2xl border border-slate-200/80 bg-white/75 p-1.5"
      >
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`fo-press-fx inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition sm:text-sm ${
                active
                  ? 'bg-gradient-to-b from-[#1EA853] to-[#15803D] text-white shadow-sm'
                  : 'text-slate-700 hover:bg-slate-900/[0.06] hover:text-slate-950'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === 'map' ? (
        <ColdChainMapPanel
          selectedSchoolId={selectedSchoolId}
          currentUser={currentUser}
          liveEvents={liveEvents}
          sseConnected={sseConnected}
        />
      ) : activeTab === 'warroom' ? (
        <IncidentWarRoomPanel
          selectedSchoolId={selectedSchoolId}
          currentUser={currentUser}
          schools={schools}
        />
      ) : (
        <IntegrityLedgerPanel selectedSchoolId={selectedSchoolId} />
      )}
    </div>
  );
}
