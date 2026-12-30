import { defineConfig, devices } from '@playwright/test';

/**
 * Tests de caracterización.
 * - proyecto "legacy": el index.html original (tests/legacy/), fuente de verdad del comportamiento.
 * - proyecto "app": la versión modular (raíz). Debe comportarse igual que legacy.
 * Firebase se bloquea en tests/e2e/fixtures.ts → la app corre en "modo local" (localStorage).
 */
const BASE = 'http://127.0.0.1:4173/GRATINATA-POS/';

export default defineConfig({
  testDir: 'tests/e2e',
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? 'github' : 'list',
  // capturas compartidas entre proyectos: las genera "legacy", "app" las compara
  snapshotPathTemplate: '{testDir}/__screenshots__/{testFilePath}/{arg}{ext}',
  expect: { toHaveScreenshot: { maxDiffPixelRatio: 0.01, animations: 'disabled' } },
  use: {
    ...devices['Desktop Chrome'],
    viewport: { width: 1366, height: 850 },
    locale: 'es-CL',
    timezoneId: 'America/Santiago',
    serviceWorkers: 'block',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'legacy', use: { baseURL: BASE + 'legacy/' } },
    { name: 'app', use: { baseURL: BASE } },
  ],
  webServer: {
    // la versión antigua se copia solo para los tests: no se publica
    command: 'npx vite build --emptyOutDir && cp -r tests/legacy dist/legacy && npx vite preview',
    url: BASE + 'legacy/index.html',
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
    // build en modo local: la app nunca intenta conectarse a Firebase durante los tests
    env: { VITE_FORCE_LOCAL: '1' },
  },
});
