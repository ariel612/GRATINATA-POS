import { S, me } from '../../core/state';
import { toast } from '../../core/toast';
import { arr, esc, money } from '../../core/utils';
import { DB, writeErr } from '../../data/db';
import { live, paidSum, partsOf, promoFactor, remaining, total, unitP } from '../../domain/orders';
import { P, openClose } from '../cobro/cobro';
import { closeModal, modal } from '../../ui/modal';
import { printDoc } from '../station/station';
import { render, renderPanel } from '../../ui/render';
import type { Item, Order, Part, Writes } from '../../core/types';

/** Clave del pedido seleccionado en el panel (dividir siempre se abre desde ahí). */
const selK = (): string => S.sel?.k ?? '';

/** Estado del modal dividir: por ítems (cantidades por ik) o en N partes iguales. */
export const SP = {
  mode: 'items' as 'items' | 'eq',
  sel: {} as Record<string, number>,
  n: 2,
  /** debounce del input de N partes */
  t: undefined as ReturnType<typeof setTimeout> | undefined,
};
export function openSplit(): void {
  const o = S.orders[selK()];
  if (!o) return;
  if (!live(o).length) {
    toast('El pedido no tiene productos');
    return;
  }
  if (!remaining(o)) return toast('No queda saldo');
  SP.mode = SP.mode || 'items';
  SP.sel = {};
  SP.n = o.splitN || o.people || 2;
  renderSplit();
}
export function renderSplit(): void {
  const k = selK(),
    o = S.orders[k];
  if (!o) return closeModal();
  const free = live(o).filter((i) => !i.paid);
  const f = 1 - (o.disc || 0) / 100;
  const selSum = Math.round(free.reduce((a, i) => a + (SP.sel[i.ik] || 0) * unitP(i) * promoFactor(o, i), 0) * f);
  const eqDone = partsOf(o).filter((p) => p.kind === 'eq').length;
  const left = Math.max(1, SP.n - eqDone);
  const each = Math.ceil(remaining(o) / left);
  const tabs = `<div style="display:flex;gap:6px"><button class="btn ${SP.mode === 'items' ? 'dk' : ''}" style="flex:1" data-act="spm" data-v="items">Por productos</button><button class="btn ${SP.mode === 'eq' ? 'dk' : ''}" style="flex:1" data-act="spm" data-v="eq">Partes iguales</button></div>`;
  const body =
    SP.mode === 'items'
      ? `<div style="color:#666">Elige lo que paga esta persona:</div>${
          free
            .map((i) => {
              const q = SP.sel[i.ik] || 0;
              return `<div style="display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid #eee"><span style="flex:1"><b>${esc(i.name)}</b><br><small style="color:#888">${i.qty} × ${money(unitP(i))}${arr(i.ext).length ? ' (con extras)' : ''}</small></span>
  <button class="btn sm" data-act="spq" data-ik="${i.ik}" data-v="-1" aria-label="Uno menos">−</button><b style="width:28px;text-align:center">${q}</b><button class="btn sm" data-act="spq" data-ik="${i.ik}" data-v="1">+</button><button class="btn sm" data-act="spall" data-ik="${i.ik}">Todo</button></div>`;
            })
            .join('') || '<div style="color:#999">No quedan productos sin pagar</div>'
        }
  ${o.disc ? `<small style="color:#888">Incluye el descuento de ${o.disc}%.</small>` : ''}${o.fee ? `<small style="color:#888">El envío (${money(o.fee)}) se cobra en el último pago.</small>` : ''}
  <div style="display:flex;justify-content:space-between;font-size:18px;font-weight:700"><span>Esta parte</span><span>${money(selSum)}</span></div>`
      : `<label>¿Entre cuántas personas?<input id="spn" type="number" min="2" inputmode="numeric" value="${SP.n}"></label>
  <div>Restante: <b>${money(remaining(o))}</b> · ${eqDone ? eqDone + ' parte(s) ya pagada(s) · ' : ''}quedan <b>${left}</b> parte(s)</div>
  <div style="display:flex;justify-content:space-between;font-size:18px;font-weight:700"><span>Cada parte</span><span>${money(left === 1 ? remaining(o) : each)}</span></div>`;
  modal(
    'Dividir cuenta',
    `<div class="mbd">${tabs}<div style="display:flex;justify-content:space-between;background:#f3f3f3;padding:8px 10px"><span>Total ${money(total(o))}</span><span>Pagado ${money(paidSum(o))}</span><b>Restante ${money(remaining(o))}</b></div>${body}</div>`,
    `<button class="btn" data-x="c">Cerrar</button>${SP.mode === 'items' ? `<button class="btn dk" data-act="spgo" ${selSum ? '' : 'disabled'}>Cobrar ${money(selSum)}</button>` : `<button class="btn dk" data-act="spgo">Cobrar 1 parte</button>`}`,
  );
}
export function splitGo(): void {
  const k = selK(),
    o = S.orders[k];
  if (!o) return;
  const f = 1 - (o.disc || 0) / 100;
  const rem = remaining(o);
  if (SP.mode === 'items') {
    const free = live(o).filter((i) => !i.paid);
    const pick = free.filter((i) => SP.sel[i.ik]).map((i) => ({ ik: i.ik, q: Math.min(i.qty, SP.sel[i.ik]) }));
    if (!pick.length) return;
    let amount = Math.round(
      pick.reduce((a, p) => a + p.q * unitP(o.items[p.ik]) * promoFactor(o, o.items[p.ik]), 0) * f,
    );
    const all = free.every((i) => (SP.sel[i.ik] || 0) >= i.qty);
    if (all || amount > rem) amount = rem;
    openClose(k, {
      kind: 'items',
      pick,
      amount,
      title: 'Pago parcial',
      desc: pick.map((p) => p.q + ' × ' + esc(o.items[p.ik].name)).join('<br>'),
    });
  } else {
    const eqDone = partsOf(o).filter((p) => p.kind === 'eq').length;
    const left = Math.max(1, SP.n - eqDone);
    const amount = left === 1 ? rem : Math.min(rem, Math.ceil(rem / left));
    DB.multi({ ['orders/' + k + '/splitN']: SP.n }).catch(writeErr);
    o.splitN = SP.n;
    openClose(k, {
      kind: 'eq',
      amount,
      title: `Parte ${eqDone + 1} de ${SP.n}`,
      desc: `Cuenta dividida en ${SP.n} partes iguales`,
    });
  }
}
/** Registra un pago parcial; si cubre el saldo, cierra la cuenta. */
export function finishPart(o: Order, amount: number, change: number, pr: boolean, tip = 0): void {
  const k = P.k,
    part = P.part!,
    pk = DB.key('x'),
    ts = Date.now();
  const rec: Part = {
    ts,
    amount,
    tip,
    pays: P.pays,
    change,
    kind: part.kind,
    by: me().name,
    desc: part.desc ? part.desc.replace(/<br>/g, ' · ') : '',
  };
  const w: Writes = { ['orders/' + k + '/parts/' + pk]: rec };
  if (part.kind === 'items')
    for (const p of part.pick || []) {
      const it = o.items[p.ik];
      if (!it) continue;
      if (p.q >= it.qty) {
        w['orders/' + k + '/items/' + p.ik + '/paid'] = pk;
        it.paid = pk;
      } else {
        const nk = DB.key('x');
        const ni: Item & { ik?: string } = { ...it, qty: p.q, paid: pk, ts: it.ts + 0.0001 };
        delete ni.ik;
        w['orders/' + k + '/items/' + p.ik + '/qty'] = it.qty - p.q;
        w['orders/' + k + '/items/' + nk] = ni;
        it.qty -= p.q;
        o.items[nk] = ni;
      }
    }
  (o.parts ??= {})[pk] = rec;
  DB.multi(w).catch(writeErr);
  closeModal();
  const n = partsOf(o).length;
  if (pr) printDoc('part', k, o, { rec, n });
  if (remaining(o) <= 0) {
    const prev = partsOf(o);
    const ts2 = Date.now();
    const allPays = prev.flatMap((p) => arr(p.pays));
    const allChange = prev.reduce((a, p) => a + (p.change || 0), 0);
    const allTip = prev.reduce((a, p) => a + (p.tip || 0), 0);
    DB.multi({
      ['orders/' + k + '/tip']: allTip,
      ['orders/' + k + '/status']: 'cerrada',
      ['orders/' + k + '/closedTs']: ts2,
      ['orders/' + k + '/total']: total(o),
      ['orders/' + k + '/pays']: allPays,
      ['orders/' + k + '/change']: allChange,
      ['orders/' + k + '/closedBy']: me().name,
    }).catch(writeErr);
    Object.assign(o, {
      status: 'cerrada',
      closedTs: ts2,
      total: total(o),
      pays: allPays,
      change: allChange,
      tip: allTip,
    });
    toast('Cuenta pagada completa y cerrada', 3500);
    if (o.type === 'mesa') S.sel = null;
    render();
    return;
  }
  toast(
    `Pago parcial ${money(amount)} registrado · restan ${money(remaining(o))}` +
      (change ? ' · Vuelto ' + money(change) : ''),
    3500,
  );
  renderPanel();
  if (SP.mode === 'eq')
    setTimeout(() => {
      if (S.sel && S.sel.k === k) renderSplit();
    }, 400);
}
