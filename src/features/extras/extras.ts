import { S } from '../../core/state';
import { $, arr, esc, money } from '../../core/utils';
import { DB, writeErr } from '../../data/db';
import { extGroups } from '../../domain/orders';
import { closeModal, modal } from '../../ui/modal';
import { renderList, renderPanel } from '../../ui/render';
import type { Item, Writes } from '../../core/types';

/** Estado del modal de extras: pedido, ítem, extras marcados y unidades a las que se aplican. */
export const EX = { k: '', ik: '', sel: {} as Record<string, boolean>, q: 1 };
export function openExtras(k: string, ik: string): void {
  const o = S.orders[k],
    i = o && o.items[ik];
  if (!i) return;
  EX.k = k;
  EX.ik = ik;
  EX.sel = {};
  arr(i.ext).forEach((e) => (EX.sel[e.n] = true));
  EX.q = i.qty;
  renderExtras();
}
export function renderExtras() {
  const o = S.orders[EX.k],
    i = o && o.items[EX.ik];
  if (!i) return closeModal();
  const gs = extGroups(i.pid);
  const add = gs
    .flatMap((g) => arr(g.items))
    .filter((e) => EX.sel[e.n])
    .reduce((a, e) => a + (+e.p || 0), 0);
  modal(
    'Extras · ' + i.name,
    `<div class="mbd">${gs
      .map(
        (g) =>
          `<b>${esc(g.name)}</b><div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:6px">${arr(
            g.items,
          )
            .map(
              (e) =>
                `<button class="btn ${EX.sel[e.n] ? 'go' : ''}" style="text-align:left;display:flex;justify-content:space-between;gap:6px" data-act="extt" data-v="${esc(e.n)}"><span>${esc(e.n)}</span><span>+${money(e.p)}</span></button>`,
            )
            .join('')}</div>`,
      )
      .join('')}
 ${i.qty > 1 ? `<label>¿A cuántas unidades se aplica? (de ${i.qty})<input id="exq" type="number" min="1" max="${i.qty}" inputmode="numeric" value="${EX.q}"></label>` : ''}
 <div style="display:flex;justify-content:space-between;font-size:16px;font-weight:700"><span>Precio por unidad</span><span>${money((+i.price || 0) + add)}</span></div></div>`,
    `<button class="btn" data-x="c">Cancelar</button><button class="btn dk" data-act="exok">Guardar extras</button>`,
  );
}
export function saveExtras() {
  const k = EX.k,
    o = S.orders[k],
    i = o && o.items[EX.ik];
  if (!i) return;
  const gs = extGroups(i.pid);
  const ext = gs
    .flatMap((g) => arr(g.items))
    .filter((e) => EX.sel[e.n])
    .map((e) => ({ n: e.n, p: +e.p || 0 }));
  const q = Math.max(1, Math.min(i.qty, Math.round(+($('#exq') ? $('#exq').value : i.qty) || i.qty)));
  const w: Writes = {};
  if (q < i.qty) {
    const nk = DB.key('x');
    const ni: Item & { ik?: string } = { ...i, qty: q, ext, ts: i.ts + 0.0001 };
    delete ni.ik;
    w['orders/' + k + '/items/' + EX.ik + '/qty'] = i.qty - q;
    w['orders/' + k + '/items/' + nk] = ni;
    i.qty -= q;
    o.items[nk] = ni;
  } else {
    w['orders/' + k + '/items/' + EX.ik + '/ext'] = ext.length ? ext : null;
    i.ext = ext;
  }
  DB.multi(w).catch(writeErr);
  closeModal();
  renderPanel();
  renderList();
}
