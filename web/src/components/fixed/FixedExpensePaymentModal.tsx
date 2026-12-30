'use client';

import React, { useMemo, useState } from 'react';
import { X, CheckCircle2, Scale, Info, Users } from 'lucide-react';
import { formatMonthLabels } from '@/shared/lib/ledger-period';
import { getUserDisplayName } from '../../lib/user-display';
import { UserAvatar } from '../UserAvatar';
import type {
  FixedExpenseMonthlyItem,
  FixedPaymentMode,
  User,
} from '../../types/database';

export interface FixedExpensePaymentSubmitPayload {
  period_month: string;
  payment_mode: FixedPaymentMode;
  paid_amount: number;
  debt_amount?: number;
  payer_user_id: string;
  counterpart_user_id?: string;
  notes?: string | null;
}

interface FixedExpensePaymentModalProps {
  expense: FixedExpenseMonthlyItem;
  periodMonth: string;
  initialMode: FixedPaymentMode;
  users: User[];
  onClose: () => void;
  onConfirm: (payload: FixedExpensePaymentSubmitPayload) => Promise<void>;
}

export const FixedExpensePaymentModal: React.FC<
  FixedExpensePaymentModalProps
> = ({ expense, periodMonth, initialMode, users, onClose, onConfirm }) => {
  const defaultPayer =
    expense.default_payer_id &&
    users.some((u) => u.id === expense.default_payer_id)
      ? expense.default_payer_id
      : users[0]?.id || '';

  const [mode, setMode] = useState<FixedPaymentMode>(initialMode);
  const [paidAmountInput, setPaidAmountInput] = useState<string>(
    String(expense.amount)
  );
  const [debtAmountInput, setDebtAmountInput] = useState<string>(
    initialMode === 'with_debt' && expense.amount > 0
      ? String(Math.round((expense.amount / 2) * 100) / 100)
      : ''
  );
  const [payerUserId, setPayerUserId] = useState<string>(defaultPayer);
  const [counterpartSelection, setCounterpartSelection] = useState<string>(
    users.find((u) => u.id !== defaultPayer)?.id || ''
  );
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const monthLabels = useMemo(
    () => formatMonthLabels(periodMonth),
    [periodMonth]
  );

  const parsedPaidAmount = useMemo(() => {
    const val = Number(paidAmountInput.replace(',', '.'));
    return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : 0;
  }, [paidAmountInput]);

  const parsedDebtAmount = useMemo(() => {
    const val = Number(debtAmountInput.replace(',', '.'));
    return Number.isFinite(val) && val > 0 ? Math.round(val * 100) / 100 : 0;
  }, [debtAmountInput]);

  const selectedPayer = useMemo(
    () => users.find((u) => u.id === payerUserId) || null,
    [users, payerUserId]
  );

  const counterpartUser = useMemo(() => {
    if (counterpartSelection && counterpartSelection !== payerUserId) {
      const explicit = users.find((u) => u.id === counterpartSelection);
      if (explicit) return explicit;
    }
    return users.find((u) => u.id !== payerUserId) || null;
  }, [users, payerUserId, counterpartSelection]);

  const payerDisplayName = getUserDisplayName(selectedPayer, 'Usuario');
  const counterpartDisplayName = getUserDisplayName(
    counterpartUser,
    'el otro integrante'
  );

  const halfA = Math.round((parsedPaidAmount / 2) * 100) / 100;
  const halfB = Math.round((parsedPaidAmount - halfA) * 100) / 100;

  const handleSetHalfDifference = () => {
    if (parsedPaidAmount > 0) {
      setDebtAmountInput(String(Math.round((parsedPaidAmount / 2) * 100) / 100));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!payerUserId) {
      setError('No hay un usuario seleccionado para registrar el movimiento.');
      return;
    }

    if (parsedPaidAmount <= 0) {
      setError('El monto pagado debe ser mayor a $0.');
      return;
    }

    if (mode === 'shared') {
      if (!counterpartUser) {
        setError('Se necesitan dos usuarios registrados para dividir 50/50.');
        return;
      }
    }

    if (mode === 'with_debt') {
      if (parsedDebtAmount <= 0) {
        setError('Ingresá el monto de diferencia a favor (> $0).');
        return;
      }
      if (parsedDebtAmount > parsedPaidAmount) {
        setError('La diferencia no puede superar el monto total pagado.');
        return;
      }
    }

    setSubmitting(true);
    try {
      await onConfirm({
        period_month: periodMonth,
        payment_mode: mode,
        paid_amount: parsedPaidAmount,
        debt_amount: mode === 'with_debt' ? parsedDebtAmount : 0,
        payer_user_id: payerUserId,
        counterpart_user_id:
          mode === 'shared' ? counterpartUser?.id : undefined,
        notes: notes.trim() || null,
      });
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'No se pudo registrar el pago.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/45 dark:bg-black/65 backdrop-blur-sm p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Registrar pago de ${expense.name}`}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl atelier-modal-surface atelier-modal-in overflow-hidden max-h-[92dvh] flex flex-col"
      >
        <div aria-hidden="true" className="atelier-beam" />
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold font-mono uppercase tracking-wider text-[var(--text-primary)]">
              Registrar Pago · {monthLabels.shortLabel}
            </h2>
            <p className="text-xs text-[var(--text-muted)] mt-0.5">
              {expense.name} ({expense.category})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <X className="w-4 h-4" strokeWidth={1.75} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-mono">
              {error}
            </div>
          )}

          {/* Mode Selector Tabs (3 modalities) */}
          <div className="grid grid-cols-3 gap-1.5 p-1 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]">
            <button
              type="button"
              onClick={() => setMode('shared')}
              className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2 px-2 rounded-lg text-[11px] font-mono transition-all cursor-pointer ${
                mode === 'shared'
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] font-semibold shadow-sm border border-[var(--border-hairline)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Users className="w-3.5 h-3.5 text-indigo-500 shrink-0" strokeWidth={1.75} />
              <span>Ambos 50/50</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('settled')}
              className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2 px-2 rounded-lg text-[11px] font-mono transition-all cursor-pointer ${
                mode === 'settled'
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] font-semibold shadow-sm border border-[var(--border-hairline)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" strokeWidth={1.75} />
              <span>Solo uno</span>
            </button>
            <button
              type="button"
              onClick={() => setMode('with_debt')}
              className={`flex flex-col sm:flex-row items-center justify-center gap-1 py-2 px-2 rounded-lg text-[11px] font-mono transition-all cursor-pointer ${
                mode === 'with_debt'
                  ? 'bg-[var(--surface)] text-[var(--text-primary)] font-semibold shadow-sm border border-[var(--border-hairline)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Scale className="w-3.5 h-3.5 text-amber-500 shrink-0" strokeWidth={1.75} />
              <span>Con dif.</span>
            </button>
          </div>

          {/* Total Paid Amount */}
          <div>
            <label
              htmlFor="pay-amount"
              className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
            >
              Monto total pagado este mes (ARS) *
            </label>
            <input
              id="pay-amount"
              type="number"
              inputMode="decimal"
              step="any"
              min="1"
              required
              value={paidAmountInput}
              onChange={(e) => setPaidAmountInput(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-sm font-mono font-semibold tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--text-primary)] transition-colors"
            />
          </div>

          {/* Participants / User Selector */}
          {mode === 'shared' ? (
            <div className="space-y-2">
              <span className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
                Reparto equitativo (50% cada uno, sin deuda)
              </span>
              {users.length < 2 ? (
                <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300 text-xs">
                  Se necesitan al menos 2 usuarios registrados para usar la modalidad compartida.
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] flex items-center gap-2.5">
                    <UserAvatar name={payerDisplayName} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {payerDisplayName}
                      </div>
                      <div className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                        ${halfA.toLocaleString('es-AR')}
                      </div>
                    </div>
                  </div>
                  <div className="p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] flex items-center gap-2.5">
                    <UserAvatar name={counterpartDisplayName} size="sm" />
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {counterpartDisplayName}
                      </div>
                      <div className="text-xs font-mono font-semibold text-indigo-600 dark:text-indigo-400 tabular-nums">
                        ${halfB.toLocaleString('es-AR')}
                      </div>
                    </div>
                  </div>
                </div>
              )}
              {users.length > 2 && (
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <select
                    aria-label="Primer participante"
                    value={payerUserId}
                    onChange={(e) => setPayerUserId(e.target.value)}
                    className="px-2.5 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-mono text-[var(--text-primary)]"
                  >
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {getUserDisplayName(u, 'Usuario')}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Segundo participante"
                    value={counterpartUser?.id || ''}
                    onChange={(e) => setCounterpartSelection(e.target.value)}
                    className="px-2.5 py-2 rounded-lg bg-[var(--surface)] border border-[var(--border-hairline)] text-xs font-mono text-[var(--text-primary)]"
                  >
                    {users
                      .filter((u) => u.id !== payerUserId)
                      .map((u) => (
                        <option key={u.id} value={u.id}>
                          {getUserDisplayName(u, 'Usuario')}
                        </option>
                      ))}
                  </select>
                </div>
              )}
            </div>
          ) : (
            <div>
              <span className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1.5">
                {mode === 'with_debt'
                  ? '¿Quién puso la diferencia / ayudó a completar?'
                  : '¿Quién pagó este gasto?'}
              </span>
              <div className="grid grid-cols-2 gap-2">
                {users.map((u) => {
                  const name = getUserDisplayName(u, 'Usuario');
                  const active = payerUserId === u.id;
                  return (
                    <button
                      key={u.id}
                      type="button"
                      onClick={() => setPayerUserId(u.id)}
                      className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-mono transition-all cursor-pointer ${
                        active
                          ? 'border-[var(--text-primary)] bg-[var(--surface-subtle)] text-[var(--text-primary)] font-semibold'
                          : 'border-[var(--border-hairline)] bg-[var(--surface)] text-[var(--text-secondary)] hover:border-[var(--border-hover)]'
                      }`}
                    >
                      <UserAvatar name={name} size="sm" />
                      <span className="truncate">{name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Difference Amount (only for with_debt) */}
          {mode === 'with_debt' && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="pay-debt-amount"
                  className="text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]"
                >
                  Diferencia a favor de {payerDisplayName} (ARS) *
                </label>
                <button
                  type="button"
                  onClick={handleSetHalfDifference}
                  className="px-2 py-0.5 rounded border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--border-hover)] text-[10px] font-mono text-[var(--text-primary)] transition-colors cursor-pointer"
                >
                  Mitad completa (50%)
                </button>
              </div>
              <input
                id="pay-debt-amount"
                type="number"
                inputMode="decimal"
                step="any"
                min="1"
                max={parsedPaidAmount || undefined}
                required
                placeholder="Ej: 50000"
                value={debtAmountInput}
                onChange={(e) => setDebtAmountInput(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-sm font-mono font-semibold tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--text-primary)] transition-colors"
              />
              <p className="text-[11px] text-[var(--text-muted)]">
                Ingresá solo el extra que {payerDisplayName} puso para completar la mitad de {counterpartDisplayName}.
              </p>
            </div>
          )}

          {/* Optional payment note */}
          <div>
            <label
              htmlFor="pay-notes"
              className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
            >
              Nota del pago (opcional)
            </label>
            <input
              id="pay-notes"
              type="text"
              maxLength={160}
              placeholder="Ej: Transferencia hecha el día 5"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] transition-colors"
            />
          </div>

          {/* Live Accounting Preview */}
          <div className="p-3.5 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] space-y-1.5">
            <div className="flex items-center gap-1.5 text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)]">
              <Info className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>Impacto en Agyke</span>
            </div>
            {mode === 'shared' ? (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Se crearán 2 movimientos{' '}
                <strong className="font-mono text-[var(--text-primary)]">50/50</strong>:{' '}
                <strong className="font-mono text-[var(--text-primary)] tabular-nums">
                  ${halfA.toLocaleString('es-AR')}
                </strong>{' '}
                para <strong>{payerDisplayName}</strong> y{' '}
                <strong className="font-mono text-[var(--text-primary)] tabular-nums">
                  ${halfB.toLocaleString('es-AR')}
                </strong>{' '}
                para <strong>{counterpartDisplayName}</strong> (total{' '}
                <strong className="font-mono text-[var(--text-primary)] tabular-nums">
                  ${parsedPaidAmount.toLocaleString('es-AR')}
                </strong>
                ,{' '}
                <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                  $0 de deuda
                </strong>
                ). Los gráficos reflejarán la mitad real de cada uno.
              </p>
            ) : mode === 'settled' ? (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Se registrará el 100% ({' '}
                <strong className="font-mono text-[var(--text-primary)] tabular-nums">
                  ${parsedPaidAmount.toLocaleString('es-AR')}
                </strong>
                ) como gasto personal de <strong>{payerDisplayName}</strong> con{' '}
                <strong className="font-mono text-emerald-600 dark:text-emerald-400">
                  $0 de impacto en deuda
                </strong>
                . Usalo solo si lo pagó 1 persona sin compartir.
              </p>
            ) : (
              <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                Se registrará un gasto total de{' '}
                <strong className="font-mono text-[var(--text-primary)] tabular-nums">
                  ${parsedPaidAmount.toLocaleString('es-AR')}
                </strong>{' '}
                sin doble conteo.{' '}
                <strong className="text-[var(--text-primary)]">
                  {counterpartDisplayName}
                </strong>{' '}
                le deberá{' '}
                <strong className="font-mono text-amber-600 dark:text-amber-400 tabular-nums">
                  ${parsedDebtAmount.toLocaleString('es-AR')}
                </strong>{' '}
                a{' '}
                <strong className="text-[var(--text-primary)]">
                  {payerDisplayName}
                </strong>
                .
              </p>
            )}
          </div>

          {/* Footer Buttons */}
          <div className="flex items-center justify-end gap-2 pt-3 border-t border-[var(--border-hairline)]">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-4 py-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-xs font-mono text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={
                submitting ||
                users.length === 0 ||
                (mode === 'shared' && users.length < 2)
              }
              className="atelier-btn-shimmer inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--brand-accent)] text-[var(--canvas)] text-xs font-mono font-semibold hover:opacity-90 transition-opacity disabled:opacity-40 cursor-pointer"
            >
              {mode === 'shared' ? (
                <Users className="w-3.5 h-3.5" strokeWidth={1.75} />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              )}
              <span>
                {submitting
                  ? 'Registrando...'
                  : mode === 'shared'
                    ? 'Confirmar Ambos (50/50)'
                    : mode === 'settled'
                      ? 'Confirmar Solo uno'
                      : 'Confirmar con Diferencia'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
