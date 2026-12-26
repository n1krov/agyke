import { formatMonthLabels, isValidMonthKey } from '../lib/ledger-period';
import type {
  ClassificationType,
  FixedExpense,
  FixedExpenseCategory,
  FixedExpenseDueStatus,
  FixedExpenseMonthlyItem,
  FixedExpensePayment,
  FixedExpensesMonthlySummary,
  FixedPaymentMode,
} from '../types/database';

export const FIXED_EXPENSE_CATEGORIES: readonly FixedExpenseCategory[] = [
  'Vivienda',
  'Servicios',
  'Suscripciones',
  'Impuestos',
  'Seguros',
  'Otros',
] as const;

export interface SanitizedFixedExpenseInput {
  name: string;
  amount: number;
  due_day: number;
  category: FixedExpenseCategory;
  default_payer_id: string | null;
  notes: string | null;
  is_active: boolean;
}

export interface ValidationResult<T> {
  valid: boolean;
  value?: T;
  error?: string;
}

export interface GeneratedFixedTransactionDraft {
  user_id: string;
  amount: number;
  concept: string;
  classification: ClassificationType;
  debt_impact: number;
  role: 'primary' | 'debt';
}

export interface BuildFixedPaymentTransactionsParams {
  expenseName: string;
  periodMonth: string;
  paymentMode: FixedPaymentMode;
  paidAmount: number;
  debtAmount?: number;
  payerUserId: string;
  counterpartUserId?: string;
}

/**
 * Determina si un pago registrado en fixed_expense_payments corresponde a un gasto
 * compartido 50/50 entre ambos usuarios sin deuda neta (incluye fallback legacy
 * `payment_mode = 'settled'` con dos transacciones vinculadas y `debt_amount = 0`).
 */
export function isSharedFixedPayment(
  payment: Pick<FixedExpensePayment, 'payment_mode' | 'debt_amount' | 'debt_transaction_id'>
): boolean {
  if (payment.payment_mode === 'shared') {
    return true;
  }
  return (
    payment.payment_mode === 'settled' &&
    Boolean(payment.debt_transaction_id) &&
    Number(payment.debt_amount || 0) === 0
  );
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

export function isValidFixedExpenseCategory(
  value: unknown
): value is FixedExpenseCategory {
  return (
    typeof value === 'string' &&
    (FIXED_EXPENSE_CATEGORIES as readonly string[]).includes(value)
  );
}

export function validateFixedExpenseInput(
  raw: Record<string, unknown>
): ValidationResult<SanitizedFixedExpenseInput> {
  const rawName = typeof raw.name === 'string' ? raw.name.trim() : '';
  if (rawName.length === 0) {
    return { valid: false, error: 'El nombre del gasto fijo es obligatorio.' };
  }
  if (rawName.length > 80) {
    return {
      valid: false,
      error: 'El nombre del gasto fijo no puede superar los 80 caracteres.',
    };
  }

  const parsedAmount = Number(raw.amount);
  if (!Number.isFinite(parsedAmount) || parsedAmount < 0) {
    return {
      valid: false,
      error: 'El monto debe ser un número válido mayor o igual a 0.',
    };
  }

  const parsedDueDay = Number(raw.due_day);
  if (
    !Number.isInteger(parsedDueDay) ||
    parsedDueDay < 1 ||
    parsedDueDay > 31
  ) {
    return {
      valid: false,
      error: 'El día de vencimiento debe ser un entero entre 1 y 31.',
    };
  }

  const category: FixedExpenseCategory = isValidFixedExpenseCategory(raw.category)
    ? raw.category
    : 'Servicios';

  const defaultPayerId =
    typeof raw.default_payer_id === 'string' && raw.default_payer_id.trim().length > 0
      ? raw.default_payer_id.trim()
      : null;

  const rawNotes = typeof raw.notes === 'string' ? raw.notes.trim() : '';
  if (rawNotes.length > 240) {
    return {
      valid: false,
      error: 'Las notas no pueden superar los 240 caracteres.',
    };
  }

  const isActive =
    typeof raw.is_active === 'boolean' ? raw.is_active : true;

  return {
    valid: true,
    value: {
      name: rawName,
      amount: roundMoney(parsedAmount),
      due_day: parsedDueDay,
      category,
      default_payer_id: defaultPayerId,
      notes: rawNotes.length > 0 ? rawNotes : null,
      is_active: isActive,
    },
  };
}

/**
 * Calcula la fecha efectiva de vencimiento en un período YYYY-MM,
 * clampeando dueDay al último día real del mes (ej. día 31 en febrero -> 28 o 29).
 */
export function computeEffectiveDueDate(
  periodMonth: string,
  dueDay: number
): string {
  if (!isValidMonthKey(periodMonth)) {
    throw new Error(`Período inválido: ${periodMonth}`);
  }
  const [yearStr, monthStr] = periodMonth.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr); // 1..12
  const lastDayOfMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const clampedDay = Math.max(1, Math.min(Math.floor(dueDay), lastDayOfMonth));

  return `${yearStr}-${monthStr}-${String(clampedDay).padStart(2, '0')}`;
}

function toLocalUtcMidnightMs(date: Date): number {
  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Argentina/Buenos_Aires',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(date);

    const y = Number(parts.find((p) => p.type === 'year')?.value);
    const m = Number(parts.find((p) => p.type === 'month')?.value);
    const d = Number(parts.find((p) => p.type === 'day')?.value);
    if (Number.isInteger(y) && Number.isInteger(m) && Number.isInteger(d)) {
      return Date.UTC(y, m - 1, d);
    }
  } catch {
    // Fallback UTC
  }

  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function computeFixedExpenseDueStatus(
  periodMonth: string,
  dueDay: number,
  payment: FixedExpensePayment | null,
  referenceDate: Date = new Date()
): {
  due_status: FixedExpenseDueStatus;
  effective_due_date: string;
  days_until_due: number;
} {
  const effectiveDueDate = computeEffectiveDueDate(periodMonth, dueDay);
  const [y, m, d] = effectiveDueDate.split('-').map(Number);
  const dueMidnightMs = Date.UTC(y, m - 1, d);
  const todayMidnightMs = toLocalUtcMidnightMs(referenceDate);
  const daysUntilDue = Math.round((dueMidnightMs - todayMidnightMs) / 86_400_000);

  if (payment) {
    return {
      due_status: 'paid',
      effective_due_date: effectiveDueDate,
      days_until_due: daysUntilDue,
    };
  }

  if (daysUntilDue < 0) {
    return {
      due_status: 'overdue',
      effective_due_date: effectiveDueDate,
      days_until_due: daysUntilDue,
    };
  }

  if (daysUntilDue <= 5) {
    return {
      due_status: 'due_soon',
      effective_due_date: effectiveDueDate,
      days_until_due: daysUntilDue,
    };
  }

  return {
    due_status: 'upcoming',
    effective_due_date: effectiveDueDate,
    days_until_due: daysUntilDue,
  };
}

/**
 * Motor Contable Puro de Gastos Fijos:
 * - Modo 'settled' ("Pagado"): registra el gasto total en Agyke con classification='0' y debt_impact=0.
 * - Modo 'with_debt' ("Pagado con diferencia / deuda"):
 *   Garantiza estrictamente:
 *   1) Sumatoria de `amount` === paidAmount (CERO doble conteo en totales/analítica)
 *   2) Sumatoria de `debt_impact` === +debtAmount para `payerUserId` (impacto exacto en net_balance)
 *   3) Cada transacción cumple `debt_impact === calculateDebtImpact(amount, classification)`.
 */
export function buildFixedExpensePaymentTransactions(
  params: BuildFixedPaymentTransactionsParams
): ValidationResult<{
  transactions: GeneratedFixedTransactionDraft[];
  sanitizedPaidAmount: number;
  sanitizedDebtAmount: number;
}> {
  const name = params.expenseName.trim();
  if (!name) {
    return { valid: false, error: 'Nombre de gasto fijo inválido.' };
  }
  if (!isValidMonthKey(params.periodMonth)) {
    return { valid: false, error: 'Período mensual inválido (formato YYYY-MM).' };
  }
  if (!params.payerUserId || !params.payerUserId.trim()) {
    return { valid: false, error: 'Debés seleccionar un usuario responsable.' };
  }

  const paidAmount = roundMoney(Number(params.paidAmount));
  if (!Number.isFinite(paidAmount) || paidAmount <= 0) {
    return { valid: false, error: 'El monto pagado debe ser mayor a $0.' };
  }

  const { shortLabel } = formatMonthLabels(params.periodMonth);
  const baseConcept = `[Fijo] ${name} (${shortLabel})`;

  if (params.paymentMode === 'settled') {
    return {
      valid: true,
      value: {
        sanitizedPaidAmount: paidAmount,
        sanitizedDebtAmount: 0,
        transactions: [
          {
            user_id: params.payerUserId,
            amount: paidAmount,
            concept: baseConcept,
            classification: '0',
            debt_impact: 0,
            role: 'primary',
          },
        ],
      },
    };
  }

  if (params.paymentMode === 'shared') {
    const counterpartUserId = params.counterpartUserId?.trim();
    if (!counterpartUserId) {
      return {
        valid: false,
        error: 'Se necesitan dos usuarios registrados para dividir el gasto 50/50.',
      };
    }
    if (counterpartUserId === params.payerUserId) {
      return {
        valid: false,
        error: 'Los dos participantes del pago compartido deben ser usuarios distintos.',
      };
    }

    const halfA = roundMoney(paidAmount / 2);
    const halfB = roundMoney(paidAmount - halfA);

    return {
      valid: true,
      value: {
        sanitizedPaidAmount: paidAmount,
        sanitizedDebtAmount: 0,
        transactions: [
          {
            user_id: params.payerUserId,
            amount: halfA,
            concept: `${baseConcept} · Parte 50%`,
            classification: '50',
            debt_impact: roundMoney(halfA / 2),
            role: 'primary',
          },
          {
            user_id: counterpartUserId,
            amount: halfB,
            concept: `${baseConcept} · Parte 50%`,
            classification: '50',
            debt_impact: roundMoney(halfB / 2),
            role: 'debt',
          },
        ],
      },
    };
  }

  // Modo 'with_debt'
  const debtAmount = roundMoney(Number(params.debtAmount));
  if (!Number.isFinite(debtAmount) || debtAmount <= 0) {
    return {
      valid: false,
      error: 'La diferencia a favor debe ser mayor a $0.',
    };
  }
  if (debtAmount > paidAmount) {
    return {
      valid: false,
      error: 'La diferencia a favor no puede superar el monto total pagado.',
    };
  }

  const halfAmount = paidAmount / 2;

  // Subcaso 1: cubrió exactamente la mitad completa (50/50 clásico)
  if (Math.abs(debtAmount - halfAmount) < 0.01) {
    return {
      valid: true,
      value: {
        sanitizedPaidAmount: paidAmount,
        sanitizedDebtAmount: roundMoney(halfAmount),
        transactions: [
          {
            user_id: params.payerUserId,
            amount: paidAmount,
            concept: baseConcept,
            classification: '50',
            debt_impact: roundMoney(halfAmount),
            role: 'primary',
          },
        ],
      },
    };
  }

  // Subcaso 2: cubrió el 100% como favor completo
  if (Math.abs(debtAmount - paidAmount) < 0.01) {
    return {
      valid: true,
      value: {
        sanitizedPaidAmount: paidAmount,
        sanitizedDebtAmount: paidAmount,
        transactions: [
          {
            user_id: params.payerUserId,
            amount: paidAmount,
            concept: baseConcept,
            classification: '100',
            debt_impact: paidAmount,
            role: 'primary',
          },
        ],
      },
    };
  }

  // Subcaso 3: diferencia parcial (ej. ayudó con $50.000 sobre $400.000)
  // Descomposición exacta sin doble conteo: (M - D) en '0' + D en '100'
  const settledPortion = roundMoney(paidAmount - debtAmount);
  return {
    valid: true,
    value: {
      sanitizedPaidAmount: paidAmount,
      sanitizedDebtAmount: debtAmount,
      transactions: [
        {
          user_id: params.payerUserId,
          amount: settledPortion,
          concept: `${baseConcept} · Base saldada`,
          classification: '0',
          debt_impact: 0,
          role: 'primary',
        },
        {
          user_id: params.payerUserId,
          amount: debtAmount,
          concept: `${baseConcept} · Diferencia a favor`,
          classification: '100',
          debt_impact: debtAmount,
          role: 'debt',
        },
      ],
    },
  };
}

export function buildMonthlyFixedExpenseItems(
  expenses: readonly FixedExpense[],
  payments: readonly FixedExpensePayment[],
  periodMonth: string,
  referenceDate: Date = new Date()
): {
  activeItems: FixedExpenseMonthlyItem[];
  inactiveItems: FixedExpense[];
} {
  const paymentByExpenseId = new Map<string, FixedExpensePayment>();
  for (const payment of payments) {
    if (payment.period_month === periodMonth) {
      paymentByExpenseId.set(payment.fixed_expense_id, payment);
    }
  }

  const activeItems: FixedExpenseMonthlyItem[] = [];
  const inactiveItems: FixedExpense[] = [];

  for (const expense of expenses) {
    const normalized: FixedExpense = {
      ...expense,
      amount: roundMoney(Number(expense.amount)),
      due_day: Number(expense.due_day),
    };

    if (!normalized.is_active) {
      inactiveItems.push(normalized);
      continue;
    }

    const payment = paymentByExpenseId.get(normalized.id) ?? null;
    const dueInfo = computeFixedExpenseDueStatus(
      periodMonth,
      normalized.due_day,
      payment,
      referenceDate
    );

    activeItems.push({
      ...normalized,
      payment,
      ...dueInfo,
    });
  }

  // Ordenamiento operativo: vencidos -> vence pronto -> pendiente (por due_day) -> pagados (por due_day)
  const STATUS_RANK: Record<FixedExpenseDueStatus, number> = {
    overdue: 0,
    due_soon: 1,
    upcoming: 2,
    paid: 3,
  };

  activeItems.sort((a, b) => {
    const rankDiff = STATUS_RANK[a.due_status] - STATUS_RANK[b.due_status];
    if (rankDiff !== 0) return rankDiff;
    if (a.due_day !== b.due_day) return a.due_day - b.due_day;
    return a.name.localeCompare(b.name);
  });

  inactiveItems.sort((a, b) => a.name.localeCompare(b.name));

  return { activeItems, inactiveItems };
}

export function summarizeMonthlyFixedExpenses(
  items: readonly FixedExpenseMonthlyItem[]
): FixedExpensesMonthlySummary {
  let totalExpected = 0;
  let totalPaid = 0;
  let totalPending = 0;
  let paidCount = 0;
  let pendingCount = 0;
  let overdueCount = 0;
  let totalDebtGenerated = 0;

  let nextDueCandidate: FixedExpenseMonthlyItem | null = null;

  for (const item of items) {
    const expected = roundMoney(Number(item.amount));
    totalExpected = roundMoney(totalExpected + expected);

    if (item.payment) {
      paidCount += 1;
      totalPaid = roundMoney(totalPaid + Number(item.payment.paid_amount));
      totalDebtGenerated = roundMoney(
        totalDebtGenerated + Number(item.payment.debt_amount || 0)
      );
    } else {
      pendingCount += 1;
      totalPending = roundMoney(totalPending + expected);
      if (item.due_status === 'overdue') {
        overdueCount += 1;
      }

      if (
        !nextDueCandidate ||
        item.days_until_due < nextDueCandidate.days_until_due
      ) {
        nextDueCandidate = item;
      }
    }
  }

  return {
    totalExpected,
    totalPaid,
    totalPending,
    paidCount,
    pendingCount,
    overdueCount,
    totalDebtGenerated,
    nextDueItem: nextDueCandidate
      ? {
          id: nextDueCandidate.id,
          name: nextDueCandidate.name,
          effective_due_date: nextDueCandidate.effective_due_date,
          days_until_due: nextDueCandidate.days_until_due,
          amount: nextDueCandidate.amount,
        }
      : null,
  };
}
