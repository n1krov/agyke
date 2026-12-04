'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  ReferenceLine,
  Tooltip,
  ResponsiveContainer,
  Cell,
} from 'recharts';
import {
  ArrowUpRight,
  CheckCircle2,
  Flame,
  Info,
  Layers,
  Tag as TagIcon,
  TrendingDown,
  TrendingUp,
  Users as UsersIcon,
} from 'lucide-react';
import { buildClassifierHref } from '@/shared/services/expense-classifier';
import {
  buildTagAnalyticsSnapshot,
  type AntExpenseQuadrant,
  type TagAnalyticsScope,
  type TagRankingItem,
} from '@/shared/services/tag-analytics';
import type {
  AnalyticsTagSource,
  TagColorToken,
} from '../../types/database';
import { TagBadge } from '../TagBadge';
import { UserAvatar } from '../UserAvatar';

interface TagAnalyticsTabProps {
  selectedMonth: string;
  monthLabel: string;
  source?: AnalyticsTagSource;
  isDark: boolean;
}

const TAG_HEX_LIGHT: Record<TagColorToken, string> = {
  slate: '#64748B',
  indigo: '#4F46E5',
  emerald: '#059669',
  amber: '#D97706',
  rose: '#E11D48',
  cyan: '#0891B2',
  violet: '#7C3AED',
};

const TAG_HEX_DARK: Record<TagColorToken, string> = {
  slate: '#94A3B8',
  indigo: '#818CF8',
  emerald: '#34D399',
  amber: '#FBBF24',
  rose: '#FB7185',
  cyan: '#22D3EE',
  violet: '#A78BFA',
};

const QUADRANT_META: Record<
  AntExpenseQuadrant,
  { label: string; shortHint: string; pillClass: string }
> = {
  ant_expense: {
    label: 'Gasto Hormiga',
    shortHint: 'Alta frecuencia · ticket bajo',
    pillClass:
      'bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30',
  },
  critical: {
    label: 'Rubro Crítico',
    shortHint: 'Alta frecuencia · ticket alto',
    pillClass:
      'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30',
  },
  big_ticket: {
    label: 'Compra Grande',
    shortHint: 'Baja frecuencia · ticket alto',
    pillClass:
      'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border-indigo-500/30',
  },
  low_impact: {
    label: 'Menor Impacto',
    shortHint: 'Baja frecuencia · ticket bajo',
    pillClass:
      'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-500/25',
  },
};

function formatARS(val: number): string {
  return `$ ${val.toLocaleString('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  })}`;
}

function formatCompactAxis(val: number): string {
  if (!Number.isFinite(val)) return '$0';
  if (Math.abs(val) >= 1_000_000) {
    return `$${(val / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(val) >= 1_000) {
    return `$${Math.round(val / 1_000)}k`;
  }
  return `$${Math.round(val)}`;
}

function renderAntExpenseTooltipCard(item: TagRankingItem) {
  const qMeta = QUADRANT_META[item.quadrant];
  return (
    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] px-3.5 py-2.5 shadow-lg text-xs font-mono space-y-1.5 max-w-[240px]">
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold text-[var(--text-primary)] truncate">
          #{item.name}
        </span>
        <span
          className={`px-1.5 py-0.5 rounded text-[10px] border shrink-0 ${qMeta.pillClass}`}
        >
          {qMeta.label}
        </span>
      </div>
      <div className="space-y-0.5 text-[11px] tabular-nums">
        <div className="flex items-center justify-between gap-4">
          <span className="text-[var(--text-muted)]">Total mes:</span>
          <span className="font-semibold text-[var(--text-primary)]">
            {formatARS(item.total)} ({item.shareOfMonthPct}%)
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[var(--text-muted)]">Frecuencia:</span>
          <span className="text-[var(--text-primary)]">
            {item.count} {item.count === 1 ? 'compra' : 'compras'}
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-[var(--text-muted)]">Ticket prom.:</span>
          <span className="text-[var(--text-primary)]">
            {formatARS(item.avgTicket)}
          </span>
        </div>
      </div>
    </div>
  );
}

export const TagAnalyticsTab: React.FC<TagAnalyticsTabProps> = ({
  selectedMonth,
  monthLabel,
  source,
  isDark,
}) => {
  const [scope, setScope] = useState<TagAnalyticsScope>({ type: 'ALL' });
  const [highlightedTagId, setHighlightedTagId] = useState<string | null>(null);

  const effectiveScope: TagAnalyticsScope = useMemo(() => {
    if (scope.type !== 'USER') return scope;
    const exists = (source?.users || []).some((u) => u.id === scope.userId);
    return exists ? scope : { type: 'ALL' };
  }, [scope, source]);

  const snapshot = useMemo(() => {
    return buildTagAnalyticsSnapshot({
      tags: source?.tags || [],
      currentTransactions: source?.currentTransactions || [],
      previousTransactions: source?.previousTransactions || [],
      scope: effectiveScope,
    });
  }, [source, effectiveScope]);

  const hexPalette = isDark ? TAG_HEX_DARK : TAG_HEX_LIGHT;
  const axisTickColor = isDark ? '#9CA3AF' : '#6B7280';
  const gridStrokeColor = isDark ? '#22242E' : '#E4E5EA';
  const refStrokeColor = isDark ? '#525866' : '#9CA3AF';

  const classifierHref = buildClassifierHref(selectedMonth);

  const maxBarAmount = useMemo(() => {
    const maxTag = snapshot.ranking[0]?.total ?? 0;
    return Math.max(maxTag, snapshot.coverage.unclassifiedAmount, 1);
  }, [snapshot]);

  const unclassifiedSharePct = useMemo(() => {
    if (snapshot.coverage.totalAmount <= 0) return 0;
    return (
      Math.round(
        (snapshot.coverage.unclassifiedAmount / snapshot.coverage.totalAmount) *
          1000
      ) / 10
    );
  }, [snapshot.coverage]);

  const antExpensesTotal = useMemo(
    () => snapshot.antExpenses.reduce((acc, item) => acc + item.total, 0),
    [snapshot.antExpenses]
  );

  const scatterMaxCount = useMemo(() => {
    if (snapshot.ranking.length === 0) return 5;
    const maxC = Math.max(...snapshot.ranking.map((r) => r.count));
    return Math.max(maxC + 1, Math.ceil(snapshot.frequencyThreshold) + 1);
  }, [snapshot.ranking, snapshot.frequencyThreshold]);

  const scopeLabel = useMemo(() => {
    if (effectiveScope.type === 'ALL') return 'Todos los gastos';
    if (effectiveScope.type === 'SHARED_50') return 'Solo compartidos 50/50';
    const user = (source?.users || []).find(
      (u) => u.id === effectiveScope.userId
    );
    return user ? `Pagados por ${user.displayName}` : 'Por usuario';
  }, [effectiveScope, source]);

  const coverageBarColor =
    snapshot.coverage.amountCoveragePct >= 100
      ? 'bg-emerald-500'
      : snapshot.coverage.amountCoveragePct >= 80
        ? 'bg-indigo-500'
        : 'bg-amber-500';

  const users = source?.users || [];

  return (
    <div className="space-y-6">
      {/* Barra de Filtro Rápido de Alcance (Todos / Solo 50/50 / Por Usuario 1..N) */}
      <div className="hairline-card rounded-2xl p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 touch-pan-x">
          <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] mr-1 shrink-0">
            Alcance:
          </span>

          <button
            type="button"
            onClick={() => {
              setScope({ type: 'ALL' });
              setHighlightedTagId(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-all whitespace-nowrap cursor-pointer ${
              effectiveScope.type === 'ALL'
                ? 'bg-[var(--brand-accent)] text-[var(--canvas)] font-semibold shadow-xs'
                : 'bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Todos
          </button>

          <button
            type="button"
            onClick={() => {
              setScope({ type: 'SHARED_50' });
              setHighlightedTagId(null);
            }}
            className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-all whitespace-nowrap cursor-pointer ${
              effectiveScope.type === 'SHARED_50'
                ? 'bg-[var(--brand-accent)] text-[var(--canvas)] font-semibold shadow-xs'
                : 'bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Solo 50/50
          </button>

          {users.length > 0 && (
            <>
              <span className="h-4 w-px bg-[var(--border-hairline)] mx-1 shrink-0" />
              <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] inline-flex items-center gap-1 shrink-0 mr-0.5">
                <UsersIcon className="w-3 h-3" />
              </span>
              {users.map((u) => {
                const active =
                  effectiveScope.type === 'USER' &&
                  effectiveScope.userId === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() => {
                      setScope(
                        active ? { type: 'ALL' } : { type: 'USER', userId: u.id }
                      );
                      setHighlightedTagId(null);
                    }}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-mono transition-all whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[var(--brand-accent)] text-[var(--canvas)] font-semibold shadow-xs'
                        : 'bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <UserAvatar name={u.displayName} size="sm" />
                    <span>{u.displayName}</span>
                  </button>
                );
              })}
            </>
          )}
        </div>

        <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0">
          {scopeLabel} · {monthLabel}
        </span>
      </div>

      {/* Tira Superior: Cobertura de Clasificación + Rubro #1 + Alerta */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-5">
        {/* Card de Cobertura de Clasificación */}
        <div className="lg:col-span-6 hairline-card rounded-2xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start justify-between gap-3">
            <div>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] block">
                Cobertura de Clasificación
              </span>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="text-2xl sm:text-3xl font-semibold font-mono text-[var(--text-primary)] tabular-nums">
                  {snapshot.coverage.amountCoveragePct.toLocaleString('es-AR')}%
                </span>
                <span className="text-xs font-mono text-[var(--text-muted)]">
                  del gasto etiquetado
                </span>
              </div>
            </div>

            {snapshot.coverage.unclassifiedCount > 0 ? (
              <Link
                href={classifierHref}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-mono font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/20 transition-colors shrink-0"
              >
                <Layers className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>
                  Clasificar {snapshot.coverage.unclassifiedCount}
                </span>
                <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={2} />
              </Link>
            ) : snapshot.coverage.totalCount > 0 ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25 shrink-0">
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span>Al día</span>
              </span>
            ) : null}
          </div>

          <div className="space-y-2">
            <div className="w-full h-2 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${coverageBarColor}`}
                style={{
                  width: `${Math.min(100, Math.max(0, snapshot.coverage.amountCoveragePct))}%`,
                }}
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
              <span>
                {formatARS(snapshot.coverage.classifiedAmount)} de{' '}
                {formatARS(snapshot.coverage.totalAmount)}
              </span>
              <span>
                {snapshot.coverage.classifiedCount}/
                {snapshot.coverage.totalCount} movimientos etiquetados
              </span>
            </div>
          </div>
        </div>

        {/* KPI Rubro Principal del Mes */}
        <div className="lg:col-span-3 hairline-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
            Rubro Principal
          </span>

          {snapshot.topTag ? (
            <div className="space-y-1.5">
              <TagBadge
                name={snapshot.topTag.name}
                color={snapshot.topTag.color}
                size="sm"
              />
              <div className="text-xl sm:text-2xl font-semibold font-mono text-[var(--text-primary)] tabular-nums">
                {formatARS(snapshot.topTag.total)}
              </div>
              <p className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                {snapshot.topTag.shareOfMonthPct}% del mes ·{' '}
                {snapshot.topTag.count}{' '}
                {snapshot.topTag.count === 1 ? 'compra' : 'compras'}
              </p>
            </div>
          ) : (
            <div className="text-xs font-mono text-[var(--text-muted)]">
              Sin etiquetas clasificadas en este alcance.
            </div>
          )}
        </div>

        {/* KPI Gastos Hormiga / Mayor Suba MoM */}
        <div className="lg:col-span-3 hairline-card rounded-2xl p-5 flex flex-col justify-between gap-3">
          {snapshot.antExpenses.length > 0 ? (
            <>
              <span className="text-[11px] font-mono uppercase tracking-wider text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                <Flame className="w-3.5 h-3.5" strokeWidth={2} />
                Gastos Hormiga
              </span>
              <div className="space-y-1">
                <div className="text-xl sm:text-2xl font-semibold font-mono text-[var(--text-primary)] tabular-nums">
                  {formatARS(antExpensesTotal)}
                </div>
                <p className="text-[11px] font-mono text-[var(--text-muted)]">
                  {snapshot.antExpenses.length}{' '}
                  {snapshot.antExpenses.length === 1 ? 'rubro' : 'rubros'}:{' '}
                  <strong className="text-[var(--text-primary)]">
                    #{snapshot.antExpenses[0].name}
                  </strong>
                  {snapshot.antExpenses.length > 1
                    ? ` +${snapshot.antExpenses.length - 1}`
                    : ''}
                </p>
              </div>
            </>
          ) : snapshot.biggestIncreaseTag ? (
            <>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                Mayor Suba vs. Mes Ant.
              </span>
              <div className="space-y-1.5">
                <TagBadge
                  name={snapshot.biggestIncreaseTag.name}
                  color={snapshot.biggestIncreaseTag.color}
                  size="sm"
                />
                <div className="text-xl sm:text-2xl font-semibold font-mono text-rose-600 dark:text-rose-400 tabular-nums">
                  +{snapshot.biggestIncreaseTag.momVariationPct}%
                </div>
                <p className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                  +{formatARS(snapshot.biggestIncreaseTag.momDeltaAmount)} vs
                  mes anterior
                </p>
              </div>
            </>
          ) : (
            <>
              <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                Etiquetas Activas
              </span>
              <div className="space-y-1">
                <div className="text-xl sm:text-2xl font-semibold font-mono text-[var(--text-primary)] tabular-nums">
                  {snapshot.ranking.length}
                </div>
                <p className="text-[11px] font-mono text-[var(--text-muted)]">
                  Sin fugas hormiga ni subas fuertes detectadas
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Estado Vacío Global cuando no hay gastos o falta clasificar todo el mes */}
      {snapshot.coverage.totalCount === 0 ? (
        <div className="hairline-card rounded-2xl p-10 text-center space-y-2">
          <TagIcon
            className="w-6 h-6 text-[var(--text-muted)] mx-auto"
            strokeWidth={1.5}
          />
          <p className="text-sm font-mono font-semibold text-[var(--text-primary)]">
            Sin gastos registrados en {monthLabel} ({scopeLabel})
          </p>
          <p className="text-xs text-[var(--text-muted)]">
            Probá cambiando el alcance o seleccionando otro mes en el navegador
            superior.
          </p>
        </div>
      ) : snapshot.ranking.length === 0 ? (
        <div className="hairline-card rounded-2xl p-8 sm:p-10 text-center space-y-4">
          <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
            <Layers className="w-5 h-5" strokeWidth={1.75} />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm sm:text-base font-mono font-semibold text-[var(--text-primary)]">
              Todavía no hay gastos clasificados en {monthLabel}
            </h3>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
              Hay{' '}
              <strong>
                {snapshot.coverage.unclassifiedCount} gastos (
                {formatARS(snapshot.coverage.unclassifiedAmount)})
              </strong>{' '}
              sin etiqueta en este alcance. Clasificalos en segundos desde el
              mazo de tarjetas para activar el ranking y el detector de gastos
              hormiga.
            </p>
          </div>
          <Link
            href={classifierHref}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--brand-accent)] text-[var(--canvas)] text-xs font-mono font-semibold hover:opacity-90 transition-opacity"
          >
            <span>Clasificar gastos de {monthLabel}</span>
            <ArrowUpRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      ) : (
        /* Grilla Principal: Ranking por Etiqueta + Detector de Gastos Hormiga */
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 sm:gap-6">
          {/* BLOQUE 1: Ranking por Etiqueta + Variación MoM + Fila Sin Clasificar */}
          <section className="xl:col-span-7 hairline-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 className="text-sm font-semibold font-mono uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2">
                    <TagIcon
                      className="w-4 h-4 text-[var(--text-secondary)]"
                      strokeWidth={1.75}
                    />
                    Ranking por Etiqueta
                  </h2>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5">
                    Desglose del gasto en {monthLabel} y variación frente al mes
                    anterior ({scopeLabel.toLowerCase()})
                  </p>
                </div>

                <span className="text-[11px] font-mono text-[var(--text-muted)] shrink-0 tabular-nums">
                  {snapshot.ranking.length}{' '}
                  {snapshot.ranking.length === 1 ? 'etiqueta' : 'etiquetas'}
                </span>
              </div>

              <div className="space-y-3">
                {snapshot.ranking.map((item, idx) => {
                  const barWidthPct = Math.max(
                    3,
                    Math.round((item.total / maxBarAmount) * 100)
                  );
                  const barHex = hexPalette[item.color] || hexPalette.slate;
                  const isHighlighted = highlightedTagId === item.tagId;
                  const isDimmed =
                    highlightedTagId !== null && !isHighlighted;

                  return (
                    <div
                      key={item.tagId}
                      onMouseEnter={() => setHighlightedTagId(item.tagId)}
                      onMouseLeave={() => setHighlightedTagId(null)}
                      onClick={() =>
                        setHighlightedTagId((curr) =>
                          curr === item.tagId ? null : item.tagId
                        )
                      }
                      className={`p-3 rounded-xl border transition-all cursor-pointer ${
                        isHighlighted
                          ? 'border-[var(--text-primary)] bg-[var(--surface-subtle)]/80 shadow-xs'
                          : 'border-[var(--border-hairline)] bg-[var(--surface)] hover:border-[var(--border-hover)]'
                      } ${isDimmed ? 'opacity-65' : 'opacity-100'}`}
                    >
                      {/* Fila Superior: Posición + Badge + MoM + Monto */}
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2 min-w-0 flex-wrap">
                          <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums w-5">
                            #{idx + 1}
                          </span>
                          <TagBadge
                            name={item.name}
                            color={item.color}
                            size="xs"
                          />

                          {item.quadrant === 'ant_expense' && (
                            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                              <Flame className="w-2.5 h-2.5" />
                              Hormiga
                            </span>
                          )}

                          {/* Badge MoM */}
                          {item.isNewComparedToPrev ? (
                            <span className="px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 border border-indigo-500/25">
                              Nuevo
                            </span>
                          ) : item.momVariationPct !== null ? (
                            <span
                              className={`inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono font-semibold tabular-nums ${
                                item.momVariationPct > 0
                                  ? 'bg-rose-500/10 text-rose-600 dark:text-rose-400'
                                  : item.momVariationPct < 0
                                    ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                                    : 'bg-[var(--surface-subtle)] text-[var(--text-muted)]'
                              }`}
                            >
                              {item.momVariationPct > 0 ? (
                                <TrendingUp className="w-2.5 h-2.5" />
                              ) : item.momVariationPct < 0 ? (
                                <TrendingDown className="w-2.5 h-2.5" />
                              ) : null}
                              {item.momVariationPct > 0 ? '+' : ''}
                              {item.momVariationPct}%
                            </span>
                          ) : null}
                        </div>

                        <div className="flex items-baseline gap-2 font-mono tabular-nums shrink-0">
                          <span className="text-sm font-semibold text-[var(--text-primary)]">
                            {formatARS(item.total)}
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)] w-11 text-right">
                            {item.shareOfMonthPct}%
                          </span>
                        </div>
                      </div>

                      {/* Barra Horizontal Proporcional */}
                      <div className="mt-2 h-2 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{
                            width: `${barWidthPct}%`,
                            backgroundColor: barHex,
                          }}
                        />
                      </div>

                      {/* Metadatos: Frecuencia, Ticket Promedio y Mes Anterior */}
                      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                        <span>
                          {item.count}{' '}
                          {item.count === 1 ? 'compra' : 'compras'} · prom.{' '}
                          {formatARS(item.avgTicket)}
                        </span>
                        {item.prevTotal > 0 && (
                          <span>Mes ant.: {formatARS(item.prevTotal)}</span>
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Fila Condicional: Sin Clasificar */}
                {snapshot.coverage.unclassifiedCount > 0 && (
                  <div className="p-3 rounded-xl border border-dashed border-amber-500/40 bg-amber-500/5 space-y-2">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
                          <Layers className="w-3 h-3" />
                          Sin clasificar
                        </span>
                        <Link
                          href={classifierHref}
                          className="inline-flex items-center gap-0.5 text-[11px] font-mono font-semibold text-amber-700 dark:text-amber-300 hover:underline"
                        >
                          <span>Clasificar ahora</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </Link>
                      </div>

                      <div className="flex items-baseline gap-2 font-mono tabular-nums">
                        <span className="text-sm font-semibold text-[var(--text-primary)]">
                          {formatARS(snapshot.coverage.unclassifiedAmount)}
                        </span>
                        <span className="text-[11px] text-[var(--text-muted)] w-11 text-right">
                          {unclassifiedSharePct}%
                        </span>
                      </div>
                    </div>

                    <div className="h-2 w-full rounded-full bg-amber-500/15 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-amber-500/75"
                        style={{
                          width: `${Math.max(
                            3,
                            Math.round(
                              (snapshot.coverage.unclassifiedAmount /
                                maxBarAmount) *
                                100
                            )
                          )}%`,
                        }}
                      />
                    </div>

                    <div className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                      {snapshot.coverage.unclassifiedCount}{' '}
                      {snapshot.coverage.unclassifiedCount === 1
                        ? 'movimiento pendiente'
                        : 'movimientos pendientes'}{' '}
                      de etiquetar en {monthLabel}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Nota de Transparencia Multi-Etiqueta N:M */}
            {snapshot.coverage.multiTagTxCount > 0 && (
              <div className="pt-3 border-t border-[var(--border-hairline)] flex items-start gap-2 text-[11px] font-mono text-[var(--text-muted)]">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  {snapshot.coverage.multiTagTxCount}{' '}
                  {snapshot.coverage.multiTagTxCount === 1
                    ? 'gasto tiene'
                    : 'gastos tienen'}{' '}
                  múltiples etiquetas asignadas y su monto se refleja en cada
                  rubro correspondiente.
                </span>
              </div>
            )}
          </section>

          {/* BLOQUE 2: Detector de Gastos Hormiga (Frecuencia vs. Ticket Promedio) */}
          <section className="xl:col-span-5 hairline-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4">
            <div className="space-y-4">
              <div>
                <h2 className="text-sm font-semibold font-mono uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2">
                  <Flame
                    className="w-4 h-4 text-amber-600 dark:text-amber-400"
                    strokeWidth={1.75}
                  />
                  Detector de Gastos Hormiga
                </h2>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Frecuencia (compras) vs. ticket promedio · tamaño = monto total
                </p>
              </div>

              {/* ScatterChart Recharts */}
              <div className="w-full h-[270px] sm:h-[290px]">
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart
                    margin={{ top: 14, right: 16, bottom: 16, left: 0 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke={gridStrokeColor}
                    />
                    <XAxis
                      type="number"
                      dataKey="count"
                      name="Compras"
                      allowDecimals={false}
                      domain={[0, scatterMaxCount]}
                      tick={{
                        fill: axisTickColor,
                        fontSize: 11,
                        fontFamily: 'var(--font-geist-mono), monospace',
                      }}
                      tickLine={false}
                      axisLine={{ stroke: gridStrokeColor }}
                      label={{
                        value: 'Cantidad de compras →',
                        position: 'insideBottom',
                        offset: -10,
                        fill: axisTickColor,
                        fontSize: 10,
                      }}
                    />
                    <YAxis
                      type="number"
                      dataKey="avgTicket"
                      name="Ticket promedio"
                      tickFormatter={formatCompactAxis}
                      width={54}
                      tick={{
                        fill: axisTickColor,
                        fontSize: 11,
                        fontFamily: 'var(--font-geist-mono), monospace',
                      }}
                      tickLine={false}
                      axisLine={{ stroke: gridStrokeColor }}
                    />
                    <ZAxis
                      type="number"
                      dataKey="total"
                      range={[85, 420]}
                      name="Total"
                    />
                    <ReferenceLine
                      x={snapshot.frequencyThreshold}
                      stroke={refStrokeColor}
                      strokeDasharray="4 4"
                    />
                    <ReferenceLine
                      y={snapshot.avgTicketThreshold}
                      stroke={refStrokeColor}
                      strokeDasharray="4 4"
                    />
                    <Tooltip
                      cursor={{ strokeDasharray: '3 3', stroke: refStrokeColor }}
                      content={({ active, payload }) => {
                        if (!active || !payload || payload.length === 0) {
                          return null;
                        }
                        const item = payload[0]?.payload as
                          | TagRankingItem
                          | undefined;
                        if (!item) return null;
                        return renderAntExpenseTooltipCard(item);
                      }}
                    />
                    <Scatter
                      data={snapshot.ranking}
                      onMouseEnter={(_: unknown, index: number) => {
                        const item = snapshot.ranking[index];
                        if (item) setHighlightedTagId(item.tagId);
                      }}
                      onMouseLeave={() => setHighlightedTagId(null)}
                      onClick={(_: unknown, index: number) => {
                        const item = snapshot.ranking[index];
                        if (item) {
                          setHighlightedTagId((curr) =>
                            curr === item.tagId ? null : item.tagId
                          );
                        }
                      }}
                    >
                      {snapshot.ranking.map((entry) => {
                        const fillHex =
                          hexPalette[entry.color] || hexPalette.slate;
                        const isHighlighted = highlightedTagId === entry.tagId;
                        const isDimmed =
                          highlightedTagId !== null && !isHighlighted;
                        return (
                          <Cell
                            key={entry.tagId}
                            fill={fillHex}
                            fillOpacity={isDimmed ? 0.25 : 0.82}
                            stroke={
                              isHighlighted
                                ? isDark
                                  ? '#F8FAFC'
                                  : '#0F172A'
                                : fillHex
                            }
                            strokeWidth={isHighlighted ? 2.5 : 1.5}
                            className="cursor-pointer"
                          />
                        );
                      })}
                    </Scatter>
                  </ScatterChart>
                </ResponsiveContainer>
              </div>

              {/* Leyenda de los 4 Cuadrantes */}
              <div className="grid grid-cols-2 gap-2 text-[10px] font-mono">
                {(
                  [
                    'ant_expense',
                    'critical',
                    'big_ticket',
                    'low_impact',
                  ] as AntExpenseQuadrant[]
                ).map((qKey) => {
                  const meta = QUADRANT_META[qKey];
                  return (
                    <div
                      key={qKey}
                      className="p-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/60"
                    >
                      <span
                        className={`inline-block px-1.5 py-0.5 rounded border font-semibold ${meta.pillClass}`}
                      >
                        {meta.label}
                      </span>
                      <span className="block text-[var(--text-muted)] mt-1">
                        {meta.shortHint}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Resumen Accionable de Gastos Hormiga Detectados */}
            <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
              {snapshot.antExpenses.length > 0 ? (
                <>
                  <div className="flex items-center justify-between text-[11px] font-mono">
                    <span className="font-semibold text-amber-700 dark:text-amber-300 uppercase tracking-wider">
                      Fugas frecuentes detectadas
                    </span>
                    <span className="text-[var(--text-muted)] tabular-nums">
                      Umbral ≥ {snapshot.frequencyThreshold} compras
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    {snapshot.antExpenses.map((item) => (
                      <button
                        key={item.tagId}
                        type="button"
                        onMouseEnter={() => setHighlightedTagId(item.tagId)}
                        onMouseLeave={() => setHighlightedTagId(null)}
                        onClick={() =>
                          setHighlightedTagId((curr) =>
                            curr === item.tagId ? null : item.tagId
                          )
                        }
                        className={`w-full text-left px-3 py-2 rounded-lg border transition-colors flex items-center justify-between gap-2 text-xs font-mono cursor-pointer ${
                          highlightedTagId === item.tagId
                            ? 'border-amber-500 bg-amber-500/15'
                            : 'border-amber-500/30 bg-amber-500/5 hover:bg-amber-500/10'
                        }`}
                      >
                        <div className="min-w-0">
                          <span className="font-semibold text-[var(--text-primary)] block truncate">
                            #{item.name}
                          </span>
                          <span className="text-[11px] text-[var(--text-muted)] tabular-nums">
                            {item.count} compras × {formatARS(item.avgTicket)}
                          </span>
                        </div>
                        <span className="font-semibold text-[var(--text-primary)] tabular-nums shrink-0">
                          {formatARS(item.total)}
                        </span>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <div className="p-3 rounded-xl border border-emerald-500/25 bg-emerald-500/5 text-xs font-mono text-emerald-700 dark:text-emerald-400 flex items-center gap-2">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>
                    Sin gastos hormiga marcados en {monthLabel} (mediana:{' '}
                    {formatARS(snapshot.avgTicketThreshold)} / compra).
                  </span>
                </div>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
