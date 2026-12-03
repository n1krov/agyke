'use client';

import React, { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  RefreshCw,
  Send,
  Lock,
  LayoutDashboard,
  TrendingUp,
  CalendarClock,
  Calculator,
  Inbox,
  SlidersHorizontal,
  Clock,
  ArrowRight,
  MoreHorizontal,
  ExternalLink,
  type LucideIcon,
} from 'lucide-react';
import {
  PRIMARY_NAV_ITEMS,
  TELEGRAM_BOT_URL,
  formatPendingBadge,
  isNavItemActive,
  type NavItemId,
} from '@/shared/lib/navigation';
import { ThemeToggle } from './ThemeToggle';

const NAV_ICONS: Record<NavItemId, LucideIcon> = {
  home: LayoutDashboard,
  analytics: TrendingUp,
  fixed: CalendarClock,
  plan: Calculator,
  muro: Inbox,
  settings: SlidersHorizontal,
};

interface HeaderBarProps {
  onRefresh?: () => void;
  isLoading?: boolean;
  lastUpdated?: Date;
  pendingQueueCount?: number;
}

export const HeaderBar: React.FC<HeaderBarProps> = ({
  onRefresh,
  isLoading = false,
  lastUpdated,
  pendingQueueCount = 0,
}) => {
  const pathname = usePathname();
  const [menuOpenPath, setMenuOpenPath] = useState<string | null>(null);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);

  const mobileMenuOpen = menuOpenPath === pathname;
  const pendingBadge = formatPendingBadge(pendingQueueCount);
  const isSettingsActive = pathname === '/settings' || pathname.startsWith('/settings/');

  useEffect(() => {
    if (!mobileMenuOpen) {
      return;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (
        mobileMenuRef.current &&
        event.target instanceof Node &&
        !mobileMenuRef.current.contains(event.target)
      ) {
        setMenuOpenPath(null);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMenuOpenPath(null);
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleLogout = async () => {
    setMenuOpenPath(null);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      window.location.href = '/login';
    } catch {
      window.location.href = '/login';
    }
  };

  return (
    <header className="sticky top-0 z-30 w-full border-b border-[var(--border-hairline)] bg-[var(--surface)]/90 backdrop-blur-md transition-colors">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-15 flex items-center justify-between gap-2 sm:gap-3 lg:gap-4">
        {/* Left: Brand Monogram + Navigation Links */}
        <div className="flex items-center gap-3 lg:gap-6 min-w-0">
          <Link href="/" className="flex items-center gap-2.5 group shrink-0">
            {/* Minimalist Architectural Monogram */}
            <div className="w-8 h-8 rounded-lg bg-[var(--brand-accent)] text-[var(--canvas)] flex items-center justify-center font-mono font-bold text-sm tracking-tighter transition-transform group-hover:scale-105 select-none">
              A
            </div>
            <div className="flex flex-col">
              <div className="flex items-center gap-2">
                <span className="text-base font-semibold tracking-tight text-[var(--text-primary)]">
                  Agyke
                </span>
                <span className="hidden xl:inline-block text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-muted)] select-none">
                  Ledger
                </span>
              </div>
            </div>
          </Link>

          {/* Desktop Navigation Tabs (6 Primary Routes) */}
          <nav
            aria-label="Navegación principal"
            className="hidden md:flex items-center gap-0.5 lg:gap-1 p-0.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)]"
          >
            {PRIMARY_NAV_ITEMS.map((link) => {
              const Icon = NAV_ICONS[link.id];
              const isActive = isNavItemActive(link, pathname);
              const badge = link.showPendingBadge ? pendingBadge : null;

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={isActive ? 'page' : undefined}
                  className={`flex items-center gap-1.5 px-2.5 lg:px-3 py-1.5 rounded-md text-xs font-medium transition-all whitespace-nowrap ${
                    isActive
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] shadow-sm border border-[var(--border-hairline)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)]/50'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                  <span>{link.label}</span>
                  {badge !== null && (
                    <span className="px-1.5 py-0.2 rounded text-[10px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                      {badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: Actions, Single Responsive Theme Toggle, Minimal Webhook Status & Mobile Utility Menu */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Micro-pill alert if pending items on non-muro screens */}
          {pendingBadge !== null && pathname !== '/muro' && (
            <Link
              href="/muro"
              className="inline-flex items-center gap-1.5 px-2 sm:px-2.5 h-9 sm:h-auto sm:py-1 rounded-lg sm:rounded-md bg-amber-500/10 border border-amber-500/25 text-amber-700 dark:text-amber-300 text-xs font-mono font-medium hover:bg-amber-500/20 transition-all shrink-0"
              title="Hay comprobantes pendientes de clasificar en el Muro"
            >
              <Clock className="w-3.5 h-3.5 sm:w-3 sm:h-3" strokeWidth={1.75} />
              <span className="hidden lg:inline">{pendingBadge} en Muro</span>
              <span className="lg:hidden">{pendingBadge}</span>
              <ArrowRight className="w-3 h-3 hidden lg:inline" strokeWidth={1.75} />
            </Link>
          )}

          {/* Minimalist Webhook Status Dot (Large Desktop) */}
          <div className="hidden xl:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] text-xs font-mono">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
            <span className="text-[11px]">Webhook OK</span>
          </div>

          {/* Mobile Compact Refresh Button */}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              aria-label="Sincronizar datos"
              className="inline-flex sm:hidden items-center justify-center w-9 h-9 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] active:scale-95 transition-all disabled:opacity-40 cursor-pointer shrink-0"
              title={lastUpdated ? `Última sincronización: ${lastUpdated.toLocaleTimeString('es-AR')}` : 'Sincronizar'}
            >
              <RefreshCw
                className={`w-4 h-4 ${isLoading ? 'animate-spin text-[var(--text-primary)]' : ''}`}
                strokeWidth={1.75}
              />
            </button>
          )}

          {/* Single Responsive Theme Switcher (icon on <sm, pill on sm+) */}
          <ThemeToggle variant="responsive" />

          {/* Tablet Bridge Access to /settings (640px..767px where desktop nav is hidden & mobile dock has 5 tabs) */}
          <Link
            href="/settings"
            aria-label="Ajustes"
            title="Ajustes (Perfiles y Etiquetas)"
            className={`hidden sm:inline-flex md:hidden items-center justify-center p-1.5 rounded-lg border transition-colors ${
              isSettingsActive
                ? 'border-[var(--text-primary)] bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" strokeWidth={1.75} />
          </Link>

          {/* Mobile Overflow Utility Menu (Ajustes, Webhook status, Telegram Bot, Lock) */}
          <div ref={mobileMenuRef} className="relative sm:hidden shrink-0">
            <button
              type="button"
              onClick={() => setMenuOpenPath((prev) => (prev === pathname ? null : pathname))}
              aria-haspopup="menu"
              aria-expanded={mobileMenuOpen}
              aria-label="Más opciones"
              className={`relative inline-flex items-center justify-center w-9 h-9 rounded-lg border transition-all active:scale-95 cursor-pointer ${
                mobileMenuOpen || isSettingsActive
                  ? 'border-[var(--text-primary)] bg-[var(--surface-subtle)] text-[var(--text-primary)]'
                  : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
              }`}
            >
              <MoreHorizontal className="w-4 h-4" strokeWidth={1.75} />
              {isSettingsActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full bg-[var(--text-primary)]"
                />
              )}
            </button>

            {mobileMenuOpen && (
              <div
                role="menu"
                aria-label="Utilidades de cuenta y sistema"
                className="absolute right-0 top-full mt-2 w-60 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] shadow-xl shadow-black/15 dark:shadow-black/50 p-1.5 z-50"
              >
                <Link
                  role="menuitem"
                  href="/settings"
                  onClick={() => setMenuOpenPath(null)}
                  className={`flex items-center justify-between gap-2 w-full px-2.5 py-2.5 rounded-lg text-xs font-medium transition-colors ${
                    isSettingsActive
                      ? 'bg-[var(--surface-subtle)] text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-primary)] hover:bg-[var(--surface-subtle)]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} />
                    <span>Ajustes y Perfiles</span>
                  </span>
                  <ArrowRight className="w-3 h-3 text-[var(--text-muted)]" strokeWidth={1.75} />
                </Link>

                <div className="my-1 border-t border-[var(--border-hairline)]" />

                <div className="px-2.5 py-2 flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)]">
                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
                    Webhook OK
                  </span>
                  {lastUpdated && (
                    <span className="tabular-nums">
                      {lastUpdated.toLocaleTimeString('es-AR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                  )}
                </div>

                <div className="my-1 border-t border-[var(--border-hairline)]" />

                <a
                  role="menuitem"
                  href={TELEGRAM_BOT_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => setMenuOpenPath(null)}
                  className="flex items-center justify-between gap-2 w-full px-2.5 py-2.5 rounded-lg text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors"
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Send className="w-3.5 h-3.5 text-[var(--text-secondary)]" strokeWidth={1.75} />
                    <span>Abrir Bot en Telegram</span>
                  </span>
                  <ExternalLink className="w-3 h-3 text-[var(--text-muted)]" strokeWidth={1.75} />
                </a>

                <button
                  role="menuitem"
                  type="button"
                  onClick={handleLogout}
                  className="flex items-center gap-2.5 w-full px-2.5 py-2.5 rounded-lg text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer text-left"
                >
                  <Lock className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Bloquear acceso</span>
                </button>
              </div>
            )}
          </div>

          {/* Desktop Refresh Button */}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="hidden sm:inline-flex px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-mono items-center gap-1.5 transition-colors disabled:opacity-40 cursor-pointer"
              title={lastUpdated ? `Última sincronización: ${lastUpdated.toLocaleTimeString('es-AR')}` : 'Sincronizar'}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin text-[var(--text-primary)]' : ''}`}
                strokeWidth={1.75}
              />
              <span className="hidden lg:inline">Sync</span>
            </button>
          )}

          {/* Desktop Telegram Bot Link */}
          <a
            href={TELEGRAM_BOT_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="hidden sm:inline-flex px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] text-xs font-mono items-center gap-1.5 transition-colors"
            title="Abrir Bot de Telegram"
          >
            <Send className="w-3 h-3" strokeWidth={1.75} />
            <span className="hidden lg:inline">Bot</span>
          </a>

          {/* Desktop Lock / Logout Button */}
          <button
            type="button"
            onClick={handleLogout}
            className="hidden sm:inline-flex p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-rose-500/10 hover:border-rose-500/30 text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
            title="Bloquear acceso"
          >
            <Lock className="w-3.5 h-3.5" strokeWidth={1.75} />
          </button>
        </div>
      </div>
    </header>
  );
};
