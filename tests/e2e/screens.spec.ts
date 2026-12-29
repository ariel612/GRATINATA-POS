import { test, expect } from './fixtures';

const SCREENS: [string, string][] = [
  ['rest', 'mostrador'],
  ['rest', 'delivery'],
  ['rest', 'mesas'],
  ['cocina', 'kds'],
  ['ventas', 'historial'],
  ['ventas', 'ranking'],
  ['ventas', 'cierre'],
  ['ventas', 'cierres'],
  ['ventas', 'fudo'],
  ['productos', 'lista'],
  ['productos', 'adicionales'],
  ['productos', 'zonas'],
  ['usuarios', 'lista'],
  ['usuarios', 'repartidores'],
];

test('las 14 pantallas cargan sin errores de JS', async ({ app, page, consoleErrors }) => {
  await app.login();
  for (const [mod, sub] of SCREENS) {
    await app.goto(mod, sub);
    await expect(page.locator(`[data-act="sub"][data-v="${sub}"]`)).toHaveClass(/on/);
  }
  expect(consoleErrors).toEqual([]);
});

test.describe('capturas (legacy = referencia)', () => {
  test('login', async ({ app, page }) => {
    await app.open();
    await expect(page).toHaveScreenshot('login.png');
  });
  for (const [mod, sub] of [
    ['rest', 'mostrador'],
    ['rest', 'mesas'],
    ['productos', 'lista'],
    ['usuarios', 'lista'],
    ['ventas', 'cierre'],
  ] as const) {
    test(`${mod}-${sub}`, async ({ app, page }) => {
      // Pantallas que cambian a propósito en la app (pestaña "Listas de precios"; arqueo y propinas
      // por usuario en el cierre): se prueban en mejoras.spec.ts; legacy sigue generando la referencia.
      test.skip(
        test.info().project.name === 'app' && ['productos-lista', 'ventas-cierre'].includes(`${mod}-${sub}`),
        'pantalla con funciones nuevas',
      );
      await app.login();
      await app.goto(mod, sub);
      await expect(page).toHaveScreenshot(`${mod}-${sub}.png`);
    });
  }
  test('pedido con productos', async ({ app, page }) => {
    await app.login();
    await app.newMostradorOrder();
    await app.addBySearch('margarita');
    await app.addBySearch('michelada');
    await expect(page).toHaveScreenshot('mostrador-pedido.png', { mask: [page.locator('#toast')] });
  });
});
