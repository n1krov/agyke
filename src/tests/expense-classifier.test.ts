import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  isTransactionUnclassified,
  filterUnclassifiedTransactions,
  countUnclassifiedTransactions,
  resolveClassifierInitialPeriod,
  buildClassifierHref,
  buildClassifierQueue,
  summarizeUnclassifiedPeriods,
  toggleTagSelection,
  applyTagUsageIncrement,
} from '../services/expense-classifier';
import type { Tag } from '../types/database';

describe('Expense Tag Classifier Engine (Fase 19)', () => {
  const sampleTag: Tag = {
    id: 'tag-1',
    name: 'Supermercado',
    color: 'emerald',
    created_at: '2026-10-01T10:00:00Z',
    usage_count: 2,
  };

  const sampleTag2: Tag = {
    id: 'tag-2',
    name: 'Salidas',
    color: 'amber',
    created_at: '2026-10-02T10:00:00Z',
    usage_count: 0,
  };

  const sampleTransactions = [
    { id: 'tx-1', created_at: '2026-12-03T15:00:00Z', tags: [] as Tag[] },
    { id: 'tx-2', created_at: '2026-12-02T12:00:00Z', tags: [sampleTag] },
    { id: 'tx-3', created_at: '2026-12-01T18:00:00Z', tags: undefined },
    { id: 'tx-4', created_at: '2026-11-25T14:00:00Z', tags: [] as Tag[] },
    { id: 'tx-5', created_at: '2026-11-10T10:00:00Z', tags: [] as Tag[] },
    { id: 'tx-6', created_at: '2026-10-05T10:00:00Z', tags: [sampleTag] },
  ];

  describe('isTransactionUnclassified / filterUnclassifiedTransactions / countUnclassifiedTransactions', () => {
    it('detecta correctamente transacciones sin etiquetas (vacías, undefined o null)', () => {
      assert.equal(isTransactionUnclassified({ tags: [] }), true);
      assert.equal(isTransactionUnclassified({ tags: undefined }), true);
      assert.equal(isTransactionUnclassified({ tags: null }), true);
      assert.equal(isTransactionUnclassified({ tags: [sampleTag] }), false);
    });

    it('filtra y cuenta únicamente los gastos sin etiquetas', () => {
      const unclassified = filterUnclassifiedTransactions(sampleTransactions);
      assert.deepEqual(
        unclassified.map((t) => t.id),
        ['tx-1', 'tx-3', 'tx-4', 'tx-5']
      );
      assert.equal(countUnclassifiedTransactions(sampleTransactions), 4);
      assert.equal(
        countUnclassifiedTransactions([
          { id: 'a', tags: [sampleTag] },
          { id: 'b', tags: [sampleTag2] },
        ]),
        0
      );
    });
  });

  describe('resolveClassifierInitialPeriod & buildClassifierHref', () => {
    it('acepta ALL y meses YYYY-MM válidos, y hace fallback al mes actual ante valores inválidos', () => {
      assert.equal(resolveClassifierInitialPeriod('ALL', '2026-12'), 'ALL');
      assert.equal(resolveClassifierInitialPeriod('all', '2026-12'), 'ALL');
      assert.equal(resolveClassifierInitialPeriod('2026-11', '2026-12'), '2026-11');
      assert.equal(resolveClassifierInitialPeriod('2026-13', '2026-12'), '2026-12');
      assert.equal(resolveClassifierInitialPeriod('', '2026-12'), '2026-12');
      assert.equal(resolveClassifierInitialPeriod(null, '2026-12'), '2026-12');
      assert.equal(resolveClassifierInitialPeriod(undefined, '2026-12'), '2026-12');
    });

    it('genera deep-links canónicos hacia /settings con tab, view y period', () => {
      assert.equal(
        buildClassifierHref('2026-12'),
        '/settings?tab=tags&view=classify&period=2026-12'
      );
      assert.equal(
        buildClassifierHref('ALL'),
        '/settings?tab=tags&view=classify&period=ALL'
      );
    });
  });

  describe('buildClassifierQueue', () => {
    it('construye la cola solo con gastos sin etiquetas del mes seleccionado o de todos los meses', () => {
      const decQueue = buildClassifierQueue(sampleTransactions, '2026-12');
      assert.deepEqual(
        decQueue.map((t) => t.id),
        ['tx-1', 'tx-3']
      );

      const novQueue = buildClassifierQueue(sampleTransactions, '2026-11');
      assert.deepEqual(
        novQueue.map((t) => t.id),
        ['tx-4', 'tx-5']
      );

      const allQueue = buildClassifierQueue(sampleTransactions, 'ALL');
      assert.deepEqual(
        allQueue.map((t) => t.id),
        ['tx-1', 'tx-3', 'tx-4', 'tx-5']
      );
    });

    it('envía al fondo de la pila las tarjetas saltadas respetando el orden de salto', () => {
      const queue = buildClassifierQueue(sampleTransactions, 'ALL', [
        'tx-1',
        'tx-4',
      ]);
      assert.deepEqual(
        queue.map((t) => t.id),
        ['tx-3', 'tx-5', 'tx-1', 'tx-4']
      );

      const rotatedSingle = buildClassifierQueue(
        sampleTransactions,
        '2026-12',
        ['tx-1']
      );
      assert.deepEqual(
        rotatedSingle.map((t) => t.id),
        ['tx-3', 'tx-1']
      );
    });
  });

  describe('summarizeUnclassifiedPeriods', () => {
    it('resume los meses con conteo exclusivo de gastos sin clasificar y calcula otros meses', () => {
      const summaryDec = summarizeUnclassifiedPeriods(
        sampleTransactions,
        '2026-12',
        '2026-12'
      );
      assert.equal(summaryDec.totalUnclassified, 4);
      assert.equal(summaryDec.activeCount, 2);
      assert.equal(summaryDec.otherMonthsCount, 2);
      assert.deepEqual(
        summaryDec.months.map((m) => ({ key: m.key, count: m.count })),
        [
          { key: '2026-12', count: 2 },
          { key: '2026-11', count: 2 },
        ]
      );

      const summaryAll = summarizeUnclassifiedPeriods(
        sampleTransactions,
        'ALL',
        '2026-12'
      );
      assert.equal(summaryAll.activeCount, 4);
      assert.equal(summaryAll.otherMonthsCount, 0);

      // Si el mes actual ya está 100% clasificado, aparece con count=0 e informa otros meses
      const onlyNovUnclassified = sampleTransactions.filter(
        (t) => t.id !== 'tx-1' && t.id !== 'tx-3'
      );
      const summaryEmptyCurrent = summarizeUnclassifiedPeriods(
        onlyNovUnclassified,
        '2026-12',
        '2026-12'
      );
      assert.equal(summaryEmptyCurrent.activeCount, 0);
      assert.equal(summaryEmptyCurrent.otherMonthsCount, 2);
      assert.equal(summaryEmptyCurrent.months[0].key, '2026-12');
      assert.equal(summaryEmptyCurrent.months[0].count, 0);
    });
  });

  describe('toggleTagSelection & applyTagUsageIncrement', () => {
    it('alterna la selección múltiple de etiquetas sin duplicados', () => {
      const s1 = toggleTagSelection([], 'tag-1');
      assert.deepEqual(s1, ['tag-1']);

      const s2 = toggleTagSelection(s1, 'tag-2');
      assert.deepEqual(s2, ['tag-1', 'tag-2']);

      const s3 = toggleTagSelection(s2, 'tag-1');
      assert.deepEqual(s3, ['tag-2']);
    });

    it('incrementa usage_count de las etiquetas asignadas sin mutar el arreglo original', () => {
      const initial = [sampleTag, sampleTag2];
      const updated = applyTagUsageIncrement(initial, ['tag-1', 'tag-2', 'tag-2']);

      assert.equal(initial[0].usage_count, 2);
      assert.equal(initial[1].usage_count, 0);
      assert.equal(updated[0].usage_count, 3);
      assert.equal(updated[1].usage_count, 1);
    });
  });
});
