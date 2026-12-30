'use client';

import React, { useState } from 'react';
import { X, Save, CalendarClock } from 'lucide-react';
import { FIXED_EXPENSE_CATEGORIES } from '@/shared/services/fixed-expenses';
import { getUserDisplayName } from '../../lib/user-display';
import type {
  FixedExpense,
  FixedExpenseCategory,
  User,
} from '../../types/database';

export interface FixedExpenseFormPayload {
  name: string;
  amount: number;
  due_day: number;
  category: FixedExpenseCategory;
  default_payer_id: string | null;
  notes: string | null;
  is_active: boolean;
}

interface FixedExpenseFormModalProps {
  initialExpense?: FixedExpense | null;
  users: User[];
  onClose: () => void;
  onSubmit: (payload: FixedExpenseFormPayload) => Promise<void>;
}

export const FixedExpenseFormModal: React.FC<FixedExpenseFormModalProps> = ({
  initialExpense = null,
  users,
  onClose,
  onSubmit,
}) => {
  const isEditing = Boolean(initialExpense);

  const [name, setName] = useState<string>(initialExpense?.name || '');
  const [amountInput, setAmountInput] = useState<string>(
    initialExpense ? String(initialExpense.amount) : ''
  );
  const [dueDayInput, setDueDayInput] = useState<string>(
    initialExpense ? String(initialExpense.due_day) : '10'
  );
  const [category, setCategory] = useState<FixedExpenseCategory>(
    initialExpense?.category || 'Servicios'
  );
  const [defaultPayerId, setDefaultPayerId] = useState<string>(
    initialExpense?.default_payer_id || ''
  );
  const [notes, setNotes] = useState<string>(initialExpense?.notes || '');
  const [isActive, setIsActive] = useState<boolean>(
    initialExpense ? initialExpense.is_active : true
  );
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (!trimmedName) {
      setError('Ingresá un nombre para el gasto fijo.');
      return;
    }

    const parsedAmount = Number(amountInput.replace(',', '.'));
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
      setError('Ingresá un monto mensual válido.');
      return;
    }

    const parsedDueDay = Number(dueDayInput);
    if (
      !Number.isInteger(parsedDueDay) ||
      parsedDueDay < 1 ||
      parsedDueDay > 31
    ) {
      setError('El día de vencimiento debe ser un número entre 1 y 31.');
      return;
    }

    setSubmitting(true);
    try {
      await onSubmit({
        name: trimmedName,
        amount: Math.round(parsedAmount * 100) / 100,
        due_day: parsedDueDay,
        category,
        default_payer_id: defaultPayerId || null,
        notes: notes.trim() || null,
        is_active: isActive,
      });
      onClose();
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'No se pudo guardar el gasto fijo.'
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
        aria-label={isEditing ? 'Editar gasto fijo' : 'Nuevo gasto fijo'}
        onClick={(e) => e.stopPropagation()}
        className="relative w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl atelier-modal-surface atelier-modal-in overflow-hidden max-h-[92dvh] flex flex-col"
      >
        <div aria-hidden="true" className="atelier-beam" />
        {/* Header */}
        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] flex items-center justify-center text-[var(--text-secondary)]">
              <CalendarClock className="w-4 h-4" strokeWidth={1.75} />
            </div>
            <div>
              <h2 className="text-sm font-semibold font-mono uppercase tracking-wider text-[var(--text-primary)]">
                {isEditing ? 'Editar Gasto Fijo' : 'Nuevo Gasto Fijo'}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                Configurá el vencimiento y monto mensual estimado
              </p>
            </div>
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

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto">
          {error && (
            <div className="p-3 rounded-lg border border-rose-500/30 bg-rose-500/10 text-rose-600 dark:text-rose-400 text-xs font-mono">
              {error}
            </div>
          )}

          <div>
            <label
              htmlFor="fixed-name"
              className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
            >
              Nombre / Concepto *
            </label>
            <input
              id="fixed-name"
              type="text"
              required
              maxLength={80}
              placeholder="Ej: Alquiler, Expensas, Luz, Internet..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] transition-colors"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="fixed-amount"
                className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
              >
                Monto Mensual Estimado (ARS) *
              </label>
              <input
                id="fixed-amount"
                type="number"
                inputMode="decimal"
                step="any"
                min="0"
                required
                placeholder="Ej: 400000"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-sm font-mono tabular-nums text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] transition-colors"
              />
            </div>

            <div>
              <label
                htmlFor="fixed-due-day"
                className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
              >
                Día de Vencimiento (1–31) *
              </label>
              <input
                id="fixed-due-day"
                type="number"
                inputMode="numeric"
                min="1"
                max="31"
                required
                value={dueDayInput}
                onChange={(e) => setDueDayInput(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-sm font-mono tabular-nums text-[var(--text-primary)] focus:outline-none focus:border-[var(--text-primary)] transition-colors"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label
                htmlFor="fixed-category"
                className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
              >
                Categoría
              </label>
              <select
                id="fixed-category"
                value={category}
                onChange={(e) =>
                  setCategory(e.target.value as FixedExpenseCategory)
                }
                className="w-full px-3 py-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--text-primary)] transition-colors cursor-pointer"
              >
                {FIXED_EXPENSE_CATEGORIES.map((cat) => (
                  <option
                    key={cat}
                    value={cat}
                    className="bg-[var(--surface)] text-[var(--text-primary)]"
                  >
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="fixed-payer"
                className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
              >
                Responsable habitual (opcional)
              </label>
              <select
                id="fixed-payer"
                value={defaultPayerId}
                onChange={(e) => setDefaultPayerId(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-sm text-[var(--text-primary)] focus:outline-none focus:border-[var(--text-primary)] transition-colors cursor-pointer"
              >
                <option value="" className="bg-[var(--surface)] text-[var(--text-muted)]">
                  Sin asignar
                </option>
                {users.map((u) => (
                  <option
                    key={u.id}
                    value={u.id}
                    className="bg-[var(--surface)] text-[var(--text-primary)]"
                  >
                    {getUserDisplayName(u, 'Usuario')}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label
              htmlFor="fixed-notes"
              className="block text-[11px] font-mono uppercase tracking-wider text-[var(--text-muted)] mb-1.5"
            >
              Notas (opcional)
            </label>
            <textarea
              id="fixed-notes"
              rows={2}
              maxLength={240}
              placeholder="Ej: Alias/CBU, nro. de cliente, observaciones..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none focus:border-[var(--text-primary)] transition-colors resize-none"
            />
          </div>

          {isEditing && (
            <label className="flex items-center justify-between gap-3 p-3 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] cursor-pointer">
              <div>
                <span className="block text-xs font-medium text-[var(--text-primary)]">
                  Gasto fijo activo
                </span>
                <span className="block text-[11px] text-[var(--text-muted)]">
                  Si lo pausás, no contará en los pendientes mensuales ni se borrará su historial.
                </span>
              </div>
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="w-4 h-4 accent-[var(--brand-accent)] cursor-pointer"
              />
            </label>
          )}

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
              disabled={submitting}
              className="atelier-btn-shimmer inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-[var(--brand-accent)] text-[var(--canvas)] text-xs font-mono font-semibold hover:opacity-90 transition-opacity disabled:opacity-40 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" strokeWidth={1.75} />
              <span>{submitting ? 'Guardando...' : isEditing ? 'Guardar cambios' : 'Crear gasto fijo'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
