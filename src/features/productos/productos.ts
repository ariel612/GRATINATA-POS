import { menuMatch } from '../../domain/search';
import { CFG } from '../../config/defaults';
import { S } from '../../core/state';
import { arr, esc } from '../../core/utils';
import { DB, writeErr } from '../../data/db';
import { canEdit } from '../../domain/permissions';
import type { Cfg, MenuItem } from '../../core/types';
import { CFGK } from '../../data/practice';

export function saveCfg(key: keyof Cfg): void {
  localStorage[CFGK] = JSON.stringify(S.cfg);
  DB.set(CFG + '/' + key, S.cfg[key]).catch(writeErr);
}
export function promosHTML() {
  const cats = [...new Set(S.cfg.menu.map((m) => m.cat))];
  return `<div class="bar"><h1>Listas de precios</h1><button class="btn go" data-act="addpromo">＋ Nueva lista</button></div><div class="sec"><h4>Promociones</h4><table class="t"><thead><tr><th>Nombre</th><th>Descuento %</th><th>Categorías (vacío = todo el menú)</th><th></th></tr></thead><tbody>${
    arr(S.cfg.promos)
      .map(
        (p, i) =>
          `<tr class="b-gray" style="cursor:default"><td><input data-pr="name" data-i="${i}" value="${esc(p.name)}" style="width:100%"></td><td><input data-pr="pct" data-i="${i}" value="${p.pct}" inputmode="numeric" style="width:70px"></td><td><input data-pr="cats" data-i="${i}" value="${esc(arr(p.cats).join(', '))}" placeholder="Todas" style="width:100%"></td><td><button class="btn sm" data-act="delpromo" data-i="${i}" aria-label="Eliminar lista de precios">✕</button></td></tr>`,
      )
      .join('') || '<tr><td class="no" colspan="4">Sin listas de precios</td></tr>'
  }</tbody></table>
 <p style="color:#888;font-size:12px">En cada pedido aparece "Lista de precios", como en Fudo. Al elegir una, se rebaja el % en los productos de esas categorías. Categorías: ${cats.map(esc).join(', ')}.</p></div>`;
}
export function zonesHTML() {
  return `<div class="bar"><h1>Zonas de envío</h1><button class="btn go" data-act="addzone2">＋ Nueva zona</button></div><div class="sec"><h4>Zonas</h4><table class="t"><thead><tr><th>Nombre</th><th>Costo de envío</th><th></th></tr></thead><tbody>${
    arr(S.cfg.zones)
      .map(
        (z, i) =>
          `<tr class="b-gray" style="cursor:default"><td><input data-zf="name" data-i="${i}" value="${esc(z.name)}" style="width:100%"></td><td><input data-zf="fee" data-i="${i}" value="${z.fee}" inputmode="numeric" style="width:100px"> <small style="color:#888">${z.fee ? '' : 'Gratis'}</small></td><td><button class="btn sm" data-act="delzone" data-i="${i}" aria-label="Eliminar zona">✕</button></td></tr>`,
      )
      .join('') || '<tr><td class="no" colspan="3">Sin zonas</td></tr>'
  }</tbody></table>
 <p style="color:#888;font-size:12px">En el pedido de delivery eliges la zona y se carga su costo. Si una dirección no calza con ninguna, elige "Otro monto" y escribe el valor.</p></div>`;
}
export function modsHTML() {
  const cats = [...new Set(S.cfg.menu.map((m) => m.cat))];
  return `<div class="bar"><h1>Adicionales</h1><button class="btn go" data-act="addgrp">＋ Nuevo grupo</button></div><div class="sec">${arr(
    S.cfg.mods,
  )
    .map(
      (
        g,
        gi,
      ) => `<h4>${esc(g.name)} <button class="btn sm" data-act="edgrp" data-i="${gi}">Editar grupo</button> <button class="btn sm" data-act="addmi" data-i="${gi}">＋ Extra</button></h4>
 <div style="color:#777;margin:-4px 0 8px">Se ofrece en: ${arr(g.cats).map(esc).join(', ') || '—'}</div>
 <table class="t"><thead><tr><th>Extra</th><th>Precio</th><th></th></tr></thead><tbody>${arr(g.items)
   .map(
     (e, ei) =>
       `<tr class="b-gray" style="cursor:default"><td><input data-mf="n" data-g="${gi}" data-e="${ei}" value="${esc(e.n)}" style="width:100%"></td><td><input data-mf="p" data-g="${gi}" data-e="${ei}" value="${e.p}" inputmode="numeric" style="width:90px"></td><td><button class="btn sm" data-act="delmi" data-i="${gi}" data-e="${ei}" aria-label="Eliminar adicional">✕</button></td></tr>`,
   )
   .join('')}</tbody></table>`,
    )
    .join('')}
 <p style="color:#888;font-size:12px">Categorías disponibles: ${cats.map(esc).join(', ')}</p></div>`;
}
export function productosHTML() {
  const menu = S.cfg.menu;
  const cats = [...new Set(menu.map((m) => m.cat))];
  if (S.pcat && !cats.includes(S.pcat)) S.pcat = '';
  const f = (S.pq || '').trim();
  const list = f ? menu.filter((m) => menuMatch(m, f)) : S.pcat ? menu.filter((m) => m.cat === S.pcat) : menu;
  return `<div class="sbl"><div class="side"><button class="${!S.pcat ? 'on' : ''}" data-act="pcat" data-v="">Todas (${menu.length})</button>${cats.map((c) => `<button class="${S.pcat === c ? 'on' : ''}" data-act="pcat" data-v="${esc(c)}">${esc(c)}</button>`).join('')}</div>
 <div class="L"><div class="pg"><div style="display:flex;justify-content:flex-end;gap:8px;margin-bottom:12px"><button class="btn go" data-act="addprod">＋ Nuevo producto</button></div>
 <div class="flt" style="margin-bottom:14px"><label style="flex-direction:row;align-items:center;gap:8px;font-size:13px">⌕ Buscar en todas las categorías:<input id="pq" value="${esc(S.pq || '')}"></label></div>
 <table class="t"><thead><tr><th>Producto</th><th class="hm">Categoría</th><th>Precio</th><th title="Favorito">★</th><th>Agotado</th><th></th></tr></thead><tbody id="ptb">${prodRows(list)}</tbody></table></div></div></div>`;
}
export const prodRows = (l: MenuItem[]): string =>
  l
    .map(
      (m) =>
        `<tr class="b-gray" style="cursor:default"><td><input data-pf="name" data-id="${m.id}" value="${esc(m.name)}" style="width:100%;min-width:140px"></td><td class="hm"><input data-pf="cat" data-id="${m.id}" value="${esc(m.cat)}" style="width:130px"></td><td><input data-pf="price" data-id="${m.id}" inputmode="numeric" value="${m.price}" style="width:90px"></td><td><input type="checkbox" data-pf="fav" data-id="${m.id}" ${m.fav ? 'checked' : ''}></td><td><input type="checkbox" data-pf="out" data-id="${m.id}" ${m.out ? 'checked' : ''}></td><td><button class="btn sm" data-act="delprod" data-id="${m.id}" aria-label="Eliminar producto">✕</button></td></tr>`,
    )
    .join('') || '<tr><td class="no" colspan="6">Sin productos</td></tr>';
export function saveMenu(): void {
  if (!canEdit()) return;
  localStorage[CFGK] = JSON.stringify(S.cfg);
  DB.set(CFG + '/menu', S.cfg.menu).catch(writeErr);
}
