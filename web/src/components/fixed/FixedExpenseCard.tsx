'use client';

import React, { useState } from 'react';
import {
  CheckCircle2,
  Scale,
  Pencil,
  Trash2,
  RotateCcw,
  AlertTriangle,
  Clock,
  Calendar,
  Users,
} from 'lucide-react';
import { isSharedFixedPayment } from '@/shared/services/fixed-expenses';
import { getUserDisplayName } from '../../lib/user-display';
import { UserAvatar } from '../UserAvatar';
import type {
  FixedExpenseMonthlyItem,
  FixedPaymentMode,
  User,
} from '../../types/database';

interface FixedExpenseCardProps {
  item: FixedExpenseMonthlyItem;
  users: User[];
  onOpenPay: (item: FixedExpenseMonthlyItem, mode: FixedPaymentMode) => void;
  onUndoPayment: (item: FixedExpenseMonthlyItem) => Promise<void>;
  onEdit: (item: FixedExpenseMonthlyItem) => void;
  onDelete: (item: FixedExpenseMonthlyItem) => Promise<void>;
}

export const FixedExpenseCard: React.FC<FixedExpenseCardProps> = ({
  item,
  users,
  onOpenPay,
  onUndoPayment,
  onEdit,
  onDelete,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState(false);
  const [busyAction, setBusyAction] = useState<'delete' | 'undo' | null>(null);

  const defaultPayer = users.find((u) => u.id === item.default_payer_id) || null;
  const paymentPayer = item.payment
    ? users.find((u) => u.id === item.payment?.payer_user_id) || null
    : null;

  const isPaid = Boolean(item.payment);

  const renderStatusBadge = () => {
    if (item.payment) {
      if (item.payment.payment_mode === 'with_debt') {
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
            <Scale className="w-3 h-3" strokeWidth={1.75} />
            Pagado · Dif. ${Number(item.payment.debt_amount).toLocaleString('es-AR')}
          </span>
        );
      }
      if (isSharedFixedPayment(item.payment)) {
        return (
          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 border border-indigo-500/30">
            <Users className="w-3 h-3" strokeWidth={1.75} />
            Pagado · Ambos 50/50
          </span>
        );
      }
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
          <CheckCircle2 className="w-3 h-3" strokeWidth={1.75} />
          Pagado · Sin deuda
        </span>
      );
    }

    if (item.due_status === 'overdue') {
      const overdueDays = Math.abs(item.days_until_due);
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
          <AlertTriangle className="w-3 h-3" strokeWidth={1.75} />
          Vencido hace {overdueDays} {overdueDays === 1 ? 'día' : 'días'}
        </span>
      );
    }

    if (item.due_status === 'due_soon') {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300 border border-amber-500/30">
          <Clock className="w-3 h-3" strokeWidth={1.75} />
          {item.days_until_due === 0
            ? 'Vence hoy'
            : `Vence en ${item.days_until_due} ${item.days_until_due === 1 ? 'día' : 'días'}`}
        </span>
      );
    }

    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-mono bg-[var(--surface-subtle)] text-[var(--text-muted)] border border-[var(--border-hairline)]">
        <Calendar className="w-3 h-3" strokeWidth={1.75} />
        Faltan {item.days_until_due} días
      </span>
    );
  };

  const handleConfirmDelete = async () => {
    setBusyAction('delete');
    try {
      await onDelete(item);
    } finally {
      setBusyAction(null);
      setConfirmDelete(false);
    }
  };

  const handleConfirmUndo = async () => {
    setBusyAction('undo');
    try {
      await onUndoPayment(item);
    } finally {
      setBusyAction(null);
      setConfirmUndo(false);
    }
  };

  const displayedAmount = item.payment
    ? Number(item.payment.paid_amount)
    : Number(item.amount);

  return (
    <div
      className={`hairline-card hairline-card-interactive rounded-2xl p-4 sm:p-5 transition-all flex flex-col gap-3.5 ${
        isPaid ? 'opacity-90' : ''
      }`}
    >
      {/* Top Row: Due Day Pill + Info + Amount & Edit/Delete */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          {/* Day Badge */}
          <div
            className={`shrink-0 w-12 h-12 rounded-xl border flex flex-col items-center justify-center font-mono ${
              isPaid
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : item.due_status === 'overdue'
                  ? 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300'
                  : item.due_status === 'due_soon'
                    ? 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-300'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-primary)]'
            }`}
          >
            <span className="text-[9px] uppercase tracking-wider opacity-75">
              Día
            </span>
            <span className="text-base font-bold leading-none tabular-nums">
              {String(item.due_day).padStart(2, '0')}
            </span>
          </div>

          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm sm:text-base font-semibold text-[var(--text-primary)] truncate">
                {item.name}
              </h3>
              <span className="px-2 py-0.5 rounded text-[10px] font-mono border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-secondary)]">
                {item.category}
              </span>
              {renderStatusBadge()}
            </div>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--text-muted)]">
              {defaultPayer && (
                <span className="inline-flex items-center gap-1.5">
                  <UserAvatar
                    name={getUserDisplayName(defaultPayer, 'Usuario')}
                    size="sm"
                  />
                  <span>Habitual: {getUserDisplayName(defaultPayer, 'Usuario')}</span>
                </span>
              )}
              {item.notes && (
                <span className="truncate max-w-md">{item.notes}</span>
              )}
            </div>
          </div>
        </div>

        {/* Right: Amount + Edit/Delete */}
        <div className="flex items-center sm:items-end justify-between sm:flex-col gap-2 shrink-0">
          <div className="sm:text-right">
            <div className="text-base sm:text-lg font-semibold font-mono text-[var(--text-primary)] tabular-nums">
              $ {displayedAmount.toLocaleString('es-AR')}
            </div>
            {item.payment &&
              Math.abs(Number(item.payment.paid_amount) - Number(item.amount)) >= 1 && (
                <div className="text-[10px] font-mono text-[var(--text-muted)] tabular-nums">
                  Estimado: ${Number(item.amount).toLocaleString('es-AR')}
                </div>
              )}
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onEdit(item)}
              aria-label={`Editar ${item.name}`}
              title="Editar gasto fijo"
              className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
            >
              <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>

            {confirmDelete ? (
              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleConfirmDelete}
                  disabled={busyAction === 'delete'}
                  className="px-2 py-1 rounded-lg bg-rose-600 text-white text-[10px] font-mono font-semibold hover:bg-rose-700 cursor-pointer disabled:opacity-40"
                >
                  {busyAction === 'delete' ? '...' : 'Borrar'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="px-2 py-1 rounded-lg border border-[var(--border-hairline)] text-[10px] font-mono text-[var(--text-muted)] cursor-pointer"
                >
                  No
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                aria-label={`Eliminar ${item.name}`}
                title="Eliminar gasto fijo"
                className="p-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface)] hover:bg-rose-500/10 hover:border-rose-500/30 text-[var(--text-muted)] hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Action Bar: Payment Controls or Paid Receipt + Undo */}
      <div className="pt-3 border-t border-[var(--border-hairline)] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        {item.payment ? (
          <>
            <div className="text-xs text-[var(--text-secondary)] flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>
                Registrado el{' '}
                <strong className="font-mono text-[var(--text-primary)]">
                  {new Date(item.payment.paid_at).toLocaleDateString('es-AR', {
                    day: '2-digit',
                    month: 'short',
                  })}
                </strong>
                {!isSharedFixedPayment(item.payment) && paymentPayer && (
                  <>
                    {' '}por{' '}
                    <strong className="text-[var(--text-primary)]">
                      {getUserDisplayName(paymentPayer, 'Usuario')}
                    </strong>
                  </>
                )}
              </span>
              {isSharedFixedPayment(item.payment) && (
                <span className="text-[11px] font-mono text-indigo-700 dark:text-indigo-300">
                  · Ambos 50/50 (${Math.round((Number(item.payment.paid_amount) / 2) * 100 / 100).toLocaleString('es-AR')} c/u · sin deuda)
                </span>
              )}
              {item.payment.payment_mode === 'with_debt' && (
                <span className="text-[11px] font-mono text-amber-700 dark:text-amber-300">
                  · +${Number(item.payment.debt_amount).toLocaleString('es-AR')} a favor de{' '}
                  {getUserDisplayName(paymentPayer, 'Usuario')}
                </span>
              )}
              {item.payment.notes && (
                <span className="text-[11px] text-[var(--text-muted)]">
                  · {item.payment.notes}
                </span>
              )}
            </div>

            {confirmUndo ? (
              <div className="inline-flex items-center gap-1.5 self-end sm:self-auto">
                <span className="text-[11px] font-mono text-[var(--text-muted)]">
                  ¿Revertir transacción?
                </span>
                <button
                  type="button"
                  onClick={handleConfirmUndo}
                  disabled={busyAction === 'undo'}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-mono font-semibold hover:bg-rose-700 cursor-pointer disabled:opacity-40"
                >
                  {busyAction === 'undo' ? '...' : 'Sí, deshacer'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmUndo(false)}
                  className="px-2.5 py-1 rounded-lg border border-[var(--border-hairline)] text-[11px] font-mono text-[var(--text-secondary)] cursor-pointer"
                >
                  Cancelar
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmUndo(true)}
                className="inline-flex items-center gap-1.5 self-end sm:self-auto px-2.5 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-rose-500/30 hover:text-rose-600 dark:hover:text-rose-400 text-[11px] font-mono text-[var(--text-secondary)] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" strokeWidth={1.75} />
                <span>Deshacer pago</span>
              </button>
            )}
          </>
        ) : (
          <>
            <span className="text-[11px] font-mono text-[var(--text-muted)]">
              Vencimiento: {item.effective_due_date}
            </span>
            <div className="flex flex-wrap sm:flex-nowrap items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenPay(item, 'shared')}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 rounded-lg bg-[var(--brand-accent)] text-[var(--canvas)] text-xs font-mono font-semibold hover:opacity-90 transition-opacity cursor-pointer"
              >
                <Users className="w-3.5 h-3.5" strokeWidth={1.75} />
                <span>Ambos 50/50</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenPay(item, 'settled')}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--border-hover)] text-xs font-mono font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" strokeWidth={1.75} />
                <span>Solo uno</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenPay(item, 'with_debt')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 min-h-[40px] sm:min-h-0 px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:border-[var(--border-hover)] text-xs font-mono font-medium text-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <Scale className="w-3.5 h-3.5 text-amber-500" strokeWidth={1.75} />
                <span>Con diferencia</span>
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
