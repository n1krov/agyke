'use client';

import React from 'react';
import { PieChart as PieIcon } from 'lucide-react';
import type { UserClassificationBreakdown } from '../types/database';
import { UserClassificationDonutCard } from './UserClassificationDonutCard';

interface UserClassificationGridProps {
  breakdowns: UserClassificationBreakdown[];
  subtitle?: string;
  title?: string;
  description?: string;
}

export const UserClassificationGrid: React.FC<UserClassificationGridProps> = ({
  breakdowns,
  subtitle = 'Distribución por clasificación',
  title = 'Por Clasificación · Por Usuario',
  description = 'Desglose individual de cada usuario registrado en Agyke',
}) => {
  const gridClass =
    breakdowns.length <= 1
      ? 'grid-cols-1 max-w-xl'
      : breakdowns.length === 2
        ? 'grid-cols-1 lg:grid-cols-2 gap-6'
        : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6';

  return (
    <section aria-label={title} className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 px-0.5">
        <div className="flex items-center gap-2">
          <PieIcon className="w-4 h-4 text-[var(--text-secondary)]" strokeWidth={1.75} />
          <div>
            <h2 className="text-sm sm:text-base font-semibold font-mono uppercase tracking-wider text-[var(--text-primary)]">
              {title}
            </h2>
            <p className="text-xs text-[var(--text-muted)]">{description}</p>
          </div>
        </div>
        <span className="self-start sm:self-auto text-[10px] font-mono uppercase tracking-wider px-2 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-muted)]">
          {breakdowns.length} {breakdowns.length === 1 ? 'usuario' : 'usuarios'}
        </span>
      </div>

      {breakdowns.length === 0 ? (
        <div className="hairline-card rounded-2xl p-8 flex flex-col items-center justify-center text-xs font-mono text-[var(--text-muted)] gap-2">
          <PieIcon className="w-6 h-6 opacity-30" strokeWidth={1.5} />
          <span>No hay usuarios registrados para mostrar distribución por clasificación</span>
        </div>
      ) : (
        <div className={`grid ${gridClass} items-stretch`}>
          {breakdowns.map((breakdown) => (
            <UserClassificationDonutCard
              key={breakdown.userId}
              breakdown={breakdown}
              subtitle={subtitle}
            />
          ))}
        </div>
      )}
    </section>
  );
};
