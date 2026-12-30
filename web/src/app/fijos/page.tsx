'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CalendarClock,
  ChevronLeft,
  ChevronRight,
  Plus,
  Calendar,
  AlertCircle,
  PauseCircle,
  Play,
  Pencil,
  Trash2,
} from 'lucide-react';
import {
  formatMonthLabels,
  getCurrentMonthKey,
} from '@/shared/lib/ledger-period';
import { HeaderBar } from '../../components/HeaderBar';
import { MobileBottomDock } from '../../components/MobileBottomDock';
import { AtelierBackdrop } from '../../components/atelier/AtelierBackdrop';
import { FixedExpenseCard } from '../../components/fixed/FixedExpenseCard';
import {
  FixedExpenseFormModal,
  type FixedExpenseFormPayload,
} from '../../components/fixed/FixedExpenseFormModal';
import {
  FixedExpensePaymentModal,
  type FixedExpensePaymentSubmitPayload,
} from '../../components/fixed/FixedExpensePaymentModal';
import type {
  FixedExpense,
  FixedExpenseMonthlyItem,
  FixedExpensesApiPayload,
  FixedPaymentMode,
} from '../../types/database';

type FixedFilterTab = 'all' | 'pending' | 'paid' | 'paused';

function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const [y, m] = monthKey.split('-').map(Number);
  const shifted = new Date(Date.UTC(y, m - 1 + deltaMonths, 1));
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}`;
}

export default function FixedExpensesPage() {
  const [currentMonthKey] = useState<string>(() => getCurrentMonthKey());
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    getCurrentMonthKey()
  );
  const [data, setData] = useState<FixedExpensesApiPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date());
  const [filterTab, setFilterTab] = useState<FixedFilterTab>('all');
  const [bannerMessage, setBannerMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Modal states
  const [formModalOpen, setFormModalOpen] = useState<boolean>(false);
  const [editingExpense, setEditingExpense] = useState<FixedExpense | null>(
    null
  );
  const [paymentModalState, setPaymentModalState] = useState<{
    expense: FixedExpenseMonthlyItem;
    mode: FixedPaymentMode;
  } | null>(null);

  const fetchFixedExpenses = useCallback(async (month: string) => {
    setLoading(true);
    try {
      const res = await fetch(`/api/fixed-expenses?month=${month}`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const payload: FixedExpensesApiPayload = await res.json();
      setData(payload);
      setLastUpdated(new Date());
    } catch (err) {
      console.error('Error cargando gastos fijos:', err);
      setBannerMessage({
        type: 'error',
        text: 'No se pudieron cargar los gastos fijos.',
      });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;
    async function loadInitial() {
      try {
        const res = await fetch(`/api/fixed-expenses?month=${selectedMonth}`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const payload: FixedExpensesApiPayload = await res.json();
        if (ignore) return;
        setData(payload);
        setLastUpdated(new Date());
      } catch (err) {
        console.error('Error cargando gastos fijos:', err);
      } finally {
        if (!ignore) {
          setLoading(false);
        }
      }
    }
    loadInitial();
    return () => {
      ignore = true;
    };
  }, [selectedMonth]);

  const monthLabels = useMemo(
    () => formatMonthLabels(selectedMonth),
    [selectedMonth]
  );

  const items = useMemo(() => data?.items || [], [data]);
  const inactiveItems = useMemo(() => data?.inactiveItems || [], [data]);
  const users = useMemo(() => data?.users || [], [data]);
  const summary = data?.summary;

  const filteredActiveItems = useMemo(() => {
    if (filterTab === 'pending') {
      return items.filter((item) => !item.payment);
    }
    if (filterTab === 'paid') {
      return items.filter((item) => Boolean(item.payment));
    }
    return items;
  }, [items, filterTab]);

  const progressPct = useMemo(() => {
    if (!summary || items.length === 0) return 0;
    return Math.round((summary.paidCount / items.length) * 100);
  }, [summary, items.length]);

  const handleOpenCreate = () => {
    setEditingExpense(null);
    setFormModalOpen(true);
  };

  const handleOpenEdit = (expense: FixedExpense) => {
    setEditingExpense(expense);
    setFormModalOpen(true);
  };

  const handleSaveExpense = async (payload: FixedExpenseFormPayload) => {
    const isEdit = Boolean(editingExpense);
    const url = isEdit
      ? `/api/fixed-expenses/${editingExpense!.id}`
      : '/api/fixed-expenses';
    const method = isEdit ? 'PATCH' : 'POST';

    const res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || 'Error al guardar el gasto fijo.');
    }

    setBannerMessage({
      type: 'success',
      text: isEdit
        ? `Gasto fijo "${payload.name}" actualizado.`
        : `Gasto fijo "${payload.name}" creado.`,
    });
    await fetchFixedExpenses(selectedMonth);
  };

  const handleDeleteExpense = async (expense: FixedExpense) => {
    const res = await fetch(`/api/fixed-expenses/${expense.id}`, {
      method: 'DELETE',
    });
    const json = await res.json();
    if (!res.ok) {
      setBannerMessage({
        type: 'error',
        text: json.error || 'No se pudo eliminar el gasto fijo.',
      });
      return;
    }

    setBannerMessage({
      type: 'success',
      text: `"${expense.name}" eliminado del catálogo (las transacciones previas se preservan).`,
    });
    await fetchFixedExpenses(selectedMonth);
  };

  const handleReactivateExpense = async (expense: FixedExpense) => {
    const res = await fetch(`/api/fixed-expenses/${expense.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ is_active: true }),
    });
    if (!res.ok) {
      setBannerMessage({
        type: 'error',
        text: 'No se pudo reactivar el gasto fijo.',
      });
      return;
    }
    setBannerMessage({
      type: 'success',
      text: `"${expense.name}" reactivado.`,
    });
    await fetchFixedExpenses(selectedMonth);
  };

  const handleConfirmPayment = async (
    payload: FixedExpensePaymentSubmitPayload
  ) => {
    if (!paymentModalState) return;
    const expense = paymentModalState.expense;

    const res = await fetch(`/api/fixed-expenses/${expense.id}/pay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || 'No se pudo registrar el pago.');
    }

    setBannerMessage({
      type: 'success',
      text:
        payload.payment_mode === 'shared'
          ? `"${expense.name}" registrado como compartido 50/50 ($${(Math.round((payload.paid_amount / 2) * 100) / 100).toLocaleString('es-AR')} cada uno, sin deuda).`
          : payload.payment_mode === 'settled'
            ? `"${expense.name}" marcado como pagado por 1 solo ($${payload.paid_amount.toLocaleString('es-AR')} sin deuda).`
            : `"${expense.name}" pagado con diferencia de $${(payload.debt_amount || 0).toLocaleString('es-AR')}. Balance actualizado.`,
    });
    await fetchFixedExpenses(selectedMonth);
  };

  const handleUndoPayment = async (item: FixedExpenseMonthlyItem) => {
    const res = await fetch(
      `/api/fixed-expenses/${item.id}/pay?month=${selectedMonth}`,
      { method: 'DELETE' }
    );
    const json = await res.json();
    if (!res.ok) {
      setBannerMessage({
        type: 'error',
        text: json.error || 'No se pudo deshacer el pago.',
      });
      return;
    }

    setBannerMessage({
      type: 'success',
      text: `Pago de "${item.name}" en ${monthLabels.shortLabel} revertido. Balance recalculado.`,
    });
    await fetchFixedExpenses(selectedMonth);
  };

  const formatARS = (val: number) =>
    `$ ${val.toLocaleString('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--text-primary)] relative selection:bg-neutral-800 selection:text-white dark:selection:bg-neutral-200 dark:selection:text-neutral-900 pb-28 md:pb-16 transition-colors">
      <AtelierBackdrop variant="app" />

      <HeaderBar
        onRefresh={() => {
          void fetchFixedExpenses(selectedMonth);
        }}
        isLoading={loading}
        lastUpdated={lastUpdated}
      />

      <main className="relative z-10 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 sm:pt-8 space-y-6">
        {/* Hero Header + Month Selector + Create CTA */}
        <div className="atelier-enter flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <CalendarClock
                className="w-5 h-5 text-[var(--text-secondary)]"
                strokeWidth={1.75}
              />
              <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-[var(--text-primary)]">
                Gastos Fijos
              </h1>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] mt-1">
              Vencimientos mensuales, registro sin deuda en Agyke y diferencias compartidas
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Month Navigator */}
            <div className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] p-0.5">
              <button
                type="button"
                onClick={() =>
                  setSelectedMonth((prev) => shiftMonthKey(prev, -1))
                }
                aria-label="Mes anterior"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" strokeWidth={1.75} />
              </button>

              <div className="px-2.5 text-xs font-mono font-semibold text-[var(--text-primary)] flex items-center gap-1.5 min-w-[110px] justify-center whitespace-nowrap">
                <Calendar
                  className="w-3.5 h-3.5 text-[var(--text-muted)]"
                  strokeWidth={1.75}
                />
                <span>{monthLabels.shortLabel}</span>
              </div>

              <button
                type="button"
                onClick={() =>
                  setSelectedMonth((prev) => shiftMonthKey(prev, 1))
                }
                aria-label="Mes siguiente"
                className="inline-flex items-center justify-center w-8 h-8 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-subtle)] transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" strokeWidth={1.75} />
              </button>
            </div>

            {selectedMonth !== currentMonthKey && (
              <button
                type="button"
                onClick={() => setSelectedMonth(currentMonthKey)}
                className="px-2.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                Mes actual
              </button>
            )}

            <button
              type="button"
              onClick={handleOpenCreate}
              disabled={Boolean(data?.migrationRequired)}
              className="atelier-btn-shimmer inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--brand-accent)] text-[var(--canvas)] text-xs font-mono font-semibold hover:opacity-90 transition-opacity disabled:opacity-40 cursor-pointer"
            >
              <Plus className="w-4 h-4" strokeWidth={2} />
              <span>Nuevo gasto fijo</span>
            </button>
          </div>
        </div>

        {/* Feedback Banner */}
        {bannerMessage && (
          <div
            className={`px-4 py-3 rounded-xl border text-xs font-mono flex items-center justify-between gap-3 ${
              bannerMessage.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
            }`}
          >
            <span>{bannerMessage.text}</span>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="text-[11px] underline underline-offset-2 cursor-pointer shrink-0"
            >
              Cerrar
            </button>
          </div>
        )}

        {/* Migration Pending Banner */}
        {data?.migrationRequired && (
          <div className="p-4 sm:p-5 rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-200 space-y-1.5">
            <div className="flex items-center gap-2 text-sm font-semibold font-mono">
              <AlertCircle className="w-4 h-4 shrink-0" strokeWidth={1.75} />
              <span>Migración SQL pendiente en Supabase</span>
            </div>
            <p className="text-xs leading-relaxed">
              Las tablas <code className="font-mono font-semibold">fixed_expenses</code> y{' '}
              <code className="font-mono font-semibold">fixed_expense_payments</code> aún no
              fueron creadas en tu base de Supabase. Ejecutá el bloque correspondiente de{' '}
              <code className="font-mono font-semibold">supabase/schema.sql</code> en el SQL
              Editor y tocá Sync.
            </p>
          </div>
        )}

        {/* 4 KPIs Strip (2x2 mobile, 4 cols desktop) */}
        <div className="atelier-enter-1 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
          <div className="hairline-card rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Total Mensual
            </span>
            <div>
              <div className="text-xl sm:text-2xl font-semibold font-mono text-[var(--text-primary)] tabular-nums truncate">
                {formatARS(summary?.totalExpected || 0)}
              </div>
              <p className="text-[11px] font-mono text-[var(--text-muted)] mt-1">
                {items.length} {items.length === 1 ? 'gasto activo' : 'gastos activos'}
              </p>
            </div>
          </div>

          <div className="hairline-card rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Pagado ({monthLabels.shortLabel})
            </span>
            <div>
              <div className="text-xl sm:text-2xl font-semibold font-mono text-emerald-600 dark:text-emerald-400 tabular-nums truncate">
                {formatARS(summary?.totalPaid || 0)}
              </div>
              <div className="mt-1.5 space-y-1">
                <div className="flex items-center justify-between text-[11px] font-mono text-[var(--text-muted)]">
                  <span>
                    {summary?.paidCount || 0} de {items.length}
                  </span>
                  <span className="tabular-nums">{progressPct}%</span>
                </div>
                <div className="h-1.5 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>

          <div className="hairline-card rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Pendiente
            </span>
            <div>
              <div className="text-xl sm:text-2xl font-semibold font-mono text-[var(--text-primary)] tabular-nums truncate">
                {formatARS(summary?.totalPending || 0)}
              </div>
              <p className="text-[11px] font-mono mt-1">
                {summary && summary.overdueCount > 0 ? (
                  <span className="text-rose-600 dark:text-rose-400 font-semibold">
                    {summary.overdueCount}{' '}
                    {summary.overdueCount === 1 ? 'vencido' : 'vencidos'}
                  </span>
                ) : (
                  <span className="text-[var(--text-muted)]">
                    {summary?.pendingCount || 0} sin pagar
                  </span>
                )}
              </p>
            </div>
          </div>

          <div className="hairline-card rounded-xl p-4 sm:p-5 flex flex-col justify-between gap-2">
            <span className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              Próximo Vencimiento
            </span>
            <div>
              {summary?.nextDueItem ? (
                <>
                  <div className="text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate">
                    {summary.nextDueItem.name}
                  </div>
                  <p className="text-[11px] font-mono text-[var(--text-muted)] mt-1 tabular-nums">
                    {summary.nextDueItem.days_until_due < 0
                      ? `Vencido hace ${Math.abs(summary.nextDueItem.days_until_due)}d`
                      : summary.nextDueItem.days_until_due === 0
                        ? 'Vence hoy'
                        : `En ${summary.nextDueItem.days_until_due}d · ${formatARS(summary.nextDueItem.amount)}`}
                  </p>
                </>
              ) : (
                <>
                  <div className="text-sm sm:text-base font-semibold text-emerald-600 dark:text-emerald-400">
                    Todo al día
                  </div>
                  <p className="text-[11px] font-mono text-[var(--text-muted)] mt-1">
                    Sin pendientes en {monthLabels.shortLabel}
                  </p>
                </>
              )}
            </div>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="atelier-enter-2 flex items-center gap-1.5 overflow-x-auto pb-1 touch-pan-x">
          {(
            [
              { id: 'all', label: `Todos (${items.length})` },
              { id: 'pending', label: `Pendientes (${summary?.pendingCount || 0})` },
              { id: 'paid', label: `Pagados (${summary?.paidCount || 0})` },
              { id: 'paused', label: `Pausados (${inactiveItems.length})` },
            ] as const
          ).map((tab) => {
            const active = filterTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterTab(tab.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-mono transition-all whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[var(--brand-accent)] text-[var(--canvas)] font-semibold shadow-sm'
                    : 'bg-[var(--surface)] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-hover)]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* List Content */}
        {loading && !data ? (
          <div className="h-56 flex flex-col items-center justify-center gap-3 text-[var(--text-muted)] font-mono">
            <div className="w-6 h-6 rounded-full border-2 border-[var(--text-muted)] border-t-[var(--text-primary)] animate-spin" />
            <p className="text-xs">Cargando gastos fijos...</p>
          </div>
        ) : filterTab === 'paused' ? (
          inactiveItems.length === 0 ? (
            <div className="hairline-card rounded-2xl p-10 text-center space-y-2">
              <PauseCircle
                className="w-6 h-6 text-[var(--text-muted)] mx-auto"
                strokeWidth={1.5}
              />
              <p className="text-xs font-mono font-medium text-[var(--text-primary)]">
                No hay gastos fijos pausados
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                Podés pausar cualquier gasto fijo desde su botón de edición sin perder el historial.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {inactiveItems.map((expense) => (
                <div
                  key={expense.id}
                  className="hairline-card rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 opacity-80"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold text-[var(--text-primary)]">
                        {expense.name}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-muted)]">
                        Pausado · Día {expense.due_day}
                      </span>
                    </div>
                    <p className="text-xs font-mono text-[var(--text-muted)] tabular-nums">
                      {expense.category} · {formatARS(expense.amount)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        void handleReactivateExpense(expense);
                      }}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--border-hover)] text-xs font-mono text-[var(--text-primary)] cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" strokeWidth={1.75} />
                      <span>Reactivar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(expense)}
                      aria-label={`Editar ${expense.name}`}
                      className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        void handleDeleteExpense(expense);
                      }}
                      aria-label={`Eliminar ${expense.name}`}
                      className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-rose-500/10 text-[var(--text-muted)] hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )
        ) : filteredActiveItems.length === 0 ? (
          <div className="hairline-card rounded-2xl p-10 text-center space-y-2.5">
            <CalendarClock
              className="w-7 h-7 text-[var(--text-muted)] mx-auto"
              strokeWidth={1.5}
            />
            <p className="text-sm font-mono font-medium text-[var(--text-primary)]">
              {items.length === 0
                ? 'Todavía no cargaste gastos fijos'
                : filterTab === 'pending'
                  ? `¡Todos los gastos de ${monthLabels.shortLabel} están pagados!`
                  : `Sin pagos registrados en ${monthLabels.shortLabel}`}
            </p>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto">
              {items.length === 0
                ? 'Agregá alquiler, expensas, servicios o suscripciones para llevar el control mensual de vencimientos y registrar los pagos en Agyke.'
                : 'Cambiá de filtro o de mes para ver otros registros.'}
            </p>
            {items.length === 0 && !data?.migrationRequired && (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--brand-accent)] text-[var(--canvas)] text-xs font-mono font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" strokeWidth={2} />
                <span>Crear primer gasto fijo</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredActiveItems.map((item) => (
              <FixedExpenseCard
                key={item.id}
                item={item}
                users={users}
                onOpenPay={(expense, mode) =>
                  setPaymentModalState({ expense, mode })
                }
                onUndoPayment={handleUndoPayment}
                onEdit={handleOpenEdit}
                onDelete={handleDeleteExpense}
              />
            ))}
          </div>
        )}
      </main>

      <MobileBottomDock />

      {/* Create / Edit Modal */}
      {formModalOpen && (
        <FixedExpenseFormModal
          key={editingExpense ? `edit-${editingExpense.id}` : 'create-new'}
          initialExpense={editingExpense}
          users={users}
          onClose={() => {
            setFormModalOpen(false);
            setEditingExpense(null);
          }}
          onSubmit={handleSaveExpense}
        />
      )}

      {/* Payment Modal */}
      {paymentModalState && (
        <FixedExpensePaymentModal
          key={`pay-${paymentModalState.expense.id}-${paymentModalState.mode}-${selectedMonth}`}
          expense={paymentModalState.expense}
          periodMonth={selectedMonth}
          initialMode={paymentModalState.mode}
          users={users}
          onClose={() => setPaymentModalState(null)}
          onConfirm={handleConfirmPayment}
        />
      )}
    </div>
  );
}
