import { test, expect } from './fixtures';

test.describe('delivery', () => {
  test('crear pedido con envío manual; datos del cliente se escapan (sin XSS)', async ({ app, page }) => {
    await app.login();
    await app.goto('rest', 'delivery');
    await page.click('[data-act="newo"]');
    const f = (n: string) => app.panel().locator(`[name="${n}"]`);
    await f('phone').fill('+56 9 1234 5678');
    await f('name').fill('<img src=x onerror="window.__xss=1">Juan');
    await f('street').fill('Calle <b>Falsa</b>');
    await f('number').fill('123');
    await f('note').fill('"; alert(1)//');
    await f('zone').selectOption('__manual');
    await f('fee').fill('5000');
    await page.getByRole('button', { name: 'Crear pedido' }).click();
    await expect(app.panel()).toContainText('Otro monto · $5.000');
    await app.addBySearch('margarita');
    expect(await app.panelTotal()).toBe('$15.990');
    await expect(page.locator('#L')).toContainText(/EN PREPARACIÓN \( 1 \)/i);
    await expect(page.locator('#L')).toContainText('<img src=x onerror="window.__xss=1">Juan');
    await expect(app.panel()).toContainText('Calle <b>Falsa</b> 123');
    expect(await page.evaluate(() => (window as unknown as { __xss?: number }).__xss)).toBeUndefined();
  });

  test('zona de envío es obligatoria', async ({ app, page }) => {
    await app.login();
    await app.goto('rest', 'delivery');
    await page.click('[data-act="newo"]');
    const f = (n: string) => app.panel().locator(`[name="${n}"]`);
    await f('phone').fill('911112222');
    await f('name').fill('Ana');
    await f('street').fill('Prat');
    await page.getByRole('button', { name: 'Crear pedido' }).click();
    expect(await f('zone').evaluate((s) => (s as HTMLSelectElement).validity.valid)).toBe(false);
  });
});
