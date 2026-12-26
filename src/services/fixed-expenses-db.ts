import { supabase } from '../lib/supabase';
import { formatMonthLabels, getCurrentMonthKey, isValidMonthKey } from '../lib/ledger-period';
import { updateBalance } from './balance';
import {
  buildFixedExpensePaymentTransactions,
  buildMonthlyFixedExpenseItems,
  summarizeMonthlyFixedExpenses,
} from './fixed-expenses';
import type {
  FixedExpense,
  FixedExpenseMonthlyItem,
  FixedExpensePayment,
  FixedExpensesMonthlySummary,
  FixedPaymentMode,
  Transaction,
  User,
} from '../types/database';

export interface MonthlyFixedExpensesSnapshot {
  periodMonth: string;
  periodLabel: string;
  activeItems: FixedExpenseMonthlyItem[];
  inactiveItems: FixedExpense[];
  summary: FixedExpensesMonthlySummary;
  users: User[];
  migrationRequired: boolean;
}

export type RecordFixedPaymentResult =
  | {
      ok: true;
      expense: FixedExpense;
      payment: FixedExpensePayment;
      transactions: Transaction[];
      netBalance: number;
    }
  | {
      ok: false;
      code: 'NOT_FOUND' | 'ALREADY_PAID' | 'VALIDATION' | 'DB_ERROR';
      error: string;
    };

interface PostgrestLikeError {
  code?: string;
  message?: string;
}

function isMissingFixedExpensesTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const pgErr = error as PostgrestLikeError;
  if (pgErr.code === '42P01' || pgErr.code === 'PGRST205') return true;
  if (typeof pgErr.message === 'string') {
    const lower = pgErr.message.toLowerCase();
    return (
      lower.includes('fixed_expenses') ||
      lower.includes('fixed_expense_payments')
    ) && (lower.includes('does not exist') || lower.includes('not find') || lower.includes('schema cache'));
  }
  return false;
}

function emptySummary(): FixedExpensesMonthlySummary {
  return {
    totalExpected: 0,
    totalPaid: 0,
    totalPending: 0,
    paidCount: 0,
    pendingCount: 0,
    overdueCount: 0,
    totalDebtGenerated: 0,
    nextDueItem: null,
  };
}

export async function fetchMonthlyFixedExpensesSnapshot(
  periodMonth?: string,
  referenceDate: Date = new Date()
): Promise<MonthlyFixedExpensesSnapshot> {
  const resolvedMonth =
    periodMonth && isValidMonthKey(periodMonth)
      ? periodMonth
      : getCurrentMonthKey(referenceDate);
  const { longLabel } = formatMonthLabels(resolvedMonth);

  const [expensesRes, paymentsRes, usersRes] = await Promise.all([
    supabase.from('fixed_expenses').select('*').order('due_day', { ascending: true }),
    supabase
      .from('fixed_expense_payments')
      .select('*')
      .eq('period_month', resolvedMonth),
    supabase.from('users').select('*').order('created_at', { ascending: true }),
  ]);

  if (
    isMissingFixedExpensesTableError(expensesRes.error) ||
    isMissingFixedExpensesTableError(paymentsRes.error)
  ) {
    return {
      periodMonth: resolvedMonth,
      periodLabel: longLabel,
      activeItems: [],
      inactiveItems: [],
      summary: emptySummary(),
      users: (usersRes.data as User[] | null) ?? [],
      migrationRequired: true,
    };
  }

  if (expensesRes.error) {
    throw expensesRes.error;
  }
  if (paymentsRes.error) {
    throw paymentsRes.error;
  }
  if (usersRes.error) {
    throw usersRes.error;
  }

  const expenses = (expensesRes.data as FixedExpense[] | null) ?? [];
  const payments = (paymentsRes.data as FixedExpensePayment[] | null) ?? [];
  const users = (usersRes.data as User[] | null) ?? [];

  const { activeItems, inactiveItems } = buildMonthlyFixedExpenseItems(
    expenses,
    payments,
    resolvedMonth,
    referenceDate
  );
  const summary = summarizeMonthlyFixedExpenses(activeItems);

  return {
    periodMonth: resolvedMonth,
    periodLabel: longLabel,
    activeItems,
    inactiveItems,
    summary,
    users,
    migrationRequired: false,
  };
}

export interface RecordFixedExpensePaymentParams {
  fixedExpenseId: string;
  periodMonth: string;
  paymentMode: FixedPaymentMode;
  debtAmount?: number;
  payerUserId: string;
  counterpartUserId?: string;
  notes?: string;
}

export async function recordFixedExpensePaymentFromBot(
  params: RecordFixedExpensePaymentParams
): Promise<RecordFixedPaymentResult> {
  try {
    const fixedExpenseId = params.fixedExpenseId.trim();
    const periodMonth = params.periodMonth.trim();
    const payerUserId = params.payerUserId.trim();

    if (!fixedExpenseId) {
      return {
        ok: false,
        code: 'VALIDATION',
        error: 'Identificador de gasto fijo inválido.',
      };
    }

    if (!isValidMonthKey(periodMonth)) {
      return {
        ok: false,
        code: 'VALIDATION',
        error: 'Período mensual inválido (formato YYYY-MM).',
      };
    }

    const { data: expenseData, error: expenseError } = await supabase
      .from('fixed_expenses')
      .select('*')
      .eq('id', fixedExpenseId)
      .maybeSingle();

    if (expenseError) {
      console.error('[FixedExpensesDB] Error buscando gasto fijo:', expenseError);
      return {
        ok: false,
        code: 'DB_ERROR',
        error: 'No se pudo consultar el gasto fijo en la base de datos.',
      };
    }

    if (!expenseData) {
      return {
        ok: false,
        code: 'NOT_FOUND',
        error: 'No se encontró el gasto fijo solicitado.',
      };
    }

    const expense = expenseData as FixedExpense;

    // Verificar doble pago para (fixed_expense_id, period_month)
    const { data: existingPayment, error: existingError } = await supabase
      .from('fixed_expense_payments')
      .select('id')
      .eq('fixed_expense_id', fixedExpenseId)
      .eq('period_month', periodMonth)
      .maybeSingle();

    if (existingError) {
      console.error('[FixedExpensesDB] Error verificando pago existente:', existingError);
      return {
        ok: false,
        code: 'DB_ERROR',
        error: 'No se pudo verificar el estado de pago del período.',
      };
    }

    if (existingPayment) {
      return {
        ok: false,
        code: 'ALREADY_PAID',
        error: `El gasto fijo "${expense.name}" ya está marcado como pagado en ${periodMonth}.`,
      };
    }

    let counterpartUserId = params.counterpartUserId?.trim() || undefined;
    if (params.paymentMode === 'shared' && !counterpartUserId) {
      const { data: usersData, error: usersErr } = await supabase
        .from('users')
        .select('id')
        .order('created_at', { ascending: true });

      if (usersErr) {
        console.error('[FixedExpensesDB] Error consultando contraparte:', usersErr);
        return {
          ok: false,
          code: 'DB_ERROR',
          error: 'No se pudo obtener el segundo usuario para dividir el gasto 50/50.',
        };
      }

      const otherUser = (usersData as Array<{ id: string }> | null)?.find(
        (u) => u.id !== payerUserId
      );
      counterpartUserId = otherUser?.id;
    }

    const draftResult = buildFixedExpensePaymentTransactions({
      expenseName: expense.name,
      periodMonth,
      paymentMode: params.paymentMode,
      paidAmount: Number(expense.amount),
      debtAmount: params.debtAmount,
      payerUserId,
      counterpartUserId,
    });

    if (!draftResult.valid || !draftResult.value) {
      return {
        ok: false,
        code: 'VALIDATION',
        error: draftResult.error || 'Parámetros de pago inválidos.',
      };
    }

    const insertedTransactions: Transaction[] = [];
    let primaryTxId: string | null = null;
    let debtTxId: string | null = null;

    for (const draft of draftResult.value.transactions) {
      const { data: txData, error: txError } = await supabase
        .from('transactions')
        .insert({
          user_id: draft.user_id,
          amount: draft.amount,
          concept: draft.concept,
          classification: draft.classification,
          debt_impact: draft.debt_impact,
        })
        .select('*')
        .single();

      if (txError || !txData) {
        if (insertedTransactions.length > 0) {
          await supabase
            .from('transactions')
            .delete()
            .in(
              'id',
              insertedTransactions.map((t) => t.id)
            );
        }
        console.error('[FixedExpensesDB] Error insertando transacción de fijo:', txError);
        return {
          ok: false,
          code: 'DB_ERROR',
          error: 'No se pudo registrar la transacción asociada al gasto fijo.',
        };
      }

      const createdTx = txData as Transaction;
      insertedTransactions.push(createdTx);
      if (draft.role === 'primary') {
        primaryTxId = createdTx.id;
      } else {
        debtTxId = createdTx.id;
      }
    }

    const cleanNotes = params.notes?.trim() || null;

    let { data: paymentData, error: paymentError } = await supabase
      .from('fixed_expense_payments')
      .insert({
        fixed_expense_id: fixedExpenseId,
        period_month: periodMonth,
        payment_mode: params.paymentMode,
        paid_amount: draftResult.value.sanitizedPaidAmount,
        debt_amount: draftResult.value.sanitizedDebtAmount,
        payer_user_id: payerUserId,
        primary_transaction_id: primaryTxId,
        debt_transaction_id: debtTxId,
        notes: cleanNotes,
      })
      .select('*')
      .single();

    // Compatibilidad cero-downtime si Postgres aún no corrió el ALTER TABLE para 'shared'
    if (
      paymentError &&
      params.paymentMode === 'shared' &&
      (paymentError as PostgrestLikeError).code === '23514'
    ) {
      const retry = await supabase
        .from('fixed_expense_payments')
        .insert({
          fixed_expense_id: fixedExpenseId,
          period_month: periodMonth,
          payment_mode: 'settled',
          paid_amount: draftResult.value.sanitizedPaidAmount,
          debt_amount: 0,
          payer_user_id: payerUserId,
          primary_transaction_id: primaryTxId,
          debt_transaction_id: debtTxId,
          notes: cleanNotes,
        })
        .select('*')
        .single();
      paymentData = retry.data;
      paymentError = retry.error;
    }

    if (paymentError || !paymentData) {
      if (insertedTransactions.length > 0) {
        await supabase
          .from('transactions')
          .delete()
          .in(
            'id',
            insertedTransactions.map((t) => t.id)
          );
      }
      console.error('[FixedExpensesDB] Error insertando pago de fijo:', paymentError);
      return {
        ok: false,
        code: 'DB_ERROR',
        error: 'No se pudo guardar el registro de pago mensual.',
      };
    }

    const netBalance = await updateBalance();

    return {
      ok: true,
      expense,
      payment: paymentData as FixedExpensePayment,
      transactions: insertedTransactions,
      netBalance,
    };
  } catch (err) {
    console.error('[FixedExpensesDB] Excepción inesperada:', err);
    return {
      ok: false,
      code: 'DB_ERROR',
      error: 'Ocurrió un error inesperado al registrar el pago del gasto fijo.',
    };
  }
}
