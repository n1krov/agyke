import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { isValidMonthKey } from '@/shared/lib/ledger-period';
import { updateBalance } from '@/shared/services/balance';
import { buildFixedExpensePaymentTransactions } from '@/shared/services/fixed-expenses';
import type {
  FixedExpense,
  FixedExpensePayment,
  FixedPaymentMode,
  Transaction,
} from '@/types/database';

const supabaseUrl =
  process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

const supabase = createClient(supabaseUrl, supabaseKey);

export const dynamic = 'force-dynamic';

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as {
      period_month?: unknown;
      payment_mode?: unknown;
      paid_amount?: unknown;
      debt_amount?: unknown;
      payer_user_id?: unknown;
      counterpart_user_id?: unknown;
      notes?: unknown;
    };

    const periodMonth =
      typeof body.period_month === 'string' ? body.period_month.trim() : '';
    const paymentMode: FixedPaymentMode | null =
      body.payment_mode === 'settled' ||
      body.payment_mode === 'shared' ||
      body.payment_mode === 'with_debt'
        ? body.payment_mode
        : null;
    const payerUserId =
      typeof body.payer_user_id === 'string' ? body.payer_user_id.trim() : '';

    if (!paymentMode) {
      return NextResponse.json(
        { error: 'Modalidad de pago inválida (settled | shared | with_debt).' },
        { status: 400 }
      );
    }

    const { data: expenseData, error: expenseError } = await supabase
      .from('fixed_expenses')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (expenseError) throw expenseError;
    if (!expenseData) {
      return NextResponse.json(
        { error: 'Gasto fijo no encontrado.' },
        { status: 404 }
      );
    }

    const expense = expenseData as FixedExpense;

    let counterpartUserId =
      typeof body.counterpart_user_id === 'string' &&
      body.counterpart_user_id.trim().length > 0
        ? body.counterpart_user_id.trim()
        : undefined;

    if (paymentMode === 'shared' && !counterpartUserId) {
      const { data: usersData, error: usersError } = await supabase
        .from('users')
        .select('id')
        .order('created_at', { ascending: true });

      if (usersError) throw usersError;
      const otherUser = (usersData as Array<{ id: string }> | null)?.find(
        (u) => u.id !== payerUserId
      );
      counterpartUserId = otherUser?.id;
    }

    const draftResult = buildFixedExpensePaymentTransactions({
      expenseName: expense.name,
      periodMonth,
      paymentMode,
      paidAmount: Number(body.paid_amount),
      debtAmount:
        body.debt_amount !== undefined && body.debt_amount !== null
          ? Number(body.debt_amount)
          : undefined,
      payerUserId,
      counterpartUserId,
    });

    if (!draftResult.valid || !draftResult.value) {
      return NextResponse.json(
        { error: draftResult.error || 'Parámetros de pago inválidos.' },
        { status: 400 }
      );
    }

    // Evitar doble pago en el mismo período
    const { data: existingPayment, error: checkError } = await supabase
      .from('fixed_expense_payments')
      .select('id')
      .eq('fixed_expense_id', id)
      .eq('period_month', periodMonth)
      .maybeSingle();

    if (checkError) throw checkError;
    if (existingPayment) {
      return NextResponse.json(
        {
          error: `Este gasto fijo ya fue registrado como pagado en ${periodMonth}.`,
        },
        { status: 409 }
      );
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

      if (txError) {
        // Rollback defensivo si falló la segunda transacción
        if (insertedTransactions.length > 0) {
          await supabase
            .from('transactions')
            .delete()
            .in(
              'id',
              insertedTransactions.map((t) => t.id)
            );
        }
        throw txError;
      }

      const createdTx = txData as Transaction;
      insertedTransactions.push(createdTx);
      if (draft.role === 'primary') {
        primaryTxId = createdTx.id;
      } else {
        debtTxId = createdTx.id;
      }
    }

    const rawNotes = typeof body.notes === 'string' ? body.notes.trim() : '';

    let { data: paymentData, error: paymentError } = await supabase
      .from('fixed_expense_payments')
      .insert({
        fixed_expense_id: id,
        period_month: periodMonth,
        payment_mode: paymentMode,
        paid_amount: draftResult.value.sanitizedPaidAmount,
        debt_amount: draftResult.value.sanitizedDebtAmount,
        payer_user_id: payerUserId,
        primary_transaction_id: primaryTxId,
        debt_transaction_id: debtTxId,
        notes: rawNotes.length > 0 ? rawNotes : null,
      })
      .select('*')
      .single();

    // Compatibilidad cero-downtime si Postgres aún no corrió el ALTER TABLE para 'shared'
    if (
      paymentError &&
      paymentMode === 'shared' &&
      (paymentError as { code?: string }).code === '23514'
    ) {
      const retry = await supabase
        .from('fixed_expense_payments')
        .insert({
          fixed_expense_id: id,
          period_month: periodMonth,
          payment_mode: 'settled',
          paid_amount: draftResult.value.sanitizedPaidAmount,
          debt_amount: 0,
          payer_user_id: payerUserId,
          primary_transaction_id: primaryTxId,
          debt_transaction_id: debtTxId,
          notes: rawNotes.length > 0 ? rawNotes : null,
        })
        .select('*')
        .single();
      paymentData = retry.data;
      paymentError = retry.error;
    }

    if (paymentError) {
      // Rollback defensivo de transacciones creadas
      if (insertedTransactions.length > 0) {
        await supabase
          .from('transactions')
          .delete()
          .in(
            'id',
            insertedTransactions.map((t) => t.id)
          );
      }
      throw paymentError;
    }

    const netBalance = await updateBalance();

    return NextResponse.json(
      {
        payment: paymentData as FixedExpensePayment,
        transactions: insertedTransactions,
        netBalance,
      },
      { status: 201 }
    );
  } catch (err: unknown) {
    console.error('[API FixedExpenses PAY POST Error]:', err);
    const message =
      err instanceof Error ? err.message : 'Error al registrar el pago';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { searchParams } = new URL(request.url);
    const periodMonth = searchParams.get('month') || '';

    if (!isValidMonthKey(periodMonth)) {
      return NextResponse.json(
        { error: 'Parámetro month inválido (formato YYYY-MM).' },
        { status: 400 }
      );
    }

    const { data: paymentRow, error: fetchError } = await supabase
      .from('fixed_expense_payments')
      .select('*')
      .eq('fixed_expense_id', id)
      .eq('period_month', periodMonth)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!paymentRow) {
      return NextResponse.json(
        { error: 'No existe un pago registrado para ese período.' },
        { status: 404 }
      );
    }

    const payment = paymentRow as FixedExpensePayment;

    const { error: deletePaymentError } = await supabase
      .from('fixed_expense_payments')
      .delete()
      .eq('id', payment.id);

    if (deletePaymentError) throw deletePaymentError;

    const txIdsToDelete = [
      payment.primary_transaction_id,
      payment.debt_transaction_id,
    ].filter((txId): txId is string => Boolean(txId));

    if (txIdsToDelete.length > 0) {
      const { error: deleteTxError } = await supabase
        .from('transactions')
        .delete()
        .in('id', txIdsToDelete);

      if (deleteTxError) throw deleteTxError;
    }

    const netBalance = await updateBalance();

    return NextResponse.json({
      undone: true,
      deletedTransactionIds: txIdsToDelete,
      netBalance,
    });
  } catch (err: unknown) {
    console.error('[API FixedExpenses PAY DELETE Error]:', err);
    const message =
      err instanceof Error ? err.message : 'Error al deshacer el pago';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
