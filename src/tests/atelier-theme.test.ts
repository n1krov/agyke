import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computePointerSpotlight,
  getAtelierStaggerClass,
  resolveBalanceAtelierTone,
} from '../lib/atelier-theme';

describe('Atelier Theme Helpers (UI-101)', () => {
  describe('resolveBalanceAtelierTone', () => {
    it('devuelve positive para saldo mayor a cero', () => {
      assert.equal(resolveBalanceAtelierTone(1250.5), 'positive');
      assert.equal(resolveBalanceAtelierTone(0.01), 'positive');
    });

    it('devuelve negative para saldo menor a cero', () => {
      assert.equal(resolveBalanceAtelierTone(-400), 'negative');
      assert.equal(resolveBalanceAtelierTone(-0.01), 'negative');
    });

    it('devuelve default para cero o valores no finitos', () => {
      assert.equal(resolveBalanceAtelierTone(0), 'default');
      assert.equal(resolveBalanceAtelierTone(-0), 'default');
      assert.equal(resolveBalanceAtelierTone(Number.NaN), 'default');
      assert.equal(resolveBalanceAtelierTone(Number.POSITIVE_INFINITY), 'default');
    });
  });

  describe('computePointerSpotlight', () => {
    const rect = { left: 100, top: 50, width: 400, height: 200 };

    it('calcula coordenadas relativas redondeadas dentro de la tarjeta', () => {
      assert.deepEqual(computePointerSpotlight(250.6, 120.4, rect), {
        x: '151px',
        y: '70px',
      });
    });

    it('clampa valores fuera de los bordes de la tarjeta', () => {
      assert.deepEqual(computePointerSpotlight(20, 10, rect), {
        x: '0px',
        y: '0px',
      });
      assert.deepEqual(computePointerSpotlight(999, 999, rect), {
        x: '400px',
        y: '200px',
      });
    });

    it('maneja rectángulos con dimensiones cero o negativas de forma segura', () => {
      assert.deepEqual(
        computePointerSpotlight(100, 100, { left: 0, top: 0, width: 0, height: -10 }),
        { x: '0px', y: '0px' }
      );
    });
  });

  describe('getAtelierStaggerClass', () => {
    it('asigna clases escalonadas y satura en atelier-enter-4', () => {
      assert.equal(getAtelierStaggerClass(-2), 'atelier-enter');
      assert.equal(getAtelierStaggerClass(0), 'atelier-enter');
      assert.equal(getAtelierStaggerClass(1), 'atelier-enter-1');
      assert.equal(getAtelierStaggerClass(2), 'atelier-enter-2');
      assert.equal(getAtelierStaggerClass(3), 'atelier-enter-3');
      assert.equal(getAtelierStaggerClass(4), 'atelier-enter-4');
      assert.equal(getAtelierStaggerClass(9), 'atelier-enter-4');
    });
  });
});
