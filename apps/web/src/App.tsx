import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { EmeraldAmbientBackdrop } from '@/components/layout/EmeraldAmbientBackdrop';
import { ErrorState, TableSkeleton } from '@/components/ui/AsyncStates';
import { ForbiddenView, NotFoundView } from '@/components/ui/RouteGuardStates';
import { ToastProvider, useToast } from '@/components/ui/ToastProvider';
import { getRoleLabel } from '@/config/rbac';
import { LoginPage } from '@/features/auth/LoginPage';
import { PublicTracePage } from '@/features/trace/PublicTracePage';
import {
  matchPublicTraceCode,
  pathToSection,
  sectionToPath,
  usePathname,
} from '@/lib/router';
import { UNAUTHORIZED_EVENT } from '@/services/apiClient';
import { foodSupplyService } from '@/services/foodSupplyService';
import type { AsyncState, BootstrapPayload } from '@/types/api';
import type { AuthenticatedUser, NavSectionId } from '@/types/role';

const DashboardPage = lazy(() =>
  import('@/features/dashboard/DashboardPage').then((m) => ({
    default: m.DashboardPage,
  })),
);
const BatchesPage = lazy(() =>
  import('@/features/batches/BatchesPage').then((m) => ({
    default: m.BatchesPage,
  })),
);
const ParentPortalPage = lazy(() =>
  import('@/features/parent-portal/ParentPortalPage').then((m) => ({
    default: m.ParentPortalPage,
  })),
);
const DeliveryWorkspace = lazy(() =>
  import('@/features/roles/DeliveryWorkspace').then((m) => ({
    default: m.DeliveryWorkspace,
  })),
);
const InspectorWorkspace = lazy(() =>
  import('@/features/roles/InspectorWorkspace').then((m) => ({
    default: m.InspectorWorkspace,
  })),
);
const KitchenWorkspace = lazy(() =>
  import('@/features/roles/KitchenWorkspace').then((m) => ({
    default: m.KitchenWorkspace,
  })),
);
const SchoolAdminWorkspace = lazy(() =>
  import('@/features/roles/SchoolAdminWorkspace').then((m) => ({
    default: m.SchoolAdminWorkspace,
  })),
);
const SupplierWorkspace = lazy(() =>
  import('@/features/roles/SupplierWorkspace').then((m) => ({
    default: m.SupplierWorkspace,
  })),
);
const SystemAdminWorkspace = lazy(() =>
  import('@/features/roles/SystemAdminWorkspace').then((m) => ({
    default: m.SystemAdminWorkspace,
  })),
);
const OrdersView = lazy(() =>
  import('@/features/operations/OrdersView').then((m) => ({
    default: m.OrdersView,
  })),
);
const SuppliersView = lazy(() =>
  import('@/features/operations/SuppliersView').then((m) => ({
    default: m.SuppliersView,
  })),
);
const WarehousesView = lazy(() =>
  import('@/features/operations/WarehousesView').then((m) => ({
    default: m.WarehousesView,
  })),
);
const ReportsSummaryView = lazy(() =>
  import('@/features/operations/ReportsSummaryView').then((m) => ({
    default: m.ReportsSummaryView,
  })),
);
const MealFinancePage = lazy(() =>
  import('@/features/meal-finance/MealFinancePage').then((m) => ({
    default: m.MealFinancePage,
  })),
);
const GovernancePage = lazy(() =>
  import('@/features/governance/GovernancePage').then((m) => ({
    default: m.GovernancePage,
  })),
);
const CommandCenterPage = lazy(() =>
  import('@/features/command-center/CommandCenterPage').then((m) => ({
    default: m.CommandCenterPage,
  })),
);
const BiAnalyticsPage = lazy(() =>
  import('@/features/bi-analytics/BiAnalyticsPage').then((m) => ({
    default: m.BiAnalyticsPage,
  })),
);
const ProcurementPage = lazy(() =>
  import('@/features/procurement/ProcurementPage').then((m) => ({
    default: m.ProcurementPage,
  })),
);

function AppInner() {
  const { showToast } = useToast();
  const { pathname, pushPath, replacePath } = usePathname();
  const [currentUser, setCurrentUser] = useState<AuthenticatedUser | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  const [bootstrap, setBootstrap] = useState<AsyncState<BootstrapPayload>>({
    status: 'loading',
    data: null,
    errorMessage: null,
  });

  const [selectedSchoolId, setSelectedSchoolId] = useState<string>('ALL');

  const refreshBootstrap = useCallback(async () => {
    try {
      const data = await foodSupplyService.getBootstrapData();
      setBootstrap({ status: 'success', data, errorMessage: null });
    } catch (error) {
      setBootstrap({
        status: 'error',
        data: null,
        errorMessage:
          error instanceof Error
            ? error.message
            : 'Không thể kết nối Backend API (http://localhost:4000).',
      });
    }
  }, []);

  useEffect(() => {
    const handleUnauthorized = () => {
      setCurrentUser(null);
      setBootstrap({ status: 'loading', data: null, errorMessage: null });
      showToast('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.', 'error');
      if (!matchPublicTraceCode(window.location.pathname)) {
        replacePath('/login');
      }
    };
    window.addEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, handleUnauthorized);
  }, [replacePath, showToast]);

  useEffect(() => {
    const initSession = async () => {
      try {
        const user = await foodSupplyService.getCurrentUser();
        setCurrentUser(user);
        setSelectedSchoolId(user.schoolId ?? 'ALL');
        await refreshBootstrap();

        if (!matchPublicTraceCode(window.location.pathname)) {
          const cleanPath = window.location.pathname.replace(/\/+$/, '') || '/';
          if (cleanPath === '/' || cleanPath === '/login') {
            replacePath(sectionToPath(user.defaultSection));
          }
        }
      } catch {
        setCurrentUser(null);
        if (
          !matchPublicTraceCode(window.location.pathname) &&
          window.location.pathname !== '/login'
        ) {
          replacePath('/login');
        }
      } finally {
        setCheckingSession(false);
      }
    };
    void initSession();
  }, [refreshBootstrap, replacePath]);

  const handleAuthenticated = async (user: AuthenticatedUser) => {
    setCurrentUser(user);
    setSelectedSchoolId(user.schoolId ?? 'ALL');
    replacePath(sectionToPath(user.defaultSection));
    await refreshBootstrap();
  };

  const handleLogout = async () => {
    try {
      await foodSupplyService.logout();
    } catch {
      // Clear local UI state even if server session already expired
    } finally {
      setCurrentUser(null);
      setBootstrap({ status: 'loading', data: null, errorMessage: null });
      replacePath('/login');
    }
  };

  // Public QR Trace URL (/trace/:code) works both logged-out and logged-in
  const publicTraceCode = matchPublicTraceCode(pathname);
  if (publicTraceCode) {
    return (
      <PublicTracePage
        batchCode={publicTraceCode}
        isAuthenticated={currentUser !== null}
      />
    );
  }

  if (checkingSession) {
    return (
      <div className="relative isolate flex min-h-dvh items-center justify-center p-6">
        <EmeraldAmbientBackdrop fixed />
        <div className="relative z-10 w-full max-w-3xl">
          <TableSkeleton rows={4} />
        </div>
      </div>
    );
  }

  if (!currentUser) {
    return <LoginPage onAuthenticated={(user) => void handleAuthenticated(user)} />;
  }

  if (bootstrap.status === 'loading') {
    return (
      <div className="relative isolate flex min-h-dvh items-center justify-center p-6">
        <EmeraldAmbientBackdrop fixed />
        <div className="relative z-10 w-full max-w-3xl">
          <TableSkeleton rows={5} />
        </div>
      </div>
    );
  }

  if (bootstrap.status === 'error' || !bootstrap.data) {
    return (
      <div className="relative isolate flex min-h-dvh items-center justify-center p-6">
        <EmeraldAmbientBackdrop fixed />
        <div className="relative z-10 w-full max-w-xl">
          <ErrorState
            message={
              bootstrap.errorMessage ?? 'Không thể tải dữ liệu nền từ cơ sở dữ liệu.'
            }
            onRetry={() => void refreshBootstrap()}
          />
        </div>
      </div>
    );
  }

  const { roles, schools, suppliers, categories } = bootstrap.data;
  const activeSchools = schools.filter((s) => s.status !== 'INACTIVE');
  const effectiveSchoolId = currentUser.schoolId ?? selectedSchoolId;

  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  const urlSec = pathToSection(pathname);
  const isKnownHomeOrLogin = cleanPath === '/' || cleanPath === '/login';
  const isNotFound = !urlSec && !isKnownHomeOrLogin;
  const isForbidden =
    urlSec !== null && !currentUser.allowedSections.includes(urlSec);
  const activeSection: NavSectionId =
    urlSec && currentUser.allowedSections.includes(urlSec)
      ? urlSec
      : currentUser.defaultSection;

  const handleNavigateSection = (sec: NavSectionId) => {
    pushPath(sectionToPath(sec));
  };

  const renderSection = () => {
    if (isNotFound) {
      return (
        <NotFoundView
          pathname={pathname}
          onBackHome={() => handleNavigateSection(currentUser.defaultSection)}
        />
      );
    }

    if (isForbidden) {
      return (
        <ForbiddenView
          roleLabel={getRoleLabel(currentUser.role)}
          onBackHome={() => handleNavigateSection(currentUser.defaultSection)}
        />
      );
    }
    if (currentUser.uxMode === 'parent') {
      return (
        <ParentPortalPage
          selectedSchoolId={effectiveSchoolId}
          currentParentName={currentUser.fullName}
        />
      );
    }

    if (currentUser.uxMode === 'field_mobile') {
      return <DeliveryWorkspace currentUser={currentUser} />;
    }

    switch (activeSection) {
      case 'admin-users':
      case 'admin-categories':
      case 'admin-rbac':
        return (
          <SystemAdminWorkspace
            section={activeSection}
            currentAdminId={currentUser.id}
            roles={roles}
            schools={schools}
            suppliers={suppliers}
            categories={categories}
            onRefreshBootstrap={refreshBootstrap}
          />
        );

      case 'inspector-audit':
        return <InspectorWorkspace selectedSchoolId={effectiveSchoolId} />;

      case 'school-overview':
        return (
          <SchoolAdminWorkspace
            currentUser={currentUser}
            suppliers={suppliers}
            categories={categories}
          />
        );

      case 'kitchen-ops':
      case 'menus':
        if (currentUser.role === 'KITCHEN_STAFF') {
          return <KitchenWorkspace currentUser={currentUser} />;
        }
        return (
          <ParentPortalPage
            selectedSchoolId={effectiveSchoolId}
            currentParentName={currentUser.fullName}
          />
        );

      case 'supplier-portal':
        return (
          <SupplierWorkspace
            currentUser={currentUser}
            schools={activeSchools}
            suppliers={suppliers}
            categories={categories}
          />
        );

      case 'delivery-routes':
        return <DeliveryWorkspace currentUser={currentUser} />;

      case 'batches':
        return (
          <BatchesPage
            currentUser={currentUser}
            selectedSchoolId={effectiveSchoolId}
            schools={activeSchools}
            suppliers={suppliers}
            categories={categories}
          />
        );

      case 'orders':
        return <OrdersView currentUser={currentUser} />;

      case 'inventory':
        return (
          <WarehousesView
            schoolId={effectiveSchoolId}
            currentUser={currentUser}
            schools={activeSchools}
          />
        );

      case 'meal-finance':
        return (
          <MealFinancePage
            currentUser={currentUser}
            selectedSchoolId={effectiveSchoolId}
            schools={activeSchools}
            suppliers={suppliers}
            categories={categories}
          />
        );

      case 'governance':
        return (
          <GovernancePage
            currentUser={currentUser}
            selectedSchoolId={effectiveSchoolId}
            schools={activeSchools}
          />
        );

      case 'command-center':
        return (
          <CommandCenterPage
            currentUser={currentUser}
            selectedSchoolId={effectiveSchoolId}
            schools={activeSchools}
          />
        );

      case 'bi-analytics':
        return (
          <BiAnalyticsPage
            currentUser={currentUser}
            selectedSchoolId={effectiveSchoolId}
            schools={activeSchools}
          />
        );

      case 'procurement':
        return (
          <ProcurementPage
            currentUser={currentUser}
            selectedSchoolId={effectiveSchoolId}
            schools={activeSchools}
            categories={categories}
          />
        );

      case 'suppliers':
        return (
          <SuppliersView
            currentUser={currentUser}
            schools={schools}
            onRefreshBootstrap={refreshBootstrap}
          />
        );

      case 'reports':
        return (
          <ReportsSummaryView
            currentUser={currentUser}
            selectedSchoolId={effectiveSchoolId}
            schools={schools}
            suppliers={suppliers}
          />
        );

      case 'parent-portal':
        return (
          <ParentPortalPage
            selectedSchoolId={effectiveSchoolId}
            currentParentName={currentUser.fullName}
          />
        );

      case 'dashboard':
      default:
        return (
          <DashboardPage
            selectedSchoolId={effectiveSchoolId}
            onNavigate={handleNavigateSection}
          />
        );
    }
  };

  return (
    <AppShell
      currentUser={currentUser}
      onLogout={() => void handleLogout()}
      onUserUpdated={setCurrentUser}
      activeSection={activeSection}
      onSectionChange={handleNavigateSection}
      selectedSchoolId={selectedSchoolId}
      onSchoolChange={setSelectedSchoolId}
      schools={activeSchools}
    >
      <Suspense fallback={<TableSkeleton rows={4} />}>{renderSection()}</Suspense>
    </AppShell>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AppInner />
    </ToastProvider>
  );
}

export default App;
