import { expect, test } from './fixtures';

test('la versión modular no muestra el formulario de cuenta en modo local', async ({ page }) => {
  await page.goto('./');
  await expect(page.getByText('Ingresa tu PIN')).toBeVisible();
  await expect(page.locator('[data-form="cuenta"]')).toHaveCount(0);
});
