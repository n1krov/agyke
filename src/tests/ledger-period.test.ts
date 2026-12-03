import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  extractAvailableMonths,
  filterTransactionsByPeriod,
  formatMonthLabels,
  getAdjacentMonthKey,
  getCurrentMonthKey,
  isValidMonthKey,
  toMonthKey,
} from '../lib/ledger-period';

describe('Ledger Monthly Period Utilities (Fase 17C)', () => {
  const sampleTxs = [
    { id: '1', created_at: '2026-12-02T15:00:00Z' },
    { id: '2', created_at: '2026-11-28T18:00:00Z' },
    { id: '3', created_at: '2026-11-10T10:00:00Z' },
    { id: '4', created_at: '2026-09-05T12:00:00Z' },
  ];

  it('normaliza fechas válidas a clave YYYY-MM y rechaza inválidas', () => {
    assert.equal(toMonthKey('2026-12-03T14:00:00Z'), '2026-12');
    assert.equal(toMonthKey('fecha-invalida'), null);
    assert.equal(isValidMonthKey('2026-12'), true);
    assert.equal(isValidMonthKey('2026-13'), false);
    assert.equal(getCurrentMonthKey(new Date('2026-12-03T15:00:00Z')), '2026-12');
  });

  it('formatea etiquetas cortas y largas en español correctamente', () => {
    assert.deepEqual(formatMonthLabels('2026-12'), {
      shortLabel: 'Dic 2026',
      longLabel: 'Diciembre 2026',
    });
    assert.deepEqual(formatMonthLabels('2026-09'), {
      shortLabel: 'Sep 2026',
      longLabel: 'Septiembre 2026',
    });
  });

  it('extrae meses disponibles ordenados descendentemente incluyendo siempre el mes actual', () => {
    const months = extractAvailableMonths(sampleTxs, '2026-12');
    assert.deepEqual(
      months.map((m) => ({ key: m.key, count: m.count })),
      [
        { key: '2026-12', count: 1 },
        { key: '2026-11', count: 2 },
        { key: '2026-09', count: 1 },
      ]
    );

    // Mes actual vacío (inicio de enero sin gastos todavía)
    const monthsWithEmptyCurrent = extractAvailableMonths(sampleTxs, '2027-01');
    assert.equal(monthsWithEmptyCurrent[0].key, '2027-01');
    assert.equal(monthsWithEmptyCurrent[0].count, 0);
    assert.equal(monthsWithEmptyCurrent[1].key, '2026-12');
  });

  it('filtra transacciones estrictamente por mes o devuelve todas con ALL', () => {
    const novOnly = filterTransactionsByPeriod(sampleTxs, '2026-11');
    assert.deepEqual(
      novOnly.map((t) => t.id),
      ['2', '3']
    );

    const all = filterTransactionsByPeriod(sampleTxs, 'ALL');
    assert.equal(all.length, 4);

    const emptyMonth = filterTransactionsByPeriod(sampleTxs, '2026-10');
    assert.equal(emptyMonth.length, 0);
  });

  it('navega entre meses adyacentes respetando los límites', () => {
    const months = extractAvailableMonths(sampleTxs, '2026-12');

    assert.equal(getAdjacentMonthKey(months, '2026-12', 'next'), null);
    assert.equal(getAdjacentMonthKey(months, '2026-12', 'prev'), '2026-11');
    assert.equal(getAdjacentMonthKey(months, '2026-11', 'next'), '2026-12');
    assert.equal(getAdjacentMonthKey(months, '2026-11', 'prev'), '2026-09');
    assert.equal(getAdjacentMonthKey(months, '2026-09', 'prev'), null);
  });
});
