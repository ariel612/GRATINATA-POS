import { test, expect } from './fixtures';

test.describe('mostrador: pedido completo', () => {
  test('no se puede cerrar un pedido vacío', async ({ app, page }) => {
    await app.login();
    await app.newMostradorOrder();
    await page.getByRole('button', { name: 'Cerrar Pedido' }).click();
    await expect(app.toast()).toHaveText('El pedido no tiene productos');
    await expect(page.getByRole('button', { name: 'Eliminar pedido vacío' })).toBeVisible();
  });

  test('búsqueda de productos', async ({ app, page }) => {
    await app.login();
    await app.newMostradorOrder();
    await page.fill('#ps', 'MARGARITA');
    await expect(page.locator('[data-act="sug"]').first()).toContainText('MED Margarita');
    await page.fill('#ps', 'zzzz');
    await expect(page.locator('#sugg')).toContainText('Sin resultados');
  });

  test('extras, catálogo, descuento y cobro mixto con vuelto', async ({ app, page }) => {
    await app.login();
    await app.newMostradorOrder();

    await app.addBySearch('margarita');
    expect(await app.panelTotal()).toBe('$10.990');

    // extras: Camarones (+4.500) y Palta (+3.000)
    await page.locator('[data-act="ext"]').first().click();
    await app.modal().getByText('Camarones').click();
    await app.modal().getByText('Palta').click();
    await page.click('[data-act="exok"]');
    await expect(app.panel()).toContainText('+ Camarones · + Palta');
    expect(await app.panelTotal()).toBe('$18.490');

    // catálogo: 2 × MED Doble Pepperoni + 1 × VASO MICHELADA
    await page.click('[data-act="catalog"]');
    await app.modal().getByText('MED Doble Pepperoni').click();
    await app.modal().getByText('MED Doble Pepperoni').click();
    await page.click('[data-act="ccat"]:has-text("BEBIDAS")');
    await app.modal().getByText('VASO MICHELADA').click();
    await app.modal().getByRole('button', { name: 'Continuar' }).click();
    expect(await app.panelTotal()).toBe('$45.470');
    await expect(page.getByRole('button', { name: /Enviar comanda a cocina \(3\)/ })).toBeVisible();

    // descuento 10 %
    await page.click('[data-act="disc"]');
    await page.selectOption('select[name="p"]', '10');
    await page.getByRole('button', { name: 'Aplicar', exact: true }).click();
    await expect(app.panel()).toContainText('Descuento 10%');
    await expect(app.panel()).toContainText('-$4.547');
    expect(await app.panelTotal()).toBe('$40.923');

    // cobro
    await page.getByRole('button', { name: 'Cerrar Pedido' }).click();
    await expect(app.modal()).toContainText('Total a pagar');
    await expect(app.modal()).toContainText('$40.923');
    await page.click('[data-act="cpm"][data-v="Débito"]');
    await page.fill('#pamt', '999999');
    await page.click('[data-act="cpadd"]');
    await expect(app.toast()).toHaveText('Con Débito no puede superar lo que falta');
    await page.fill('#pamt', '20000');
    await page.click('[data-act="cpadd"]');
    await page.click('[data-act="cpm"][data-v="Efectivo"]');
    await page.fill('#pamt', '50000');
    await page.click('[data-act="cpadd"]');
    await expect(app.modal()).toContainText('Vuelto: $29.077');
    await page.click('[data-act="cpok"]');
    await expect(app.toast()).toContainText('Pedido #1 cerrado · Vuelto $29.077');
    await expect(app.panel()).toContainText('Débito + Efectivo');
    await expect.poll(() => app.prints()).toBeGreaterThan(0);

    // cierre del día cuadra
    await app.goto('ventas', 'cierre');
    const L = page.locator('.L');
    await expect(L).toContainText('$40.923');
    await expect(L).toContainText(/Débito\s*\$20\.000/);
    await expect(L).toContainText(/Efectivo\s*\$20\.923/);
  });
});
