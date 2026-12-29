import { test, expect } from './fixtures';

test('comanda enviada aparece en cocina y avanza de estado', async ({ app, page }) => {
  await app.login();
  await app.newMostradorOrder();
  await app.addBySearch('margarita');
  await page.getByRole('button', { name: /Enviar comanda a cocina/ }).click();
  await expect(app.toast()).toHaveText('Comanda enviada a cocina');
  await expect(app.panel()).not.toContainText('Sin enviar a cocina');
  await app.goto('cocina');
  const L = page.locator('.L');
  await expect(L).toContainText('1 activas');
  await expect(L).toContainText('#1 · Mostrador');
  await expect(L).toContainText('1 × MED Margarita');
  await page.locator('[data-act="tst"]').first().click();
  await expect(page.locator('[data-act="tst"]').first()).toContainText('Listo');
});
