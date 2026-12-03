export type NavItemId =
  | 'home'
  | 'analytics'
  | 'fixed'
  | 'plan'
  | 'muro'
  | 'settings';

export interface NavItemConfig {
  id: NavItemId;
  href: string;
  label: string;
  exact: boolean;
  showPendingBadge?: boolean;
}

export const MAX_MOBILE_DOCK_ITEMS = 5;

export const TELEGRAM_BOT_URL = 'https://t.me/AgykeBot';

export const PRIMARY_NAV_ITEMS: readonly NavItemConfig[] = [
  {
    id: 'home',
    href: '/',
    label: 'Inicio',
    exact: true,
  },
  {
    id: 'analytics',
    href: '/analytics',
    label: 'Analítica',
    exact: false,
  },
  {
    id: 'fixed',
    href: '/fijos',
    label: 'Fijos',
    exact: false,
  },
  {
    id: 'plan',
    href: '/plan',
    label: 'Plan',
    exact: false,
  },
  {
    id: 'muro',
    href: '/muro',
    label: 'Muro',
    exact: false,
    showPendingBadge: true,
  },
  {
    id: 'settings',
    href: '/settings',
    label: 'Ajustes',
    exact: false,
  },
] as const;

export const MOBILE_DOCK_NAV_ITEMS: readonly NavItemConfig[] =
  PRIMARY_NAV_ITEMS.filter((item) => item.id !== 'settings');

export function isNavItemActive(
  item: Pick<NavItemConfig, 'href' | 'exact'>,
  pathname: string
): boolean {
  if (item.exact) {
    return pathname === item.href;
  }
  return pathname === item.href || pathname.startsWith(`${item.href}/`);
}

export function formatPendingBadge(count: number): string | null {
  if (!Number.isFinite(count) || count <= 0) {
    return null;
  }
  const normalized = Math.floor(count);
  return normalized > 99 ? '99+' : String(normalized);
}
