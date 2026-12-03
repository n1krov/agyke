'use client';

import React, { useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  LineChart,
  Line,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import {
  buildClassificationBreakdownByUser,
  buildComparativeCumulativeTimeline,
  resolveUserDisplayName,
} from '@/shared/services/classification-breakdown';
import type {
  ComparativeCumulativePoint,
  Transaction,
  User,
} from '../types/database';
import { useTheme } from './ThemeToggle';
import { UserClassificationGrid } from './UserClassificationGrid';

const USER_SERIES_DARK = ['#60A5FA', '#34D399', '#FBBF24', '#A78BFA', '#FB7185', '#22D3EE'];
const USER_SERIES_LIGHT = ['#2563EB', '#059669', '#D97706', '#7C3AED', '#E11D48', '#0891B2'];

interface AnalyticsSectionProps {
  transactions: Transaction[];
  users?: User[];
}

interface ComparativeFlatRow {
  dateKey: string;
  dateLabel: string;
  __raw: ComparativeCumulativePoint;
  [seriesKey: string]: number | string | ComparativeCumulativePoint;
}

interface SingleUserTimelinePoint {
  date: string;
  monto: number;
  acumulado: number;
  concepto: string;
  usuario: string;
}

function formatYAxisCompact(val: number): string {
  if (!Number.isFinite(val)) return '$0';
  if (Math.abs(val) >= 1_000_000) {
    return `$${(val / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(val) >= 1_000) {
    return `$${(val / 1_000).toFixed(0)}k`;
  }
  return `$${val.toFixed(0)}`;
}

export const AnalyticsSection: React.FC<AnalyticsSectionProps> = ({
  transactions,
  users = [],
}) => {
  const [selectedUserId, setSelectedUserId] = useState<string>('ALL');
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  // Desglose genérico por usuario registrado (1..N)
  const classificationByUser = useMemo(
    () => buildClassificationBreakdownByUser(users, transactions),
    [users, transactions]
  );

  // Serie comparativa multi-usuario (1..N) para vista "Todos"
  const comparativeData = useMemo(
    () => buildComparativeCumulativeTimeline(users, transactions),
    [users, transactions]
  );

  const palette = isDark ? USER_SERIES_DARK : USER_SERIES_LIGHT;

  // Lista ordenada de usuarios con color consistente
  const userSeriesList = useMemo(() => {
    return comparativeData.users.map((u, idx) => ({
      ...u,
      dataKey: `u_${u.id}`,
      color: palette[idx % palette.length],
    }));
  }, [comparativeData.users, palette]);

  const effectiveSelectedUserId =
    selectedUserId === 'ALL' || userSeriesList.some((u) => u.id === selectedUserId)
      ? selectedUserId
      : 'ALL';

  const isAllMode = effectiveSelectedUserId === 'ALL';

  const activeUserSeries = useMemo(() => {
    if (isAllMode) return null;
    return userSeriesList.find((u) => u.id === effectiveSelectedUserId) || null;
  }, [isAllMode, userSeriesList, effectiveSelectedUserId]);

  const filteredTransactions = useMemo(() => {
    if (isAllMode) return transactions;
    return transactions.filter((tx) => tx.user_id === effectiveSelectedUserId);
  }, [transactions, isAllMode, effectiveSelectedUserId]);

  // Datos aplanados para el LineChart comparativo (vista "Todos")
  const comparativeChartRows = useMemo<ComparativeFlatRow[]>(() => {
    return comparativeData.points.map((point) => {
      const row: ComparativeFlatRow = {
        dateKey: point.dateKey,
        dateLabel: point.dateLabel,
        __raw: point,
      };
      for (const series of userSeriesList) {
        row[series.dataKey] = point.byUser[series.id]?.accum ?? 0;
      }
      return row;
    });
  }, [comparativeData.points, userSeriesList]);

  // Total acumulado para los KPIs inferiores (combinado en "Todos" o individual)
  const totalSpent = useMemo(() => {
    return filteredTransactions.reduce((acc, tx) => acc + Number(tx.amount), 0);
  }, [filteredTransactions]);

  // Datos temporales individuales para el AreaChart (vista por usuario)
  const singleUserTimelineData = useMemo<SingleUserTimelinePoint[]>(() => {
    if (isAllMode || !filteredTransactions.length) return [];
    const sorted = [...filteredTransactions].sort(
      (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
    );

    let runningTotal = 0;
    return sorted.map((tx) => {
      runningTotal += Number(tx.amount);
      const d = new Date(tx.created_at);
      return {
        date: d.toLocaleDateString('es-AR', { day: '2-digit', month: 'short' }),
        monto: Number(tx.amount),
        acumulado: runningTotal,
        concepto: tx.concept || 'Gasto',
        usuario: resolveUserDisplayName(tx.users),
      };
    });
  }, [isAllMode, filteredTransactions]);

  // Estadísticas del cuadro (combinadas en "Todos" o filtradas por usuario)
  const areaStats = useMemo(() => {
    if (!filteredTransactions.length) return { max: 0, avg: 0 };
    const amounts = filteredTransactions.map((t) => Number(t.amount));
    const max = Math.max(...amounts);
    const avg = Math.round(totalSpent / filteredTransactions.length);
    return { max, avg };
  }, [filteredTransactions, totalSpent]);

  const singleUserColor = activeUserSeries?.color || (isDark ? '#F3F4F6' : '#0F172A');
  const hasChartData = isAllMode
    ? comparativeChartRows.length > 0 && userSeriesList.length > 0
    : singleUserTimelineData.length > 0;

  return (
    <div className="space-y-6">
      {/* Gráfico de Evolución Acumulada (Comparativo multi-línea en Todos + Vista Individual) */}
      <div className="hairline-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between transition-colors">
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--text-secondary)] shrink-0" strokeWidth={1.75} />
              <div>
                <h3 className="text-sm sm:text-base font-semibold font-mono uppercase tracking-wider text-[var(--text-primary)]">
                  Evolución Acumulada{activeUserSeries ? ` · ${activeUserSeries.name}` : ''}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {activeUserSeries
                    ? `Historial de volumen contable registrado por ${activeUserSeries.name}`
                    : 'Comparativa de volumen cargado en Agyke por cada usuario a lo largo del tiempo'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {userSeriesList.length > 0 && (
                <div
                  role="group"
                  aria-label="Filtrar evolución por usuario"
                  className="inline-flex items-center gap-1 p-0.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] overflow-x-auto max-w-full"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedUserId('ALL')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-all whitespace-nowrap cursor-pointer ${
                      isAllMode
                        ? 'bg-[var(--surface)] text-[var(--text-primary)] font-semibold shadow-sm border border-[var(--border-hairline)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Todos
                  </button>
                  {userSeriesList.map((u) => {
                    const active = effectiveSelectedUserId === u.id;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setSelectedUserId(u.id)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-mono transition-all whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[var(--surface)] text-[var(--text-primary)] font-semibold shadow-sm border border-[var(--border-hairline)]'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: u.color }}
                        />
                        <span>{u.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}

              <span className="text-[10px] font-mono uppercase tracking-wider px-2 py-1 rounded border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                {filteredTransactions.length} registros
              </span>
            </div>
          </div>

          {/* Leyenda Comparativa Interactiva (solo en vista "Todos") */}
          {isAllMode && userSeriesList.length > 0 && comparativeChartRows.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 mb-4">
              {userSeriesList.map((series) => (
                <button
                  key={series.id}
                  type="button"
                  onClick={() => setSelectedUserId(series.id)}
                  title={`Ver detalle individual de ${series.name}`}
                  className="inline-flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--border-hover)] hover:bg-[var(--surface)] transition-colors text-xs font-mono cursor-pointer"
                >
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: series.color }}
                  />
                  <span className="font-semibold text-[var(--text-primary)]">
                    {series.name}
                  </span>
                  <span className="text-[var(--text-primary)] font-semibold tabular-nums">
                    ${series.totalAccum.toLocaleString('es-AR')}
                  </span>
                  <span className="text-[10px] text-[var(--text-muted)] tabular-nums">
                    ({series.totalCount} {series.totalCount === 1 ? 'carga' : 'cargas'} · {series.percentage}%)
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="h-56 sm:h-64 w-full">
            {!hasChartData ? (
              <div className="h-full flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
                Sin datos suficientes para graficar
              </div>
            ) : isAllMode ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart
                  data={comparativeChartRows}
                  margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={isDark ? '#1F2330' : '#ECEEF3'}
                  />
                  <XAxis
                    dataKey="dateLabel"
                    stroke={isDark ? '#6B7280' : '#868C98'}
                    fontSize={11}
                    fontFamily="var(--font-geist-mono), monospace"
                    tickLine={false}
                    interval="preserveStartEnd"
                    axisLine={{ stroke: isDark ? '#22242E' : '#E4E5EA' }}
                  />
                  <YAxis
                    stroke={isDark ? '#6B7280' : '#868C98'}
                    fontSize={11}
                    fontFamily="var(--font-geist-mono), monospace"
                    tickLine={false}
                    axisLine={{ stroke: isDark ? '#22242E' : '#E4E5EA' }}
                    tickFormatter={formatYAxisCompact}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const flatRow = payload[0].payload as ComparativeFlatRow;
                      const rawPoint = flatRow.__raw;

                      const rankedRows = userSeriesList
                        .map((series) => {
                          const slot = rawPoint.byUser[series.id] ?? {
                            accum: 0,
                            daily: 0,
                            count: 0,
                            cumCount: 0,
                          };
                          return {
                            ...series,
                            ...slot,
                          };
                        })
                        .sort((a, b) => b.accum - a.accum);

                      const hasGap = rankedRows.length >= 2;
                      const gapAmount = hasGap
                        ? Math.round(Math.abs(rankedRows[0].accum - rankedRows[1].accum) * 100) / 100
                        : 0;

                      return (
                        <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] text-xs shadow-lg space-y-2 font-mono min-w-[215px]">
                          <div className="flex items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-1.5">
                            <span className="font-semibold text-[var(--text-primary)]">
                              {rawPoint.dateLabel}
                            </span>
                            <span className="text-[10px] text-[var(--text-muted)]">
                              Acumulado en Agyke
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            {rankedRows.map((row) => (
                              <div key={row.id} className="space-y-0.5">
                                <div className="flex items-center justify-between gap-4">
                                  <span className="inline-flex items-center gap-1.5 text-[var(--text-secondary)]">
                                    <span
                                      className="w-2 h-2 rounded-full shrink-0"
                                      style={{ backgroundColor: row.color }}
                                    />
                                    <span className="font-medium text-[var(--text-primary)]">
                                      {row.name}
                                    </span>
                                  </span>
                                  <span className="font-bold text-[var(--text-primary)] tabular-nums">
                                    ${row.accum.toLocaleString('es-AR')}
                                  </span>
                                </div>
                                {row.daily > 0 && (
                                  <div className="text-[10px] text-[var(--text-muted)] pl-3.5 tabular-nums">
                                    +${row.daily.toLocaleString('es-AR')} ese día ({row.count}{' '}
                                    {row.count === 1 ? 'carga' : 'cargas'})
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>

                          {hasGap && (
                            <div className="pt-1.5 border-t border-[var(--border-hairline)] text-[10px] text-[var(--text-muted)] flex items-center justify-between gap-2">
                              <span>Brecha:</span>
                              <span className="font-semibold text-[var(--text-secondary)] tabular-nums">
                                {gapAmount === 0
                                  ? 'Empate exacto'
                                  : `$${gapAmount.toLocaleString('es-AR')} · ${rankedRows[0].name}`}
                              </span>
                            </div>
                          )}
                        </div>
                      );
                    }}
                  />
                  {userSeriesList.map((series) => (
                    <Line
                      key={series.id}
                      type="monotone"
                      dataKey={series.dataKey}
                      name={series.name}
                      stroke={series.color}
                      strokeWidth={2.25}
                      dot={comparativeChartRows.length <= 6 ? { r: 3.5, fill: series.color, strokeWidth: 0 } : false}
                      activeDot={{ r: 5, strokeWidth: 2, stroke: isDark ? '#0B0F19' : '#FFFFFF' }}
                    />
                  ))}
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart
                  data={singleUserTimelineData}
                  margin={{ top: 10, right: 12, left: -16, bottom: 0 }}
                >
                  <defs>
                    <linearGradient id="editorialUserAreaGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={singleUserColor} stopOpacity={isDark ? 0.25 : 0.16} />
                      <stop offset="95%" stopColor={singleUserColor} stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid
                    strokeDasharray="3 3"
                    vertical={false}
                    stroke={isDark ? '#1F2330' : '#ECEEF3'}
                  />
                  <XAxis
                    dataKey="date"
                    stroke={isDark ? '#6B7280' : '#868C98'}
                    fontSize={11}
                    fontFamily="var(--font-geist-mono), monospace"
                    tickLine={false}
                    interval="preserveStartEnd"
                    axisLine={{ stroke: isDark ? '#22242E' : '#E4E5EA' }}
                  />
                  <YAxis
                    stroke={isDark ? '#6B7280' : '#868C98'}
                    fontSize={11}
                    fontFamily="var(--font-geist-mono), monospace"
                    tickLine={false}
                    axisLine={{ stroke: isDark ? '#22242E' : '#E4E5EA' }}
                    tickFormatter={formatYAxisCompact}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const d = payload[0].payload as SingleUserTimelinePoint;
                        return (
                          <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] text-xs shadow-md space-y-1 font-mono">
                            <p className="font-semibold text-[var(--text-primary)]">
                              {d.date} · {d.concepto}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Registrado por:{' '}
                              <span className="text-[var(--text-secondary)] font-medium">{d.usuario}</span>
                            </p>
                            <p className="text-[var(--text-secondary)]">
                              Importe:{' '}
                              <span className="font-bold text-[var(--text-primary)] tabular-nums">
                                ${d.monto.toLocaleString('es-AR')}
                              </span>
                            </p>
                            <p className="text-[var(--text-muted)]">
                              Acumulado:{' '}
                              <span className="font-bold text-[var(--text-primary)] tabular-nums">
                                ${d.acumulado.toLocaleString('es-AR')}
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
                    stroke={singleUserColor}
                    strokeWidth={2.25}
                    fillOpacity={1}
                    fill="url(#editorialUserAreaGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Tira de 3 Métricas Rápidas */}
        {filteredTransactions.length > 0 && (
          <div className="grid grid-cols-3 gap-2 sm:gap-3 mt-4 pt-4 border-t border-[var(--border-hairline)]">
            <div className="p-2 sm:p-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)]">
              <span className="block text-[10px] uppercase font-mono tracking-wider text-[var(--text-muted)] truncate">
                Total
              </span>
              <span className="text-xs sm:text-sm font-semibold font-mono text-[var(--text-primary)] tabular-nums mt-0.5 block truncate">
                ${totalSpent.toLocaleString('es-AR')}
              </span>
            </div>
            <div className="p-2 sm:p-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)]">
              <span className="block text-[10px] uppercase font-mono tracking-wider text-[var(--text-muted)] truncate">
                Promedio
              </span>
              <span className="text-xs sm:text-sm font-semibold font-mono text-[var(--text-primary)] tabular-nums mt-0.5 block truncate">
                ${areaStats.avg.toLocaleString('es-AR')}
              </span>
            </div>
            <div className="p-2 sm:p-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)]">
              <span className="block text-[10px] uppercase font-mono tracking-wider text-[var(--text-muted)] truncate">
                Mayor
              </span>
              <span className="text-xs sm:text-sm font-semibold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5 block truncate">
                ${areaStats.max.toLocaleString('es-AR')}
              </span>
            </div>
          </div>
        )}
      </div>

      {/* Gráficos de Tarta (Donut) Genéricos por Usuario Registrado */}
      <UserClassificationGrid
        breakdowns={classificationByUser}
        subtitle="Distribución histórica por clasificación"
        title="Por Clasificación · Por Usuario"
        description="Cada tarta refleja las clasificaciones desde la perspectiva del usuario que registró cada gasto"
      />
    </div>
  );
};
