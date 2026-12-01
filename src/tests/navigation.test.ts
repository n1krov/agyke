import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  MAX_MOBILE_DOCK_ITEMS,
  PRIMARY_NAV_ITEMS,
  TELEGRAM_BOT_URL,
  formatPendingBadge,
  isNavItemActive,
} from '../lib/navigation';

describe('Navigation Configuration & Mobile Dock Invariants (Fase 15)', () => {
  it('debe definir exactamente 5 rutas primarias para el dock móvil (Opción 1)', () => {
    assert.strictEqual(PRIMARY_NAV_ITEMS.length, MAX_MOBILE_DOCK_ITEMS);
    assert.deepStrictEqual(
      PRIMARY_NAV_ITEMS.map((item) => item.href),
      ['/', '/analytics', '/plan', '/muro', '/settings']
    );
  });

  it('no debe contener rutas ni ids duplicados', () => {
    const hrefs = new Set(PRIMARY_NAV_ITEMS.map((item) => item.href));
    const ids = new Set(PRIMARY_NAV_ITEMS.map((item) => item.id));
    assert.strictEqual(hrefs.size, PRIMARY_NAV_ITEMS.length);
    assert.strictEqual(ids.size, PRIMARY_NAV_ITEMS.length);
  });

  it('debe resolver correctamente el estado activo para rutas exactas y anidadas', () => {
    const home = PRIMARY_NAV_ITEMS[0];
    const analytics = PRIMARY_NAV_ITEMS[1];
    const plan = PRIMARY_NAV_ITEMS[2];

    assert.strictEqual(isNavItemActive(home, '/'), true);
    assert.strictEqual(isNavItemActive(home, '/analytics'), false);

    assert.strictEqual(isNavItemActive(analytics, '/analytics'), true);
    assert.strictEqual(isNavItemActive(analytics, '/analytics/detail'), true);
    assert.strictEqual(isNavItemActive(analytics, '/analytics-extra'), false);

    assert.strictEqual(isNavItemActive(plan, '/plan'), true);
    assert.strictEqual(isNavItemActive(plan, '/'), false);
  });

  it('debe formatear el badge de pendientes en Muro con tope 99+', () => {
    assert.strictEqual(formatPendingBadge(0), null);
    assert.strictEqual(formatPendingBadge(-3), null);
    assert.strictEqual(formatPendingBadge(NaN), null);
    assert.strictEqual(formatPendingBadge(4), '4');
    assert.strictEqual(formatPendingBadge(99), '99');
    assert.strictEqual(formatPendingBadge(142), '99+');
  });

  it('debe exponer la URL canónica del bot de Telegram', () => {
    assert.strictEqual(TELEGRAM_BOT_URL, 'https://t.me/AgykeBot');
  });
});
