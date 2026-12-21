import { supabase } from '../lib/supabase';
import {
  formatMonthLabels,
  getCurrentMonthKey,
  isValidMonthKey,
  toMonthKey,
} from '../lib/ledger-period';
import { updateBalance } from './balance';
import { fetchMonthlyFixedExpensesSnapshot } from './fixed-expenses-db';
import type {
  Balance,
  ClassificationType,
  Tag,
  Transaction,
  User,
} from '../types/database';

export type AssistantToolName =
  | 'get_balance'
  | 'get_fixed_expenses'
  | 'get_monthly_summary'
  | 'search_transactions'
  | 'get_recent_transactions';

export interface AssistantToolContext {
  currentUserId: string;
  currentUserName: string;
  referenceDate?: Date;
}

export interface BalanceToolResult {
  net_balance: number;
  status: 'settled' | 'user_b_owes_a' | 'user_a_owes_b' | 'single_user';
  debtor: string | null;
  creditor: string | null;
  amount_owed: number;
  formatted_summary: string;
  users: Array<{ name: string; alias: string | null }>;
}

interface TransactionTagLink {
  transaction_id: string;
  tag_id: string;
}

const VALID_CLASSIFICATIONS: readonly ClassificationType[] = ['50', '100', '-100', '0'];

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatArs(value: number): string {
  return `$${Math.abs(value).toLocaleString('es-AR', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })}`;
}

function getPreviousMonthKey(monthKey: string): string {
  const [yearStr, monthStr] = monthKey.split('-');
  let year = Number(yearStr);
  let month = Number(monthStr) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

function formatShortDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso.slice(0, 10);
  try {
    return new Intl.DateTimeFormat('es-AR', {
      timeZone: 'America/Argentina/Buenos_Aires',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    }).format(parsed);
  } catch {
    return parsed.toISOString().slice(0, 10);
  }
}

function isMissingTagTableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: string; message?: string };
  if (err.code === '42P01' || err.code === 'PGRST205') return true;
  if (typeof err.message === 'string') {
    const lower = err.message.toLowerCase();
    return lower.includes('tags') || lower.includes('transaction_tags');
  }
  return false;
}

async function fetchTagMaps(): Promise<{
  tagsById: Map<string, Tag>;
  txTagIds: Map<string, string[]>;
  tagsAvailable: boolean;
}> {
  const tagsById = new Map<string, Tag>();
  const txTagIds = new Map<string, string[]>();

  try {
    const [tagsRes, linksRes] = await Promise.all([
      supabase.from('tags').select('*'),
      supabase.from('transaction_tags').select('*'),
    ]);

    if (
      tagsRes.error && isMissingTagTableError(tagsRes.error)
    ) {
      return { tagsById, txTagIds, tagsAvailable: false };
    }
    if (
      linksRes.error && isMissingTagTableError(linksRes.error)
    ) {
      return { tagsById, txTagIds, tagsAvailable: false };
    }

    const tags = (tagsRes.data as Tag[] | null) ?? [];
    for (const tag of tags) {
      tagsById.set(tag.id, tag);
    }

    const links = (linksRes.data as TransactionTagLink[] | null) ?? [];
    for (const link of links) {
      const existing = txTagIds.get(link.transaction_id);
      if (existing) {
        existing.push(link.tag_id);
      } else {
        txTagIds.set(link.transaction_id, [link.tag_id]);
      }
    }

    return { tagsById, txTagIds, tagsAvailable: true };
  } catch (err) {
    console.warn('[BotDataTools] No se pudieron cargar etiquetas (fallback vacío):', err);
    return { tagsById, txTagIds, tagsAvailable: false };
  }
}

function resolveUserLabel(user: User | undefined): string {
  if (!user) return 'Desconocido';
  return user.name;
}

export async function toolGetBalance(): Promise<BalanceToolResult> {
  const [usersRes, balanceRes] = await Promise.all([
    supabase.from('users').select('*').order('created_at', { ascending: true }),
    supabase.from('balances').select('*').maybeSingle(),
  ]);

  if (usersRes.error) throw usersRes.error;
  const users = (usersRes.data as User[] | null) ?? [];

  if (users.length < 2) {
    return {
      net_balance: 0,
      status: 'single_user',
      debtor: null,
      creditor: null,
      amount_owed: 0,
      formatted_summary:
        'Cuentas saldadas ($0). Falta que el segundo usuario envíe /start al bot para vincular las cuentas.',
      users: users.map((u) => ({ name: u.name, alias: u.alias ?? null })),
    };
  }

  let net = balanceRes.data ? Number((balanceRes.data as Balance).net_balance) : null;
  if (net === null || Number.isNaN(net)) {
    try {
      net = await updateBalance();
    } catch (calcErr) {
      console.warn('[BotDataTools] No se pudo recalcular balance, usando 0:', calcErr);
      net = 0;
    }
  }

  net = roundMoney(net);
  const userA = users[0].name;
  const userB = users[1].name;

  if (net > 0) {
    return {
      net_balance: net,
      status: 'user_b_owes_a',
      debtor: userB,
      creditor: userA,
      amount_owed: net,
      formatted_summary: `${userB} le debe a ${userA} ${formatArs(net)}.`,
      users: users.map((u) => ({ name: u.name, alias: u.alias ?? null })),
    };
  }

  if (net < 0) {
    const abs = Math.abs(net);
    return {
      net_balance: net,
      status: 'user_a_owes_b',
      debtor: userA,
      creditor: userB,
      amount_owed: abs,
      formatted_summary: `${userA} le debe a ${userB} ${formatArs(abs)}.`,
      users: users.map((u) => ({ name: u.name, alias: u.alias ?? null })),
    };
  }

  return {
    net_balance: 0,
    status: 'settled',
    debtor: null,
    creditor: null,
    amount_owed: 0,
    formatted_summary: 'Cuentas saldadas ($0). Ninguno le debe dinero al otro.',
    users: users.map((u) => ({ name: u.name, alias: u.alias ?? null })),
  };
}

export async function toolGetFixedExpenses(
  args: { month?: string },
  ctx: AssistantToolContext
): Promise<Record<string, unknown>> {
  const requestedMonth =
    typeof args.month === 'string' && isValidMonthKey(args.month.trim())
      ? args.month.trim()
      : getCurrentMonthKey(ctx.referenceDate);

  const snapshot = await fetchMonthlyFixedExpensesSnapshot(
    requestedMonth,
    ctx.referenceDate
  );

  const usersById = new Map<string, User>();
  for (const user of snapshot.users) {
    usersById.set(user.id, user);
  }

  return {
    period_month: snapshot.periodMonth,
    period_label: snapshot.periodLabel,
    migration_required: snapshot.migrationRequired,
    summary: snapshot.summary,
    items: snapshot.activeItems.map((item) => {
      const payer = item.payment
        ? usersById.get(item.payment.payer_user_id)
        : item.default_payer_id
          ? usersById.get(item.default_payer_id)
          : undefined;
      return {
        name: item.name,
        category: item.category,
        amount: item.amount,
        due_day: item.due_day,
        effective_due_date: item.effective_due_date,
        days_until_due: item.days_until_due,
        due_status: item.due_status,
        is_paid: Boolean(item.payment),
        paid_amount: item.payment ? Number(item.payment.paid_amount) : null,
        payment_mode: item.payment ? item.payment.payment_mode : null,
        debt_amount: item.payment ? Number(item.payment.debt_amount) : 0,
        payer_name: payer ? payer.name : null,
        notes: item.notes,
      };
    }),
  };
}

export interface MonthlySummaryResult {
  period_month: string;
  period_label: string;
  previous_month: string;
  total_amount: number;
  transaction_count: number;
  previous_month_total: number;
  mom_percent: number | null;
  by_user: Array<{ user_name: string; alias: string | null; total: number; count: number }>;
  by_classification: Record<ClassificationType, { total: number; count: number }>;
  top_expenses: Array<{
    date: string;
    concept: string;
    amount: number;
    user: string;
    classification: ClassificationType;
  }>;
  top_tags: Array<{ name: string; total: number; count: number }>;
  untagged_count: number;
  current_balance: BalanceToolResult;
}

export async function toolGetMonthlySummary(
  args: { month?: string },
  ctx: AssistantToolContext
): Promise<MonthlySummaryResult> {
  const targetMonth =
    typeof args.month === 'string' && isValidMonthKey(args.month.trim())
      ? args.month.trim()
      : getCurrentMonthKey(ctx.referenceDate);
  const previousMonth = getPreviousMonthKey(targetMonth);
  const { longLabel } = formatMonthLabels(targetMonth);

  const [usersRes, txRes, tagMaps, balance] = await Promise.all([
    supabase.from('users').select('*').order('created_at', { ascending: true }),
    supabase.from('transactions').select('*').order('created_at', { ascending: false }),
    fetchTagMaps(),
    toolGetBalance(),
  ]);

  if (usersRes.error) throw usersRes.error;
  if (txRes.error) throw txRes.error;

  const users = (usersRes.data as User[] | null) ?? [];
  const allTransactions = (txRes.data as Transaction[] | null) ?? [];

  const usersById = new Map<string, User>();
  const userTotals = new Map<string, { total: number; count: number }>();
  for (const user of users) {
    usersById.set(user.id, user);
    userTotals.set(user.id, { total: 0, count: 0 });
  }

  const byClassification: Record<ClassificationType, { total: number; count: number }> = {
    '50': { total: 0, count: 0 },
    '100': { total: 0, count: 0 },
    '-100': { total: 0, count: 0 },
    '0': { total: 0, count: 0 },
  };

  const monthTransactions: Transaction[] = [];
  let totalAmount = 0;
  let previousMonthTotal = 0;
  let untaggedCount = 0;
  const tagTotals = new Map<string, { name: string; total: number; count: number }>();

  for (const tx of allTransactions) {
    const monthKey = toMonthKey(tx.created_at);
    const amount = Number(tx.amount);

    if (monthKey === previousMonth) {
      previousMonthTotal = roundMoney(previousMonthTotal + amount);
      continue;
    }

    if (monthKey !== targetMonth) {
      continue;
    }

    monthTransactions.push(tx);
    totalAmount = roundMoney(totalAmount + amount);

    const existingUserAgg = userTotals.get(tx.user_id) ?? { total: 0, count: 0 };
    userTotals.set(tx.user_id, {
      total: roundMoney(existingUserAgg.total + amount),
      count: existingUserAgg.count + 1,
    });

    const classBucket = byClassification[tx.classification];
    if (classBucket) {
      classBucket.total = roundMoney(classBucket.total + amount);
      classBucket.count += 1;
    }

    const txTags = tagMaps.txTagIds.get(tx.id) ?? [];
    if (txTags.length === 0) {
      untaggedCount += 1;
    } else {
      for (const tagId of txTags) {
        const tag = tagMaps.tagsById.get(tagId);
        if (!tag) continue;
        const curr = tagTotals.get(tagId) ?? { name: tag.name, total: 0, count: 0 };
        curr.total = roundMoney(curr.total + amount);
        curr.count += 1;
        tagTotals.set(tagId, curr);
      }
    }
  }

  const momPercent =
    previousMonthTotal > 0
      ? Math.round(((totalAmount - previousMonthTotal) / previousMonthTotal) * 1000) / 10
      : null;

  const byUser = users.map((u) => {
    const agg = userTotals.get(u.id) ?? { total: 0, count: 0 };
    return {
      user_name: u.name,
      alias: u.alias ?? null,
      total: agg.total,
      count: agg.count,
    };
  });

  const topExpenses = [...monthTransactions]
    .sort((a, b) => Number(b.amount) - Number(a.amount))
    .slice(0, 5)
    .map((tx) => ({
      date: formatShortDate(tx.created_at),
      concept: tx.concept || 'Gasto general',
      amount: roundMoney(Number(tx.amount)),
      user: resolveUserLabel(usersById.get(tx.user_id)),
      classification: tx.classification,
    }));

  const topTags = Array.from(tagTotals.values())
    .sort((a, b) => b.total - a.total)
    .slice(0, 8);

  return {
    period_month: targetMonth,
    period_label: longLabel,
    previous_month: previousMonth,
    total_amount: totalAmount,
    transaction_count: monthTransactions.length,
    previous_month_total: previousMonthTotal,
    mom_percent: momPercent,
    by_user: byUser,
    by_classification: byClassification,
    top_expenses: topExpenses,
    top_tags: topTags,
    untagged_count: untaggedCount,
    current_balance: balance,
  };
}

export interface SearchTransactionsArgs {
  query?: string;
  month?: string;
  user_name?: string;
  tag_name?: string;
  classification?: string;
  limit?: number;
}

export async function toolSearchTransactions(
  args: SearchTransactionsArgs
): Promise<Record<string, unknown>> {
  const query = typeof args.query === 'string' ? args.query.trim().toLowerCase() : '';
  const month =
    typeof args.month === 'string' && isValidMonthKey(args.month.trim())
      ? args.month.trim()
      : '';
  const userName =
    typeof args.user_name === 'string' ? args.user_name.trim().toLowerCase() : '';
  const tagName =
    typeof args.tag_name === 'string' ? args.tag_name.trim().toLowerCase() : '';
  const classification =
    typeof args.classification === 'string' &&
    VALID_CLASSIFICATIONS.includes(args.classification.trim() as ClassificationType)
      ? (args.classification.trim() as ClassificationType)
      : '';

  const rawLimit = typeof args.limit === 'number' && Number.isFinite(args.limit) ? Math.floor(args.limit) : 15;
  const limit = Math.max(1, Math.min(rawLimit, 25));

  const [usersRes, txRes, tagMaps] = await Promise.all([
    supabase.from('users').select('*'),
    supabase.from('transactions').select('*').order('created_at', { ascending: false }),
    fetchTagMaps(),
  ]);

  if (usersRes.error) throw usersRes.error;
  if (txRes.error) throw txRes.error;

  const users = (usersRes.data as User[] | null) ?? [];
  const transactions = (txRes.data as Transaction[] | null) ?? [];

  const usersById = new Map<string, User>();
  for (const user of users) {
    usersById.set(user.id, user);
  }

  const matched: Array<{
    date: string;
    user: string;
    amount: number;
    concept: string;
    classification: ClassificationType;
    debt_impact: number;
    tags: string[];
  }> = [];

  let totalMatches = 0;
  let totalAmount = 0;

  for (const tx of transactions) {
    if (month && toMonthKey(tx.created_at) !== month) continue;
    if (classification && tx.classification !== classification) continue;

    const concept = (tx.concept || 'Gasto general').toLowerCase();
    if (query && !concept.includes(query)) continue;

    const user = usersById.get(tx.user_id);
    if (userName) {
      const matchesName = user?.name.toLowerCase().includes(userName) ?? false;
      const matchesAlias = user?.alias?.toLowerCase().includes(userName) ?? false;
      if (!matchesName && !matchesAlias) continue;
    }

    const txTagNames = (tagMaps.txTagIds.get(tx.id) ?? [])
      .map((tagId) => tagMaps.tagsById.get(tagId)?.name)
      .filter((name): name is string => Boolean(name));

    if (tagName && !txTagNames.some((name) => name.toLowerCase().includes(tagName))) {
      continue;
    }

    const amount = roundMoney(Number(tx.amount));
    totalMatches += 1;
    totalAmount = roundMoney(totalAmount + amount);

    if (matched.length < limit) {
      matched.push({
        date: formatShortDate(tx.created_at),
        user: resolveUserLabel(user),
        amount,
        concept: tx.concept || 'Gasto general',
        classification: tx.classification,
        debt_impact: roundMoney(Number(tx.debt_impact)),
        tags: txTagNames,
      });
    }
  }

  return {
    total_matches: totalMatches,
    total_amount: totalAmount,
    filters_applied: {
      query: query || null,
      month: month || null,
      user_name: userName || null,
      tag_name: tagName || null,
      classification: classification || null,
      limit,
    },
    transactions: matched,
  };
}

export async function toolGetRecentTransactions(args: {
  limit?: number;
}): Promise<Record<string, unknown>> {
  const rawLimit =
    typeof args.limit === 'number' && Number.isFinite(args.limit)
      ? Math.floor(args.limit)
      : 10;
  const limit = Math.max(1, Math.min(rawLimit, 20));

  const [usersRes, txRes, tagMaps] = await Promise.all([
    supabase.from('users').select('*'),
    supabase
      .from('transactions')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit),
    fetchTagMaps(),
  ]);

  if (usersRes.error) throw usersRes.error;
  if (txRes.error) throw txRes.error;

  const usersById = new Map<string, User>();
  for (const user of (usersRes.data as User[] | null) ?? []) {
    usersById.set(user.id, user);
  }

  const transactions = ((txRes.data as Transaction[] | null) ?? []).slice(0, limit);

  return {
    count: transactions.length,
    transactions: transactions.map((tx) => ({
      date: formatShortDate(tx.created_at),
      user: resolveUserLabel(usersById.get(tx.user_id)),
      amount: roundMoney(Number(tx.amount)),
      concept: tx.concept || 'Gasto general',
      classification: tx.classification,
      debt_impact: roundMoney(Number(tx.debt_impact)),
      tags: (tagMaps.txTagIds.get(tx.id) ?? [])
        .map((tagId) => tagMaps.tagsById.get(tagId)?.name)
        .filter((name): name is string => Boolean(name)),
    })),
  };
}

export async function executeAssistantTool(
  toolName: string,
  rawArgs: Record<string, unknown>,
  ctx: AssistantToolContext
): Promise<Record<string, unknown>> {
  try {
    switch (toolName) {
      case 'get_balance': {
        const res = await toolGetBalance();
        return { ...res };
      }
      case 'get_fixed_expenses': {
        return await toolGetFixedExpenses(
          { month: typeof rawArgs.month === 'string' ? rawArgs.month : undefined },
          ctx
        );
      }
      case 'get_monthly_summary': {
        const res = await toolGetMonthlySummary(
          { month: typeof rawArgs.month === 'string' ? rawArgs.month : undefined },
          ctx
        );
        return { ...res };
      }
      case 'search_transactions': {
        return await toolSearchTransactions({
          query: typeof rawArgs.query === 'string' ? rawArgs.query : undefined,
          month: typeof rawArgs.month === 'string' ? rawArgs.month : undefined,
          user_name: typeof rawArgs.user_name === 'string' ? rawArgs.user_name : undefined,
          tag_name: typeof rawArgs.tag_name === 'string' ? rawArgs.tag_name : undefined,
          classification:
            typeof rawArgs.classification === 'string' ? rawArgs.classification : undefined,
          limit: typeof rawArgs.limit === 'number' ? rawArgs.limit : undefined,
        });
      }
      case 'get_recent_transactions': {
        return await toolGetRecentTransactions({
          limit: typeof rawArgs.limit === 'number' ? rawArgs.limit : undefined,
        });
      }
      default:
        return {
          error: `Herramienta desconocida: ${toolName}`,
        };
    }
  } catch (err) {
    console.error(`[BotDataTools] Error ejecutando tool "${toolName}":`, err);
    return {
      error: `No se pudo consultar ${toolName} en Supabase.`,
    };
  }
}
