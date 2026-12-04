import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTagAnalyticsSnapshot,
  filterRecordsByScope,
  computeMedian,
  type TagAnalyticsCatalogItem,
  type TagAnalyticsTxRecord,
} from '../services/tag-analytics';

describe('Tag Analytics Pure Engine & Ant Expense Detector (Fase 20)', () => {
  const catalog: TagAnalyticsCatalogItem[] = [
    { id: 't-alquiler', name: 'Alquiler', color: 'slate' },
    { id: 't-super', name: 'Supermercado', color: 'emerald' },
    { id: 't-delivery', name: 'Delivery', color: 'amber' },
    { id: 't-kiosco', name: 'Kiosco y Café', color: 'rose' },
    { id: 't-salidas', name: 'Salidas', color: 'indigo' },
  ];

  const currentMonthTxs: TagAnalyticsTxRecord[] = [
    // Alquiler: 1 compra grande ($400.000) - 50/50 - u1
    { id: 'c1', user_id: 'u1', amount: 400000, classification: '50', tagIds: ['t-alquiler'] },
    // Supermercado: 3 compras ($50k, $60k, $40k = $150k, avg $50k)
    { id: 'c2', user_id: 'u1', amount: 50000, classification: '50', tagIds: ['t-super'] },
    { id: 'c3', user_id: 'u2', amount: 60000, classification: '50', tagIds: ['t-super'] },
    { id: 'c4', user_id: 'u1', amount: 40000, classification: '50', tagIds: ['t-super'] },
    // Delivery: 6 compras chicas ($12k c/u = $72k, avg $12k) -> Gasto Hormiga
    { id: 'c5', user_id: 'u1', amount: 12000, classification: '50', tagIds: ['t-delivery'] },
    { id: 'c6', user_id: 'u2', amount: 12000, classification: '50', tagIds: ['t-delivery'] },
    { id: 'c7', user_id: 'u1', amount: 12000, classification: '0', tagIds: ['t-delivery'] },
    { id: 'c8', user_id: 'u2', amount: 12000, classification: '0', tagIds: ['t-delivery'] },
    { id: 'c9', user_id: 'u1', amount: 12000, classification: '50', tagIds: ['t-delivery', 't-salidas'] },
    { id: 'c10', user_id: 'u2', amount: 12000, classification: '50', tagIds: ['t-delivery'] },
    // Kiosco y Café: 8 compras muy chicas ($3k c/u = $24k, avg $3k) -> Gasto Hormiga
    { id: 'c11', user_id: 'u1', amount: 3000, classification: '0', tagIds: ['t-kiosco'] },
    { id: 'c12', user_id: 'u1', amount: 3000, classification: '0', tagIds: ['t-kiosco'] },
    { id: 'c13', user_id: 'u1', amount: 3000, classification: '0', tagIds: ['t-kiosco'] },
    { id: 'c14', user_id: 'u1', amount: 3000, classification: '0', tagIds: ['t-kiosco'] },
    { id: 'c15', user_id: 'u2', amount: 3000, classification: '0', tagIds: ['t-kiosco'] },
    { id: 'c16', user_id: 'u2', amount: 3000, classification: '0', tagIds: ['t-kiosco'] },
    { id: 'c17', user_id: 'u2', amount: 3000, classification: '0', tagIds: ['t-kiosco'] },
    { id: 'c18', user_id: 'u2', amount: 3000, classification: '0', tagIds: ['t-kiosco'] },
    // 2 gastos sin clasificar ($30k + $24k = $54k)
    { id: 'c19', user_id: 'u1', amount: 30000, classification: '50', tagIds: [] },
    { id: 'c20', user_id: 'u2', amount: 24000, classification: '100', tagIds: [] },
  ];

  const previousMonthTxs: TagAnalyticsTxRecord[] = [
    { id: 'p1', user_id: 'u1', amount: 400000, classification: '50', tagIds: ['t-alquiler'] },
    { id: 'p2', user_id: 'u1', amount: 100000, classification: '50', tagIds: ['t-super'] },
    { id: 'p3', user_id: 'u2', amount: 80000, classification: '50', tagIds: ['t-delivery'] },
  ];

  it('calcula medianas correctamente para listas pares, impares y vacías', () => {
    assert.equal(computeMedian([]), 0);
    assert.equal(computeMedian([10]), 10);
    assert.equal(computeMedian([1, 3, 9]), 3);
    assert.equal(computeMedian([1, 4, 6, 10]), 5);
  });

  it('calcula cobertura, multi-etiqueta, ranking ordenado y variaciones MoM en alcance ALL', () => {
    const snap = buildTagAnalyticsSnapshot({
      tags: catalog,
      currentTransactions: currentMonthTxs,
      previousTransactions: previousMonthTxs,
      scope: { type: 'ALL' },
    });

    // Total real del mes: 400k + 150k + 72k + 24k + 54k = 700.000
    assert.equal(snap.coverage.totalAmount, 700000);
    assert.equal(snap.coverage.classifiedAmount, 646000);
    assert.equal(snap.coverage.unclassifiedAmount, 54000);
    assert.equal(snap.coverage.totalCount, 20);
    assert.equal(snap.coverage.classifiedCount, 18);
    assert.equal(snap.coverage.unclassifiedCount, 2);
    assert.equal(snap.coverage.multiTagTxCount, 1);
    assert.equal(snap.coverage.amountCoveragePct, 92.3);
    assert.equal(snap.coverage.countCoveragePct, 90);

    // Orden por total descendente: Alquiler (400k) -> Super (150k) -> Delivery (72k) -> Kiosco (24k) -> Salidas (12k)
    assert.deepEqual(
      snap.ranking.map((r) => r.tagId),
      ['t-alquiler', 't-super', 't-delivery', 't-kiosco', 't-salidas']
    );
    assert.equal(snap.topTag?.tagId, 't-alquiler');

    // Variaciones MoM
    const superItem = snap.ranking.find((r) => r.tagId === 't-super');
    assert.equal(superItem?.prevTotal, 100000);
    assert.equal(superItem?.momDeltaAmount, 50000);
    assert.equal(superItem?.momVariationPct, 50);
    assert.equal(superItem?.isNewComparedToPrev, false);

    const deliveryItem = snap.ranking.find((r) => r.tagId === 't-delivery');
    assert.equal(deliveryItem?.prevTotal, 80000);
    assert.equal(deliveryItem?.momVariationPct, -10);

    const kioscoItem = snap.ranking.find((r) => r.tagId === 't-kiosco');
    assert.equal(kioscoItem?.prevTotal, 0);
    assert.equal(kioscoItem?.momVariationPct, null);
    assert.equal(kioscoItem?.isNewComparedToPrev, true);

    assert.equal(snap.biggestIncreaseTag?.tagId, 't-super');
  });

  it('detecta correctamente Gastos Hormiga (alta frecuencia + ticket promedio bajo) sin falsos positivos de 1 compra', () => {
    const snap = buildTagAnalyticsSnapshot({
      tags: catalog,
      currentTransactions: currentMonthTxs,
      previousTransactions: previousMonthTxs,
      scope: { type: 'ALL' },
    });

    // counts: [1, 1, 3, 6, 8] -> median = 3
    // avgTickets: [3k, 12k, 12k, 50k, 400k] -> median = 12k (wait: Salidas 1x12k, Delivery 6x12k, Kiosco 8x3k)
    // Con avgTicket < 12k -> Kiosco ($3k, 8 compras) es ant_expense seguro!
    const kiosco = snap.ranking.find((r) => r.tagId === 't-kiosco');
    const alquiler = snap.ranking.find((r) => r.tagId === 't-alquiler');
    const salidas = snap.ranking.find((r) => r.tagId === 't-salidas');

    assert.equal(kiosco?.quadrant, 'ant_expense');
    assert.equal(alquiler?.quadrant, 'big_ticket');
    // Salidas tiene 1 sola compra -> nunca puede ser alta frecuencia
    assert.notEqual(salidas?.quadrant, 'ant_expense');
    assert.notEqual(salidas?.quadrant, 'critical');
    assert.ok(snap.antExpenses.some((item) => item.tagId === 't-kiosco'));
  });

  it('aplica el filtro de alcance (SHARED_50 y USER) tanto al mes actual como al mes anterior', () => {
    const sharedOnly = filterRecordsByScope(currentMonthTxs, { type: 'SHARED_50' });
    assert.ok(sharedOnly.every((t) => t.classification === '50'));

    const snapShared = buildTagAnalyticsSnapshot({
      tags: catalog,
      currentTransactions: currentMonthTxs,
      previousTransactions: previousMonthTxs,
      scope: { type: 'SHARED_50' },
    });

    // Kiosco es 100% personal ('0') -> no debe aparecer en Solo 50/50
    assert.equal(
      snapShared.ranking.some((r) => r.tagId === 't-kiosco'),
      false
    );
    // Delivery en 50/50 tiene 4 compras ($48k) vs $80k del mes anterior (-40%)
    const deliveryShared = snapShared.ranking.find((r) => r.tagId === 't-delivery');
    assert.equal(deliveryShared?.total, 48000);
    assert.equal(deliveryShared?.count, 4);
    assert.equal(deliveryShared?.momVariationPct, -40);

    // Alcance por usuario específico (u2)
    const snapU2 = buildTagAnalyticsSnapshot({
      tags: catalog,
      currentTransactions: currentMonthTxs,
      previousTransactions: previousMonthTxs,
      scope: { type: 'USER', userId: 'u2' },
    });
    // Alquiler lo pagó u1 -> no debe figurar para u2
    assert.equal(
      snapU2.ranking.some((r) => r.tagId === 't-alquiler'),
      false
    );
    // Super de u2 es $60k este mes y $0 el anterior (u1 pagó Super el mes previo) -> Nuevo
    const superU2 = snapU2.ranking.find((r) => r.tagId === 't-super');
    assert.equal(superU2?.total, 60000);
    assert.equal(superU2?.prevTotal, 0);
    assert.equal(superU2?.isNewComparedToPrev, true);
  });

  it('maneja meses vacíos, tagIds duplicados o huérfanos sin NaN ni errores', () => {
    const emptySnap = buildTagAnalyticsSnapshot({
      tags: catalog,
      currentTransactions: [],
      previousTransactions: [],
      scope: { type: 'ALL' },
    });

    assert.equal(emptySnap.coverage.totalAmount, 0);
    assert.equal(emptySnap.coverage.amountCoveragePct, 100);
    assert.equal(emptySnap.ranking.length, 0);
    assert.equal(emptySnap.topTag, null);

    // Deduplicación de tagIds repetidos y tratamiento de tags borrados como sin clasificar
    const edgeSnap = buildTagAnalyticsSnapshot({
      tags: catalog,
      currentTransactions: [
        {
          id: 'e1',
          user_id: 'u1',
          amount: 10000,
          classification: '50',
          tagIds: ['t-super', 't-super'],
        },
        {
          id: 'e2',
          user_id: 'u1',
          amount: 5000,
          classification: '50',
          tagIds: ['tag-inexistente'],
        },
      ],
      previousTransactions: [],
      scope: { type: 'ALL' },
    });

    assert.equal(edgeSnap.coverage.classifiedAmount, 10000);
    assert.equal(edgeSnap.coverage.unclassifiedAmount, 5000);
    assert.equal(edgeSnap.coverage.unclassifiedCount, 1);
    assert.equal(edgeSnap.coverage.multiTagTxCount, 0);
    assert.equal(edgeSnap.ranking.length, 1);
    assert.equal(edgeSnap.ranking[0].total, 10000);
    assert.equal(edgeSnap.ranking[0].count, 1);
  });
});
