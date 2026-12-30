'use client';

import React, { useEffect, useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  AreaChart,
  Area,
  BarChart,
  Bar,
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  Calendar,
  ChevronLeft,
  ChevronRight,
  TrendingUp,
  TrendingDown,
  ArrowLeft,
  Maximize2,
  Minimize2,
  LayoutDashboard,
  CalendarClock,
  Calculator,
  Inbox,
  SlidersHorizontal,
  Trophy,
  Activity,
  Tag as TagIcon,
  BarChart3,
  type LucideIcon,
} from 'lucide-react';
import { isValidMonthKey } from '@/shared/lib/ledger-period';
import {
  PRIMARY_NAV_ITEMS,
  isNavItemActive,
  type NavItemId,
} from '@/shared/lib/navigation';
import type { AnalyticsMonthPayload, ClassificationType, AnalyticsInteractionTimelineItem } from '../../types/database';
import { BadgeClassification } from '../../components/BadgeClassification';
import { UserAvatar } from '../../components/UserAvatar';
import { MobileBottomDock } from '../../components/MobileBottomDock';
import { ThemeToggle, useTheme } from '../../components/ThemeToggle';
import { UserClassificationGrid } from '../../components/UserClassificationGrid';
import { TagAnalyticsTab } from '../../components/analytics/TagAnalyticsTab';
import { AtelierBackdrop } from '../../components/atelier/AtelierBackdrop';
import { AgykeBrandEmblem } from '../../components/atelier/AgykeBrandEmblem';

type AnalyticsTab = 'general' | 'tags';

const USER_SERIES_DARK = ['#60A5FA', '#34D399', '#FBBF24', '#A78BFA', '#FB7185', '#22D3EE'];
const USER_SERIES_LIGHT = ['#2563EB', '#059669', '#D97706', '#7C3AED', '#E11D48', '#0891B2'];

const ANALYTICS_NAV_ICONS: Record<NavItemId, LucideIcon> = {
  home: LayoutDashboard,
  analytics: TrendingUp,
  fixed: CalendarClock,
  plan: Calculator,
  muro: Inbox,
  settings: SlidersHorizontal,
};

export default function AnalyticsPage() {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('general');
  const [data, setData] = useState<AnalyticsMonthPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [selectedMonth, setSelectedMonth] = useState<string>('');
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);

  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const fetchAnalytics = useCallback(async (month?: string) => {
    setLoading(true);
    try {
      const url = month ? `/api/analytics?month=${month}` : '/api/analytics';
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload: AnalyticsMonthPayload = await res.json();
      setData(payload);
      setSelectedMonth(payload.selectedMonth);
    } catch (err) {
      console.error('Error fetching analytics:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    async function initAnalytics() {
      try {
        let initialMonthParam: string | null = null;
        let initialTabParam: string | null = null;

        if (typeof window !== 'undefined') {
          const params = new URLSearchParams(window.location.search);
          const rawMonth = params.get('month');
          if (rawMonth && isValidMonthKey(rawMonth)) {
            initialMonthParam = rawMonth;
          }
          initialTabParam = params.get('tab');
        }

        const url = initialMonthParam
          ? `/api/analytics?month=${initialMonthParam}`
          : '/api/analytics';
        const res = await fetch(url);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload: AnalyticsMonthPayload = await res.json();
        if (ignore) return;
        if (initialTabParam === 'tags') {
          setActiveTab('tags');
        }
        setData(payload);
        setSelectedMonth(payload.selectedMonth);
      } catch (err) {
        console.error('Error fetching analytics:', err);
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }

    initAnalytics();
    return () => {
      ignore = true;
    };
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
      setIsFullscreen(true);
    } else {
      document.exitFullscreen().catch(() => {});
      setIsFullscreen(false);
    }
  };

  const handlePrevMonth = () => {
    if (!data) return;
    const currentIndex = data.availableMonths.indexOf(selectedMonth);
    if (currentIndex < data.availableMonths.length - 1) {
      const prevMonth = data.availableMonths[currentIndex + 1];
      fetchAnalytics(prevMonth);
    } else {
      const [y, m] = selectedMonth.split('-').map(Number);
      const prevDate = new Date(Date.UTC(y, m - 2, 1));
      const prevStr = `${prevDate.getUTCFullYear()}-${String(prevDate.getUTCMonth() + 1).padStart(2, '0')}`;
      fetchAnalytics(prevStr);
    }
  };

  const handleNextMonth = () => {
    if (!data) return;
    const currentIndex = data.availableMonths.indexOf(selectedMonth);
    if (currentIndex > 0) {
      const nextMonth = data.availableMonths[currentIndex - 1];
      fetchAnalytics(nextMonth);
    } else {
      const [y, m] = selectedMonth.split('-').map(Number);
      const nextDate = new Date(Date.UTC(y, m, 1));
      const nextStr = `${nextDate.getUTCFullYear()}-${String(nextDate.getUTCMonth() + 1).padStart(2, '0')}`;
      fetchAnalytics(nextStr);
    }
  };

  const formatARS = (val: number) => {
    return `$ ${val.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
  };

  const contributions = useMemo(() => {
    if (!data) return [];
    const palette = isDark ? USER_SERIES_DARK : USER_SERIES_LIGHT;
    const rows =
      data.kpis.usersContribution && data.kpis.usersContribution.length > 0
        ? data.kpis.usersContribution
        : [
            { ...data.kpis.aporteUserA, count: 0 },
            { ...data.kpis.aporteUserB, count: 0 },
          ];
    return rows.map((u, idx) => ({
      ...u,
      color: palette[idx % palette.length],
    }));
  }, [data, isDark]);

  const headToHeadData = useMemo(() => {
    if (!data) return [];
    const palette = isDark ? USER_SERIES_DARK : USER_SERIES_LIGHT;
    const rows =
      data.headToHead?.users && data.headToHead.users.length > 0
        ? data.headToHead.users
        : data.headToHead
          ? [data.headToHead.userA, data.headToHead.userB]
          : [];

    return rows.map((u, idx) => ({
      id: u.id,
      name: u.name,
      rawPaid: u.rawPaid,
      percentage: u.percentage,
      count: u.count,
      color: palette[idx % palette.length],
      isLeader: data.headToHead?.leaderName === u.name,
    }));
  }, [data, isDark]);

  const interactionSeries = useMemo(() => {
    if (!data) return [];
    const palette = isDark ? USER_SERIES_DARK : USER_SERIES_LIGHT;
    const users =
      data.interactionUsers && data.interactionUsers.length > 0
        ? data.interactionUsers
        : [];
    return users.map((u, idx) => ({
      ...u,
      dataKey: `u_${u.id}`,
      color: palette[idx % palette.length],
    }));
  }, [data, isDark]);

  const interactionChartData = useMemo(() => {
    if (!data?.interactionTimeline) return [];
    return data.interactionTimeline.map((row) => {
      const flat: Record<string, number | string | AnalyticsInteractionTimelineItem> = {
        day: row.day,
        date: row.date,
        __raw: row,
      };
      for (const series of interactionSeries) {
        flat[series.dataKey] = row.byUser?.[series.id]?.accum ?? 0;
      }
      return flat;
    });
  }, [data, interactionSeries]);

  const unclassifiedMonthCount = useMemo(() => {
    const txs = data?.tagAnalyticsSource?.currentTransactions;
    if (!txs) return 0;
    const validIds = new Set(
      (data?.tagAnalyticsSource?.tags || []).map((t) => t.id)
    );
    let count = 0;
    for (const tx of txs) {
      if (!tx.tagIds.some((id) => validIds.has(id))) {
        count += 1;
      }
    }
    return count;
  }, [data]);

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--text-primary)] relative selection:bg-neutral-800 selection:text-white dark:selection:bg-neutral-200 dark:selection:text-neutral-900 pb-28 md:pb-16 transition-colors">
      <AtelierBackdrop variant="app" />

      {/* Header Bar */}
      <header className="sticky top-0 z-30 w-full border-b border-[var(--border-hairline)] atelier-header-surface transition-colors">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-15 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Brand + Navigation */}
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <Link
              href="/"
              className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors inline-flex items-center gap-1.5 text-xs font-mono shrink-0"
              title="Volver al Inicio"
            >
              <ArrowLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span className="hidden sm:inline">Inicio</span>
            </Link>

            <div className="flex items-center gap-2 min-w-0">
              <AgykeBrandEmblem size="sm" state={loading ? 'loading' : 'idle'} />
              <span className="text-base font-semibold text-[var(--text-primary)] font-mono tracking-tight truncate">
                Analítica
              </span>
              <span className="text-[10px] font-mono uppercase tracking-wider px-1.5 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-muted)] hidden xl:inline-block">
                Mensual
              </span>
            </div>

            {/* Desktop Navigation Tabs (6 Primary Routes) */}
            <nav
              aria-label="Navegación principal"
              className="hidden lg:flex items-center gap-0.5 p-0.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] ml-1"
            >
              {PRIMARY_NAV_ITEMS.map((item) => {
                const Icon = ANALYTICS_NAV_ICONS[item.id];
                const isActive = isNavItemActive(item, '/analytics');
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? 'page' : undefined}
                    className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-mono transition-colors whitespace-nowrap ${
                      isActive
                        ? 'font-semibold bg-[var(--surface)] text-[var(--text-primary)] border border-[var(--border-hairline)] shadow-sm'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" strokeWidth={1.75} />
                    <span>{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right: Month Selector (sm+) + Single Theme Toggle + Compact Settings + Fullscreen */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Month Navigator Controls (Desktop & Tablet) */}
            <div className="hidden sm:flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-0.5">
              <button
                type="button"
                onClick={handlePrevMonth}
                disabled={loading}
                className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer disabled:opacity-40"
                title="Mes anterior"
              >
                <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>

              <div className="px-2.5 text-xs font-mono font-semibold text-[var(--text-primary)] tracking-tight flex items-center gap-1.5 whitespace-nowrap min-w-[104px] justify-center">
                <Calendar className="w-3 h-3 text-[var(--text-muted)]" strokeWidth={1.75} />
                <span>{data?.monthLabel || 'Cargando...'}</span>
              </div>

              <button
                type="button"
                onClick={handleNextMonth}
                disabled={loading}
                className="p-1 rounded text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer disabled:opacity-40"
                title="Mes siguiente"
              >
                <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>

            {/* Dropdown de Meses Disponibles */}
            {data && data.availableMonths.length > 0 && (
              <select
                aria-label="Seleccionar mes"
                value={selectedMonth}
                onChange={(e) => fetchAnalytics(e.target.value)}
                className="hidden xl:block py-1 px-2 rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-mono text-[var(--text-primary)] focus:outline-none focus:border-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {data.availableMonths.map((m) => (
                  <option key={m} value={m} className="bg-[var(--surface)] text-[var(--text-primary)]">
                    {m}
                  </option>
                ))}
              </select>
            )}

            {/* Single Responsive Theme Toggle */}
            <ThemeToggle variant="responsive" />

            {/* Compact Settings Access (<lg where desktop nav is hidden) */}
            <Link
              href="/settings"
              aria-label="Ajustes"
              title="Ajustes (Perfiles y Etiquetas)"
              className="inline-flex lg:hidden items-center justify-center w-9 h-9 sm:w-auto sm:h-auto sm:p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
            >
              <SlidersHorizontal className="w-4 h-4 sm:w-3.5 sm:h-3.5" strokeWidth={1.75} />
            </Link>

            {/* Fullscreen Button */}
            <button
              type="button"
              onClick={toggleFullscreen}
              className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer hidden sm:inline-flex"
              title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" strokeWidth={1.75} /> : <Maximize2 className="w-3.5 h-3.5" strokeWidth={1.75} />}
            </button>
          </div>
        </div>

        {/* Mobile Tactile Month Selector Sub-Bar (<sm) */}
        <div className="sm:hidden border-t border-[var(--border-hairline)] bg-[var(--surface-subtle)]/70 px-4 py-2">
          <div className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] p-1">
            <button
              type="button"
              onClick={handlePrevMonth}
              disabled={loading}
              aria-label="Mes anterior"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] active:scale-95 transition-all cursor-pointer disabled:opacity-40"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
            </button>

            <div className="flex items-center justify-center gap-1.5 min-w-0 flex-1">
              <Calendar className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" strokeWidth={1.75} />
              {data && data.availableMonths.length > 0 ? (
                <select
                  aria-label="Seleccionar período mensual"
                  value={selectedMonth}
                  onChange={(e) => fetchAnalytics(e.target.value)}
                  className="bg-transparent text-xs font-mono font-semibold text-[var(--text-primary)] focus:outline-none text-center cursor-pointer truncate max-w-full"
                >
                  {!data.availableMonths.includes(selectedMonth) && selectedMonth && (
                    <option value={selectedMonth} className="bg-[var(--surface)] text-[var(--text-primary)]">
                      {data.monthLabel}
                    </option>
                  )}
                  {data.availableMonths.map((m) => (
                    <option key={m} value={m} className="bg-[var(--surface)] text-[var(--text-primary)]">
                      {m === selectedMonth ? data.monthLabel : m}
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-xs font-mono font-semibold text-[var(--text-primary)] truncate">
                  {data?.monthLabel || 'Cargando...'}
                </span>
              )}
            </div>

            <button
              type="button"
              onClick={handleNextMonth}
              disabled={loading}
              aria-label="Mes siguiente"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] active:scale-95 transition-all cursor-pointer disabled:opacity-40"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </header>

      {/* Main Container */}
      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6 sm:space-y-8">
        {loading && !data ? (
          <div className="h-96 flex flex-col items-center justify-center gap-3 text-[var(--text-muted)] font-mono">
            <div className="w-6 h-6 rounded-full border-2 border-[var(--text-muted)] border-t-[var(--text-primary)] animate-spin" />
            <p className="text-xs">Consolidando métricas del período...</p>
          </div>
        ) : data ? (
          <>
            {/* Selector de Pestañas Editorial: General vs Por Etiquetas */}
            <div className="atelier-enter flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div
                role="tablist"
                aria-label="Vistas de Analítica"
                className="inline-flex items-center p-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] self-start"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'general'}
                  onClick={() => setActiveTab('general')}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-mono transition-all cursor-pointer ${
                    activeTab === 'general'
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] font-semibold shadow-xs border border-[var(--border-hairline)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <BarChart3 className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>General</span>
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'tags'}
                  onClick={() => setActiveTab('tags')}
                  className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-mono transition-all cursor-pointer ${
                    activeTab === 'tags'
                      ? 'bg-[var(--surface)] text-[var(--text-primary)] font-semibold shadow-xs border border-[var(--border-hairline)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <TagIcon className="w-3.5 h-3.5" strokeWidth={1.75} />
                  <span>Por Etiquetas</span>
                  {unclassifiedMonthCount > 0 && (
                    <span
                      title={`${unclassifiedMonthCount} gastos sin clasificar en ${data.monthLabel}`}
                      className="px-1.5 py-0.5 rounded-full text-[10px] font-mono font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 tabular-nums"
                    >
                      {unclassifiedMonthCount}
                    </span>
                  )}
                </button>
              </div>

              <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                {data.monthLabel} · {data.kpis.transaccionesCount}{' '}
                {data.kpis.transaccionesCount === 1
                  ? 'movimiento'
                  : 'movimientos'}
              </span>
            </div>

            {activeTab === 'tags' ? (
              <TagAnalyticsTab
                selectedMonth={data.selectedMonth}
                monthLabel={data.monthLabel}
                source={data.tagAnalyticsSource}
                isDark={isDark}
              />
            ) : (
              <>
            {/* KPI Strip: 4 Cifras Monumentales del Mes */}
            <div className="atelier-enter-1 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
              {/* KPI 1: Gasto Total Mes */}
              <div className="hairline-card rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-2.5 transition-colors">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  Gasto del Mes
                </span>

                <div>
                  <div className="text-xl sm:text-2xl md:text-3xl font-semibold font-mono text-[var(--text-primary)] tabular-nums tracking-tight truncate">
                    {formatARS(data.kpis.totalGastoMes)}
                  </div>

                  {data.kpis.variacionPorcentual !== null && (
                    <div className="text-xs font-mono mt-1 flex items-center gap-1.5">
                      {data.kpis.variacionPorcentual > 0 ? (
                        <span className="inline-flex items-center text-rose-600 dark:text-rose-400 font-semibold tabular-nums">
                          <TrendingUp className="w-3 h-3 mr-0.5" strokeWidth={2} />
                          +{data.kpis.variacionPorcentual}%
                        </span>
                      ) : data.kpis.variacionPorcentual < 0 ? (
                        <span className="inline-flex items-center text-emerald-600 dark:text-emerald-400 font-semibold tabular-nums">
                          <TrendingDown className="w-3 h-3 mr-0.5" strokeWidth={2} />
                          {data.kpis.variacionPorcentual}%
                        </span>
                      ) : (
                        <span className="text-[var(--text-muted)]">0%</span>
                      )}
                      <span className="text-[var(--text-muted)] truncate">vs mes anterior</span>
                    </div>
                  )}
                </div>
              </div>

              {/* KPI 2: Paridad de Desembolso (Genérico 1..N usuarios) */}
              <div className="hairline-card rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-2.5 transition-colors">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  Paridad de Aporte
                </span>

                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs font-mono font-medium text-[var(--text-primary)] mb-1.5">
                    {contributions.map((u) => (
                      <span key={u.id} className="inline-flex items-center gap-1 truncate">
                        <span
                          className="w-1.5 h-1.5 rounded-full shrink-0"
                          style={{ backgroundColor: u.color }}
                        />
                        <span className="truncate">
                          {u.name}: {u.percentage}%
                        </span>
                      </span>
                    ))}
                  </div>

                  {/* Micro Barra Multicolor 1..N */}
                  <div className="w-full h-2 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex overflow-hidden">
                    {contributions.map((u) => (
                      <div
                        key={u.id}
                        className="h-full transition-all duration-500"
                        style={{
                          width: `${u.percentage}%`,
                          backgroundColor: u.color,
                        }}
                        title={`${u.name}: ${formatARS(u.total)}`}
                      />
                    ))}
                  </div>

                  <span className="text-[10px] font-mono text-[var(--text-muted)] mt-1.5 block truncate">
                    Participación por usuario registrado
                  </span>
                </div>
              </div>

              {/* KPI 3: Deuda Neta del Período */}
              <div className="hairline-card rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-2.5 transition-colors">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  Deuda del Período
                </span>

                <div>
                  <div className="text-xl sm:text-2xl md:text-3xl font-semibold font-mono text-[var(--text-primary)] tabular-nums tracking-tight truncate">
                    {formatARS(Math.abs(data.kpis.deudaGeneradaMes))}
                  </div>
                  <span className="text-xs font-mono text-[var(--text-secondary)] mt-1 block truncate">
                    {data.kpis.deudaGeneradaMes > 0
                      ? `A favor de ${data.kpis.aporteUserA.name}`
                      : data.kpis.deudaGeneradaMes < 0
                      ? `A favor de ${data.kpis.aporteUserB.name}`
                      : 'Paridad exacta este mes'}
                  </span>
                </div>
              </div>

              {/* KPI 4: Operaciones y Promedio */}
              <div className="hairline-card rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-2.5 transition-colors">
                <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                  Operaciones
                </span>

                <div>
                  <div className="text-xl sm:text-2xl md:text-3xl font-semibold font-mono text-[var(--text-primary)] tabular-nums tracking-tight truncate">
                    {data.kpis.transaccionesCount}
                  </div>
                  <span className="text-xs font-mono text-[var(--text-muted)] mt-1 block truncate">
                    Ticket promedio:{' '}
                    <strong className="text-[var(--text-primary)] font-medium">
                      {formatARS(
                        data.kpis.transaccionesCount > 0
                          ? Math.round(data.kpis.totalGastoMes / data.kpis.transaccionesCount)
                          : 0
                      )}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            {/* Grilla Principal de Gráficos (Command Center 2x2) */}
            <div className="atelier-enter-2 grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
              {/* Gráfico 1: Evolución Diaria Acumulada */}
              <div className="hairline-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between transition-colors">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-sm sm:text-base font-semibold font-mono uppercase tracking-wider text-[var(--text-primary)]">
                      Evolución Acumulada Diaria
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">Ritmo de consumo global de todos los gastos en {data.monthLabel}</p>
                  </div>
                </div>

                <div className="h-56 sm:h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.dailyTimeline} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <defs>
                        <linearGradient id="monthDailyAreaGradient" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={isDark ? '#F3F4F6' : '#0F172A'} stopOpacity={isDark ? 0.15 : 0.08} />
                          <stop offset="95%" stopColor={isDark ? '#F3F4F6' : '#0F172A'} stopOpacity={0.0} />
                        </linearGradient>
                      </defs>
                      <XAxis
                        dataKey="day"
                        stroke={isDark ? '#6B7280' : '#868C98'}
                        fontSize={11}
                        fontFamily="var(--font-geist-mono), monospace"
                        tickLine={false}
                        interval="preserveStartEnd"
                        axisLine={{ stroke: isDark ? '#22242E' : '#E4E5EA' }}
                        tickFormatter={(d) => `d${d}`}
                      />
                      <YAxis
                        stroke={isDark ? '#6B7280' : '#868C98'}
                        fontSize={11}
                        fontFamily="var(--font-geist-mono), monospace"
                        tickLine={false}
                        axisLine={{ stroke: isDark ? '#22242E' : '#E4E5EA' }}
                        tickFormatter={(val) => `$${(val / 1000).toFixed(0)}k`}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const p = payload[0].payload;
                            return (
                              <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] text-xs shadow-md space-y-1 font-mono">
                                <p className="font-semibold text-[var(--text-primary)]">{p.date}</p>
                                <p className="text-[var(--text-secondary)]">
                                  Día:{' '}
                                  <span className="font-bold text-[var(--text-primary)] tabular-nums">
                                    {formatARS(p.monto)}
                                  </span>{' '}
                                  ({p.count} txs)
                                </p>
                                <p className="text-[var(--text-muted)]">
                                  Acumulado:{' '}
                                  <span className="font-bold text-[var(--text-primary)] tabular-nums">
                                    {formatARS(p.acumulado)}
                                  </span>
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="acumulado"
                        stroke={isDark ? '#F3F4F6' : '#0F172A'}
                        strokeWidth={2}
                        fillOpacity={1}
                        fill="url(#monthDailyAreaGradient)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Gráfico 2: Cara a Cara - Quién Puso Más Plata (50/50 Crudo) */}
              <div className="hairline-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between transition-colors">
                <div className="space-y-3 mb-4">
                  <div>
                    <h2 className="text-sm sm:text-base font-semibold font-mono uppercase tracking-wider text-[var(--text-primary)]">
                      Cara a Cara: Quién Puso Más Plata
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Desembolso en crudo sobre gastos compartidos (50/50) en {data.monthLabel}
                    </p>
                  </div>

                  {/* Veredicto Rápido */}
                  {data.headToHead && (
                    <div className="p-2.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-sunken)] flex items-center justify-between gap-2 text-xs font-mono">
                      {data.headToHead.difference > 0 ? (
                        <>
                          <div className="flex items-center gap-1.5 text-[var(--text-secondary)]">
                            <Trophy className="w-3.5 h-3.5 text-amber-500" />
                            <span>
                              Líder del mes:{' '}
                              <strong className="text-[var(--text-primary)] font-bold">
                                {data.headToHead.leaderName}
                              </strong>
                            </span>
                          </div>
                          <span className="font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
                            +{formatARS(data.headToHead.difference)}
                          </span>
                        </>
                      ) : (
                        <span className="text-[var(--text-muted)] w-full text-center">
                          Aportes 50/50 exactamente igualados en {formatARS(data.headToHead.userA.rawPaid)}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="h-56 sm:h-64 w-full flex items-center justify-center">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={headToHeadData} margin={{ top: 10, right: 20, left: -10, bottom: 0 }}>
                      <XAxis
                        dataKey="name"
                        stroke={isDark ? '#6B7280' : '#868C98'}
                        fontSize={12}
                        fontFamily="var(--font-geist-mono), monospace"
                        tickLine={false}
                        axisLine={{ stroke: isDark ? '#22242E' : '#E4E5EA' }}
                      />
                      <YAxis
                        stroke={isDark ? '#6B7280' : '#868C98'}
                        fontSize={11}
                        fontFamily="var(--font-geist-mono), monospace"
                        tickLine={false}
                        axisLine={{ stroke: isDark ? '#22242E' : '#E4E5EA' }}
                        tickFormatter={(val) => `$${(val / 1000).toFixed(0)}k`}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const p = payload[0].payload;
                            return (
                              <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] text-xs shadow-md font-mono space-y-1">
                                <p className="font-semibold text-[var(--text-primary)]">{p.name}</p>
                                <p className="font-bold tabular-nums text-sm text-[var(--text-primary)]">
                                  {formatARS(p.rawPaid)}
                                </p>
                                <p className="text-[var(--text-secondary)] text-[11px]">
                                  {p.percentage}% del total compartido 50/50
                                </p>
                                {p.count > 0 && (
                                  <p className="text-[var(--text-muted)] text-[10px]">
                                    {p.count} {p.count === 1 ? 'pago realizado' : 'pagos realizados'}
                                  </p>
                                )}
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="rawPaid" radius={[6, 6, 0, 0]}>
                        {headToHeadData.map((entry, index) => (
                          <Cell key={`bar-${index}`} fill={entry.color} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Gráfico 3: Interacción con Agyke en el Tiempo (Genérico 1..N Líneas) */}
              <div className="lg:col-span-2 hairline-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Activity className="w-4 h-4 text-[var(--text-muted)]" />
                      <h2 className="text-sm sm:text-base font-semibold font-mono uppercase tracking-wider text-[var(--text-primary)]">
                        Interacción con Agyke en el Tiempo
                      </h2>
                    </div>
                    <p className="text-xs text-[var(--text-muted)] mt-0.5">
                      Volumen acumulado de dinero cargado por usuario registrado sin importar clasificación (días 1 al fin de mes)
                    </p>
                  </div>

                  {/* Leyenda con Totales Finales Acumulados (1..N usuarios) */}
                  {interactionSeries.length > 0 && (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-mono">
                      {interactionSeries.map((series) => (
                        <div key={series.id} className="flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full inline-block shrink-0"
                            style={{ backgroundColor: series.color }}
                          />
                          <span className="text-[var(--text-secondary)]">{series.name}:</span>
                          <span className="font-bold tabular-nums text-[var(--text-primary)]">
                            {formatARS(series.totalAccum)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="h-64 sm:h-72 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={interactionChartData} margin={{ top: 10, right: 15, left: -15, bottom: 0 }}>
                      <XAxis
                        dataKey="day"
                        stroke={isDark ? '#6B7280' : '#868C98'}
                        fontSize={11}
                        fontFamily="var(--font-geist-mono), monospace"
                        tickLine={false}
                        interval="preserveStartEnd"
                        axisLine={{ stroke: isDark ? '#22242E' : '#E4E5EA' }}
                        tickFormatter={(d) => `d${d}`}
                      />
                      <YAxis
                        stroke={isDark ? '#6B7280' : '#868C98'}
                        fontSize={11}
                        fontFamily="var(--font-geist-mono), monospace"
                        tickLine={false}
                        axisLine={{ stroke: isDark ? '#22242E' : '#E4E5EA' }}
                        tickFormatter={(val) => `$${(val / 1000).toFixed(0)}k`}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const raw = payload[0].payload?.__raw as AnalyticsInteractionTimelineItem | undefined;
                            if (!raw) return null;
                            return (
                              <div className="p-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] text-xs shadow-lg space-y-2 font-mono">
                                <p className="font-semibold text-[var(--text-primary)] border-b border-[var(--border-hairline)] pb-1">
                                  {raw.date}
                                </p>
                                {interactionSeries.map((series) => {
                                  const stats = raw.byUser?.[series.id] || { accum: 0, daily: 0, count: 0 };
                                  return (
                                    <div key={series.id} className="space-y-0.5">
                                      <div className="flex items-center justify-between gap-4">
                                        <span
                                          className="flex items-center gap-1.5 font-medium"
                                          style={{ color: series.color }}
                                        >
                                          <span className="w-2 h-2 rounded-full bg-current inline-block" />
                                          {series.name}:
                                        </span>
                                        <span className="font-bold tabular-nums text-[var(--text-primary)]">
                                          {formatARS(stats.accum)}
                                        </span>
                                      </div>
                                      <p className="text-[10px] text-[var(--text-muted)] pl-3.5">
                                        Carga del día: +{formatARS(stats.daily)} ({stats.count}{' '}
                                        {stats.count === 1 ? 'movimiento' : 'movimientos'})
                                      </p>
                                    </div>
                                  );
                                })}
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      {interactionSeries.map((series) => (
                        <Line
                          key={series.id}
                          type="monotone"
                          dataKey={series.dataKey}
                          name={series.name}
                          stroke={series.color}
                          strokeWidth={2.5}
                          dot={false}
                          activeDot={{ r: 5 }}
                        />
                      ))}
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Gráficos de Tarta (Donut) Genéricos por Usuario Registrado */}
              <div className="lg:col-span-2">
                <UserClassificationGrid
                  breakdowns={data.classificationByUser || []}
                  subtitle={`Distribución contable en ${data.monthLabel}`}
                  title="Por Clasificación · Por Usuario"
                  description={`Desglose individual de cada usuario registrado durante ${data.monthLabel}`}
                />
              </div>

              {/* Gráfico 4: Intensidad por Día de la Semana */}
              <div className="lg:col-span-2 hairline-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between transition-colors">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-sm sm:text-base font-semibold font-mono uppercase tracking-wider text-[var(--text-primary)]">
                      Intensidad Semanal
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">Gasto total acumulado por día de la semana (Lunes a Domingo)</p>
                  </div>
                </div>

                <div className="h-56 sm:h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.dayOfWeekIntensity} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                      <XAxis
                        dataKey="dayName"
                        stroke={isDark ? '#6B7280' : '#868C98'}
                        fontSize={11}
                        fontFamily="var(--font-geist-mono), monospace"
                        tickLine={false}
                        axisLine={{ stroke: isDark ? '#22242E' : '#E4E5EA' }}
                        tickFormatter={(name) => name.slice(0, 3)}
                      />
                      <YAxis
                        stroke={isDark ? '#6B7280' : '#868C98'}
                        fontSize={11}
                        fontFamily="var(--font-geist-mono), monospace"
                        tickLine={false}
                        axisLine={{ stroke: isDark ? '#22242E' : '#E4E5EA' }}
                        tickFormatter={(val) => `$${(val / 1000).toFixed(0)}k`}
                      />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const p = payload[0].payload;
                            return (
                              <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] text-xs shadow-md font-mono">
                                <p className="font-semibold text-[var(--text-primary)]">{p.dayName}</p>
                                <p className="font-bold tabular-nums text-sm mt-0.5 text-[var(--text-primary)]">
                                  {formatARS(p.total)}
                                </p>
                                <p className="text-[var(--text-muted)] text-[11px] mt-0.5">
                                  {p.count} compras en este día
                                </p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Bar dataKey="total" fill={isDark ? '#60A5FA' : '#3B82F6'} radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
            </div>

            {/* Top 5 Gastos del Mes */}
            {data.topExpenses.length > 0 && (
              <div className="hairline-card rounded-2xl p-5 sm:p-6 transition-colors">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h2 className="text-sm sm:text-base font-semibold font-mono uppercase tracking-wider text-[var(--text-primary)]">
                      Mayores Gastos del Mes
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">Top 5 transacciones de mayor volumen en {data.monthLabel}</p>
                  </div>
                </div>

                <div className="divide-y divide-[var(--border-hairline)]">
                  {data.topExpenses.map((tx, idx) => (
                    <div key={tx.id} className="py-3 flex items-center justify-between gap-3 first:pt-0 last:pb-0 hover:bg-[var(--surface-subtle)]/40 transition-colors px-2 rounded-lg">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="w-5 h-5 rounded border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-muted)] font-mono text-[11px] font-semibold flex items-center justify-center shrink-0">
                          {idx + 1}
                        </span>
                        <UserAvatar name={tx.userName} size="sm" />
                        <div className="min-w-0">
                          <p className="text-xs sm:text-sm font-medium text-[var(--text-primary)] truncate">{tx.concept}</p>
                          <p className="text-[10px] font-mono text-[var(--text-muted)]">
                            {tx.userName} · {tx.date}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <BadgeClassification classification={tx.classification as ClassificationType} />
                        <span className="text-xs sm:text-sm font-semibold font-mono text-[var(--text-primary)] tabular-nums">
                          {formatARS(tx.amount)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
              </>
            )}
          </>
        ) : null}
      </main>

      {/* Floating Bottom Dock for Mobile */}
      <MobileBottomDock />
    </div>
  );
}
