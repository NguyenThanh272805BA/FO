import { Award, BarChart3, UtensilsCrossed } from 'lucide-react';
import { useState } from 'react';
import { ForecastReportBuilderPanel } from '@/features/bi-analytics/ForecastReportBuilderPanel';
import { NutritionOptimizerPanel } from '@/features/bi-analytics/NutritionOptimizerPanel';
import { ScorecardPriceRadarPanel } from '@/features/bi-analytics/ScorecardPriceRadarPanel';
import type { SchoolRecord } from '@/types/order';
import type { AuthenticatedUser } from '@/types/role';

type BiTab = 'nutrition' | 'scorecard' | 'forecast';

export function BiAnalyticsPage({
  currentUser,
  selectedSchoolId,
  schools,
}: {
  currentUser: AuthenticatedUser;
  selectedSchoolId: string;
  schools: readonly SchoolRecord[];
}) {
  const [activeTab, setActiveTab] = useState<BiTab>('nutrition');

  const tabs: ReadonlyArray<{ id: BiTab; label: string; icon: typeof UtensilsCrossed }> = [
    { id: 'nutrition', label: 'Tối ưu Dinh dưỡng (BYT)', icon: UtensilsCrossed },
    { id: 'scorecard', label: 'Chấm điểm NCC & Radar Giá', icon: Award },
    { id: 'forecast', label: 'Dự báo & Báo cáo Động', icon: BarChart3 },
  ];

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold tracking-[-0.02em] text-slate-950 sm:text-2xl">
          Phân tích Chuyên sâu, Dự báo & Tối ưu Dinh dưỡng
        </h2>
        <p className="mt-1 text-sm text-slate-700">
          Chuẩn hóa năng lượng bữa ăn theo khuyến nghị Bộ Y tế, phát hiện bất thường giá và tự tạo báo cáo đa chiều.
        </p>
      </div>

      <div
        role="tablist"
        aria-label="Phân hệ phân tích và tối ưu"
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

      {activeTab === 'nutrition' ? (
        <NutritionOptimizerPanel
          currentUser={currentUser}
          selectedSchoolId={selectedSchoolId}
          schools={schools}
        />
      ) : activeTab === 'scorecard' ? (
        <ScorecardPriceRadarPanel selectedSchoolId={selectedSchoolId} />
      ) : (
        <ForecastReportBuilderPanel selectedSchoolId={selectedSchoolId} />
      )}
    </div>
  );
}
