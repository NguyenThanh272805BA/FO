import { useCallback, useEffect, useState } from 'react';
import type { NavSectionId } from '@/types/role';

const SECTION_TO_PATH: Record<NavSectionId, string> = {
  'admin-users': '/admin/users',
  'admin-categories': '/admin/categories',
  'admin-rbac': '/admin/rbac',
  dashboard: '/dashboard',
  'command-center': '/command-center',
  'bi-analytics': '/bi-analytics',
  procurement: '/procurement',
  'inspector-audit': '/inspector',
  'school-overview': '/school',
  'kitchen-ops': '/kitchen',
  'supplier-portal': '/supplier',
  'delivery-routes': '/delivery',
  batches: '/batches',
  orders: '/orders',
  inventory: '/inventory',
  'meal-finance': '/meal-finance',
  governance: '/governance',
  menus: '/menus',
  suppliers: '/suppliers',
  reports: '/reports',
  'parent-portal': '/parent-portal',
};

const PATH_TO_SECTION = new Map<string, NavSectionId>(
  (Object.entries(SECTION_TO_PATH) as Array<[NavSectionId, string]>).map(
    ([sec, p]) => [p, sec],
  ),
);

export function sectionToPath(section: NavSectionId): string {
  return SECTION_TO_PATH[section] ?? '/dashboard';
}

export function pathToSection(pathname: string): NavSectionId | null {
  const clean = pathname.replace(/\/+$/, '') || '/';
  return PATH_TO_SECTION.get(clean) ?? null;
}

export function matchPublicTraceCode(pathname: string): string | null {
  const match = pathname.match(/^\/trace\/([A-Za-z0-9_-]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
}

export function navigateTo(path: string, replace = false): void {
  if (window.location.pathname === path) return;
  if (replace) {
    window.history.replaceState(null, '', path);
  } else {
    window.history.pushState(null, '', path);
  }
  window.dispatchEvent(new PopStateEvent('popstate'));
}

export function usePathname(): {
  pathname: string;
  pushPath: (path: string) => void;
  replacePath: (path: string) => void;
} {
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const handlePop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const pushPath = useCallback((path: string) => navigateTo(path, false), []);
  const replacePath = useCallback((path: string) => navigateTo(path, true), []);

  return { pathname, pushPath, replacePath };
}
