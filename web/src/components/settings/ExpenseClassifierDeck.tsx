'use client';

import React, { useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Hash,
  History,
  Layers,
  Plus,
  SkipForward,
  ArrowUpRight,
  Clock,
} from 'lucide-react';
import {
  formatMonthLabels,
  getAdjacentMonthKey,
  getCurrentMonthKey,
  type LedgerPeriodSelection,
} from '@/shared/lib/ledger-period';
import {
  buildClassifierQueue,
  summarizeUnclassifiedPeriods,
  toggleTagSelection,
} from '@/shared/services/expense-classifier';
import type { Tag, Transaction } from '../../types/database';
import { UserAvatar } from '../UserAvatar';
import { BadgeClassification } from '../BadgeClassification';
import { TAG_COLOR_STYLES } from '../TagBadge';
import { getUserDisplayName } from '../../lib/user-display';
import { CreateTagModal } from './CreateTagModal';

interface ExpenseClassifierDeckProps {
  unclassifiedTransactions: Transaction[];
  loadingTransactions: boolean;
  tags: Tag[];
  initialPeriod: LedgerPeriodSelection;
  onTransactionClassified: (transactionId: string, assignedTags: Tag[]) => void;
  onTagCreated: (newTag: Tag) => void;
}

type CardTransitionState = 'idle' | 'confirm' | 'skip';

export const ExpenseClassifierDeck: React.FC<ExpenseClassifierDeckProps> = ({
  unclassifiedTransactions,
  loadingTransactions,
  tags,
  initialPeriod,
  onTransactionClassified,
  onTagCreated,
}) => {
  const [currentMonthKey] = useState<string>(() => getCurrentMonthKey());
  const [selectedPeriod, setSelectedPeriod] =
    useState<LedgerPeriodSelection>(initialPeriod);
  const [skippedIds, setSkippedIds] = useState<string[]>([]);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [sessionClassifiedCount, setSessionClassifiedCount] =
    useState<number>(0);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [cardTransition, setCardTransition] =
    useState<CardTransitionState>('idle');
  const [error, setError] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState<boolean>(false);

  const periodSummary = useMemo(
    () =>
      summarizeUnclassifiedPeriods(
        unclassifiedTransactions,
        selectedPeriod,
        currentMonthKey
      ),
    [unclassifiedTransactions, selectedPeriod, currentMonthKey]
  );

  const effectivePeriod: LedgerPeriodSelection = useMemo(() => {
    if (selectedPeriod === 'ALL') return 'ALL';
    if (periodSummary.months.some((m) => m.key === selectedPeriod)) {
      return selectedPeriod;
    }
    return currentMonthKey;
  }, [selectedPeriod, periodSummary.months, currentMonthKey]);

  const isAllHistory = effectivePeriod === 'ALL';

  const prevMonthKey = useMemo(() => {
    if (isAllHistory) return null;
    return getAdjacentMonthKey(periodSummary.months, effectivePeriod, 'prev');
  }, [isAllHistory, periodSummary.months, effectivePeriod]);

  const nextMonthKey = useMemo(() => {
    if (isAllHistory) return null;
    return getAdjacentMonthKey(periodSummary.months, effectivePeriod, 'next');
  }, [isAllHistory, periodSummary.months, effectivePeriod]);

  const activePeriodLabels = useMemo(() => {
    if (isAllHistory) {
      return {
        shortLabel: 'Todos los meses',
        longLabel: 'todos los meses',
      };
    }
    return formatMonthLabels(effectivePeriod);
  }, [isAllHistory, effectivePeriod]);

  const queue = useMemo(
    () =>
      buildClassifierQueue(
        unclassifiedTransactions,
        effectivePeriod,
        skippedIds
      ),
    [unclassifiedTransactions, effectivePeriod, skippedIds]
  );

  const latestPendingOtherMonth = useMemo(() => {
    return (
      periodSummary.months.find(
        (m) => m.count > 0 && m.key !== effectivePeriod
      ) || null
    );
  }, [periodSummary.months, effectivePeriod]);

  const activeTx = queue[0] ?? null;
  const nextTx = queue[1] ?? null;
  const thirdTx = queue[2] ?? null;

  const totalForProgress = sessionClassifiedCount + queue.length;
  const progressPercent =
    totalForProgress > 0
      ? Math.round((sessionClassifiedCount / totalForProgress) * 100)
      : 100;

  const handleChangePeriod = (nextPeriod: LedgerPeriodSelection) => {
    setSelectedPeriod(nextPeriod);
    setSelectedTagIds([]);
    setSkippedIds([]);
    setError(null);
  };

  const handleToggleTag = (tagId: string) => {
    if (submitting || cardTransition !== 'idle') return;
    setError(null);
    setSelectedTagIds((prev) => toggleTagSelection(prev, tagId));
  };

  const handleTagModalCreated = (newTag: Tag) => {
    onTagCreated(newTag);
    setSelectedTagIds((prev) =>
      prev.includes(newTag.id) ? prev : [...prev, newTag.id]
    );
    setError(null);
  };

  const handleSkipCard = () => {
    if (!activeTx || queue.length <= 1 || submitting || cardTransition !== 'idle') {
      return;
    }
    const txId = activeTx.id;
    setError(null);
    setCardTransition('skip');
    setTimeout(() => {
      setSkippedIds((prev) => [...prev.filter((id) => id !== txId), txId]);
      setSelectedTagIds([]);
      setCardTransition('idle');
    }, 170);
  };

  const handleConfirmCard = async () => {
    if (
      !activeTx ||
      selectedTagIds.length === 0 ||
      submitting ||
      cardTransition !== 'idle'
    ) {
      return;
    }

    const txId = activeTx.id;
    const tagIdsToAssign = [...selectedTagIds];

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch(`/api/transactions/${txId}/tags`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tagIds: tagIdsToAssign }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error || 'No se pudieron asignar las etiquetas al gasto.'
        );
      }

      const assignedTags: Tag[] = data.tags || [];
      setCardTransition('confirm');

      setTimeout(() => {
        onTransactionClassified(txId, assignedTags);
        setSkippedIds((prev) => prev.filter((id) => id !== txId));
        setSelectedTagIds([]);
        setSessionClassifiedCount((prev) => prev + 1);
        setCardTransition('idle');
        setSubmitting(false);
      }, 190);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Error al confirmar la clasificación del gasto.'
      );
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Cabecera de Control y Filtro por Mes / Todos */}
      <div className="hairline-card rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <h2 className="text-sm sm:text-base font-semibold font-mono uppercase tracking-wider text-[var(--text-primary)] flex items-center gap-2">
              <Layers
                className="w-4 h-4 text-[var(--text-secondary)] shrink-0"
                strokeWidth={1.75}
              />
              Clasificar Gastos por Etiquetas
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              Asigná una o más etiquetas a cada gasto pendiente y confirmá para
              pasar a la siguiente tarjeta
            </p>
          </div>

          {/* Navegador de Mes + Toggle Todos */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-0.5">
              <button
                type="button"
                onClick={() => prevMonthKey && handleChangePeriod(prevMonthKey)}
                disabled={isAllHistory || !prevMonthKey}
                aria-label="Mes anterior"
                title="Mes anterior"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <ChevronLeft className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>

              <div className="relative inline-flex items-center gap-1.5 px-2">
                <Calendar
                  className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 pointer-events-none"
                  strokeWidth={1.75}
                />
                <select
                  aria-label="Filtrar gastos sin clasificar por mes"
                  value={isAllHistory ? '' : effectivePeriod}
                  onChange={(e) => {
                    const val = e.target.value;
                    if (val) handleChangePeriod(val);
                  }}
                  className="bg-transparent text-xs font-mono font-semibold text-[var(--text-primary)] focus:outline-none cursor-pointer pr-1 py-1"
                >
                  {isAllHistory && (
                    <option
                      value=""
                      disabled
                      className="bg-[var(--surface)] text-[var(--text-muted)]"
                    >
                      Elegir mes...
                    </option>
                  )}
                  {periodSummary.months.map((m) => (
                    <option
                      key={m.key}
                      value={m.key}
                      className="bg-[var(--surface)] text-[var(--text-primary)]"
                    >
                      {m.shortLabel} ({m.count})
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() => nextMonthKey && handleChangePeriod(nextMonthKey)}
                disabled={isAllHistory || !nextMonthKey}
                aria-label="Mes siguiente"
                title="Mes siguiente"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface)] transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
              >
                <ChevronRight className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            </div>

            <button
              type="button"
              onClick={() =>
                handleChangePeriod(isAllHistory ? currentMonthKey : 'ALL')
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono transition-all whitespace-nowrap cursor-pointer ${
                isAllHistory
                  ? 'bg-[var(--brand-accent)] text-[var(--canvas)] font-semibold shadow-sm'
                  : 'bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)]'
              }`}
            >
              <History className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Todos ({periodSummary.totalUnclassified})</span>
            </button>

            {effectivePeriod !== currentMonthKey && (
              <button
                type="button"
                onClick={() => handleChangePeriod(currentMonthKey)}
                className="px-2.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
              >
                Mes actual
              </button>
            )}
          </div>
        </div>

        {/* Resumen y Barra de Progreso */}
        <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
            <div className="flex items-center gap-2 text-[var(--text-secondary)] tabular-nums">
              <span>
                Pendientes en{' '}
                <strong className="text-[var(--text-primary)]">
                  {activePeriodLabels.shortLabel}
                </strong>
                :
              </span>
              <span
                className={`px-2 py-0.5 rounded-md font-semibold ${
                  queue.length > 0
                    ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30'
                    : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border border-emerald-500/25'
                }`}
              >
                {queue.length}
              </span>
            </div>

            <div className="text-[11px] text-[var(--text-muted)] tabular-nums">
              Clasificados en esta sesión:{' '}
              <strong className="text-[var(--text-primary)]">
                {sessionClassifiedCount}
              </strong>
            </div>
          </div>

          <div className="w-full h-1.5 rounded-full bg-[var(--surface-subtle)] overflow-hidden">
            <div
              className="h-full rounded-full bg-[var(--brand-accent)] transition-all duration-300"
              style={{ width: `${progressPercent}%` }}
            />
          </div>
        </div>
      </div>

      {/* Área Principal del Mazo de Tarjetas */}
      {loadingTransactions && unclassifiedTransactions.length === 0 ? (
        <div className="hairline-card rounded-2xl h-72 flex flex-col items-center justify-center gap-3 text-[var(--text-muted)] font-mono">
          <div className="w-6 h-6 rounded-full border-2 border-[var(--text-muted)] border-t-[var(--text-primary)] animate-spin" />
          <p className="text-xs">Buscando gastos sin clasificar...</p>
        </div>
      ) : !activeTx ? (
        /* Estado Vacío / Todo Clasificado */
        <div className="hairline-card rounded-2xl p-8 sm:p-10 text-center space-y-4 max-w-xl mx-auto">
          <div className="w-12 h-12 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-6 h-6" strokeWidth={1.75} />
          </div>

          <div className="space-y-1.5">
            <h3 className="text-base font-semibold font-mono text-[var(--text-primary)]">
              {sessionClassifiedCount > 0
                ? `¡Todo clasificado en ${activePeriodLabels.shortLabel}!`
                : `Sin gastos pendientes en ${activePeriodLabels.shortLabel}`}
            </h3>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto leading-relaxed">
              {sessionClassifiedCount > 0
                ? `Clasificaste ${sessionClassifiedCount} gasto${sessionClassifiedCount === 1 ? '' : 's'} en esta sesión. Tus movimientos ya están listos para futuras métricas por etiqueta.`
                : 'Todos los movimientos de este período ya cuentan con al menos una etiqueta asignada.'}
            </p>
          </div>

          {!isAllHistory && periodSummary.otherMonthsCount > 0 && (
            <div className="p-3.5 rounded-xl border border-amber-500/30 bg-amber-500/10 text-xs font-mono text-amber-800 dark:text-amber-300 space-y-2.5">
              <p>
                Hay{' '}
                <strong>
                  {periodSummary.otherMonthsCount} gasto
                  {periodSummary.otherMonthsCount === 1 ? '' : 's'} sin
                  clasificar
                </strong>{' '}
                en otros meses.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2">
                {latestPendingOtherMonth && (
                  <button
                    type="button"
                    onClick={() =>
                      handleChangePeriod(latestPendingOtherMonth.key)
                    }
                    className="px-3 py-1.5 rounded-lg bg-[var(--brand-accent)] text-[var(--canvas)] text-xs font-mono font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    Ir a {latestPendingOtherMonth.shortLabel} (
                    {latestPendingOtherMonth.count})
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleChangePeriod('ALL')}
                  className="px-3 py-1.5 rounded-lg border border-amber-500/40 bg-[var(--surface)] text-[var(--text-primary)] text-xs font-mono hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
                >
                  Ver todos ({periodSummary.totalUnclassified})
                </button>
              </div>
            </div>
          )}

          <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--border-hover)] text-xs font-mono text-[var(--text-primary)] transition-colors"
            >
              <span>Volver al Libro de Movimientos</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          </div>
        </div>
      ) : (
        /* Mazo Visual de Tarjetas Apiladas */
        <div className="max-w-xl mx-auto pb-8">
          <div className="relative">
            {/* Tarjeta apilada #3 (fondo) */}
            {thirdTx && (
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute inset-x-6 top-6 -bottom-5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] opacity-55 transition-all duration-200"
              />
            )}

            {/* Tarjeta apilada #2 (intermedia) */}
            {nextTx && (
              <div
                aria-hidden="true"
                className="pointer-events-none select-none absolute inset-x-3 top-3 -bottom-2.5 rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface)] opacity-85 shadow-sm transition-all duration-200 flex items-end justify-between px-5 py-2.5"
              >
                <span className="text-[10px] font-mono text-[var(--text-muted)] truncate max-w-[65%]">
                  Siguiente: {nextTx.concept || 'Gasto sin descripción'}
                </span>
                <span className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums shrink-0">
                  $ {Number(nextTx.amount).toLocaleString('es-AR')}
                </span>
              </div>
            )}

            {/* Tarjeta Activa (Frente del Mazo) */}
            {(() => {
              const displayName = getUserDisplayName(activeTx.users, 'Usuario');
              const amountNum = Number(activeTx.amount);
              const impactNum = Number(activeTx.debt_impact);
              const formattedAmount = amountNum.toLocaleString('es-AR', {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              });
              const formattedImpact = Math.abs(impactNum).toLocaleString(
                'es-AR',
                {
                  minimumFractionDigits: 2,
                  maximumFractionDigits: 2,
                }
              );

              const dateObj = new Date(activeTx.created_at);
              const formattedDate = dateObj.toLocaleDateString('es-AR', {
                weekday: 'short',
                day: '2-digit',
                month: 'short',
                year: 'numeric',
              });
              const formattedTime = dateObj.toLocaleTimeString('es-AR', {
                hour: '2-digit',
                minute: '2-digit',
              });

              const animClass =
                cardTransition === 'confirm'
                  ? 'classifier-card-confirm'
                  : cardTransition === 'skip'
                    ? 'classifier-card-skip'
                    : 'classifier-card-enter';

              return (
                <article
                  key={activeTx.id}
                  className={`relative z-10 atelier-hero-surface rounded-2xl overflow-hidden ${animClass}`}
                >
                  <div aria-hidden="true" className="atelier-beam" />
                  {/* Barra Superior de Tarjeta */}
                  <div className="px-5 py-3.5 border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)]/70 flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border border-[var(--border-hairline)] bg-[var(--surface)] text-[11px] font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                      1 de {queue.length}
                    </span>

                    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-[var(--text-muted)] capitalize tabular-nums">
                      <Clock className="w-3 h-3 shrink-0" />
                      {formattedDate} · {formattedTime} hs
                    </span>
                  </div>

                  {/* Cuerpo de Datos Relevantes del Gasto */}
                  <div className="p-5 sm:p-6 space-y-5">
                    {/* Pagador + Clasificación Contable */}
                    <div className="flex items-center justify-between gap-3 flex-wrap">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <UserAvatar name={displayName} size="sm" />
                        <div className="min-w-0">
                          <span className="block text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                            Pagado por
                          </span>
                          <span className="block text-sm font-semibold text-[var(--text-primary)] truncate">
                            {displayName}
                          </span>
                        </div>
                      </div>

                      <BadgeClassification
                        classification={activeTx.classification}
                      />
                    </div>

                    {/* Monto y Concepto */}
                    <div className="p-4 sm:p-5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] space-y-3">
                      <div className="flex items-baseline justify-between gap-3 flex-wrap">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-2xl sm:text-3xl font-semibold font-mono tracking-tight text-[var(--text-primary)] tabular-nums">
                            $ {formattedAmount}
                          </span>
                          <span className="text-[11px] font-mono text-[var(--text-muted)]">
                            ARS
                          </span>
                        </div>

                        <div className="text-right font-mono text-xs tabular-nums">
                          {impactNum > 0 && (
                            <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                              Impacto +${formattedImpact}
                            </span>
                          )}
                          {impactNum < 0 && (
                            <span className="font-semibold text-rose-600 dark:text-rose-400">
                              Impacto -${formattedImpact}
                            </span>
                          )}
                          {impactNum === 0 && (
                            <span className="text-[var(--text-muted)]">
                              Sin impacto en deuda
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-[var(--border-hairline)]">
                        <span className="block text-[10px] font-mono uppercase tracking-widest text-[var(--text-muted)] mb-1">
                          Concepto
                        </span>
                        <p className="text-sm sm:text-base font-medium text-[var(--text-primary)] leading-snug break-words">
                          {activeTx.concept || 'Gasto sin descripción'}
                        </p>
                      </div>
                    </div>

                    {/* Selector Múltiple de Etiquetas + Botón Nueva Etiqueta */}
                    <div className="space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-[var(--text-primary)]">
                          Etiquetas disponibles
                        </span>
                        <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
                          {selectedTagIds.length === 0
                            ? 'Elegí 1 o más'
                            : `${selectedTagIds.length} seleccionada${selectedTagIds.length === 1 ? '' : 's'}`}
                        </span>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {tags.map((tag) => {
                          const isSelected = selectedTagIds.includes(tag.id);
                          const style =
                            TAG_COLOR_STYLES[tag.color] ||
                            TAG_COLOR_STYLES.slate;

                          return (
                            <button
                              key={tag.id}
                              type="button"
                              onClick={() => handleToggleTag(tag.id)}
                              disabled={submitting}
                              aria-pressed={isSelected}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono border transition-all cursor-pointer active:scale-95 disabled:opacity-50 ${
                                isSelected
                                  ? `${style.badge} ring-2 ring-[var(--text-primary)] font-semibold shadow-xs`
                                  : 'bg-[var(--surface)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)]'
                              }`}
                            >
                              {isSelected ? (
                                <Check className="w-3.5 h-3.5 shrink-0" strokeWidth={2.5} />
                              ) : (
                                <span
                                  className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`}
                                />
                              )}
                              <Hash className="w-2.5 h-2.5 opacity-60 shrink-0" strokeWidth={2} />
                              <span className="truncate max-w-[160px]">
                                {tag.name}
                              </span>
                            </button>
                          );
                        })}

                        {/* Botón para abrir modal de Nueva Etiqueta */}
                        <button
                          type="button"
                          onClick={() => setIsCreateModalOpen(true)}
                          disabled={submitting}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-mono border border-dashed border-[var(--border-hover)] bg-[var(--surface-subtle)]/60 text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] hover:border-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                          <span>Nueva etiqueta</span>
                        </button>
                      </div>

                      {tags.length === 0 && (
                        <p className="text-xs text-[var(--text-muted)]">
                          Todavía no tenés etiquetas creadas. Usá{' '}
                          <strong className="text-[var(--text-primary)]">
                            + Nueva etiqueta
                          </strong>{' '}
                          para crear la primera y asignarla a este gasto.
                        </p>
                      )}
                    </div>

                    {error && (
                      <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/30 text-xs font-mono text-rose-600 dark:text-rose-400">
                        {error}
                      </div>
                    )}
                  </div>

                  {/* Pie de Acciones: Saltar + Confirmar */}
                  <div className="px-5 py-4 border-t border-[var(--border-hairline)] bg-[var(--surface-subtle)]/40 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={handleSkipCard}
                      disabled={
                        queue.length <= 1 ||
                        submitting ||
                        cardTransition !== 'idle'
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      title={
                        queue.length <= 1
                          ? 'Es la última tarjeta pendiente'
                          : 'Dejar esta tarjeta para el final'
                      }
                    >
                      <SkipForward className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Saltar</span>
                    </button>

                    <button
                      type="button"
                      onClick={handleConfirmCard}
                      disabled={
                        selectedTagIds.length === 0 ||
                        submitting ||
                        cardTransition !== 'idle'
                      }
                      className="atelier-btn-shimmer inline-flex items-center gap-1.5 px-4 sm:px-5 py-2 rounded-lg bg-[var(--brand-accent)] text-[var(--canvas)] text-xs font-mono font-semibold hover:opacity-90 transition-opacity disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" strokeWidth={2.25} />
                      <span>
                        {submitting
                          ? 'Confirmando...'
                          : selectedTagIds.length > 0
                            ? `Confirmar (${selectedTagIds.length} ${selectedTagIds.length === 1 ? 'etiqueta' : 'etiquetas'})`
                            : 'Confirmar'}
                      </span>
                    </button>
                  </div>
                </article>
              );
            })()}
          </div>
        </div>
      )}

      {/* Modal de Creación Rápida de Etiqueta */}
      {isCreateModalOpen && (
        <CreateTagModal
          onClose={() => setIsCreateModalOpen(false)}
          onCreated={handleTagModalCreated}
        />
      )}
    </div>
  );
};
