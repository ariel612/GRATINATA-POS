import { S } from '../../core/state';
import { esc, money } from '../../core/utils';
import { modal } from '../../ui/modal';

export const C = { cat: null, pick: {} };
export function openCatalog() {
  const cats = [...new Set(S.cfg.menu.map((m) => m.cat))];
  C.cat = C.cat && cats.includes(C.cat) ? C.cat : cats[0];
  C.pick = {};
  renderCatalog();
}
export function renderCatalog() {
  const cats = [...new Set(S.cfg.menu.map((m) => m.cat))];
  const n = Object.values(C.pick).reduce((a, b) => a + b, 0);
  modal(
    'Adicionar',
    `<div class="cat"><div class="cl">${cats.map((c) => `<button class="${C.cat === c ? 'on' : ''}" data-act="ccat" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
 <div class="pl">${S.cfg.menu
   .filter((m) => m.cat === C.cat)
   .map(
     (m) =>
       `<div class="${m.out ? 'out' : ''}" data-act="cpick" data-id="${m.id}"><span class="rb ${C.pick[m.id] ? 'on' : ''}">${C.pick[m.id] || ''}</span><span>${esc(m.name)}${m.out ? ' (agotado)' : ''}</span><b>${money(m.price)}</b>${C.pick[m.id] ? `<button class="btn sm" data-act="cunpick" data-id="${m.id}">−</button>` : ''}</div>`,
   )
   .join('')}</div></div>`,
    `<button class="btn" data-x="c">Cancelar</button><button class="btn dk" data-act="ccont" ${n ? '' : 'disabled'}>Continuar${n ? ' (' + n + ')' : ''}</button>`,
    true,
  );
}
