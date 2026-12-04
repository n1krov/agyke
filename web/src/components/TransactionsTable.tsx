'use client';

import React, { useState, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
  Search,
  Filter,
  Receipt,
  Tag as TagIcon,
  ChevronRight,
  ChevronLeft,
  Calendar,
  History,
  Users as UsersIcon,
  Layers,
  ArrowUpRight,
} from 'lucide-react';
import {
  extractAvailableMonths,
  filterTransactionsByPeriod,
  formatMonthLabels,
  getAdjacentMonthKey,
  getCurrentMonthKey,
  type LedgerPeriodSelection,
} from '@/shared/lib/ledger-period';
import {
  buildClassifierHref,
  countUnclassifiedTransactions,
} from '@/shared/services/expense-classifier';
import { BadgeClassification } from './BadgeClassification';
import { UserAvatar } from './UserAvatar';
import { TagBadge } from './TagBadge';
import { TransactionDetailDrawer } from './TransactionDetailDrawer';
import { getUserDisplayName } from '../lib/user-display';
import type { Transaction, ClassificationType, Tag, User } from '../types/database';

interface TransactionsTableProps {
  transactions: Transaction[];
  users?: User[];
  allTags?: Tag[];
  currentUserId?: string;
  onUpdateTransactionTags?: (transactionId: string, updatedTags: Tag[]) => void;
  onTagCreated?: (newTag: Tag) => void;
}

type FilterOption = 'ALL' | ClassificationType;

const FILTERS: { id: FilterOption; label: string }[] = [
  { id: 'ALL', label: 'Todos' },
  { id: '50', label: '50/50' },
  { id: '100', label: 'Favor 100%' },
  { id: '-100', label: 'Deuda Propia' },
  { id: '0', label: 'Personal' },
];

export const TransactionsTable: React.FC<TransactionsTableProps> = ({
  transactions,
  users = [],
  allTags = [],
  onUpdateTransactionTags,
  onTagCreated,
}) => {
  const [currentMonthKey] = useState<string>(() => getCurrentMonthKey());
  const [selectedPeriod, setSelectedPeriod] = useState<LedgerPeriodSelection>(
    () => getCurrentMonthKey()
  );
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedFilter, setSelectedFilter] = useState<FilterOption>('ALL');
  const [selectedUserId, setSelectedUserId] = useState<string>('ALL');
  const [selectedTagId, setSelectedTagId] = useState<string>('ALL');
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null);

  const availableMonths = useMemo(
    () => extractAvailableMonths(transactions, currentMonthKey),
    [transactions, currentMonthKey]
  );

  const effectivePeriod: LedgerPeriodSelection = useMemo(() => {
    if (selectedPeriod === 'ALL') return 'ALL';
    if (availableMonths.some((m) => m.key === selectedPeriod)) {
      return selectedPeriod;
    }
    return currentMonthKey;
  }, [selectedPeriod, availableMonths, currentMonthKey]);

  const isAllHistory = effectivePeriod === 'ALL';

  const prevMonthKey = useMemo(() => {
    if (isAllHistory) return null;
    return getAdjacentMonthKey(availableMonths, effectivePeriod, 'prev');
  }, [isAllHistory, availableMonths, effectivePeriod]);

  const nextMonthKey = useMemo(() => {
    if (isAllHistory) return null;
    return getAdjacentMonthKey(availableMonths, effectivePeriod, 'next');
  }, [isAllHistory, availableMonths, effectivePeriod]);

  const latestNonEmptyMonth = useMemo(
    () => availableMonths.find((m) => m.count > 0) || null,
    [availableMonths]
  );

  const activeMonthLabels = useMemo(() => {
    if (isAllHistory) {
      return { shortLabel: 'Historial completo', longLabel: 'Historial completo' };
    }
    return formatMonthLabels(effectivePeriod);
  }, [isAllHistory, effectivePeriod]);

  const userOptions = useMemo(() => {
    const map = new Map<string, string>();
    users.forEach((u) => {
      map.set(u.id, getUserDisplayName(u, 'Usuario'));
    });
    transactions.forEach((tx) => {
      if (tx.user_id && !map.has(tx.user_id)) {
        map.set(tx.user_id, getUserDisplayName(tx.users, 'Usuario'));
      }
    });
    return Array.from(map.entries()).map(([id, displayName]) => ({
      id,
      displayName,
    }));
  }, [users, transactions]);

  const effectiveSelectedUserId =
    selectedUserId === 'ALL' || userOptions.some((u) => u.id === selectedUserId)
      ? selectedUserId
      : 'ALL';

  const selectedTransaction = useMemo(
    () => transactions.find((tx) => tx.id === selectedTxId) || null,
    [transactions, selectedTxId]
  );

  const matchesSecondaryFilters = useCallback(
    (tx: Transaction, q: string) => {
      const displayName = getUserDisplayName(tx.users, 'Usuario');
      const matchesSearch =
        !q ||
        (tx.concept || '').toLowerCase().includes(q) ||
        displayName.toLowerCase().includes(q) ||
        (tx.users?.name || '').toLowerCase().includes(q) ||
        (tx.tags || []).some((t) => t.name.toLowerCase().includes(q));

      const matchesFilter =
        selectedFilter === 'ALL' || tx.classification === selectedFilter;

      const matchesUser =
        effectiveSelectedUserId === 'ALL' ||
        tx.user_id === effectiveSelectedUserId;

      const matchesTag =
        selectedTagId === 'ALL' ||
        (tx.tags || []).some((t) => t.id === selectedTagId);

      return matchesSearch && matchesFilter && matchesUser && matchesTag;
    },
    [selectedFilter, effectiveSelectedUserId, selectedTagId]
  );

  const periodTransactions = useMemo(
    () => filterTransactionsByPeriod(transactions, effectivePeriod),
    [transactions, effectivePeriod]
  );

  const filtered = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return periodTransactions.filter((tx) => matchesSecondaryFilters(tx, q));
  }, [periodTransactions, searchTerm, matchesSecondaryFilters]);

  const filteredTotalAmount = useMemo(
    () => filtered.reduce((acc, tx) => acc + Number(tx.amount), 0),
    [filtered]
  );

  const unclassifiedFilteredCount = useMemo(
    () => countUnclassifiedTransactions(filtered),
    [filtered]
  );

  const hasSecondaryFilters =
    Boolean(searchTerm.trim()) ||
    selectedFilter !== 'ALL' ||
    effectiveSelectedUserId !== 'ALL' ||
    selectedTagId !== 'ALL';

  const allHistoryMatchesCount = useMemo(() => {
    if (isAllHistory || !hasSecondaryFilters || filtered.length > 0) {
      return 0;
    }
    const q = searchTerm.toLowerCase().trim();
    return transactions.filter((tx) => matchesSecondaryFilters(tx, q)).length;
  }, [
    isAllHistory,
    hasSecondaryFilters,
    filtered.length,
    searchTerm,
    transactions,
    matchesSecondaryFilters,
  ]);

  const handleUpdateTags = (txId: string, updatedTags: Tag[]) => {
    if (onUpdateTransactionTags) {
      onUpdateTransactionTags(txId, updatedTags);
    }
  };

  const handleCreateTag = (newTag: Tag) => {
    if (onTagCreated) {
      onTagCreated(newTag);
    }
  };

  const resetSecondaryFilters = () => {
    setSearchTerm('');
    setSelectedFilter('ALL');
    setSelectedUserId('ALL');
    setSelectedTagId('ALL');
  };

  const renderEmptyState = (compact: boolean) => {
    const isEmptyMonthWithoutFilters =
      !isAllHistory && !hasSecondaryFilters && periodTransactions.length === 0;

    return (
      <div
        className={`flex flex-col items-center justify-center gap-2 text-center text-[var(--text-muted)] ${
          compact ? 'py-10 px-4' : 'py-12 px-6'
        }`}
      >
        <Filter
          className="w-6 h-6 text-[var(--text-muted)] mb-1"
          strokeWidth={1.5}
        />
        <p className="text-xs font-mono font-medium text-[var(--text-primary)]">
          {isEmptyMonthWithoutFilters
            ? `Sin movimientos registrados en ${activeMonthLabels.longLabel}`
            : 'No se encontraron movimientos'}
        </p>
        <p className="text-xs text-[var(--text-muted)] max-w-sm">
          {isEmptyMonthWithoutFilters
            ? 'Este mes todavía no tiene gastos cargados. Podés consultar otro mes o ver el historial completo.'
            : allHistoryMatchesCount > 0
              ? `No hay coincidencias en ${activeMonthLabels.shortLabel}, pero encontramos ${allHistoryMatchesCount} en otros meses.`
              : 'Modificá la búsqueda, el mes o limpiá los filtros activos.'}
        </p>

        <div className="flex flex-wrap items-center justify-center gap-2 mt-2">
          {allHistoryMatchesCount > 0 && (
            <button
              type="button"
              onClick={() => setSelectedPeriod('ALL')}
              className="px-3 py-1.5 rounded-lg bg-[var(--brand-accent)] text-[var(--canvas)] text-xs font-mono font-semibold hover:opacity-90 transition-opacity cursor-pointer"
            >
              Ver en todo el historial ({allHistoryMatchesCount})
            </button>
          )}

          {isEmptyMonthWithoutFilters &&
            latestNonEmptyMonth &&
            latestNonEmptyMonth.key !== effectivePeriod && (
              <button
                type="button"
                onClick={() => setSelectedPeriod(latestNonEmptyMonth.key)}
                className="px-3 py-1.5 rounded-lg bg-[var(--brand-accent)] text-[var(--canvas)] text-xs font-mono font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                Ver {latestNonEmptyMonth.shortLabel} ({latestNonEmptyMonth.count})
              </button>
            )}

          {!isAllHistory && transactions.length > 0 && allHistoryMatchesCount === 0 && (
            <button
              type="button"
              onClick={() => setSelectedPeriod('ALL')}
              className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--border-hover)] text-xs font-mono text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Ver todo el historial
            </button>
          )}

          {hasSecondaryFilters && (
            <button
              type="button"
              onClick={resetSecondaryFilters}
              className="px-3 py-1.5 text-xs font-mono text-[var(--text-primary)] underline underline-offset-4 cursor-pointer"
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="rounded-2xl hairline-card overflow-hidden flex flex-col transition-colors">
        {/* Table Header Controls */}
        <div className="p-4 sm:p-6 border-b border-[var(--border-hairline)] flex flex-col gap-3.5 bg-[var(--surface)]">
          {/* Top Row: Title + Monthly Cutoff Selector */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3.5">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-semibold text-[var(--text-primary)] font-mono uppercase tracking-wider flex items-center gap-2">
                  <Receipt
                    className="w-4 h-4 text-[var(--text-secondary)] shrink-0"
                    strokeWidth={1.75}
                  />
                  Libro de Movimientos
                </h2>
                {unclassifiedFilteredCount > 0 && (
                  <Link
                    href={buildClassifierHref(effectivePeriod)}
                    title="Ir a clasificar estos gastos por etiqueta en Ajustes"
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-mono font-semibold bg-amber-500/12 text-amber-700 dark:text-amber-300 border border-amber-500/30 hover:bg-amber-500/20 transition-colors tabular-nums"
                  >
                    <Layers className="w-3 h-3 shrink-0" strokeWidth={1.75} />
                    <span>{unclassifiedFilteredCount} sin clasificar</span>
                    <ArrowUpRight
                      className="w-3 h-3 shrink-0 opacity-75"
                      strokeWidth={2}
                    />
                  </Link>
                )}
              </div>
              <p className="text-xs text-[var(--text-muted)] font-mono mt-0.5 tabular-nums">
                {activeMonthLabels.shortLabel} · {filtered.length}{' '}
                {filtered.length === 1 ? 'movimiento' : 'movimientos'}
                {!isAllHistory && ` (de ${transactions.length} totales)`}
                {filtered.length > 0 &&
                  ` · $${filteredTotalAmount.toLocaleString('es-AR')}`}
              </p>
            </div>

            {/* Period Navigator (Mes Actual por defecto + Switch Historial Total) */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-0.5">
                <button
                  type="button"
                  onClick={() => prevMonthKey && setSelectedPeriod(prevMonthKey)}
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
                    aria-label="Filtrar movimientos por mes"
                    value={isAllHistory ? '' : effectivePeriod}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val) setSelectedPeriod(val);
                    }}
                    className="bg-transparent text-xs font-mono font-semibold text-[var(--text-primary)] focus:outline-none cursor-pointer pr-1 py-1"
                  >
                    {isAllHistory && (
                      <option value="" disabled className="bg-[var(--surface)] text-[var(--text-muted)]">
                        Elegir mes...
                      </option>
                    )}
                    {availableMonths.map((m) => (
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
                  onClick={() => nextMonthKey && setSelectedPeriod(nextMonthKey)}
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
                  setSelectedPeriod(isAllHistory ? currentMonthKey : 'ALL')
                }
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-mono transition-all whitespace-nowrap cursor-pointer ${
                  isAllHistory
                    ? 'bg-[var(--brand-accent)] text-[var(--canvas)] font-semibold shadow-sm'
                    : 'bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)]'
                }`}
              >
                <History className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Historial total</span>
              </button>

              {effectivePeriod !== currentMonthKey && (
                <button
                  type="button"
                  onClick={() => setSelectedPeriod(currentMonthKey)}
                  className="px-2.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[11px] font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors whitespace-nowrap cursor-pointer"
                >
                  Mes actual
                </button>
              )}
            </div>
          </div>

          {/* Search Bar & Classification Chips */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 pt-2.5 border-t border-[var(--border-hairline)]">
            {/* Search Box */}
            <div className="relative w-full sm:w-64">
              <Search
                className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.75}
              />
              <input
                type="text"
                placeholder="Buscar concepto, pagador o #tag..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] transition-colors font-mono"
              />
            </div>

            {/* Classification Pills */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0 touch-pan-x">
              {FILTERS.map((f) => {
                const active = selectedFilter === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setSelectedFilter(f.id)}
                    className={`px-2.5 py-1 rounded-md text-xs font-mono transition-all whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[var(--brand-accent)] text-[var(--canvas)] font-semibold shadow-sm'
                        : 'bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)]'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* User Filter Bar (generic 1..N registered users) */}
          {userOptions.length > 0 && (
            <div className="flex items-center gap-1.5 pt-2.5 border-t border-[var(--border-hairline)] overflow-x-auto pb-1 sm:pb-0 touch-pan-x">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1 mr-1 shrink-0">
                <UsersIcon className="w-3 h-3" /> Usuario:
              </span>
              <button
                type="button"
                onClick={() => setSelectedUserId('ALL')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-mono transition-all whitespace-nowrap cursor-pointer ${
                  effectiveSelectedUserId === 'ALL'
                    ? 'bg-[var(--surface-subtle)] border border-[var(--text-primary)] text-[var(--text-primary)] font-semibold'
                    : 'border border-transparent text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Todos
              </button>
              {userOptions.map((u) => {
                const active = effectiveSelectedUserId === u.id;
                return (
                  <button
                    key={u.id}
                    type="button"
                    onClick={() =>
                      setSelectedUserId((prev) => (prev === u.id ? 'ALL' : u.id))
                    }
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11px] font-mono transition-all whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-[var(--brand-accent)] text-[var(--canvas)] font-semibold shadow-sm'
                        : 'bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)]'
                    }`}
                  >
                    <UserAvatar name={u.displayName} size="sm" />
                    <span>{u.displayName}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Tag Filter Bar (visible when tags exist in catalog) */}
          {allTags.length > 0 && (
            <div className="flex items-center gap-1.5 pt-2.5 border-t border-[var(--border-hairline)] overflow-x-auto pb-1 sm:pb-0 touch-pan-x">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[var(--text-muted)] flex items-center gap-1 mr-1 shrink-0">
                <TagIcon className="w-3 h-3" /> Etiqueta:
              </span>
              <button
                type="button"
                onClick={() => setSelectedTagId('ALL')}
                className={`px-2 py-0.5 rounded text-[11px] font-mono transition-all whitespace-nowrap cursor-pointer ${
                  selectedTagId === 'ALL'
                    ? 'bg-[var(--surface-subtle)] border border-[var(--text-primary)] text-[var(--text-primary)] font-semibold'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                Todas
              </button>
              {allTags.map((tag) => (
                <TagBadge
                  key={tag.id}
                  name={tag.name}
                  color={tag.color}
                  size="xs"
                  active={selectedTagId === tag.id}
                  onClick={() =>
                    setSelectedTagId((prev) =>
                      prev === tag.id ? 'ALL' : tag.id
                    )
                  }
                />
              ))}
            </div>
          )}
        </div>

        {/* Mobile Card Feed View (block sm:hidden) */}
        <div className="block sm:hidden">
          {filtered.length === 0 ? (
            renderEmptyState(true)
          ) : (
            <div className="p-3 space-y-2.5">
              {filtered.map((tx) => {
                const userName = getUserDisplayName(tx.users, 'Usuario');
                const formattedAmount = Number(tx.amount).toLocaleString(
                  'es-AR',
                  {
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 2,
                  }
                );

                const impact = Number(tx.debt_impact);
                const formattedImpact = Math.abs(impact).toLocaleString(
                  'es-AR',
                  {
                    minimumFractionDigits: 0,
                    maximumFractionDigits: 2,
                  }
                );

                const dateObj = new Date(tx.created_at);
                const dateStr = dateObj.toLocaleDateString('es-AR', {
                  day: '2-digit',
                  month: 'short',
                });
                const timeStr = dateObj.toLocaleTimeString('es-AR', {
                  hour: '2-digit',
                  minute: '2-digit',
                });

                const txTags = tx.tags || [];

                return (
                  <div
                    key={tx.id}
                    onClick={() => setSelectedTxId(tx.id)}
                    className="p-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface)] hover:border-[var(--border-hover)] active:scale-[0.99] transition-all flex flex-col gap-2 shadow-xs cursor-pointer"
                  >
                    {/* Top row: Avatar + Pagador + Fecha */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <UserAvatar name={userName} size="sm" />
                        <span className="text-xs font-medium text-[var(--text-primary)]">
                          {userName}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums flex items-center gap-1">
                        {dateStr} · {timeStr}
                        <ChevronRight className="w-3.5 h-3.5 opacity-60" />
                      </span>
                    </div>

                    {/* Concept + Tags */}
                    <div className="space-y-1.5">
                      <div className="text-sm font-medium text-[var(--text-primary)] leading-snug">
                        {tx.concept || 'Gasto sin descripción'}
                      </div>
                      {txTags.length > 0 && (
                        <div className="flex flex-wrap gap-1">
                          {txTags.map((tag) => (
                            <TagBadge
                              key={tag.id}
                              name={tag.name}
                              color={tag.color}
                              size="xs"
                            />
                          ))}
                        </div>
                      )}
                    </div>

                    {/* Bottom row: Classification Badge + Monto + Impacto */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
                      <BadgeClassification classification={tx.classification} />
                      <div className="text-right">
                        <span className="text-xs font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                          $ {formattedAmount}
                        </span>
                        {impact > 0 && (
                          <span className="inline-flex items-center text-[11px] font-mono font-semibold text-emerald-600 dark:text-emerald-400 ml-1.5 tabular-nums">
                            (+${formattedImpact})
                          </span>
                        )}
                        {impact < 0 && (
                          <span className="inline-flex items-center text-[11px] font-mono font-semibold text-rose-600 dark:text-rose-400 ml-1.5 tabular-nums">
                            (-${formattedImpact})
                          </span>
                        )}
                        {impact === 0 && (
                          <span className="inline-flex items-center text-[11px] font-mono text-[var(--text-muted)] ml-1.5 tabular-nums">
                            ($0)
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Desktop Table View (hidden sm:block) */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr className="border-b border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-muted)] font-mono text-[11px] uppercase tracking-wider font-medium">
                <th className="py-3 px-5 sm:px-6">Pagador</th>
                <th className="py-3 px-4">Concepto y Etiquetas</th>
                <th className="py-3 px-4">Fecha</th>
                <th className="py-3 px-4">Clasificación</th>
                <th className="py-3 px-4 text-right">Monto</th>
                <th className="py-3 px-5 sm:px-6 text-right">Impacto Deuda</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-hairline)]">
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6}>{renderEmptyState(false)}</td>
                </tr>
              ) : (
                filtered.map((tx) => {
                  const userName = getUserDisplayName(tx.users, 'Usuario');
                  const formattedAmount = Number(tx.amount).toLocaleString(
                    'es-AR',
                    {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }
                  );

                  const impact = Number(tx.debt_impact);
                  const formattedImpact = Math.abs(impact).toLocaleString(
                    'es-AR',
                    {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }
                  );

                  const dateObj = new Date(tx.created_at);
                  const dateStr = dateObj.toLocaleDateString('es-AR', {
                    day: '2-digit',
                    month: 'short',
                  });
                  const timeStr = dateObj.toLocaleTimeString('es-AR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  });

                  const txTags = tx.tags || [];

                  return (
                    <tr
                      key={tx.id}
                      onClick={() => setSelectedTxId(tx.id)}
                      className="hover:bg-[var(--surface-subtle)]/70 transition-colors group cursor-pointer"
                    >
                      <td className="py-3.5 px-5 sm:px-6 font-medium text-[var(--text-primary)]">
                        <div className="flex items-center gap-2.5">
                          <UserAvatar name={userName} size="sm" />
                          <span>{userName}</span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 font-medium text-[var(--text-primary)] max-w-md">
                        <div className="flex flex-col gap-1">
                          <span className="truncate group-hover:underline underline-offset-2">
                            {tx.concept || 'Sin descripción'}
                          </span>
                          {txTags.length > 0 && (
                            <div className="flex flex-wrap gap-1">
                              {txTags.map((tag) => (
                                <TagBadge
                                  key={tag.id}
                                  name={tag.name}
                                  color={tag.color}
                                  size="xs"
                                />
                              ))}
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-[var(--text-muted)] font-mono text-[11px] whitespace-nowrap">
                        {dateStr} · {timeStr}
                      </td>
                      <td className="py-3.5 px-4">
                        <BadgeClassification
                          classification={tx.classification}
                        />
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                        $ {formattedAmount}
                      </td>
                      <td className="py-3.5 px-5 sm:px-6 text-right font-mono font-semibold tabular-nums">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          {impact > 0 && (
                            <span className="text-emerald-600 dark:text-emerald-400">
                              +${formattedImpact}
                            </span>
                          )}
                          {impact < 0 && (
                            <span className="text-rose-600 dark:text-rose-400">
                              -${formattedImpact}
                            </span>
                          )}
                          {impact === 0 && (
                            <span className="text-[var(--text-muted)] font-normal">
                              $0.00
                            </span>
                          )}
                          <ChevronRight className="w-3.5 h-3.5 text-[var(--text-muted)] opacity-0 group-hover:opacity-100 transition-opacity" />
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Drawer Lateral de Detalle de Gasto y Etiquetado en Vivo */}
      <TransactionDetailDrawer
        transaction={selectedTransaction}
        allTags={allTags}
        onClose={() => setSelectedTxId(null)}
        onUpdateTransactionTags={handleUpdateTags}
        onTagCreated={handleCreateTag}
      />
    </>
  );
};
