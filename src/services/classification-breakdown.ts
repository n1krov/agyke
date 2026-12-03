import type {
  AnalyticsHeadToHeadUser,
  AnalyticsInteractionUserDay,
  AnalyticsInteractionUserMeta,
  AnalyticsUserContribution,
  ClassificationType,
  ComparativeCumulativePoint,
  ComparativeCumulativeTimelineResult,
  CumulativeUserMeta,
  CumulativeUserPoint,
  UserClassificationBreakdown,
  UserClassificationSlice,
} from '../types/database';

export interface PerUserInputUser {
  id: string;
  name: string;
  alias?: string | null;
}

export interface PerUserInputTransaction {
  id: string;
  user_id: string;
  amount: number | string;
  classification: ClassificationType;
  created_at: string;
  users?: PerUserInputUser | null;
}

export interface SharedHeadToHeadResult {
  users: AnalyticsHeadToHeadUser[];
  totalSharedPaid: number;
  difference: number;
  leaderName: string;
}

export interface InteractionTimelineDayGeneric {
  day: number;
  date: string;
  userAAccum: number;
  userBAccum: number;
  userADaily: number;
  userBDaily: number;
  userACount: number;
  userBCount: number;
  byUser: Record<string, AnalyticsInteractionUserDay>;
}

export interface InteractionTimelineResult {
  interactionUsers: AnalyticsInteractionUserMeta[];
  interactionTimeline: InteractionTimelineDayGeneric[];
}

export const CLASSIFICATION_ORDER: readonly ClassificationType[] = [
  '50',
  '100',
  '-100',
  '0',
] as const;

export const CLASSIFICATION_SHORT_LABELS: Record<ClassificationType, string> = {
  '50': '50/50 Mitad',
  '100': 'Favor 100%',
  '-100': 'Deuda Propia',
  '0': 'Personal',
};

export function resolveUserDisplayName(
  user?: Pick<PerUserInputUser, 'name' | 'alias'> | null,
  fallback: string = 'Usuario'
): string {
  if (!user) return fallback;
  const trimmedAlias = typeof user.alias === 'string' ? user.alias.trim() : '';
  if (trimmedAlias.length > 0) return trimmedAlias;
  const trimmedName = typeof user.name === 'string' ? user.name.trim() : '';
  if (trimmedName.length > 0) return trimmedName;
  return fallback;
}

export function buildClassificationContextHint(
  key: ClassificationType,
  displayName: string
): string {
  switch (key) {
    case '50':
      return `Pagó ${displayName}`;
    case '100':
      return `A favor de ${displayName}`;
    case '-100':
      return `Debe ${displayName}`;
    case '0':
      return `Solo ${displayName}`;
  }
}

function roundMoney(value: number): number {
  return Math.round(value * 100) / 100;
}

function parseSafeAmount(raw: number | string): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return num;
}

function collectOrderedUsers(
  users: readonly PerUserInputUser[],
  transactions: readonly PerUserInputTransaction[]
): Array<{ id: string; displayName: string }> {
  const seen = new Map<string, string>();

  for (const user of users) {
    if (!user.id || seen.has(user.id)) continue;
    seen.set(user.id, resolveUserDisplayName(user));
  }

  // Defensivo: si hay transacciones de un user_id no listado en `users`, incluirlo sin perder volumen
  for (const tx of transactions) {
    if (!tx.user_id || seen.has(tx.user_id)) continue;
    seen.set(tx.user_id, resolveUserDisplayName(tx.users, 'Usuario'));
  }

  return Array.from(seen.entries()).map(([id, displayName]) => ({
    id,
    displayName,
  }));
}

export function buildClassificationBreakdownByUser(
  users: readonly PerUserInputUser[],
  transactions: readonly PerUserInputTransaction[]
): UserClassificationBreakdown[] {
  const orderedUsers = collectOrderedUsers(users, transactions);

  const buckets = new Map<
    string,
    {
      displayName: string;
      totalAmount: number;
      transactionsCount: number;
      counts: Record<ClassificationType, { total: number; count: number }>;
    }
  >();

  for (const u of orderedUsers) {
    buckets.set(u.id, {
      displayName: u.displayName,
      totalAmount: 0,
      transactionsCount: 0,
      counts: {
        '50': { total: 0, count: 0 },
        '100': { total: 0, count: 0 },
        '-100': { total: 0, count: 0 },
        '0': { total: 0, count: 0 },
      },
    });
  }

  for (const tx of transactions) {
    const bucket = buckets.get(tx.user_id);
    if (!bucket) continue;

    const amount = parseSafeAmount(tx.amount);
    bucket.totalAmount += amount;
    bucket.transactionsCount += 1;

    if (bucket.counts[tx.classification]) {
      bucket.counts[tx.classification].total += amount;
      bucket.counts[tx.classification].count += 1;
    }
  }

  return orderedUsers.map((u) => {
    const bucket = buckets.get(u.id)!;
    const totalAmount = roundMoney(bucket.totalAmount);

    const items: UserClassificationSlice[] = CLASSIFICATION_ORDER.filter(
      (key) => bucket.counts[key].total > 0
    ).map((key) => {
      const value = roundMoney(bucket.counts[key].total);
      const percentage = totalAmount > 0 ? Math.round((value / totalAmount) * 100) : 0;

      return {
        key,
        name: CLASSIFICATION_SHORT_LABELS[key],
        contextHint: buildClassificationContextHint(key, bucket.displayName),
        value,
        count: bucket.counts[key].count,
        percentage,
      };
    });

    return {
      userId: u.id,
      displayName: bucket.displayName,
      totalAmount,
      transactionsCount: bucket.transactionsCount,
      items,
    };
  });
}

export function buildUserContributions(
  users: readonly PerUserInputUser[],
  transactions: readonly PerUserInputTransaction[]
): AnalyticsUserContribution[] {
  const orderedUsers = collectOrderedUsers(users, transactions);
  const totals = new Map<string, { total: number; count: number }>();

  for (const u of orderedUsers) {
    totals.set(u.id, { total: 0, count: 0 });
  }

  let grandTotal = 0;
  for (const tx of transactions) {
    const entry = totals.get(tx.user_id);
    if (!entry) continue;
    const amount = parseSafeAmount(tx.amount);
    entry.total += amount;
    entry.count += 1;
    grandTotal += amount;
  }

  return orderedUsers.map((u) => {
    const entry = totals.get(u.id)!;
    const total = roundMoney(entry.total);
    const percentage = grandTotal > 0 ? Math.round((total / grandTotal) * 100) : 0;
    return {
      id: u.id,
      name: u.displayName,
      total,
      percentage,
      count: entry.count,
    };
  });
}

export function buildSharedHeadToHeadByUser(
  users: readonly PerUserInputUser[],
  transactions: readonly PerUserInputTransaction[]
): SharedHeadToHeadResult {
  const orderedUsers = collectOrderedUsers(users, transactions);
  const sharedMap = new Map<string, { rawPaid: number; count: number }>();

  for (const u of orderedUsers) {
    sharedMap.set(u.id, { rawPaid: 0, count: 0 });
  }

  let totalSharedPaid = 0;
  for (const tx of transactions) {
    if (tx.classification !== '50') continue;
    const entry = sharedMap.get(tx.user_id);
    if (!entry) continue;
    const amount = parseSafeAmount(tx.amount);
    entry.rawPaid += amount;
    entry.count += 1;
    totalSharedPaid += amount;
  }

  totalSharedPaid = roundMoney(totalSharedPaid);

  const userRows: AnalyticsHeadToHeadUser[] = orderedUsers.map((u) => {
    const entry = sharedMap.get(u.id)!;
    const rawPaid = roundMoney(entry.rawPaid);
    const percentage = totalSharedPaid > 0 ? Math.round((rawPaid / totalSharedPaid) * 100) : 0;
    return {
      id: u.id,
      name: u.displayName,
      rawPaid,
      percentage,
      count: entry.count,
    };
  });

  if (userRows.length === 0) {
    return {
      users: [],
      totalSharedPaid: 0,
      difference: 0,
      leaderName: 'Empate',
    };
  }

  const ranked = [...userRows].sort((a, b) => b.rawPaid - a.rawPaid);
  const first = ranked[0];
  const second = ranked[1];

  if (!second) {
    return {
      users: userRows,
      totalSharedPaid,
      difference: first.rawPaid,
      leaderName: first.rawPaid > 0 ? first.name : 'Empate',
    };
  }

  const difference = roundMoney(Math.abs(first.rawPaid - second.rawPaid));
  const leaderName = difference > 0 ? first.name : 'Empate';

  return {
    users: userRows,
    totalSharedPaid,
    difference,
    leaderName,
  };
}

export function buildInteractionTimelineByUser(
  users: readonly PerUserInputUser[],
  transactions: readonly PerUserInputTransaction[],
  daysInMonth: number,
  monthShort: string
): InteractionTimelineResult {
  const orderedUsers = collectOrderedUsers(users, transactions);

  const dailyPerUser: Record<number, Record<string, { daily: number; count: number }>> = {};
  for (let d = 1; d <= daysInMonth; d += 1) {
    dailyPerUser[d] = {};
    for (const u of orderedUsers) {
      dailyPerUser[d][u.id] = { daily: 0, count: 0 };
    }
  }

  for (const tx of transactions) {
    const txDate = new Date(tx.created_at);
    const day = txDate.getUTCDate();
    if (!dailyPerUser[day] || !dailyPerUser[day][tx.user_id]) continue;
    dailyPerUser[day][tx.user_id].daily += parseSafeAmount(tx.amount);
    dailyPerUser[day][tx.user_id].count += 1;
  }

  const runningAccum: Record<string, number> = {};
  const totalCount: Record<string, number> = {};
  for (const u of orderedUsers) {
    runningAccum[u.id] = 0;
    totalCount[u.id] = 0;
  }

  const userAId = orderedUsers[0]?.id;
  const userBId = orderedUsers[1]?.id;

  const interactionTimeline: InteractionTimelineDayGeneric[] = [];

  for (let d = 1; d <= daysInMonth; d += 1) {
    const byUser: Record<string, AnalyticsInteractionUserDay> = {};

    for (const u of orderedUsers) {
      const slot = dailyPerUser[d][u.id];
      runningAccum[u.id] = roundMoney(runningAccum[u.id] + slot.daily);
      totalCount[u.id] += slot.count;
      byUser[u.id] = {
        accum: runningAccum[u.id],
        daily: roundMoney(slot.daily),
        count: slot.count,
      };
    }

    const userADay = userAId ? byUser[userAId] : undefined;
    const userBDay = userBId ? byUser[userBId] : undefined;

    interactionTimeline.push({
      day: d,
      date: `${d} ${monthShort}`,
      userAAccum: userADay?.accum ?? 0,
      userBAccum: userBDay?.accum ?? 0,
      userADaily: userADay?.daily ?? 0,
      userBDaily: userBDay?.daily ?? 0,
      userACount: userADay?.count ?? 0,
      userBCount: userBDay?.count ?? 0,
      byUser,
    });
  }

  const interactionUsers: AnalyticsInteractionUserMeta[] = orderedUsers.map((u) => ({
    id: u.id,
    name: u.displayName,
    totalAccum: runningAccum[u.id] ?? 0,
    totalCount: totalCount[u.id] ?? 0,
  }));

  return {
    interactionUsers,
    interactionTimeline,
  };
}

const SHORT_MONTHS_ES = [
  'ene',
  'feb',
  'mar',
  'abr',
  'may',
  'jun',
  'jul',
  'ago',
  'sep',
  'oct',
  'nov',
  'dic',
] as const;

export function toCalendarDateKey(isoDate: string): string | null {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Argentina/Buenos_Aires',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(parsed);

    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    const day = parts.find((p) => p.type === 'day')?.value;
    if (year && month && day) {
      return `${year}-${month}-${day}`;
    }
  } catch {
    // Fallback determinista en UTC
  }

  return parsed.toISOString().slice(0, 10);
}

function formatDateKeyShortLabel(dateKey: string): string {
  const parts = dateKey.split('-');
  if (parts.length !== 3) return dateKey;
  const monthIdx = Number(parts[1]) - 1;
  const day = Number(parts[2]);
  if (!Number.isInteger(monthIdx) || monthIdx < 0 || monthIdx > 11 || !Number.isInteger(day)) {
    return dateKey;
  }
  return `${String(day).padStart(2, '0')} ${SHORT_MONTHS_ES[monthIdx]}`;
}

export function buildComparativeCumulativeTimeline(
  users: readonly PerUserInputUser[],
  transactions: readonly PerUserInputTransaction[]
): ComparativeCumulativeTimelineResult {
  const orderedUsers = collectOrderedUsers(users, transactions);

  const groupedByDate = new Map<
    string,
    Record<string, { daily: number; count: number }>
  >();

  for (const tx of transactions) {
    const dateKey = toCalendarDateKey(tx.created_at);
    if (!dateKey) continue;

    let dayBucket = groupedByDate.get(dateKey);
    if (!dayBucket) {
      dayBucket = {};
      for (const u of orderedUsers) {
        dayBucket[u.id] = { daily: 0, count: 0 };
      }
      groupedByDate.set(dateKey, dayBucket);
    }

    const slot = dayBucket[tx.user_id];
    if (!slot) continue;

    slot.daily += parseSafeAmount(tx.amount);
    slot.count += 1;
  }

  const sortedDateKeys = Array.from(groupedByDate.keys()).sort((a, b) =>
    a.localeCompare(b)
  );

  const runningAccum: Record<string, number> = {};
  const runningCount: Record<string, number> = {};
  for (const u of orderedUsers) {
    runningAccum[u.id] = 0;
    runningCount[u.id] = 0;
  }

  let runningGrandTotal = 0;
  let totalCount = 0;
  const points: ComparativeCumulativePoint[] = [];

  for (const dateKey of sortedDateKeys) {
    const dayBucket = groupedByDate.get(dateKey)!;
    const byUser: Record<string, CumulativeUserPoint> = {};
    let totalDaily = 0;

    for (const u of orderedUsers) {
      const slot = dayBucket[u.id] ?? { daily: 0, count: 0 };
      const daily = roundMoney(slot.daily);
      runningAccum[u.id] = roundMoney(runningAccum[u.id] + daily);
      runningCount[u.id] += slot.count;
      totalDaily = roundMoney(totalDaily + daily);
      totalCount += slot.count;

      byUser[u.id] = {
        accum: runningAccum[u.id],
        daily,
        count: slot.count,
        cumCount: runningCount[u.id],
      };
    }

    runningGrandTotal = roundMoney(runningGrandTotal + totalDaily);

    points.push({
      dateKey,
      dateLabel: formatDateKeyShortLabel(dateKey),
      totalDaily,
      totalAccum: runningGrandTotal,
      byUser,
    });
  }

  const usersMeta: CumulativeUserMeta[] = orderedUsers.map((u) => {
    const totalAccum = roundMoney(runningAccum[u.id] ?? 0);
    const percentage =
      runningGrandTotal > 0 ? Math.round((totalAccum / runningGrandTotal) * 100) : 0;
    return {
      id: u.id,
      name: u.displayName,
      totalAccum,
      totalCount: runningCount[u.id] ?? 0,
      percentage,
    };
  });

  return {
    users: usersMeta,
    points,
    grandTotal: runningGrandTotal,
    totalCount,
  };
}
