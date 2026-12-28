import { TEST_PIN, test, expect } from './fixtures';

/**
 * Bugs del reporte QA (docs/QA-REPORT.md). En el legacy fallan → test.fail().
 * Cuando se corrigen en la app modular, se agregan a FIXED_IN_APP y el proyecto "app" debe pasar.
 */
// Bugs ya corregidos en la versión modular (proyecto "app"). En "legacy" siguen presentes.
const FIXED_IN_APP = new Set([1, 2, 3, 5, 6, 7, 8, 9, 10, 12]);
// KNOWN_BUGS_RAW=1 desactiva test.fail() para ver el error real.
const stillBroken = (projectName: string, bug: number) =>
  process.env.KNOWN_BUGS_RAW !== '1' && !(projectName === 'app' && FIXED_IN_APP.has(bug));

test('#1 no se puede bajar el total por debajo de lo ya pagado', async ({ app, page }, info) => {
  test.fail(stillBroken(info.project.name, 1), 'QA #1: sobrepago silencioso');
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
  // el legacy abre el modal de motivo; la versión corregida bloquea antes con un aviso
  await page
    .getByRole('button', { name: 'Cancelar producto' })
    .click({ timeout: 1500 })
    .catch(() => {});
  // esperado: se bloquea y el total sigue siendo $22.980
  expect(await app.panelTotal()).toBe('$22.980');
  await expect(app.toast()).toContainText('Ya se cobró');
});

test('#2 cancelar un producto enviado se refleja en cocina', async ({ app, page }, info) => {
  test.fail(stillBroken(info.project.name, 2), 'QA #2: KDS no se entera');
  await app.login();
  await app.newMostradorOrder();
  await app.addBySearch('margarita');
  await page.getByRole('button', { name: /Enviar comanda a cocina/ }).click();
  await page.locator('[data-act="cxi"]').first().click();
  await page.getByRole('button', { name: 'Cancelar producto' }).click();
  await app.goto('cocina');
  await expect(page.locator('.L')).toContainText(/CANCELADO|ANULADO/i, { timeout: 3000 });
});

test('#3 no se puede crear un usuario con un PIN que ya existe', async ({ app, page }, info) => {
  test.fail(stillBroken(info.project.name, 3), 'QA #3: PIN duplicado');
  await app.login();
  await app.goto('usuarios', 'lista');
  await page.click('[data-act="adduser"]');
  await app.modal().locator('[name="n"]').fill('QA Duplicado');
  await app.modal().locator('[name="p"]').fill(TEST_PIN);
  await app.modal().getByRole('button', { name: 'Crear', exact: true }).click();
  await expect(app.toast()).toContainText('Ese PIN ya lo usa', { timeout: 3000 });
  await expect(page.locator('.L')).not.toContainText('QA Duplicado');
});

test('#5 abrir y cancelar el cobro no envía la comanda a cocina', async ({ app, page }, info) => {
  test.fail(stillBroken(info.project.name, 5), 'QA #5: comanda al abrir cobro');
  await app.login();
  await app.newMostradorOrder();
  await app.addBySearch('margarita');
  await page.click('[data-act="close"]');
  await app.modal().locator('[data-x="c"]').first().click();
  await expect(page.getByRole('button', { name: /Enviar comanda a cocina/ })).toBeVisible();
  await page.waitForTimeout(600); // la impresión va en cola con setTimeout
  expect(await app.prints()).toBe(0);
});

test('#6 no se crea un producto sin precio', async ({ app, page }, info) => {
  test.fail(stillBroken(info.project.name, 6), 'QA #6: producto a $0');
  await app.login();
  await app.goto('productos', 'lista');
  await page.click('[data-act="addprod"]');
  await app.modal().locator('[name="n"]').fill('QA Sin Precio');
  await app.modal().getByRole('button', { name: 'Crear', exact: true }).click();
  await expect(app.toast()).toContainText('Completa nombre, categoría y precio', { timeout: 3000 });
  await page.fill('#pq', 'QA Sin Precio');
  await expect(page.locator('#ptb')).toContainText('Sin productos');
});

test('#7 un costo de envío negativo se rechaza', async ({ app, page }, info) => {
  test.fail(stillBroken(info.project.name, 7), 'QA #7: −5000 → $5.000');
  await app.login();
  await app.goto('rest', 'delivery');
  await page.click('[data-act="newo"]');
  const f = (n: string) => app.panel().locator(`[name="${n}"]`);
  await f('phone').fill('911112222');
  await f('name').fill('Ana');
  await f('street').fill('Prat');
  await f('zone').selectOption('__manual');
  await f('fee').fill('-5000');
  await page.getByRole('button', { name: 'Crear pedido' }).click();
  await expect(app.toast()).toContainText('Costo de envío inválido', { timeout: 3000 });
  await expect(page.locator('#L')).toContainText(/EN PREPARACIÓN \( 0 \)/i);
});

test('#7 un monto recibido negativo se rechaza', async ({ app, page }, info) => {
  test.fail(stillBroken(info.project.name, 7), 'QA #7: −500 → $500');
  await app.login();
  await app.newMostradorOrder();
  await app.addBySearch('margarita');
  await page.getByRole('button', { name: 'Cerrar Pedido' }).click();
  await page.fill('#pamt', '-500');
  await page.click('[data-act="cpadd"]');
  await expect(app.toast()).toContainText('Monto inválido', { timeout: 3000 });
  await expect(app.modal()).not.toContainText('$500');
});

test('#8 la búsqueda ignora acentos y busca por categoría', async ({ app, page }, info) => {
  test.fail(stillBroken(info.project.name, 8), 'QA #8: búsqueda');
  await app.login();
  await app.newMostradorOrder();
  await page.fill('#ps', 'pizza');
  await expect(page.locator('#sugg [data-act="sug"]').first()).toBeVisible({ timeout: 2000 });
  await page.fill('#ps', 'café');
  await expect(page.locator('#sugg')).toContainText(/cafe/i);
});

test('#9 el PIN se puede escribir con el teclado', async ({ app, page }, info) => {
  test.fail(stillBroken(info.project.name, 9), 'QA #9: PIN con teclado');
  await app.open();
  await page.keyboard.type(TEST_PIN.slice(0, 2) + '0');
  await page.keyboard.press('Backspace');
  await page.keyboard.type(TEST_PIN.slice(2));
  await expect(page.locator('.top')).toContainText('Ariel', { timeout: 3000 });
});

test('#10-#13 accesibilidad y textos', async ({ app, page }, info) => {
  test.fail(stillBroken(info.project.name, 10), 'QA #10-#13');
  await app.login();
  await app.goto('rest', 'delivery');
  await page.click('[data-act="newo"]');
  // #10 zona marcada como obligatoria, con mensaje en español
  await expect(app.panel()).toContainText('Zona de envío *');
  await app.panel().locator('[name="phone"]').fill('911112222');
  await app.panel().locator('[name="name"]').fill('Ana');
  await app.panel().locator('[name="street"]').fill('Prat');
  await page.getByRole('button', { name: 'Crear pedido' }).click();
  expect(
    await app
      .panel()
      .locator('[name="zone"]')
      .evaluate((s) => (s as HTMLSelectElement).validationMessage),
  ).toBe('Elige la zona de envío');
  // #11 botones de solo ícono con nombre accesible
  await expect(page.locator('[data-act="desel"]').first()).toHaveAttribute('aria-label', 'Volver');
  await expect(page.getByRole('button', { name: 'Restaurante', exact: true })).toBeAttached();
  // #13 el modal de cancelar producto ofrece "Volver"
  await app.newMostradorOrder();
  await app.addBySearch('margarita');
  await page.getByRole('button', { name: /Enviar comanda a cocina/ }).click();
  await page.locator('[data-act="cxi"]').first().click();
  await expect(app.modal().getByRole('button', { name: 'Volver' })).toBeVisible();
});

test('#12 la barra superior cabe en un teléfono de 390 px', async ({ app, page }, info) => {
  test.fail(stillBroken(info.project.name, 12), 'QA #12');
  await page.setViewportSize({ width: 390, height: 844 });
  await app.login();
  const fits = await page.locator('.ic').evaluate((el) => el.scrollWidth <= el.clientWidth);
  expect(fits).toBe(true);
});
