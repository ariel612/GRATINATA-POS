import { test, expect } from './fixtures';

test.describe('direcciones guardadas', () => {
  test.beforeEach(() => {
    test.skip(test.info().project.name === 'legacy', 'función nueva');
  });

  test('un cliente con casa y trabajo: se elige y se borra', async ({ app, page }) => {
    await app.login();
    const f = (n: string) => page.locator(`#R form[data-form=new] [name="${n}"]`);
    const start = async () => {
      await app.goto('rest', 'delivery');
      await page.click('[data-act="newo"]');
    };
    const phone = async () => {
      await f('phone').fill('911112222');
      await f('name').focus();
    };
    const create = () => page.getByRole('button', { name: 'Crear pedido' }).click();

    await start();
    await phone();
    await f('name').fill('Ana');
    await f('street').fill('Prat');
    await f('number').fill('100');
    await f('alabel').selectOption('Casa');
    await f('zone').selectOption('__manual');
    await f('fee').fill('1500');
    await create();

    await start();
    await phone();
    await expect(f('street')).toHaveValue('Prat');
    await page.click('[data-act="caddrnew"]');
    await expect(f('street')).toHaveValue('');
    await f('street').fill('Urmeneta');
    await f('number').fill('200');
    await f('alabel').selectOption('Trabajo');
    await f('zone').selectOption('__manual');
    await f('fee').fill('2500');
    await create();

    await start();
    await phone();
    await expect(page.locator('#addrpick .achip')).toHaveCount(2);
    await expect(f('street')).toHaveValue('Urmeneta');
    await page.click('[data-act="caddr"][data-i="0"]');
    await expect(f('street')).toHaveValue('Prat');
    await expect(f('number')).toHaveValue('100');
    await expect(f('fee')).toHaveValue('1500');
    await page.screenshot({ path: 'test-results/direcciones.png' });
    await page.click('[data-act="caddrdel"][data-i="1"]');
    await page.click('#modal [data-x="o"]');
    await expect(page.locator('#addrpick .achip')).toHaveCount(1);
    await expect(f('street')).toHaveValue('Prat');
  });
});
