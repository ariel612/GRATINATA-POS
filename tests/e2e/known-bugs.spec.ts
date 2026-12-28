import { test, expect } from './fixtures';

/**
 * Bugs del reporte QA (docs/QA-REPORT.md). En el legacy fallan → test.fail().
 * Cuando se corrigen en la app modular, se marca el proyecto "app" como esperado-pasar.
 */
// KNOWN_BUGS_RAW=1 desactiva test.fail() para ver el error real.
const fixedInApp = (projectName: string) =>
  process.env.KNOWN_BUGS_RAW === '1' || (projectName === 'app' && process.env.BUGS_FIXED === '1');

test('#1 no se puede bajar el total por debajo de lo ya pagado', async ({ app, page }, info) => {
  test.fail(!fixedInApp(info.project.name), 'QA #1: sobrepago silencioso');
  await app.login();
  await app.openMesa('7', 2);
  await app.addBySearch('margarita');
  await app.addBySearch('margarita');
  await app.addBySearch('michelada');
  await page.click('[data-act="split"]');
  await page.click('[data-act="spm"][data-v="eq"]');
  await page.fill('#spn', '2');
  await page.click('[data-act="spgo"]');
  await page.click('[data-act="cpok"]');
  await page
    .locator('#modal [data-x="c"]')
    .first()
    .click()
    .catch(() => {});
  await page.locator('[data-act="cxi"]').first().click();
  await page.getByRole('button', { name: 'Cancelar producto' }).click();
  // esperado: se bloquea y el total sigue siendo $22.980
  expect(await app.panelTotal()).toBe('$22.980');
});

test('#2 cancelar un producto enviado se refleja en cocina', async ({ app, page }, info) => {
  test.fail(!fixedInApp(info.project.name), 'QA #2: KDS no se entera');
  await app.login();
  await app.newMostradorOrder();
  await app.addBySearch('margarita');
  await page.getByRole('button', { name: /Enviar comanda a cocina/ }).click();
  await page.locator('[data-act="cxi"]').first().click();
  await page.getByRole('button', { name: 'Cancelar producto' }).click();
  await app.goto('cocina');
  await expect(page.locator('.L')).toContainText(/CANCELADO|ANULADO/i, { timeout: 3000 });
});
