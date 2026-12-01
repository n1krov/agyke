'use client';

import React, { useMemo, useState } from 'react';
import { ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { PieChart as PieIcon } from 'lucide-react';
import type { ClassificationType, UserClassificationBreakdown } from '../types/database';
import { UserAvatar } from './UserAvatar';
import { useTheme } from './ThemeToggle';

interface UserClassificationDonutCardProps {
  breakdown: UserClassificationBreakdown;
  subtitle?: string;
}

const formatARS = (val: number) =>
  new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    maximumFractionDigits: val % 1 === 0 ? 0 : 2,
  }).format(val);

export const UserClassificationDonutCard: React.FC<UserClassificationDonutCardProps> = ({
  breakdown,
  subtitle = 'Distribución por clasificación',
}) => {
  const [activeIndex, setActiveIndex] = useState<number | null>(null);
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  const sliceColors: Record<ClassificationType, string> = useMemo(
    () => ({
      '50': isDark ? '#60A5FA' : '#2563EB',
      '100': isDark ? '#34D399' : '#059669',
      '-100': isDark ? '#F87171' : '#DC2626',
      '0': isDark ? '#9CA3AF' : '#64748B',
    }),
    [isDark]
  );

  const chartItems = useMemo(
    () =>
      breakdown.items.map((item) => ({
        ...item,
        color: sliceColors[item.key] || '#60A5FA',
      })),
    [breakdown.items, sliceColors]
  );

  const activeItem =
    activeIndex !== null && chartItems[activeIndex] ? chartItems[activeIndex] : null;

  return (
    <div className="hairline-card rounded-2xl p-5 sm:p-6 flex flex-col justify-between transition-colors">
      <div>
        {/* Card Header with User Identity */}
        <div className="flex items-center justify-between gap-3 mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <UserAvatar name={breakdown.displayName} id={breakdown.userId} size="sm" />
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-semibold font-mono tracking-tight text-[var(--text-primary)] truncate">
                {breakdown.displayName}
              </h3>
              <p className="text-xs text-[var(--text-muted)] truncate">{subtitle}</p>
            </div>
          </div>

          <span className="shrink-0 text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-muted)]">
            {chartItems.length === 0
              ? 'Sin movs'
              : `${chartItems.length} ${chartItems.length === 1 ? 'tipo' : 'tipos'}`}
          </span>
        </div>

        {chartItems.length === 0 ? (
          <div className="h-56 w-full flex flex-col items-center justify-center text-xs font-mono text-[var(--text-muted)] gap-2 text-center px-4">
            <PieIcon className="w-6 h-6 opacity-30" strokeWidth={1.5} />
            <span>Sin movimientos registrados para {breakdown.displayName}</span>
          </div>
        ) : (
          <div className="flex flex-col">
            {/* Donut Container with Independent Centered Gauge */}
            <div className="relative h-44 w-full flex items-center justify-center my-1">
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none z-10 px-4">
                {activeItem ? (
                  <div className="flex flex-col items-center justify-center text-center">
                    <span className="text-[10px] font-mono font-bold tracking-tight text-[var(--text-primary)] uppercase truncate max-w-[118px]">
                      {activeItem.name}
                    </span>
                    <span className="text-sm sm:text-base font-bold font-mono text-[var(--text-primary)] tabular-nums leading-tight mt-0.5">
                      {formatARS(activeItem.value)}
                    </span>
                    <span className="text-[10px] font-mono font-medium text-[var(--text-muted)] mt-0.5">
                      {activeItem.percentage}% ({activeItem.count}{' '}
                      {activeItem.count === 1 ? 'tx' : 'txs'})
                    </span>
                  </div>
                ) : (
                  <div className="flex flex-col items-center justify-center text-center">
                    <span className="text-[9px] font-mono uppercase tracking-widest text-[var(--text-muted)] truncate max-w-[110px]">
                      Total
                    </span>
                    <span className="text-sm sm:text-base font-bold font-mono text-[var(--text-primary)] tabular-nums leading-tight mt-0.5">
                      {formatARS(breakdown.totalAmount)}
                    </span>
                    <span className="text-[10px] font-mono text-[var(--text-muted)] mt-0.5">
                      {breakdown.transactionsCount}{' '}
                      {breakdown.transactionsCount === 1 ? 'mov' : 'movs'}
                    </span>
                  </div>
                )}
              </div>

              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={chartItems}
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={70}
                    paddingAngle={3}
                    dataKey="value"
                    onMouseEnter={(_: unknown, index: number) => setActiveIndex(index)}
                    onMouseLeave={() => setActiveIndex(null)}
                    onClick={(_: unknown, index: number) =>
                      setActiveIndex((prev) => (prev === index ? null : index))
                    }
                    cursor="pointer"
                  >
                    {chartItems.map((entry) => (
                      <Cell
                        key={`cell-${breakdown.userId}-${entry.key}`}
                        fill={entry.color}
                        stroke="var(--surface)"
                        strokeWidth={2}
                        className="transition-opacity hover:opacity-80"
                      />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
            </div>

            {/* Interactive Legend with Unambiguous Per-User Context */}
            <div className="space-y-1.5 mt-2 pt-3 border-t border-[var(--border-hairline)]">
              {chartItems.map((item, index) => {
                const isHovered = activeIndex === index;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onMouseEnter={() => setActiveIndex(index)}
                    onMouseLeave={() => setActiveIndex(null)}
                    onClick={() => setActiveIndex(activeIndex === index ? null : index)}
                    className={`w-full min-h-[44px] flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg border transition-all text-xs font-mono cursor-pointer text-left ${
                      isHovered
                        ? 'border-[var(--border-hover)] bg-[var(--surface-subtle)]'
                        : 'border-transparent hover:bg-[var(--surface-subtle)]/50'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2 h-2 rounded-full shrink-0"
                        style={{ backgroundColor: item.color }}
                      />
                      <div className="min-w-0">
                        <span className="block text-[var(--text-primary)] font-medium leading-tight truncate">
                          {item.name}
                        </span>
                        <span className="block text-[10px] text-[var(--text-muted)] leading-tight truncate mt-0.5">
                          {item.contextHint}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="font-semibold text-[var(--text-primary)] tabular-nums">
                        {formatARS(item.value)}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-muted)] tabular-nums min-w-[36px] text-center">
                        {item.percentage}%
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
