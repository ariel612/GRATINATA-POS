import { WRONG_PIN, test, expect } from './fixtures';

test.describe('login por PIN', () => {
  test('muestra el teclado y el aviso de modo local', async ({ app, page }) => {
    await app.open();
    await expect(page.getByText('Ingresa tu PIN')).toBeVisible();
    await expect(page.getByText('Modo local')).toBeVisible();
  });

  test('PIN incorrecto avisa y limpia los puntos', async ({ app, page }) => {
    await app.open();
    await app.typePin(WRONG_PIN);
    await expect(app.toast()).toHaveText('PIN incorrecto');
    await expect(page.locator('.dots i.f')).toHaveCount(0);
  });

  test('⌫ borra un dígito y C limpia todo', async ({ app, page }) => {
    await app.open();
    await app.typePin('12');
    await page.click('[data-act="pin"][data-v="⌫"]');
    await expect(page.locator('.dots i.f')).toHaveCount(1);
    await page.click('[data-act="pin"][data-v="C"]');
    await expect(page.locator('.dots i.f')).toHaveCount(0);
  });

  test('el PIN del admin entra como Ariel en Mostrador', async ({ app, page }) => {
    await app.login();
    await expect(page.locator('.top')).toContainText('Ariel');
    await expect(page.locator('[data-act="mod"]')).toHaveCount(5);
    await expect(page.locator('[data-act="sub"].on')).toHaveText('Mostrador');
  });

  test('la sesión persiste al recargar y se puede cerrar', async ({ app, page }) => {
    await app.login();
    await page.reload();
    await expect(page.locator('[data-act="logout"]')).toBeVisible();
    await page.click('[data-act="logout"]');
    await page.getByRole('button', { name: 'Salir' }).click();
    await expect(page.getByText('Ingresa tu PIN')).toBeVisible();
  });
});
