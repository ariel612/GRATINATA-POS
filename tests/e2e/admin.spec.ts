import { test, expect } from './fixtures';

test.describe('administración', () => {
  test('no puedes eliminarte a ti mismo', async ({ app, page }) => {
    await app.login();
    await app.goto('usuarios', 'lista');
    await page.locator('[data-act="deluser"]').first().click();
    await expect(app.toast()).toHaveText('No puedes eliminarte a ti mismo');
  });

  test('crear producto y venderlo', async ({ app, page }) => {
    await app.login();
    await app.goto('productos', 'lista');
    await page.click('[data-act="addprod"]');
    await app.modal().locator('[name="n"]').fill('Pizza QA');
    await app.modal().locator('[name="p"]').fill('7.500');
    await app.modal().getByRole('button', { name: 'Crear', exact: true }).click();
    await page.fill('#pq', 'Pizza QA');
    await expect(page.locator('#ptb input').first()).toHaveValue('Pizza QA');
    await app.newMostradorOrder();
    await app.addBySearch('pizza qa');
    expect(await app.panelTotal()).toBe('$7.500');
  });

  test('crear usuario de caja y entrar con su PIN', async ({ app, page }) => {
    await app.login();
    await app.goto('usuarios', 'lista');
    await page.click('[data-act="adduser"]');
    await app.modal().locator('[name="n"]').fill('Caja QA');
    await app.modal().locator('[name="r"]').selectOption('caja');
    await app.modal().locator('[name="p"]').fill('4321');
    await app.modal().getByRole('button', { name: 'Crear', exact: true }).click();
    await expect(page.locator('.L')).toContainText('Caja QA');
    await page.click('[data-act="logout"]');
    await page.getByRole('button', { name: 'Salir' }).click();
    await app.typePin('4321');
    await expect(page.locator('.top')).toContainText('Caja QA');
    // caja no ve productos
    await expect(page.locator('[data-act="mod"][data-v="productos"]')).toHaveCount(0);
  });
});
