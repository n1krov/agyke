import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildClassificationBreakdownByUser,
  buildComparativeCumulativeTimeline,
  buildInteractionTimelineByUser,
  buildSharedHeadToHeadByUser,
  buildUserContributions,
  type PerUserInputTransaction,
  type PerUserInputUser,
} from '../services/classification-breakdown';

describe('Per-User Analytics Engine 1..N (Fase 16)', () => {
  const userLautaro: PerUserInputUser = { id: 'u1', name: 'Lautaro', alias: 'Lauti' };
  const userCholo: PerUserInputUser = { id: 'u2', name: 'Cholo', alias: null };
  const userInvitado: PerUserInputUser = { id: 'u3', name: 'Micaela', alias: 'Mica' };

  const sampleTxs: PerUserInputTransaction[] = [
    { id: 't1', user_id: 'u1', amount: 100000, classification: '50', created_at: '2026-12-01T12:00:00Z' },
    { id: 't2', user_id: 'u1', amount: 90500, classification: '-100', created_at: '2026-12-02T12:00:00Z' },
    { id: 't3', user_id: 'u1', amount: 9500, classification: '0', created_at: '2026-12-02T14:00:00Z' },
    { id: 't4', user_id: 'u2', amount: 60000, classification: '100', created_at: '2026-12-03T12:00:00Z' },
    { id: 't5', user_id: 'u2', amount: 40000, classification: '50', created_at: '2026-12-03T18:00:00Z' },
  ];

  it('separa las tartas por usuario registrado respetando el alias Web y aclaraciones contextuales', () => {
    const result = buildClassificationBreakdownByUser([userLautaro, userCholo], sampleTxs);

    assert.equal(result.length, 2);

    const lauti = result[0];
    assert.equal(lauti.userId, 'u1');
    assert.equal(lauti.displayName, 'Lauti');
    assert.equal(lauti.totalAmount, 200000);
    assert.equal(lauti.transactionsCount, 3);
    assert.deepEqual(
      lauti.items.map((item) => ({
        key: item.key,
        value: item.value,
        percentage: item.percentage,
        contextHint: item.contextHint,
      })),
      [
        { key: '50', value: 100000, percentage: 50, contextHint: 'Pagó Lauti' },
        { key: '-100', value: 90500, percentage: 45, contextHint: 'Debe Lauti' },
        { key: '0', value: 9500, percentage: 5, contextHint: 'Solo Lauti' },
      ]
    );

    const cholo = result[1];
    assert.equal(cholo.userId, 'u2');
    assert.equal(cholo.displayName, 'Cholo');
    assert.equal(cholo.totalAmount, 100000);
    assert.equal(cholo.transactionsCount, 2);
    assert.deepEqual(
      cholo.items.map((item) => ({
        key: item.key,
        value: item.value,
        percentage: item.percentage,
        contextHint: item.contextHint,
      })),
      [
        { key: '50', value: 40000, percentage: 40, contextHint: 'Pagó Cholo' },
        { key: '100', value: 60000, percentage: 60, contextHint: 'A favor de Cholo' },
      ]
    );
  });

  it('escala genéricamente a 3 o más usuarios e incluye usuarios sin movimientos en el período', () => {
    const result = buildClassificationBreakdownByUser(
      [userLautaro, userCholo, userInvitado],
      sampleTxs
    );

    assert.equal(result.length, 3);
    assert.equal(result[2].userId, 'u3');
    assert.equal(result[2].displayName, 'Mica');
    assert.equal(result[2].totalAmount, 0);
    assert.equal(result[2].transactionsCount, 0);
    assert.deepEqual(result[2].items, []);
  });

  it('preserva transacciones de usuarios huérfanos sin perder volumen contable', () => {
    const txsWithOrphan: PerUserInputTransaction[] = [
      ...sampleTxs,
      {
        id: 't-orphan',
        user_id: 'u-legacy',
        amount: 25000,
        classification: '0',
        created_at: '2026-12-04T12:00:00Z',
        users: { id: 'u-legacy', name: 'ExMiembro', alias: null },
      },
    ];

    const result = buildClassificationBreakdownByUser([userLautaro, userCholo], txsWithOrphan);
    assert.equal(result.length, 3);
    assert.equal(result[2].displayName, 'ExMiembro');
    assert.equal(result[2].totalAmount, 25000);

    const sumTotal = result.reduce((acc, u) => acc + u.totalAmount, 0);
    assert.equal(sumTotal, 325000);
  });

  it('calcula Paridad de Aporte y Cara a Cara 50/50 para N usuarios', () => {
    const txs3Users: PerUserInputTransaction[] = [
      ...sampleTxs,
      { id: 't6', user_id: 'u3', amount: 150000, classification: '50', created_at: '2026-12-05T10:00:00Z' },
    ];

    const contributions = buildUserContributions(
      [userLautaro, userCholo, userInvitado],
      txs3Users
    );
    assert.equal(contributions.length, 3);
    assert.equal(contributions[0].total, 200000);
    assert.equal(contributions[1].total, 100000);
    assert.equal(contributions[2].total, 150000);

    const h2h = buildSharedHeadToHeadByUser(
      [userLautaro, userCholo, userInvitado],
      txs3Users
    );
    assert.equal(h2h.users.length, 3);
    assert.equal(h2h.totalSharedPaid, 290000);
    assert.equal(h2h.leaderName, 'Mica');
    assert.equal(h2h.difference, 50000); // 150000 (Mica) - 100000 (Lauti)
  });

  it('genera línea temporal de interacción dinámica para N usuarios con retrocompatibilidad A/B', () => {
    const txs3Users: PerUserInputTransaction[] = [
      ...sampleTxs,
      { id: 't6', user_id: 'u3', amount: 75000, classification: '100', created_at: '2026-12-04T10:00:00Z' },
    ];

    const { interactionUsers, interactionTimeline } = buildInteractionTimelineByUser(
      [userLautaro, userCholo, userInvitado],
      txs3Users,
      5,
      'dic'
    );

    assert.equal(interactionUsers.length, 3);
    assert.equal(interactionUsers[0].totalAccum, 200000);
    assert.equal(interactionUsers[1].totalAccum, 100000);
    assert.equal(interactionUsers[2].totalAccum, 75000);

    assert.equal(interactionTimeline.length, 5);
    // Día 4: Mica carga 75000
    assert.equal(interactionTimeline[3].byUser['u3'].daily, 75000);
    assert.equal(interactionTimeline[3].byUser['u3'].accum, 75000);
    // Retrocompatibilidad día 5
    assert.equal(interactionTimeline[4].userAAccum, 200000);
    assert.equal(interactionTimeline[4].userBAccum, 100000);
  });

  it('construye serie temporal acumulada comparativa con agrupación diaria y carry-forward (Fase 17B)', () => {
    const result = buildComparativeCumulativeTimeline(
      [userLautaro, userCholo],
      sampleTxs
    );

    // sampleTxs abarca 3 días calendario (1, 2 y 3 dic)
    assert.equal(result.points.length, 3);
    assert.equal(result.grandTotal, 300000);
    assert.equal(result.totalCount, 5);

    // Día 1: solo Lauti carga 100.000; Cholo queda en 0
    assert.equal(result.points[0].dateKey, '2026-12-01');
    assert.equal(result.points[0].dateLabel, '01 dic');
    assert.equal(result.points[0].byUser['u1'].daily, 100000);
    assert.equal(result.points[0].byUser['u1'].accum, 100000);
    assert.equal(result.points[0].byUser['u2'].accum, 0);

    // Día 2: Lauti carga 2 transacciones (90.500 + 9.500 = 100.000)
    assert.equal(result.points[1].dateKey, '2026-12-02');
    assert.equal(result.points[1].byUser['u1'].daily, 100000);
    assert.equal(result.points[1].byUser['u1'].count, 2);
    assert.equal(result.points[1].byUser['u1'].accum, 200000);
    assert.equal(result.points[1].byUser['u1'].cumCount, 3);
    assert.equal(result.points[1].byUser['u2'].accum, 0);

    // Día 3: Cholo carga 2 transacciones (60.000 + 40.000 = 100.000); Lauti mantiene carry-forward 200.000
    assert.equal(result.points[2].dateKey, '2026-12-03');
    assert.equal(result.points[2].byUser['u1'].daily, 0);
    assert.equal(result.points[2].byUser['u1'].accum, 200000);
    assert.equal(result.points[2].byUser['u2'].daily, 100000);
    assert.equal(result.points[2].byUser['u2'].count, 2);
    assert.equal(result.points[2].byUser['u2'].accum, 100000);
    assert.equal(result.points[2].totalAccum, 300000);

    // Invariante de resumen por usuario y alias
    assert.equal(result.users.length, 2);
    assert.equal(result.users[0].name, 'Lauti');
    assert.equal(result.users[0].totalAccum, 200000);
    assert.equal(result.users[0].totalCount, 3);
    assert.equal(result.users[0].percentage, 67);
    assert.equal(result.users[1].name, 'Cholo');
    assert.equal(result.users[1].totalAccum, 100000);
    assert.equal(result.users[1].totalCount, 2);
    assert.equal(result.users[1].percentage, 33);
  });

  it('maneja 0 transacciones y escala a 3 usuarios en la serie comparativa', () => {
    const empty = buildComparativeCumulativeTimeline([userLautaro, userCholo], []);
    assert.equal(empty.points.length, 0);
    assert.equal(empty.grandTotal, 0);
    assert.equal(empty.users.length, 2);
    assert.equal(empty.users[0].totalAccum, 0);

    const threeUsers = buildComparativeCumulativeTimeline(
      [userLautaro, userCholo, userInvitado],
      sampleTxs
    );
    assert.equal(threeUsers.users.length, 3);
    assert.equal(threeUsers.users[2].name, 'Mica');
    assert.equal(threeUsers.users[2].totalAccum, 0);
    assert.equal(threeUsers.points[2].byUser['u3'].accum, 0);
  });
});
