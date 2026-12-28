import { createHash } from 'node:crypto';
import { test as base, expect, type Page } from '@playwright/test';
import { DEF_TABLES, DEF_USERS, DEF_ZONES } from '../../src/config/defaults';
import { DEF_MODS, MENU } from '../../src/config/menu';

/**
 * PIN de prueba del admin "Ariel". Los tests no usan el PIN real: siembran una config local igual a la
 * de fábrica pero con este PIN, así el PIN real nunca queda en el repositorio.
 */
export const TEST_PIN = '9999';
const TEST_CFG = {
  menu: MENU,
  users: DEF_USERS.map((u) =>
    u.id === 'u1'
      ? {
          ...u,
          h: createHash('sha256')
            .update(TEST_PIN + ':' + u.id)
            .digest('hex'),
        }
      : u,
  ),
  tables: DEF_TABLES(),
  mods: DEF_MODS,
  riders: [],
  zones: DEF_ZONES,
};

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
/** Un PIN que no corresponde a ningún usuario de la config de prueba. */
export const WRONG_PIN = (() => {
  for (let n = 1357; ; n++) {
    const pin = String(n % 10000).padStart(4, '0');
    if (!TEST_CFG.users.some((u) => sha256(pin + ':' + u.id) === u.h)) return pin;
  }
})();

/** Fecha fija para que horas, numeración y capturas sean deterministas. */
export const FIXED_NOW = new Date('2026-12-28T13:00:00-03:00');

type Fixtures = { consoleErrors: string[]; app: App };

export const test = base.extend<Fixtures>({
  consoleErrors: async ({ page }, use) => {
    const errors: string[] = [];
    page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      const t = m.text();
      // esperados: recursos bloqueados (Firebase/CDN) a propósito
      if (/ERR_FAILED|Failed to load resource/.test(t)) return;
      errors.push(t);
    });
    await use(errors);
  },
  page: async ({ page }, use) => {
    // Solo localhost: nunca tocar Firebase de producción.
    await page.route('**/*', (r) => {
      const u = new URL(r.request().url());
      return u.hostname === '127.0.0.1' || u.hostname === 'localhost' ? r.continue() : r.abort();
    });
    await page.clock.setFixedTime(FIXED_NOW);
    // Config de fábrica con el PIN de prueba (misma clave de localStorage que usan legacy y app).
    await page.addInitScript((cfg) => {
      if (!localStorage.gpos7_cfg) localStorage.gpos7_cfg = JSON.stringify(cfg);
      if (!localStorage.gpos7) localStorage.gpos7 = JSON.stringify({ cfg7: cfg });
    }, TEST_CFG);
    // window.print abriría el diálogo del sistema; lo contamos en vez de imprimir.
    await page.addInitScript(() => {
      (window as unknown as { __prints: number }).__prints = 0;
      window.print = () => {
        (window as unknown as { __prints: number }).__prints++;
      };
    });
    await use(page);
  },
  app: async ({ page }, use) => {
    await use(new App(page));
  },
});

export { expect };

export class App {
  constructor(readonly page: Page) {}

  async open() {
    await this.page.goto('./');
    await expect(this.page.locator('[data-act="pin"]').first()).toBeVisible({ timeout: 20_000 });
  }

  async typePin(pin: string) {
    for (const d of pin) await this.page.click(`[data-act="pin"][data-v="${d}"]`);
  }

  async login(pin = TEST_PIN) {
    await this.open();
    await this.typePin(pin);
    await expect(this.page.locator('[data-act="logout"]')).toBeVisible();
  }

  async goto(mod: string, sub?: string) {
    await this.page.click(`[data-act="mod"][data-v="${mod}"]`);
    if (sub) await this.page.click(`[data-act="sub"][data-v="${sub}"]`);
  }

  panel() {
    return this.page.locator('.R');
  }

  /** Total mostrado en la barra "Total:" del panel derecho. */
  async panelTotal() {
    const t = await this.panel().innerText();
    return t.match(/Total:\s*\n?\s*(\$[\d.]+)/)?.[1];
  }

  async addBySearch(q: string) {
    await this.page.fill('#ps', q);
    await this.page.locator('[data-act="sug"]').first().click();
  }

  async newMostradorOrder() {
    await this.goto('rest', 'mostrador');
    await this.page.click('[data-act="newo"]');
    await this.page.getByRole('button', { name: 'Crear pedido' }).click();
    await expect(this.panel()).toContainText(/adicionar/i);
  }

  async openMesa(label: string, people: number) {
    await this.goto('rest', 'mesas');
    await this.page
      .locator('[data-act="tbl"]', { hasText: new RegExp(`^${label}`) })
      .first()
      .click();
    await this.page.fill('input[name="people"]', String(people));
    await this.page.getByRole('button', { name: 'Abrir mesa' }).click();
    await expect(this.panel()).toContainText(/adicionar/i);
  }

  modal() {
    return this.page.locator('#modal .md');
  }

  toast() {
    return this.page.locator('#toast');
  }

  async prints() {
    return this.page.evaluate(() => (window as unknown as { __prints: number }).__prints);
  }
}
