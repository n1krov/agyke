'use client';

import React from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  LayoutDashboard,
  TrendingUp,
  CalendarClock,
  Calculator,
  Inbox,
  SlidersHorizontal,
  type LucideIcon,
} from 'lucide-react';
import {
  MOBILE_DOCK_NAV_ITEMS,
  formatPendingBadge,
  isNavItemActive,
  type NavItemId,
} from '@/shared/lib/navigation';

const NAV_ICONS: Record<NavItemId, LucideIcon> = {
  home: LayoutDashboard,
  analytics: TrendingUp,
  fixed: CalendarClock,
  plan: Calculator,
  muro: Inbox,
  settings: SlidersHorizontal,
};

interface MobileBottomDockProps {
  pendingQueueCount?: number;
}

export const MobileBottomDock: React.FC<MobileBottomDockProps> = ({
  pendingQueueCount = 0,
}) => {
  const pathname = usePathname();
  const pendingBadge = formatPendingBadge(pendingQueueCount);

  return (
    <nav
      aria-label="Navegación móvil inferior"
      className="fixed bottom-3 inset-x-3 md:hidden z-40 pb-safe pointer-events-auto"
    >
      <div className="atelier-dock-surface rounded-2xl p-1.5 grid grid-cols-5 gap-1 max-w-md mx-auto transition-colors">
        {MOBILE_DOCK_NAV_ITEMS.map((item) => {
          const Icon = NAV_ICONS[item.id];
          const isActive = isNavItemActive(item, pathname);
          const badge = item.showPendingBadge ? pendingBadge : null;

          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[48px] px-1 py-1.5 rounded-xl border transition-all active:scale-95 ${
                isActive
                  ? 'bg-[var(--surface-subtle)] border-[var(--border-hairline)] text-[var(--text-primary)] font-semibold shadow-xs'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]/60'
              }`}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0.5 w-5 h-0.5 rounded-full bg-[var(--text-primary)]/80"
                />
              )}
              <div className="relative flex items-center justify-center">
                <Icon className="w-4 h-4" strokeWidth={isActive ? 2 : 1.6} />
                {badge !== null && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full text-[9px] font-mono font-bold bg-amber-500/20 text-amber-700 dark:text-amber-300 border border-amber-500/40 flex items-center justify-center leading-none">
                    {badge}
                  </span>
                )}
              </div>
              <span className="text-[10px] leading-tight tracking-tight mt-1 truncate max-w-full">
                {item.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
