import {
  BarChart3,
  Building2,
  CalendarRange,
  ClipboardCheck,
  ClipboardList,
  FileBadge2,
  Gavel,
  LayoutDashboard,
  LineChart,
  Lock,
  LogOut,
  Menu,
  PackageCheck,
  Radar,
  Search,
  ShieldCheck,
  Truck,
  UserCheck,
  UserRound,
  Users,
  UtensilsCrossed,
  Warehouse,
  WifiOff,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useState, type ReactNode } from 'react';
import { EmeraldAmbientBackdrop } from '@/components/layout/EmeraldAmbientBackdrop';
import { NotificationBell } from '@/components/layout/NotificationBell';
import { ProfileModal } from '@/components/layout/ProfileModal';
import { QuickSearchModal } from '@/components/layout/QuickSearchModal';
import { useToast } from '@/components/ui/ToastProvider';
import { cn } from '@/lib/cn';
import { useOfflineQueue } from '@/lib/offlineQueue';
import type { SchoolRecord } from '@/types/order';
import type { AuthenticatedUser, NavSectionId } from '@/types/role';

interface NavItem {
  id: NavSectionId;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
}

const ALL_NAV_ITEMS: readonly NavItem[] = [
  // System Admin dedicated
  { id: 'admin-users', label: 'Quản lý tài khoản', shortLabel: 'Tài khoản', icon: Users },
  { id: 'admin-categories', label: 'Danh mục thực phẩm', shortLabel: 'Danh mục', icon: ClipboardList },
  { id: 'admin-rbac', label: 'Phân quyền sử dụng', shortLabel: 'Phân quyền', icon: Lock },
  // Regulator / General
  { id: 'dashboard', label: 'Tổng quan giám sát', shortLabel: 'Tổng quan', icon: LayoutDashboard },
  { id: 'command-center', label: 'Bản đồ & Sổ cái 3D', shortLabel: 'Bản đồ', icon: Radar },
  { id: 'bi-analytics', label: 'Phân tích & Dinh dưỡng', shortLabel: 'Phân tích', icon: LineChart },
  { id: 'procurement', label: 'Mời chào giá NCC', shortLabel: 'Chào giá', icon: Gavel },
  // Inspector dedicated
  { id: 'inspector-audit', label: 'Kiểm tra & đối soát', shortLabel: 'Kiểm tra', icon: ClipboardCheck },
  // School Admin dedicated
  { id: 'school-overview', label: 'Điều hành bán trú', shortLabel: 'Bán trú', icon: Building2 },
  // Kitchen Staff dedicated
  { id: 'kitchen-ops', label: 'Tiếp nhận & kiểm thực', shortLabel: 'Bếp ăn', icon: UtensilsCrossed },
  // Supplier dedicated
  { id: 'supplier-portal', label: 'Xuất kho giao hàng', shortLabel: 'Xuất kho', icon: Truck },
  // Delivery dedicated
  { id: 'delivery-routes', label: 'Lộ trình giao hàng', shortLabel: 'Lộ trình', icon: Truck },
  // Shared operational modules (filtered per role)
  { id: 'batches', label: 'Lô hàng & truy xuất', shortLabel: 'Lô hàng', icon: PackageCheck },
  { id: 'orders', label: 'Đơn đặt hàng', shortLabel: 'Đơn hàng', icon: ClipboardList },
  { id: 'inventory', label: 'Kho & tủ lưu mẫu', shortLabel: 'Kho hàng', icon: Warehouse },
  { id: 'meal-finance', label: 'Thực đơn tuần & công nợ', shortLabel: 'Tài chính', icon: CalendarRange },
  { id: 'governance', label: 'Pháp lý & thanh tra', shortLabel: 'Pháp lý', icon: FileBadge2 },
  { id: 'menus', label: 'Thực đơn hằng ngày', shortLabel: 'Thực đơn', icon: UtensilsCrossed },
  { id: 'suppliers', label: 'Nhà cung cấp & trường', shortLabel: 'Đối tác', icon: Building2 },
  { id: 'reports', label: 'Báo cáo tổng hợp', shortLabel: 'Báo cáo', icon: BarChart3 },
  { id: 'parent-portal', label: 'Góc phụ huynh', shortLabel: 'Phụ huynh', icon: UserCheck },
];

interface AppShellProps {
  currentUser: AuthenticatedUser;
  onUserUpdated?: (nextUser: AuthenticatedUser) => void;
  onLogout: () => void;
  activeSection: NavSectionId;
  onSectionChange: (section: NavSectionId) => void;
  selectedSchoolId: string;
  onSchoolChange: (schoolId: string) => void;
  schools: readonly SchoolRecord[];
  children: ReactNode;
}

export function AppShell({
  currentUser,
  onUserUpdated,
  onLogout,
  activeSection,
  onSectionChange,
  selectedSchoolId,
  onSchoolChange,
  schools,
  children,
}: AppShellProps) {
  const { showToast } = useToast();
  const { online, pendingCount, syncing, syncNow } = useOfflineQueue();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  // Global Ctrl+K / Cmd+K quick search shortcut (operational roles only)
  useEffect(() => {
    if (currentUser.uxMode !== 'operational') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentUser.uxMode]);

  const offlineBanner = !online || pendingCount > 0 ? (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50/95 px-3.5 py-2 text-xs text-[#92400E]">
      <div className="flex items-center gap-2 font-semibold">
        <WifiOff className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span>
          {!online
            ? `Đang ngoại tuyến — ${pendingCount} bản ghi đang lưu tạm trên thiết bị.`
            : `Có ${pendingCount} bản ghi ngoại tuyến chờ đồng bộ lên máy chủ.`}
        </span>
      </div>
      {online && pendingCount > 0 ? (
        <button
          type="button"
          disabled={syncing}
          onClick={() => {
            void syncNow().then((res) => {
              showToast(`Đã đồng bộ ${res.synced} bản ghi ngoại tuyến.`, 'success');
            });
          }}
          className="rounded-lg bg-[#B45309] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-amber-800 disabled:opacity-50"
        >
          {syncing ? 'Đang đồng bộ...' : 'Đồng bộ ngay'}
        </button>
      ) : null}
    </div>
  ) : null;

  const profileModal = (
    <ProfileModal
      open={profileModalOpen}
      onOpenChange={setProfileModalOpen}
      currentUser={currentUser}
      onUserUpdated={(next) => onUserUpdated?.(next)}
    />
  );

  const quickSearchModal =
    currentUser.uxMode === 'operational' ? (
      <QuickSearchModal
        open={searchOpen}
        onOpenChange={setSearchOpen}
        allowedSections={currentUser.allowedSections}
        onNavigate={onSectionChange}
      />
    ) : null;

  const visibleNavItems = ALL_NAV_ITEMS.filter((item) =>
    currentUser.allowedSections.includes(item.id),
  );
  const mobileQuickTabs = visibleNavItems.slice(0, 4);

  const canFilterAllSchools =
    currentUser.role === 'REGULATOR' ||
    currentUser.role === 'INSPECTOR' ||
    currentUser.role === 'SYSTEM_ADMIN';

  // MODE 1: MOBILE-FIRST PARENT PORTAL OR FIELD DELIVERY APP
  if (currentUser.uxMode === 'parent' || currentUser.uxMode === 'field_mobile') {
    const isDelivery = currentUser.uxMode === 'field_mobile';
    return (
      <div className="relative isolate min-h-dvh text-slate-950">
        <EmeraldAmbientBackdrop fixed />

        <header className="fo-glass-chrome sticky top-0 z-30 border-b text-slate-950">
          <div className="mx-auto flex max-w-3xl flex-wrap items-start justify-between gap-2.5 px-4 py-3 sm:items-center">
            <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[12px] bg-gradient-to-b from-[#22C55E] to-[#15803D] text-white shadow-[0_6px_18px_-6px_rgba(21,128,61,0.5),inset_0_1px_0_rgba(255,255,255,0.3)]">
                {isDelivery ? (
                  <Truck className="h-5 w-5" aria-hidden="true" />
                ) : (
                  <ShieldCheck className="h-5 w-5" aria-hidden="true" />
                )}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <p className="break-words text-sm font-semibold leading-snug text-slate-950">
                    {currentUser.fullName}
                  </p>
                  <span className="whitespace-nowrap rounded-full border border-[#15803D]/25 bg-[#15803D]/12 px-2 py-0.5 text-[11px] font-semibold text-[#14532D]">
                    {currentUser.roleLabel}
                  </span>
                </div>
                <p className="mt-0.5 break-words text-xs leading-snug text-slate-700">
                  {currentUser.vehiclePlate
                    ? `Xe lạnh: ${currentUser.vehiclePlate} • ${currentUser.organization}`
                    : currentUser.childClassInfo ?? currentUser.organization}
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <NotificationBell onNavigate={onSectionChange} />
              <button
                type="button"
                onClick={() => setProfileModalOpen(true)}
                aria-label="Hồ sơ cá nhân"
                className="fo-press-fx inline-flex items-center gap-1 rounded-[12px] border border-slate-900/15 bg-white/70 px-2.5 py-1.5 text-xs font-semibold text-slate-900 hover:bg-white"
              >
                <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Hồ sơ</span>
              </button>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Đăng xuất"
                className="fo-press-fx inline-flex items-center gap-1.5 rounded-[12px] border border-slate-900/15 bg-white/70 px-3 py-1.5 text-xs font-semibold text-slate-900 hover:bg-white"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Đăng xuất</span>
              </button>
            </div>
          </div>
        </header>

        <main className="relative z-10 mx-auto max-w-3xl px-3 py-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:px-4 sm:py-6">
          {offlineBanner}
          <div className="fo-content-sheet animate-fo-page-enter rounded-[26px] p-4 sm:p-6">
            {children}
          </div>
        </main>
        {profileModal}
        {quickSearchModal}
      </div>
    );
  }

  // MODE 2: OPERATIONAL DESKTOP + TABLET + MOBILE WORKSPACE (LIGHT FROSTED GLASS, BLACK TEXT)
  return (
    <div className="relative isolate flex min-h-dvh text-slate-950">
      <EmeraldAmbientBackdrop fixed />

      {/* Desktop Sticky Frosted Light Sidebar */}
      <aside className="fo-glass-chrome sticky top-0 z-20 hidden h-dvh w-[260px] shrink-0 flex-col border-r text-slate-950 lg:flex xl:w-[272px]">
        <div className="flex items-center gap-3 border-b border-slate-900/10 px-5 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[13px] bg-gradient-to-b from-[#22C55E] to-[#15803D] text-white shadow-[0_8px_20px_-6px_rgba(21,128,61,0.5),inset_0_1px_0_rgba(255,255,255,0.35)]">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="text-[15px] font-semibold tracking-[-0.01em] text-slate-950">
              FO Traceability
            </h1>
            <p className="break-words text-[11.5px] font-medium leading-snug text-slate-700">
              {currentUser.roleLabel}
            </p>
          </div>
        </div>

        <nav
          className="fo-scroll-soft flex-1 space-y-1 overflow-y-auto p-3"
          aria-label="Điều hướng theo vai trò"
        >
          {visibleNavItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSectionChange(item.id)}
                className={cn(
                  'fo-press-fx flex w-full items-center gap-2.5 rounded-[14px] px-3.5 py-2.5 text-left text-[13.5px] font-semibold transition-all duration-200',
                  isActive
                    ? 'bg-gradient-to-b from-[#1EA853] to-[#15803D] text-white shadow-[0_10px_22px_-6px_rgba(21,128,61,0.52),inset_0_1px_0_rgba(255,255,255,0.38)]'
                    : 'text-slate-800 hover:translate-x-0.5 hover:bg-slate-900/[0.06] hover:text-slate-950',
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="break-words leading-snug">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="m-3 space-y-2.5 rounded-[20px] border border-slate-900/10 bg-white/55 p-3.5 text-xs shadow-sm">
          <div>
            <p className="break-words font-semibold leading-snug text-slate-950">
              {currentUser.fullName}
            </p>
            <p className="mt-0.5 break-all font-medium leading-snug text-slate-700">
              @{currentUser.username}
            </p>
            <p className="mt-0.5 break-words text-[11px] leading-snug text-slate-600">
              {currentUser.organization}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => setProfileModalOpen(true)}
              className="fo-press-fx inline-flex items-center justify-center gap-1 rounded-[12px] border border-slate-900/15 bg-white/80 px-2.5 py-2 text-xs font-semibold text-slate-900 hover:bg-white"
            >
              <UserRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Hồ sơ</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="fo-press-fx inline-flex items-center justify-center gap-1 rounded-[12px] border border-slate-900/15 bg-white/80 px-2.5 py-2 text-xs font-semibold text-slate-900 hover:border-red-300 hover:bg-red-50 hover:text-[#B91C1C]"
            >
              <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Đăng xuất</span>
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile / Tablet Slide-Over Frosted Light Drawer */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="animate-fo-overlay-in fixed inset-0 bg-slate-950/35 backdrop-blur-sm"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="fo-glass-light animate-fo-drawer-left-in relative z-10 flex w-[min(82vw,300px)] flex-col text-slate-950">
            <div className="flex items-center justify-between border-b border-slate-900/10 px-4 py-3.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-b from-[#22C55E] to-[#15803D] text-white">
                  <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                </div>
                <span className="break-words text-sm font-semibold leading-snug text-slate-950">
                  {currentUser.roleLabel}
                </span>
              </div>
              <button
                type="button"
                aria-label="Đóng menu"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-full p-1.5 text-slate-700 hover:bg-slate-900/10"
              >
                <X className="h-5 w-5" aria-hidden="true" />
              </button>
            </div>

            <nav className="fo-scroll-soft flex-1 space-y-1 overflow-y-auto p-3">
              {visibleNavItems.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSectionChange(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className={cn(
                      'fo-press-fx flex w-full items-center gap-2.5 rounded-[14px] px-3.5 py-2.5 text-left text-sm font-semibold',
                      isActive
                        ? 'bg-gradient-to-b from-[#1EA853] to-[#15803D] text-white shadow-sm'
                        : 'text-slate-800 hover:bg-slate-900/[0.06]',
                    )}
                  >
                    <Icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                    <span className="break-words leading-snug">{item.label}</span>
                  </button>
                );
              })}
            </nav>

            <div className="border-t border-slate-900/10 p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
              <button
                type="button"
                onClick={onLogout}
                className="fo-press-fx inline-flex w-full items-center justify-center gap-1.5 rounded-[12px] border border-slate-900/15 bg-white/80 px-3 py-2.5 text-xs font-semibold text-slate-900 hover:bg-red-50 hover:text-[#B91C1C]"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Đăng xuất</span>
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Sticky Light Frosted Header */}
        <header className="fo-glass-chrome sticky top-0 z-20 flex flex-wrap items-start justify-between gap-2.5 border-b px-3 py-2.5 text-slate-950 sm:items-center sm:px-5 lg:px-6 lg:py-3">
          <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
            <button
              type="button"
              aria-label="Mở menu điều hướng"
              onClick={() => setMobileMenuOpen(true)}
              className="shrink-0 rounded-[12px] border border-slate-900/15 bg-white/75 p-2 text-slate-900 hover:bg-white lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[#15803D]/25 bg-[#15803D]/12 px-2.5 py-1 text-xs font-semibold text-[#14532D]">
                {currentUser.roleLabel}
              </span>
              <span className="hidden max-w-xl break-words text-xs font-medium leading-snug text-slate-700 xl:inline">
                {currentUser.goalHint}
              </span>
            </div>
          </div>

          <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:w-auto sm:shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Tìm kiếm nhanh"
              className="fo-press-fx inline-flex h-9 items-center gap-1.5 rounded-[12px] border border-slate-900/15 bg-white/80 px-2.5 text-xs font-semibold text-slate-800 hover:bg-white"
            >
              <Search className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
              <span className="hidden md:inline">Tìm nhanh</span>
              <kbd className="hidden rounded border border-slate-300 bg-slate-100 px-1 py-0.5 font-mono text-[10px] text-slate-600 xl:inline">
                Ctrl+K
              </kbd>
            </button>
            <NotificationBell onNavigate={onSectionChange} />
            {canFilterAllSchools ? (
              <div>
                <label htmlFor="global-school-filter" className="sr-only">
                  Lọc theo trường học
                </label>
                <select
                  id="global-school-filter"
                  value={selectedSchoolId}
                  onChange={(e) => onSchoolChange(e.target.value)}
                  className="max-w-full rounded-[12px] border border-slate-900/15 bg-white/80 px-2.5 py-1.5 text-xs font-semibold text-slate-900 hover:bg-white focus:border-[#15803D] focus:outline-none focus:ring-2 focus:ring-[#15803D]/20 sm:max-w-[300px] sm:px-3"
                >
                  <option value="ALL">Tất cả trường học</option>
                  {schools.map((school) => (
                    <option key={school.id} value={school.id}>
                      {school.name}
                    </option>
                  ))}
                </select>
              </div>
            ) : currentUser.schoolName ? (
              <span className="block max-w-full break-words rounded-2xl border border-slate-900/12 bg-white/75 px-3 py-1.5 text-xs font-semibold leading-snug text-slate-900 sm:max-w-[340px]">
                {currentUser.schoolName}
              </span>
            ) : currentUser.supplierName ? (
              <span className="block max-w-full break-words rounded-2xl border border-slate-900/12 bg-white/75 px-3 py-1.5 text-xs font-semibold leading-snug text-slate-900 sm:max-w-[340px]">
                {currentUser.supplierName}
              </span>
            ) : null}
          </div>
        </header>

        {/* Main Frosted Content Area */}
        <main className="mx-auto w-full max-w-[1440px] flex-1 p-2.5 pb-[calc(5.25rem+env(safe-area-inset-bottom))] sm:p-4 sm:pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:p-6 lg:pb-6">
          {offlineBanner}
          <div
            key={activeSection}
            className="fo-content-sheet animate-fo-page-enter min-h-[calc(100dvh-9rem)] rounded-[24px] p-4 sm:rounded-[28px] sm:p-6 lg:p-7"
          >
            {children}
          </div>
        </main>

        {/* iPhone-style Bottom Frosted Tab Bar on Mobile / Tablet */}
        <nav
          aria-label="Điều hướng nhanh"
          className="fo-glass-chrome fixed inset-x-2.5 bottom-[max(0.5rem,env(safe-area-inset-bottom))] z-30 flex items-center justify-around rounded-[24px] border px-1.5 py-1.5 lg:hidden"
        >
          {mobileQuickTabs.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSectionChange(item.id)}
                className={cn(
                  'relative flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[16px] px-1.5 py-1.5 text-[10.5px] font-semibold transition-all duration-200',
                  isActive
                    ? 'scale-[1.03] bg-gradient-to-b from-[#1EA853] to-[#15803D] text-white shadow-[0_6px_14px_-4px_rgba(21,128,61,0.45)]'
                    : 'text-slate-800 hover:bg-slate-900/[0.05]',
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full">{item.shortLabel}</span>
                {isActive ? (
                  <span
                    aria-hidden="true"
                    className="h-1 w-1 rounded-full bg-white/90"
                  />
                ) : null}
              </button>
            );
          })}
          {visibleNavItems.length > 4 ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[16px] px-1.5 py-1.5 text-[10.5px] font-semibold text-slate-800 hover:bg-slate-900/[0.05]"
            >
              <Menu className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
              <span>Thêm</span>
            </button>
          ) : null}
        </nav>
      </div>
      {profileModal}
      {quickSearchModal}
    </div>
  );
}
