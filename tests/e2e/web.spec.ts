import { test, expect } from './fixtures';
import type { Page } from '@playwright/test';

/** Pedidos de la página web (solo la app modular: legacy no los tiene). */
const pedido = (tipo: 'delivery' | 'retiro', name: string) => ({
  ts: Date.parse('2026-12-28T12:55:00-03:00'),
  status: 'nuevo',
  tipo,
  cliente: { name, phone: '+56 9 1234 5678', street: 'Av. Urmeneta', number: '612', ref: 'reja verde' },
  zona: 'Centro Limache',
  envio: 0,
  items: [
    { pid: 3, name: 'MED Margarita', qty: 1, ext: ['Aceitunas'] },
    { name: 'vaso michelada', qty: 2 },
    { name: 'Pepsi', qty: 1 },
  ],
  pago: 'Efectivo',
  programado: null,
  nota: 'Tocar timbre',
});

async function seed(page: Page, web: Record<string, unknown>) {
  await page.evaluate((w) => {
    const root = JSON.parse(localStorage.gpos7);
    root.pedidos_web = w;
    localStorage.gpos7 = JSON.stringify(root);
  }, web);
  await page.reload();
  await expect(page.locator('[data-act="logout"]')).toBeVisible();
}

test.describe('pedidos web', () => {
  test.beforeEach(() => {
    test.skip(test.info().project.name === 'legacy', 'función nueva');
  });

  test('aceptar un pedido web crea el delivery con los precios del POS', async ({ app, page }) => {
    await app.login();
    await expect(page.locator('.webbar')).toHaveCount(0);
    await seed(page, { w1: pedido('delivery', 'Juan Web') });
    await expect(page.locator('.webbar')).toContainText('1 pedido web por aceptar');
    await page.click('[data-act="webopen"]');
    await expect(app.modal()).toContainText('Juan Web');
    await expect(app.modal()).toContainText('No están en el menú del POS (no se agregan): 1× Pepsi');
    // 10.990 + aceitunas 1.500 + 2 × 1.000, envío gratis
    await expect(app.modal()).toContainText('Total en el POS: $14.490');
    await page.click('[data-act="webok"][data-id="w1"]');
    await expect(page.locator('.webbar')).toHaveCount(0);
    await expect(page.locator('[data-act="sub"][data-v="delivery"]')).toHaveClass(/on/);
    await expect(app.panel()).toContainText('Juan Web');
    await expect(app.panel()).toContainText(/MED Margarita/i);
    await expect(app.panel()).toContainText('🌐 Pedido web');
    await expect(app.panel()).toContainText('Paga con Efectivo');
    expect(await app.panelTotal()).toBe('$14.490');
    const st = await page.evaluate(() => JSON.parse(localStorage.gpos7).pedidos_web.w1);
    expect(st.status).toBe('aceptado');
    expect(st.ok).toBeTruthy();
    // no se envía solo a cocina: se revisa primero
    await page.click('[data-act="send"]');
    await app.goto('cocina');
    await expect(page.locator('.kc')).toContainText(/MED Margarita/i);
  });

  test('rechazar un pedido web lo saca de la bandeja', async ({ app, page }) => {
    await page.addInitScript(() => {
      localStorage.gpos_wa = 'copy';
    });
    await app.login();
    await seed(page, { w1: pedido('retiro', 'Ana Web'), w2: pedido('delivery', 'Pedro Web') });
    await expect(page.locator('.webbar')).toContainText('2 pedidos web por aceptar');
    await page.click('[data-act="webopen"]');
    await page.click('[data-act="webno"][data-id="w1"]');
    await page.getByRole('button', { name: 'Rechazar' }).last().click();
    await expect(page.locator('.webbar')).toContainText('1 pedido web por aceptar');
    await expect(app.modal()).toContainText('Pedro Web');
    await expect(app.modal()).not.toContainText('Ana Web');
    const st = await page.evaluate(() => JSON.parse(localStorage.gpos7).pedidos_web.w1.status);
    expect(st).toBe('rechazado');
  });

  test('cocina no ve los pedidos web', async ({ app, page }) => {
    // el usuario de prueba pasa a tener rol cocina
    await page.addInitScript(() => {
      for (const k of ['gpos7_cfg', 'gpos7']) {
        const v = JSON.parse(localStorage[k]);
        const c = k === 'gpos7' ? v.cfg7 : v;
        c.users = c.users.map((u: { id: string; role: string }) => (u.id === 'u1' ? { ...u, role: 'cocina' } : u));
        localStorage[k] = JSON.stringify(v);
      }
    });
    await app.login();
    await seed(page, { w1: pedido('delivery', 'Juan Web') });
    await expect(page.locator('[data-act="mod"][data-v="cocina"]')).toBeVisible();
    await expect(page.locator('.webbar')).toHaveCount(0);
  });
});
