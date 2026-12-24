import {
  BarChart3,
  Building2,
  ClipboardCheck,
  ClipboardList,
  KeyRound,
  LayoutDashboard,
  Loader2,
  Lock,
  LogOut,
  Menu,
  PackageCheck,
  ShieldCheck,
  Truck,
  UserCheck,
  Users,
  UtensilsCrossed,
  Warehouse,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useState, type FormEvent, type ReactNode } from 'react';
import { EmeraldAmbientBackdrop } from '@/components/layout/EmeraldAmbientBackdrop';
import { Modal } from '@/components/ui/DialogPrimitives';
import { useToast } from '@/components/ui/ToastProvider';
import { cn } from '@/lib/cn';
import { foodSupplyService } from '@/services/foodSupplyService';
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
  { id: 'menus', label: 'Thực đơn hằng ngày', shortLabel: 'Thực đơn', icon: UtensilsCrossed },
  { id: 'suppliers', label: 'Nhà cung cấp & trường', shortLabel: 'Đối tác', icon: Building2 },
  { id: 'reports', label: 'Báo cáo tổng hợp', shortLabel: 'Báo cáo', icon: BarChart3 },
  { id: 'parent-portal', label: 'Góc phụ huynh', shortLabel: 'Phụ huynh', icon: UserCheck },
];

interface AppShellProps {
  currentUser: AuthenticatedUser;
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
  onLogout,
  activeSection,
  onSectionChange,
  selectedSchoolId,
  onSchoolChange,
  schools,
  children,
}: AppShellProps) {
  const { showToast } = useToast();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);

  const handleChangePassword = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setPwError(null);
    if (!currentPassword || newPassword.length < 6) {
      setPwError('Vui lòng nhập mật khẩu hiện tại và mật khẩu mới tối thiểu 6 ký tự.');
      return;
    }
    setPwBusy(true);
    try {
      await foodSupplyService.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setPwModalOpen(false);
      showToast('Đã đổi mật khẩu thành công.');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'Không thể đổi mật khẩu.');
    } finally {
      setPwBusy(false);
    }
  };

  const passwordModal = (
    <Modal
      open={pwModalOpen}
      onOpenChange={setPwModalOpen}
      title="Đổi mật khẩu tài khoản"
      description={`Tài khoản: @${currentUser.username} · ${currentUser.roleLabel}`}
      maxWidthClass="max-w-md"
    >
      <form onSubmit={handleChangePassword} className="space-y-4">
        {pwError ? (
          <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-[#B91C1C]">
            {pwError}
          </div>
        ) : null}
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Mật khẩu hiện tại *
          </label>
          <input
            type="password"
            autoComplete="current-password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold text-slate-700">
            Mật khẩu mới *
          </label>
          <input
            type="password"
            autoComplete="new-password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            placeholder="Tối thiểu 6 ký tự"
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={() => setPwModalOpen(false)}
            className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700"
          >
            Hủy
          </button>
          <button
            type="submit"
            disabled={pwBusy}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#15803D] px-4 py-2 text-sm font-semibold text-white hover:bg-[#166534]"
          >
            {pwBusy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}
            <span>Lưu mật khẩu mới</span>
          </button>
        </div>
      </form>
    </Modal>
  );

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
              <button
                type="button"
                onClick={() => setPwModalOpen(true)}
                aria-label="Đổi mật khẩu"
                className="fo-press-fx inline-flex items-center gap-1 rounded-[12px] border border-slate-900/15 bg-white/70 px-2.5 py-1.5 text-xs font-semibold text-slate-900 hover:bg-white"
              >
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Mật khẩu</span>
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
          <div className="fo-content-sheet animate-fo-page-enter rounded-[26px] p-4 sm:p-6">
            {children}
          </div>
        </main>
        {passwordModal}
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
                  'fo-press-fx flex w-full items-center gap-2.5 rounded-[14px] px-3.5 py-2.5 text-left text-[13.5px] font-semibold',
                  isActive
                    ? 'bg-gradient-to-b from-[#1EA853] to-[#15803D] text-white shadow-[0_8px_20px_-6px_rgba(21,128,61,0.48),inset_0_1px_0_rgba(255,255,255,0.32)]'
                    : 'text-slate-800 hover:bg-slate-900/[0.06] hover:text-slate-950',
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
              onClick={() => setPwModalOpen(true)}
              className="fo-press-fx inline-flex items-center justify-center gap-1 rounded-[12px] border border-slate-900/15 bg-white/80 px-2.5 py-2 text-xs font-semibold text-slate-900 hover:bg-white"
            >
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mật khẩu</span>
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

          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto sm:shrink-0">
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
                  'flex min-w-0 flex-1 flex-col items-center justify-center gap-0.5 rounded-[16px] px-1.5 py-1.5 text-[10.5px] font-semibold',
                  isActive
                    ? 'bg-[#15803D] text-white shadow-sm'
                    : 'text-slate-800 hover:bg-slate-900/[0.05]',
                )}
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full">{item.shortLabel}</span>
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
      {passwordModal}
    </div>
  );
}
