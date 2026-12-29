import { expect, test } from './fixtures';

// El service worker solo existe en el build nuevo (el legacy cachea el SDK desde un CDN que los tests bloquean).
test.use({ serviceWorkers: 'allow' });

test('abre sin internet gracias al service worker', async ({ page, app }, info) => {
  test.skip(info.project.name !== 'app', 'solo el build nuevo');
  await app.open();
  await page.waitForFunction(async () => {
    const r = await navigator.serviceWorker.ready;
    return !!r.active && !!navigator.serviceWorker.controller;
  });
  await page.context().setOffline(true);
  await page.reload();
  await expect(page.locator('[data-act="pin"]').first()).toBeVisible();
  await app.login();
  await expect(page.locator('.R, .L').first()).toBeVisible();
  await page.context().setOffline(false);
});
