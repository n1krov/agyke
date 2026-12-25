import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  LOGIN_PIN_SLOTS,
  validateLoginPinInput,
  getPinIndicatorState,
} from '../lib/login-ui';

describe('Login UI Helpers & Validation (UI-97)', () => {
  describe('validateLoginPinInput', () => {
    it('rechaza entradas vacías o solo espacios con mensaje claro en español', () => {
      const empty = validateLoginPinInput('');
      assert.equal(empty.valid, false);
      assert.ok(empty.error && empty.error.length > 0);

      const spaces = validateLoginPinInput('   \t  ');
      assert.equal(spaces.valid, false);
      assert.ok(spaces.error && spaces.error.length > 0);
    });

    it('acepta PINs numéricos y contraseñas alfanuméricas recortando espacios', () => {
      const numeric = validateLoginPinInput('  2026 ');
      assert.deepEqual(numeric, { valid: true, value: '2026', error: null });

      const alpha = validateLoginPinInput('agyke-2026!');
      assert.deepEqual(alpha, { valid: true, value: 'agyke-2026!', error: null });
    });
  });

  describe('getPinIndicatorState', () => {
    it('devuelve estado idle vacío con 6 slots apagados', () => {
      const state = getPinIndicatorState('', 'idle');
      assert.equal(LOGIN_PIN_SLOTS, 6);
      assert.equal(state.filledCount, 0);
      assert.equal(state.overflowCount, 0);
      assert.equal(state.activeSlotIndex, null);
      assert.equal(state.tone, 'idle');
      assert.deepEqual(state.slots, [false, false, false, false, false, false]);
    });

    it('marca slots activos y el último índice ingresado al escribir', () => {
      const state = getPinIndicatorState('2026', 'idle');
      assert.equal(state.filledCount, 4);
      assert.equal(state.overflowCount, 0);
      assert.equal(state.activeSlotIndex, 3);
      assert.equal(state.tone, 'active');
      assert.deepEqual(state.slots, [true, true, true, true, false, false]);
    });

    it('calcula overflowCount cuando la clave supera los 6 caracteres', () => {
      const state = getPinIndicatorState('123456789', 'loading');
      assert.equal(state.filledCount, 6);
      assert.equal(state.overflowCount, 3);
      assert.equal(state.activeSlotIndex, 5);
      assert.equal(state.tone, 'active');
      assert.deepEqual(state.slots, [true, true, true, true, true, true]);
    });

    it('propaga tonos error y success correctamente', () => {
      const errState = getPinIndicatorState('99', 'error');
      assert.equal(errState.tone, 'error');
      assert.equal(errState.filledCount, 2);

      const okState = getPinIndicatorState('2026', 'success');
      assert.equal(okState.tone, 'success');
      assert.equal(okState.filledCount, 4);
    });
  });
});
