'use client';

import React, { useMemo, useState } from 'react';
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { TrendingUp } from 'lucide-react';
import {
  buildClassificationBreakdownByUser,
  resolveUserDisplayName,
} from '@/shared/services/classification-breakdown';
import type { Transaction, User } from '../types/database';
import { useTheme } from './ThemeToggle';
import { UserClassificationGrid } from './UserClassificationGrid';

interface AnalyticsSectionProps {
  transactions: Transaction[];
  users?: User[];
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

  // Lista ordenada de usuarios para el filtro de Evolución Acumulada
  const userFilterOptions = useMemo(() => {
    const map = new Map<string, string>();
    users.forEach((u) => {
      map.set(u.id, resolveUserDisplayName(u));
    });
    transactions.forEach((tx) => {
      if (tx.user_id && !map.has(tx.user_id)) {
        map.set(tx.user_id, resolveUserDisplayName(tx.users));
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [users, transactions]);

  const effectiveSelectedUserId =
    selectedUserId === 'ALL' || userFilterOptions.some((u) => u.id === selectedUserId)
      ? selectedUserId
      : 'ALL';

  const filteredTransactions = useMemo(() => {
    if (effectiveSelectedUserId === 'ALL') return transactions;
    return transactions.filter((tx) => tx.user_id === effectiveSelectedUserId);
  }, [transactions, effectiveSelectedUserId]);

  const activeUserName = useMemo(() => {
    if (effectiveSelectedUserId === 'ALL') return null;
    return userFilterOptions.find((u) => u.id === effectiveSelectedUserId)?.name || null;
  }, [effectiveSelectedUserId, userFilterOptions]);

  // Total acumulado para el filtro activo
  const totalSpent = useMemo(() => {
    return filteredTransactions.reduce((acc, tx) => acc + Number(tx.amount), 0);
  }, [filteredTransactions]);

  // Datos temporales para el AreaChart
  const timelineData = useMemo(() => {
    if (!filteredTransactions.length) return [];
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
  }, [filteredTransactions]);

  // Estadísticas del AreaChart
  const areaStats = useMemo(() => {
    if (!filteredTransactions.length) return { max: 0, avg: 0 };
    const amounts = filteredTransactions.map((t) => Number(t.amount));
    const max = Math.max(...amounts);
    const avg = Math.round(totalSpent / filteredTransactions.length);
    return { max, avg };
  }, [filteredTransactions, totalSpent]);

  return (
    <div className="space-y-6">
      {/* Gráfico de Evolución Temporal (Ancho Completo + Filtro por Usuario) */}
      <div className="hairline-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between transition-colors">
        <div>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <TrendingUp className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
              <div>
                <h3 className="text-sm sm:text-base font-semibold font-mono uppercase tracking-wider text-[var(--text-primary)]">
                  Evolución Acumulada{activeUserName ? ` · ${activeUserName}` : ''}
                </h3>
                <p className="text-xs text-[var(--text-muted)]">
                  {activeUserName
                    ? `Historial de volumen contable registrado por ${activeUserName}`
                    : 'Historial de volumen contable consumido entre todos los usuarios'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              {userFilterOptions.length > 0 && (
                <div
                  role="group"
                  aria-label="Filtrar evolución por usuario"
                  className="inline-flex items-center gap-1 p-0.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] overflow-x-auto max-w-full"
                >
                  <button
                    type="button"
                    onClick={() => setSelectedUserId('ALL')}
                    className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-all whitespace-nowrap cursor-pointer ${
                      effectiveSelectedUserId === 'ALL'
                        ? 'bg-[var(--surface)] text-[var(--text-primary)] font-semibold shadow-sm border border-[var(--border-hairline)]'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    Todos
                  </button>
                  {userFilterOptions.map((u) => {
                    const active = effectiveSelectedUserId === u.id;
                    return (
                      <button
                        key={u.id}
                        type="button"
                        onClick={() => setSelectedUserId(u.id)}
                        className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-all whitespace-nowrap cursor-pointer ${
                          active
                            ? 'bg-[var(--surface)] text-[var(--text-primary)] font-semibold shadow-sm border border-[var(--border-hairline)]'
                            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {u.name}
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

          <div className="h-52 sm:h-60 w-full">
            {timelineData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-xs font-mono text-[var(--text-muted)]">
                Sin datos suficientes para graficar
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timelineData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="editorialAreaGradient" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={isDark ? '#F3F4F6' : '#0F172A'} stopOpacity={isDark ? 0.15 : 0.08} />
                      <stop offset="95%" stopColor={isDark ? '#F3F4F6' : '#0F172A'} stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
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
                    tickFormatter={(val) => `$${(val / 1000).toFixed(0)}k`}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const d = payload[0].payload;
                        return (
                          <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] text-xs shadow-md space-y-1 font-mono">
                            <p className="font-semibold text-[var(--text-primary)]">
                              {d.date} · {d.concepto}
                            </p>
                            <p className="text-[11px] text-[var(--text-muted)]">
                              Registrado por: <span className="text-[var(--text-secondary)] font-medium">{d.usuario}</span>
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
                    stroke={isDark ? '#F3F4F6' : '#0F172A'}
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#editorialAreaGradient)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Tira de 3 Métricas Rápidas */}
        {timelineData.length > 0 && (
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
