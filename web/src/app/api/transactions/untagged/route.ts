import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  filterTransactionsByPeriod,
  isValidMonthKey,
} from '@/shared/lib/ledger-period';
import type { Transaction } from '@/types/database';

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

    const [txRes, txTagsRes] = await Promise.all([
      supabase
        .from('transactions')
        .select('*, users(*)')
        .order('created_at', { ascending: false }),
      supabase.from('transaction_tags').select('transaction_id'),
    ]);

    if (txRes.error) {
      throw txRes.error;
    }

    const taggedTransactionIds = new Set<string>();
    if (!txTagsRes.error && txTagsRes.data) {
      for (const row of txTagsRes.data as { transaction_id: string }[]) {
        if (row.transaction_id) {
          taggedTransactionIds.add(row.transaction_id);
        }
      }
    } else if (txTagsRes.error && !isMissingTableError(txTagsRes.error.code)) {
      throw txTagsRes.error;
    }

    const rawTransactions = (txRes.data || []) as Transaction[];
    let untagged: Transaction[] = rawTransactions
      .filter((tx) => !taggedTransactionIds.has(tx.id))
      .map((tx) => ({
        ...tx,
        tags: [],
      }));

    if (requestedMonth && isValidMonthKey(requestedMonth)) {
      untagged = filterTransactionsByPeriod(untagged, requestedMonth);
    }

    return NextResponse.json({
      transactions: untagged,
      total: untagged.length,
    });
  } catch (err: unknown) {
    console.error('[API Transactions Untagged GET Error]:', err);
    const message =
      err instanceof Error
        ? err.message
        : 'Error al obtener gastos sin clasificar';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
