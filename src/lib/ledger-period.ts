export type LedgerPeriodSelection = 'ALL' | string;

export interface LedgerMonthOption {
  key: string;
  shortLabel: string;
  longLabel: string;
  count: number;
}

const MONTH_SHORT_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

const MONTH_LONG_ES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
] as const;

const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export function isValidMonthKey(value: string): boolean {
  return MONTH_KEY_REGEX.test(value);
}

export function toMonthKey(input: Date | string): string | null {
  const parsed = input instanceof Date ? input : new Date(input);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }

  try {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Argentina/Buenos_Aires',
      year: 'numeric',
      month: '2-digit',
    }).formatToParts(parsed);

    const year = parts.find((p) => p.type === 'year')?.value;
    const month = parts.find((p) => p.type === 'month')?.value;
    if (year && month) {
      return `${year}-${month}`;
    }
  } catch {
    // Fallback determinista en UTC
  }

  return parsed.toISOString().slice(0, 7);
}

export function getCurrentMonthKey(referenceDate: Date = new Date()): string {
  return toMonthKey(referenceDate) ?? referenceDate.toISOString().slice(0, 7);
}

export function formatMonthLabels(monthKey: string): {
  shortLabel: string;
  longLabel: string;
} {
  if (!isValidMonthKey(monthKey)) {
    return { shortLabel: monthKey, longLabel: monthKey };
  }

  const [yearStr, monthStr] = monthKey.split('-');
  const monthIdx = Number(monthStr) - 1;
  return {
    shortLabel: `${MONTH_SHORT_ES[monthIdx]} ${yearStr}`,
    longLabel: `${MONTH_LONG_ES[monthIdx]} ${yearStr}`,
  };
}

export function extractAvailableMonths<T extends { created_at: string }>(
  transactions: readonly T[],
  currentMonthKey: string = getCurrentMonthKey()
): LedgerMonthOption[] {
  const counts = new Map<string, number>();

  if (isValidMonthKey(currentMonthKey)) {
    counts.set(currentMonthKey, 0);
  }

  for (const tx of transactions) {
    const key = toMonthKey(tx.created_at);
    if (!key) continue;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return Array.from(counts.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([key, count]) => {
      const { shortLabel, longLabel } = formatMonthLabels(key);
      return {
        key,
        shortLabel,
        longLabel,
        count,
      };
    });
}

export function filterTransactionsByPeriod<T extends { created_at: string }>(
  transactions: readonly T[],
  period: LedgerPeriodSelection
): T[] {
  if (period === 'ALL') {
    return [...transactions];
  }
  return transactions.filter((tx) => toMonthKey(tx.created_at) === period);
}

export function getAdjacentMonthKey(
  availableMonths: readonly Pick<LedgerMonthOption, 'key'>[],
  currentPeriod: string,
  direction: 'prev' | 'next'
): string | null {
  if (availableMonths.length === 0) return null;
  const idx = availableMonths.findIndex((m) => m.key === currentPeriod);
  if (idx === -1) return null;

  // availableMonths está ordenado descendentemente:
  // 'prev' = mes más antiguo (idx + 1), 'next' = mes más reciente (idx - 1)
  const targetIdx = direction === 'prev' ? idx + 1 : idx - 1;
  if (targetIdx < 0 || targetIdx >= availableMonths.length) {
    return null;
  }
  return availableMonths[targetIdx].key;
}
