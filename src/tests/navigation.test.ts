import { describe, it } from 'node:test';
import assert from 'node:assert';
import {
  MAX_MOBILE_DOCK_ITEMS,
  MOBILE_DOCK_NAV_ITEMS,
  PRIMARY_NAV_ITEMS,
  TELEGRAM_BOT_URL,
  formatPendingBadge,
  isNavItemActive,
} from '../lib/navigation';

describe('Navigation Configuration & Mobile Dock Invariants (Fases 15 y 17)', () => {
  it('debe definir las 6 rutas primarias de escritorio incluyendo /fijos y /settings', () => {
    assert.strictEqual(PRIMARY_NAV_ITEMS.length, 6);
    assert.deepStrictEqual(
      PRIMARY_NAV_ITEMS.map((item) => item.href),
      ['/', '/analytics', '/fijos', '/plan', '/muro', '/settings']
    );
  });

  it('debe mantener exactamente 5 tabs puros en el dock móvil (con /fijos y sin /settings)', () => {
    assert.strictEqual(MOBILE_DOCK_NAV_ITEMS.length, MAX_MOBILE_DOCK_ITEMS);
    assert.deepStrictEqual(
      MOBILE_DOCK_NAV_ITEMS.map((item) => item.href),
      ['/', '/analytics', '/fijos', '/plan', '/muro']
    );
    assert.strictEqual(
      MOBILE_DOCK_NAV_ITEMS.some((item) => item.id === 'settings'),
      false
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
    const fixed = PRIMARY_NAV_ITEMS[2];
    const plan = PRIMARY_NAV_ITEMS[3];

    assert.strictEqual(isNavItemActive(home, '/'), true);
    assert.strictEqual(isNavItemActive(home, '/analytics'), false);

    assert.strictEqual(isNavItemActive(analytics, '/analytics'), true);
    assert.strictEqual(isNavItemActive(analytics, '/analytics/detail'), true);
    assert.strictEqual(isNavItemActive(analytics, '/analytics-extra'), false);

    assert.strictEqual(isNavItemActive(fixed, '/fijos'), true);
    assert.strictEqual(isNavItemActive(fixed, '/fijos/nuevo'), true);
    assert.strictEqual(isNavItemActive(fixed, '/fijos-extra'), false);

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
