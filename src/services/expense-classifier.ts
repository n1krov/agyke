import {
  extractAvailableMonths,
  filterTransactionsByPeriod,
  getCurrentMonthKey,
  isValidMonthKey,
  type LedgerMonthOption,
  type LedgerPeriodSelection,
} from '../lib/ledger-period';
import type { Tag } from '../types/database';

export interface TaggableLike {
  tags?: readonly unknown[] | null;
}

export interface ClassifiableTransactionLike extends TaggableLike {
  id: string;
  created_at: string;
}

export interface UnclassifiedPeriodSummary {
  months: LedgerMonthOption[];
  activeCount: number;
  totalUnclassified: number;
  otherMonthsCount: number;
}

/**
 * Determina si un gasto no posee ninguna etiqueta asignada.
 */
export function isTransactionUnclassified<T extends TaggableLike>(
  tx: T
): boolean {
  return !tx.tags || tx.tags.length === 0;
}

/**
 * Retorna únicamente los gastos que no tienen etiquetas asignadas.
 */
export function filterUnclassifiedTransactions<T extends TaggableLike>(
  transactions: readonly T[]
): T[] {
  return transactions.filter((tx) => isTransactionUnclassified(tx));
}

/**
 * Cuenta cuántos gastos dentro de una colección carecen de etiquetas.
 */
export function countUnclassifiedTransactions<T extends TaggableLike>(
  transactions: readonly T[]
): number {
  let count = 0;
  for (const tx of transactions) {
    if (isTransactionUnclassified(tx)) {
      count += 1;
    }
  }
  return count;
}

/**
 * Resuelve el período inicial del clasificador desde un parámetro de URL (?period=...).
 * Acepta 'ALL' o una clave válida 'YYYY-MM'; de lo contrario vuelve al mes actual.
 */
export function resolveClassifierInitialPeriod(
  rawPeriod: string | null | undefined,
  currentMonthKey: string = getCurrentMonthKey()
): LedgerPeriodSelection {
  if (!rawPeriod) return currentMonthKey;
  const trimmed = rawPeriod.trim();
  if (trimmed.toUpperCase() === 'ALL') {
    return 'ALL';
  }
  if (isValidMonthKey(trimmed)) {
    return trimmed;
  }
  return currentMonthKey;
}

/**
 * Construye la URL directa hacia la sub-vista "Clasificar Gastos" en /settings
 * preservando el período activo del Libro de Movimientos.
 */
export function buildClassifierHref(period: LedgerPeriodSelection): string {
  return `/settings?tab=tags&view=classify&period=${encodeURIComponent(period)}`;
}

/**
 * Construye la cola ordenada de tarjetas pendientes para el período seleccionado.
 * Las tarjetas saltadas se envían al fondo del mazo manteniendo el orden en que fueron omitidas.
 */
export function buildClassifierQueue<T extends ClassifiableTransactionLike>(
  transactions: readonly T[],
  period: LedgerPeriodSelection,
  skippedIds: readonly string[] = []
): T[] {
  const unclassified = filterUnclassifiedTransactions(transactions);
  const inPeriod = filterTransactionsByPeriod(unclassified, period);

  if (skippedIds.length === 0 || inPeriod.length <= 1) {
    return inPeriod;
  }

  const skippedOrder = new Map<string, number>();
  skippedIds.forEach((id, idx) => {
    skippedOrder.set(id, idx);
  });

  const activeItems: T[] = [];
  const deferredItems: T[] = [];

  for (const tx of inPeriod) {
    if (skippedOrder.has(tx.id)) {
      deferredItems.push(tx);
    } else {
      activeItems.push(tx);
    }
  }

  deferredItems.sort(
    (a, b) => (skippedOrder.get(a.id) ?? 0) - (skippedOrder.get(b.id) ?? 0)
  );

  return [...activeItems, ...deferredItems];
}

/**
 * Resume la distribución mensual de gastos sin clasificar para poblar el selector de mes
 * e informar si quedan pendientes en otros meses cuando el período actual llega a cero.
 */
export function summarizeUnclassifiedPeriods<
  T extends { created_at: string } & TaggableLike,
>(
  transactions: readonly T[],
  activePeriod: LedgerPeriodSelection,
  currentMonthKey: string = getCurrentMonthKey()
): UnclassifiedPeriodSummary {
  const unclassified = filterUnclassifiedTransactions(transactions);
  const months = extractAvailableMonths(unclassified, currentMonthKey);
  const totalUnclassified = unclassified.length;
  const activeCount =
    activePeriod === 'ALL'
      ? totalUnclassified
      : filterTransactionsByPeriod(unclassified, activePeriod).length;
  const otherMonthsCount = Math.max(0, totalUnclassified - activeCount);

  return {
    months,
    activeCount,
    totalUnclassified,
    otherMonthsCount,
  };
}

/**
 * Agrega o remueve un tagId de la selección múltiple de la tarjeta activa.
 */
export function toggleTagSelection(
  selectedIds: readonly string[],
  tagId: string
): string[] {
  if (selectedIds.includes(tagId)) {
    return selectedIds.filter((id) => id !== tagId);
  }
  return [...selectedIds, tagId];
}

/**
 * Incrementa inmutablemente el contador usage_count de las etiquetas asignadas a un gasto.
 */
export function applyTagUsageIncrement(
  tags: readonly Tag[],
  assignedTagIds: readonly string[]
): Tag[] {
  const uniqueAssigned = new Set(assignedTagIds);
  if (uniqueAssigned.size === 0) {
    return [...tags];
  }
  return tags.map((tag) =>
    uniqueAssigned.has(tag.id)
      ? { ...tag, usage_count: (tag.usage_count ?? 0) + 1 }
      : tag
  );
}
