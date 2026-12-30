import { test, expect } from './fixtures';

/* Funciones nuevas (solo la app modular: legacy no las tiene). */
test.describe('mejoras: salón, caja y precios', () => {
  test.beforeEach(() => {
    test.skip(test.info().project.name === 'legacy', 'función nueva');
  });

  test('mover una cuenta a otra mesa y juntar dos mesas', async ({ app, page }) => {
    await app.login();
    await app.openMesa('1', 2);
    await app.addBySearch('margarita');
    await page.click('[data-act="send"]');
    await page.click('[data-act="movetbl"]');
    await page.click('#modal [data-act="mvto"][data-id="m9"]');
    await expect(app.panel()).toContainText('Mesa 9');
    await expect(page.locator('[data-act="tbl"][data-id="m1"]')).toHaveClass(/free/);
    // la comanda en cocina también cambia de mesa
    await app.goto('cocina');
    await expect(page.locator('.kc')).toContainText('Mesa 9');

    await app.openMesa('2', 3);
    await app.addBySearch('michelada');
    await page.click('[data-act="movetbl"]');
    await page.click('#modal [data-act="mvto"][data-id="m9"]');
    await page.click('#modal [data-x="o"]');
    await expect(app.panel()).toContainText('Mesa 9');
    await expect(app.panel()).toContainText('5 personas');
    await expect(app.panel()).toContainText(/MED Margarita/i);
    await expect(app.panel()).toContainText(/VASO MICHELADA/i);
    await expect(page.locator('[data-act="tbl"][data-id="m2"]')).toHaveClass(/free/);
  });

  test('lista de precios rebaja solo sus categorías', async ({ app, page }) => {
    await app.login();
    await app.goto('productos', 'promos');
    await page.click('[data-act="addpromo"]');
    await page.fill('#askf input[name="n"]', 'PROMO 25 %');
    await page.fill('#askf input[name="p"]', '25');
    await page.fill('#askf input[name="c"]', 'Pizzas');
    await page.click('#askf button.dk');
    await expect(page.locator('input[data-pr="name"]')).toHaveValue('PROMO 25 %');

    await app.newMostradorOrder();
    await app.addBySearch('margarita'); // 10.990 (Pizzas)
    await app.addBySearch('michelada'); // 1.000 (Bebidas)
    expect(await app.panelTotal()).toBe('$11.990');
    await page.selectOption('select[data-promo]', { index: 1 });
    await expect(app.panel()).toContainText('PROMO 25 % −25%');
    expect(await app.panelTotal()).toBe('$9.242');
  });

  test('arqueo de efectivo en el cierre del día', async ({ app, page }) => {
    await app.login();
    await app.newMostradorOrder();
    await app.addBySearch('margarita');
    await page.click('[data-act="close"]');
    await page.click('[data-act="cpok"]');
    await app.goto('ventas', 'cierre');
    await expect(page.locator('#split')).toContainText('Arqueo de efectivo');
    await page.fill('#arqF', '5.000');
    await page.fill('#arqC', '14.990');
    await expect(page.locator('#arqR')).toContainText('Faltan $1.000');
    await page.fill('#arqC', '-1');
    await expect(page.locator('#arqR')).toContainText('Monto inválido');
  });

  test('con estación de impresión, un equipo que no imprime manda la precuenta a la estación', async ({
    app,
    page,
  }) => {
    await page.addInitScript(() => {
      localStorage.gpos_printhere = '0';
    });
    await app.login();
    await app.goto('usuarios', 'equipo');
    await expect(page.locator('#split')).toContainText('Estación de impresión');
    // otro equipo es la estación
    await page.evaluate(() => {
      const root = JSON.parse(localStorage.gpos7);
      root.cfg7.station = { dev: 'ZZ', name: 'PC del local', ts: 0 };
      localStorage.gpos7 = JSON.stringify(root);
    });
    await page.reload();
    await expect(page.locator('[data-act="logout"]')).toBeVisible();
    await app.newMostradorOrder();
    await app.addBySearch('margarita');
    const before = await app.prints();
    await page.click('[data-act="precuenta"]');
    await expect(app.toast()).toContainText('PC del local');
    expect(await app.prints()).toBe(before);
  });
});

test.describe('reimprimir comanda de cocina', () => {
  test.beforeEach(() => {
    test.skip(test.info().project.name === 'legacy', 'función nueva');
  });

  test('en una mesa: aparece tras enviar y vuelve a imprimir sin duplicar en cocina', async ({ app, page }) => {
    await app.login();
    await app.openMesa('1', 2);
    await app.addBySearch('margarita');
    await expect(page.locator('[data-act="recmd"]')).toHaveCount(0);
    await page.click('[data-act="send"]');
    const before = await app.prints();
    await page.click('[data-act="recmd"]');
    await expect.poll(() => app.prints()).toBe(before + 1);
    await expect(page.locator('#ticket')).toContainText('REIMPRESIÓN COCINA');
    await expect(page.locator('#ticket')).toContainText(/Margarita/i);
    await app.goto('cocina');
    await expect(page.locator('.kc')).toHaveCount(1);
  });

  test('con estación, un equipo que no imprime la manda a la estación', async ({ app, page }) => {
    await page.addInitScript(() => {
      localStorage.gpos_printhere = '0';
    });
    await app.login();
    await app.openMesa('1', 2);
    await app.addBySearch('margarita');
    await page.click('[data-act="send"]');
    await page.evaluate(() => {
      const root = JSON.parse(localStorage.gpos7);
      root.cfg7.station = { dev: 'ZZ', name: 'PC del local', ts: 0 };
      localStorage.gpos7 = JSON.stringify(root);
    });
    await page.reload();
    await app.goto('rest', 'mesas');
    await page.locator('[data-act="tbl"][data-id="m1"]').click();
    const before = await app.prints();
    await page.click('[data-act="recmd"]');
    await expect(app.toast()).toContainText('PC del local');
    expect(await app.prints()).toBe(before);
    const jobs = await page.evaluate(() =>
      Object.values(JSON.parse(localStorage.gpos7).tickets as Record<string, { dt?: string }>).filter(
        (t) => t.dt === 'cmd',
      ),
    );
    expect(jobs).toHaveLength(1);
  });
});
