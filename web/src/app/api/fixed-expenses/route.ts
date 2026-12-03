import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { getCurrentMonthKey, isValidMonthKey } from '@/shared/lib/ledger-period';
import {
  buildMonthlyFixedExpenseItems,
  summarizeMonthlyFixedExpenses,
  validateFixedExpenseInput,
} from '@/shared/services/fixed-expenses';
import type {
  FixedExpense,
  FixedExpensePayment,
  FixedExpensesApiPayload,
  User,
} from '@/types/database';

const supabaseUrl =
  process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

const supabase = createClient(supabaseUrl, supabaseKey);

export const dynamic = 'force-dynamic';

function isMissingTableError(code?: string): boolean {
  return code === '42P01' || code === 'PGRST205';
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const requestedMonth = searchParams.get('month');
    const periodMonth =
      requestedMonth && isValidMonthKey(requestedMonth)
        ? requestedMonth
        : getCurrentMonthKey();

    const [usersRes, expensesRes, paymentsRes] = await Promise.all([
      supabase.from('users').select('*').order('created_at', { ascending: true }),
      supabase.from('fixed_expenses').select('*').order('due_day', { ascending: true }),
      supabase
        .from('fixed_expense_payments')
        .select('*')
        .eq('period_month', periodMonth),
    ]);

    const users = (usersRes.data || []) as User[];

    if (
      (expensesRes.error && isMissingTableError(expensesRes.error.code)) ||
      (paymentsRes.error && isMissingTableError(paymentsRes.error.code))
    ) {
      const fallback: FixedExpensesApiPayload = {
        periodMonth,
        items: [],
        inactiveItems: [],
        users,
        summary: summarizeMonthlyFixedExpenses([]),
        migrationRequired: true,
      };
      return NextResponse.json(fallback);
    }

    if (expensesRes.error) throw expensesRes.error;
    if (paymentsRes.error) throw paymentsRes.error;

    const expenses = (expensesRes.data || []) as FixedExpense[];
    const payments = (paymentsRes.data || []) as FixedExpensePayment[];

    const { activeItems, inactiveItems } = buildMonthlyFixedExpenseItems(
      expenses,
      payments,
      periodMonth
    );

    const summary = summarizeMonthlyFixedExpenses(activeItems);

    const payload: FixedExpensesApiPayload = {
      periodMonth,
      items: activeItems,
      inactiveItems,
      users,
      summary,
      migrationRequired: false,
    };

    return NextResponse.json(payload);
  } catch (err: unknown) {
    console.error('[API FixedExpenses GET Error]:', err);
    const message =
      err instanceof Error ? err.message : 'Error al obtener gastos fijos';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as Record<string, unknown>;
    const validation = validateFixedExpenseInput(body);

    if (!validation.valid || !validation.value) {
      return NextResponse.json(
        { error: validation.error || 'Datos de gasto fijo inválidos.' },
        { status: 400 }
      );
    }

    const nowIso = new Date().toISOString();
    const { data, error } = await supabase
      .from('fixed_expenses')
      .insert({
        ...validation.value,
        updated_at: nowIso,
      })
      .select('*')
      .single();

    if (error) {
      if (isMissingTableError(error.code)) {
        return NextResponse.json(
          {
            error:
              'Las tablas de Gastos Fijos aún no fueron migradas en Supabase. Ejecutá supabase/schema.sql.',
          },
          { status: 503 }
        );
      }
      throw error;
    }

    return NextResponse.json({ expense: data as FixedExpense }, { status: 201 });
  } catch (err: unknown) {
    console.error('[API FixedExpenses POST Error]:', err);
    const message =
      err instanceof Error ? err.message : 'Error al crear gasto fijo';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
