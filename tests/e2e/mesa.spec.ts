import { test, expect } from './fixtures';

test.describe('mesas', () => {
  test('abrir mesa valida personas ≥ 1', async ({ app, page }) => {
    await app.login();
    await app.goto('rest', 'mesas');
    await page.locator('[data-act="tbl"]', { hasText: /^7/ }).first().click();
    await page.fill('input[name="people"]', '-3');
    await page.getByRole('button', { name: 'Abrir mesa' }).click();
    // validación nativa min=1: la mesa no se abre
    await expect(app.panel()).toContainText('Abrir mesa');
    expect(await page.$eval('input[name="people"]', (i) => (i as HTMLInputElement).validity.valid)).toBe(false);
  });

  test('pedido en mesa, propina 10 % y división en partes iguales', async ({ app, page }) => {
    await app.login();
    await app.openMesa('7', 4);
    await expect(app.panel()).toContainText('4 personas');
    await app.addBySearch('margarita');
    await app.addBySearch('michelada');
    await app.addBySearch('margarita'); // se acumula en la misma línea
    await expect(app.panel()).toContainText(/2\s*MED Margarita/i);
    expect(await app.panelTotal()).toBe('$22.980');

    // dividir: nada seleccionado → no se puede cobrar
    await page.click('[data-act="split"]');
    await expect(page.locator('[data-act="spgo"]')).toBeDisabled();
    await page.click('[data-act="spm"][data-v="eq"]');
    await page.fill('#spn', '2');
    await expect(app.modal()).toContainText('Cada parte');
    await expect(app.modal()).toContainText('$11.490');
    await page.click('[data-act="spgo"]');

    // mesa: propina 10 % por defecto
    await expect(app.modal()).toContainText('Parte 1 de 2');
    await expect(app.modal()).toContainText('$1.149');
    await expect(app.modal()).toContainText('$12.639');
    await page.click('[data-act="cpok"]');
    await page
      .locator('#modal [data-x="c"]')
      .first()
      .click()
      .catch(() => {});
    await expect(app.panel()).toContainText('Pago parcial 1 (parte igual)');
    await expect(app.panel()).toContainText(/Restante:\s*\$11\.490/);

    // segunda parte cierra la mesa
    await page.click('[data-act="split"]');
    await page.click('[data-act="spm"][data-v="eq"]');
    await page.click('[data-act="spgo"]');
    await page.click('[data-act="cpok"]');
    await expect(page.locator('[data-act="tbl"]', { hasText: /^7/ }).first()).not.toContainText('4');
  });
});
