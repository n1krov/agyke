import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { validateFixedExpenseInput } from '@/shared/services/fixed-expenses';
import type { FixedExpense } from '@/types/database';

const supabaseUrl =
  process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const supabaseKey =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  '';

const supabase = createClient(supabaseUrl, supabaseKey);

export const dynamic = 'force-dynamic';

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as Record<string, unknown>;

    const { data: existing, error: fetchError } = await supabase
      .from('fixed_expenses')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchError) throw fetchError;
    if (!existing) {
      return NextResponse.json(
        { error: 'Gasto fijo no encontrado.' },
        { status: 404 }
      );
    }

    const current = existing as FixedExpense;
    const merged: Record<string, unknown> = {
      name: 'name' in body ? body.name : current.name,
      amount: 'amount' in body ? body.amount : current.amount,
      due_day: 'due_day' in body ? body.due_day : current.due_day,
      category: 'category' in body ? body.category : current.category,
      default_payer_id:
        'default_payer_id' in body
          ? body.default_payer_id
          : current.default_payer_id,
      notes: 'notes' in body ? body.notes : current.notes,
      is_active: 'is_active' in body ? body.is_active : current.is_active,
    };

    const validation = validateFixedExpenseInput(merged);
    if (!validation.valid || !validation.value) {
      return NextResponse.json(
        { error: validation.error || 'Datos de actualización inválidos.' },
        { status: 400 }
      );
    }

    const { data, error } = await supabase
      .from('fixed_expenses')
      .update({
        ...validation.value,
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select('*')
      .single();

    if (error) throw error;

    return NextResponse.json({ expense: data as FixedExpense });
  } catch (err: unknown) {
    console.error('[API FixedExpenses PATCH Error]:', err);
    const message =
      err instanceof Error ? err.message : 'Error al actualizar gasto fijo';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;

    // Las transacciones históricas en `transactions` se preservan (ON DELETE SET NULL)
    const { error } = await supabase
      .from('fixed_expenses')
      .delete()
      .eq('id', id);

    if (error) throw error;

    return NextResponse.json({ deleted: true, id });
  } catch (err: unknown) {
    console.error('[API FixedExpenses DELETE Error]:', err);
    const message =
      err instanceof Error ? err.message : 'Error al eliminar gasto fijo';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
