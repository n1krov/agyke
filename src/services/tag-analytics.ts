import type { ClassificationType, TagColorToken } from '../types/database';

export type TagAnalyticsScope =
  | { type: 'ALL' }
  | { type: 'SHARED_50' }
  | { type: 'USER'; userId: string };

export interface TagAnalyticsCatalogItem {
  id: string;
  name: string;
  color: TagColorToken;
}

export interface TagAnalyticsTxRecord {
  id: string;
  user_id: string;
  amount: number;
  classification: ClassificationType;
  tagIds: string[];
}

export type AntExpenseQuadrant =
  | 'ant_expense'
  | 'critical'
  | 'big_ticket'
  | 'low_impact';

export interface TagRankingItem {
  tagId: string;
  name: string;
  color: TagColorToken;
  total: number;
  count: number;
  avgTicket: number;
  shareOfMonthPct: number;
  prevTotal: number;
  momDeltaAmount: number;
  momVariationPct: number | null;
  isNewComparedToPrev: boolean;
  quadrant: AntExpenseQuadrant;
}

export interface TagCoverageMetrics {
  totalAmount: number;
  classifiedAmount: number;
  unclassifiedAmount: number;
  amountCoveragePct: number;
  totalCount: number;
  classifiedCount: number;
  unclassifiedCount: number;
  countCoveragePct: number;
  multiTagTxCount: number;
}

export interface TagAnalyticsSnapshot {
  coverage: TagCoverageMetrics;
  ranking: TagRankingItem[];
  antExpenses: TagRankingItem[];
  topTag: TagRankingItem | null;
  biggestIncreaseTag: TagRankingItem | null;
  frequencyThreshold: number;
  avgTicketThreshold: number;
}

export interface BuildTagAnalyticsInput {
  tags: readonly TagAnalyticsCatalogItem[];
  currentTransactions: readonly TagAnalyticsTxRecord[];
  previousTransactions: readonly TagAnalyticsTxRecord[];
  scope: TagAnalyticsScope;
}

function roundOneDecimal(value: number): number {
  return Math.round(value * 10) / 10;
}

function roundTwoDecimals(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Calcula la mediana numérica de una lista de valores.
 */
export function computeMedian(values: readonly number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) {
    return sorted[mid];
  }
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

/**
 * Filtra los registros contables según el alcance seleccionado (Todos, Solo 50/50 o Usuario específico).
 */
export function filterRecordsByScope<T extends TagAnalyticsTxRecord>(
  records: readonly T[],
  scope: TagAnalyticsScope
): T[] {
  if (scope.type === 'ALL') {
    return [...records];
  }
  if (scope.type === 'SHARED_50') {
    return records.filter((tx) => tx.classification === '50');
  }
  return records.filter((tx) => tx.user_id === scope.userId);
}

/**
 * Construye el snapshot analítico completo por etiquetas para un mes y un alcance dados:
 * - Cobertura de clasificación (% monto y % cantidad)
 * - Ranking ordenado por gasto con variación MoM coherente al alcance
 * - Detector de Gastos Hormiga (cuadrantes frecuencia vs. ticket promedio)
 */
export function buildTagAnalyticsSnapshot(
  input: BuildTagAnalyticsInput
): TagAnalyticsSnapshot {
  const { tags, currentTransactions, previousTransactions, scope } = input;

  const catalogMap = new Map<string, TagAnalyticsCatalogItem>();
  for (const tag of tags) {
    catalogMap.set(tag.id, tag);
  }

  const scopedCurrent = filterRecordsByScope(currentTransactions, scope);
  const scopedPrevious = filterRecordsByScope(previousTransactions, scope);

  // Acumuladores de cobertura
  let totalAmount = 0;
  let classifiedAmount = 0;
  let unclassifiedAmount = 0;
  let classifiedCount = 0;
  let unclassifiedCount = 0;
  let multiTagTxCount = 0;

  // Acumuladores por etiqueta (mes actual)
  const currentByTag = new Map<string, { total: number; count: number }>();

  for (const tx of scopedCurrent) {
    const amount = Number(tx.amount);
    if (!Number.isFinite(amount)) continue;

    totalAmount += amount;

    const validUniqueTagIds = Array.from(
      new Set(tx.tagIds.filter((id) => catalogMap.has(id)))
    );

    if (validUniqueTagIds.length === 0) {
      unclassifiedAmount += amount;
      unclassifiedCount += 1;
    } else {
      classifiedAmount += amount;
      classifiedCount += 1;
      if (validUniqueTagIds.length >= 2) {
        multiTagTxCount += 1;
      }

      for (const tagId of validUniqueTagIds) {
        const prev = currentByTag.get(tagId) ?? { total: 0, count: 0 };
        prev.total += amount;
        prev.count += 1;
        currentByTag.set(tagId, prev);
      }
    }
  }

  // Acumuladores por etiqueta (mes anterior bajo el mismo alcance)
  const prevTotalByTag = new Map<string, number>();
  for (const tx of scopedPrevious) {
    const amount = Number(tx.amount);
    if (!Number.isFinite(amount)) continue;

    const validUniqueTagIds = Array.from(
      new Set(tx.tagIds.filter((id) => catalogMap.has(id)))
    );
    for (const tagId of validUniqueTagIds) {
      prevTotalByTag.set(tagId, (prevTotalByTag.get(tagId) ?? 0) + amount);
    }
  }

  const totalCount = scopedCurrent.length;
  const amountCoveragePct =
    totalAmount > 0 ? roundOneDecimal((classifiedAmount / totalAmount) * 100) : 100;
  const countCoveragePct =
    totalCount > 0 ? roundOneDecimal((classifiedCount / totalCount) * 100) : 100;

  const coverage: TagCoverageMetrics = {
    totalAmount: roundTwoDecimals(totalAmount),
    classifiedAmount: roundTwoDecimals(classifiedAmount),
    unclassifiedAmount: roundTwoDecimals(unclassifiedAmount),
    amountCoveragePct,
    totalCount,
    classifiedCount,
    unclassifiedCount,
    countCoveragePct,
    multiTagTxCount,
  };

  // Construir filas base para calcular umbrales de cuadrantes
  const rawItems: Omit<TagRankingItem, 'quadrant'>[] = [];

  for (const [tagId, stats] of currentByTag.entries()) {
    const tagMeta = catalogMap.get(tagId);
    if (!tagMeta || stats.count <= 0) continue;

    const total = roundTwoDecimals(stats.total);
    const avgTicket = roundTwoDecimals(stats.total / stats.count);
    const shareOfMonthPct =
      totalAmount > 0 ? roundOneDecimal((stats.total / totalAmount) * 100) : 0;

    const prevTotal = roundTwoDecimals(prevTotalByTag.get(tagId) ?? 0);
    const momDeltaAmount = roundTwoDecimals(total - prevTotal);
    const isNewComparedToPrev = prevTotal === 0 && total > 0;
    const momVariationPct =
      prevTotal > 0
        ? roundOneDecimal(((total - prevTotal) / prevTotal) * 100)
        : null;

    rawItems.push({
      tagId,
      name: tagMeta.name,
      color: tagMeta.color,
      total,
      count: stats.count,
      avgTicket,
      shareOfMonthPct,
      prevTotal,
      momDeltaAmount,
      momVariationPct,
      isNewComparedToPrev,
    });
  }

  const frequencyThreshold =
    rawItems.length > 0
      ? Math.max(2, roundOneDecimal(computeMedian(rawItems.map((i) => i.count))))
      : 2;

  const avgTicketThreshold =
    rawItems.length > 0
      ? Math.round(computeMedian(rawItems.map((i) => i.avgTicket)))
      : 0;

  const ranking: TagRankingItem[] = rawItems
    .map((item): TagRankingItem => {
      const isHighFrequency =
        item.count >= 2 && item.count >= frequencyThreshold;
      const isLowAvgTicket = item.avgTicket < avgTicketThreshold;

      let quadrant: AntExpenseQuadrant;
      if (isHighFrequency && isLowAvgTicket) {
        quadrant = 'ant_expense';
      } else if (isHighFrequency && !isLowAvgTicket) {
        quadrant = 'critical';
      } else if (!isHighFrequency && !isLowAvgTicket) {
        quadrant = 'big_ticket';
      } else {
        quadrant = 'low_impact';
      }

      return {
        ...item,
        quadrant,
      };
    })
    .sort((a, b) => {
      if (b.total !== a.total) return b.total - a.total;
      if (b.count !== a.count) return b.count - a.count;
      return a.name.localeCompare(b.name);
    });

  const antExpenses = ranking
    .filter((item) => item.quadrant === 'ant_expense')
    .sort((a, b) => b.count - a.count || b.total - a.total);

  const topTag = ranking[0] ?? null;

  const risingTags = ranking
    .filter(
      (item) =>
        item.momVariationPct !== null &&
        item.momVariationPct > 0 &&
        item.momDeltaAmount > 0
    )
    .sort((a, b) => b.momDeltaAmount - a.momDeltaAmount);

  const biggestIncreaseTag = risingTags[0] ?? null;

  return {
    coverage,
    ranking,
    antExpenses,
    topTag,
    biggestIncreaseTag,
    frequencyThreshold,
    avgTicketThreshold,
  };
}
