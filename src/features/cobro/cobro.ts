import { S, me } from '../../core/state';
import { toast } from '../../core/toast';
import { $, arr, esc, money, parseCLP } from '../../core/utils';
import { DB, writeErr } from '../../data/db';
import { live, mesaLabel, oItems, open, paidSum, partsOf, remaining, total } from '../../domain/orders';
import { sendComanda } from '../orders/actions';
import { finishPart } from '../split/split';
import { closeModal, modal } from '../../ui/modal';
import { printDoc } from '../station/station';
import { render } from '../../ui/render';
import type { Pay, Part, Writes } from '../../core/types';

/** Pago parcial en curso (cuenta dividida): monto fijo y, si es por ítems, qué se paga. */
export interface PartReq {
  kind: Part['kind'];
  amount: number;
  title: string;
  desc: string;
  pick?: { ik: string; q: number }[];
}
/** Estado del modal de cobro. `seen` = saldo al abrir: si cambia en otro equipo, no se cobra. */
export const P = {
  pays: [] as Pay[],
  m: 'Efectivo',
  amt: '',
  k: '',
  part: null as PartReq | null,
  seen: 0,
  tip: 0 as number | string,
  tipMode: '10',
  /** debounce del input de propina */
  tt: undefined as ReturnType<typeof setTimeout> | undefined,
};

/** Lo que se cobra en este modal, sin propina. */
export const due = (): number => {
  const o = S.orders[P.k];
  return P.part ? P.part.amount : remaining(o);
};
export const tipCalc = (): number =>
  P.tipMode === '0' ? 0 : P.tipMode === '10' ? Math.round(due() * 0.1) : Math.max(0, Math.round(+P.tip || 0));
export const dueT = (): number => due() + tipCalc();
export function openClose(k: string, part: PartReq | null = null): void {
  const o = S.orders[k];
  if (!o) return;
  if (!live(o).length) {
    toast('El pedido no tiene productos');
    return;
  }
  P.pays = [];
  P.m = 'Efectivo';
  P.amt = '';
  P.k = k;
  P.part = part;
  P.seen = remaining(o);
  P.tipMode = o.type === 'mesa' ? '10' : '0';
  P.tip = 0;
  renderClose();
}
export function renderClose(): void {
  const o = S.orders[P.k];
  if (!o) return closeModal();
  const base = due(),
    tip = tipCalc(),
    tot = base + tip;
  const paid = P.pays.reduce((a, p) => a + p.a, 0);
  const rest = Math.max(0, tot - paid);
  const change = Math.max(0, paid - tot);
  modal(
    P.part ? P.part.title : o.type === 'mesa' ? 'Cerrar mesa ' + mesaLabel(o.mesa) : 'Cerrar pedido #' + o.num,
    `<div class="mbd">
 ${P.part && P.part.desc ? `<div style="color:#666">${P.part.desc}</div>` : ''}${!P.part && paidSum(o) ? `<div style="color:#2c7a4b">Ya pagado en partes: ${money(paidSum(o))} de ${money(total(o))}</div>` : ''}
 <div style="display:flex;justify-content:space-between;font-size:15px"><span>${P.part || paidSum(o) ? 'Consumo a cobrar' : 'Consumo'}</span><span>${money(base)}</span></div>
 <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap"><span style="flex:1">Propina</span>${[
   ['0', 'Sin propina'],
   ['10', '10 %'],
   ['otro', 'Otro monto'],
 ]
   .map(
     (x) =>
       `<button class="btn sm ${P.tipMode === x[0] ? 'go' : ''}" data-act="tipm" data-v="${x[0]}">${x[1]}</button>`,
   )
   .join(
     '',
   )}${P.tipMode === 'otro' ? `<input id="tipv" inputmode="numeric" value="${esc(P.tip || '')}" placeholder="$" style="width:90px">` : ''}<b style="min-width:70px;text-align:right">${money(tip)}</b></div>
 <div style="display:flex;justify-content:space-between;font-size:20px;font-weight:700;border-top:1px solid #ddd;padding-top:8px"><span>Total a pagar</span><span>${money(tot)}</span></div>
 ${P.pays.length ? `<div class="pays">${P.pays.map((p, i) => `<div><span>${esc(p.m)}</span><span>${money(p.a)} <button class="btn sm" data-act="cpdel" data-i="${i}" aria-label="Quitar pago">✕</button></span></div>`).join('')}</div>` : ''}
 ${
   rest > 0
     ? `<div class="pm">${['Efectivo', 'Débito', 'Crédito', 'Transferencia'].map((m) => `<button class="${P.m === m ? 'on' : ''}" data-act="cpm" data-v="${m}">${m}</button>`).join('')}</div>
 <label>Monto ${P.m === 'Efectivo' ? 'recibido' : ''}<input id="pamt" inputmode="numeric" placeholder="${rest}" value="${esc(P.amt)}"></label>
 <div style="display:flex;gap:6px;flex-wrap:wrap">${
   P.m === 'Efectivo'
     ? [rest, Math.ceil(rest / 5000) * 5000, Math.ceil(rest / 10000) * 10000, 20000]
         .filter((v, i, a) => v >= rest && a.indexOf(v) === i)
         .slice(0, 4)
         .map((v) => `<button class="btn sm" data-act="cpq" data-v="${v}">${money(v)}</button>`)
         .join('')
     : ''
 }<button class="btn sm dk" data-act="cpadd" style="margin-left:auto">Agregar pago</button></div>
 <div style="color:#888">Falta: <b>${money(rest)}</b> · Para pago mixto agrega varios pagos.</div>`
     : `<div style="font-size:18px;font-weight:700;color:#2c9c5a">${change ? 'Vuelto: ' + money(change) : 'Pago completo'}</div>`
 }
 <label style="flex-direction:row;align-items:center;gap:8px;color:#333"><input type="checkbox" id="pprint" checked> Imprimir ticket de recepción</label></div>`,
    `<button class="btn" data-x="c">Cancelar</button><button class="btn dk" data-act="cpok">${P.part ? 'Cobrar esta parte' : rest > 0 ? 'Cobrar ' + money(rest) + ' y cerrar' : 'Cerrar'}</button>`,
  );
}
export function addPay(): void {
  const rest = Math.max(0, dueT() - P.pays.reduce((a, p) => a + p.a, 0));
  const raw = String(P.amt).trim();
  const a = raw ? parseCLP(raw) : rest;
  if (Number.isNaN(a)) {
    toast('Monto inválido: escribe solo números');
    return;
  }
  if (!a) return;
  if (P.m !== 'Efectivo' && a > rest) {
    toast('Con ' + P.m + ' no puede superar lo que falta');
    return;
  }
  P.pays.push({ m: P.m, a });
  P.amt = '';
  renderClose();
}
export function finishClose(): void {
  const o = S.orders[P.k];
  if (!o || !open(o) || remaining(o) !== P.seen) {
    closeModal();
    render();
    toast('Esta cuenta cambió en otro equipo: revísala antes de cobrar', 6000);
    return;
  }
  const tip = tipCalc();
  const tot = due() + tip;
  let paid = P.pays.reduce((a, p) => a + p.a, 0);
  if (paid < tot) {
    const raw = String(P.amt).trim();
    const a = raw ? parseCLP(raw) : tot - paid;
    if (Number.isNaN(a)) {
      toast('Monto inválido: escribe solo números');
      return;
    }
    if (P.m !== 'Efectivo' && a > tot - paid) {
      toast('Monto mayor a lo que falta');
      return;
    }
    P.pays.push({ m: P.m, a });
    paid += a;
  }
  if (paid < tot) {
    renderClose();
    toast('Falta ' + money(tot - paid));
    return;
  }
  // la comanda pendiente se envía al confirmar el cobro, no al abrir el modal (QA #5)
  if (oItems(o).some((i) => !i.sent && !i.canceled)) sendComanda(P.k, true);
  const pr = $('#pprint') ? $('#pprint').checked : true;
  const change = paid - tot;
  const ts = Date.now();
  if (P.part) {
    finishPart(o, tot - tip, change, pr, tip);
    return;
  }
  const prev = partsOf(o);
  const allPays = [...prev.flatMap((p) => arr(p.pays)), ...P.pays];
  const allChange = prev.reduce((a, p) => a + (p.change || 0), 0) + change;
  const allTip = prev.reduce((a, p) => a + (p.tip || 0), 0) + tip;
  const w: Writes = {
    ['orders/' + P.k + '/status']: 'cerrada',
    ['orders/' + P.k + '/closedTs']: ts,
    ['orders/' + P.k + '/total']: total(o),
    ['orders/' + P.k + '/pays']: allPays,
    ['orders/' + P.k + '/change']: allChange,
    ['orders/' + P.k + '/closedBy']: me().name,
    ['orders/' + P.k + '/tip']: allTip,
  };
  if (o.type === 'mesa') {
    /* mesa queda libre al cerrar */
  }
  DB.multi(w).catch(writeErr);
  Object.assign(o, { status: 'cerrada', closedTs: ts, total: total(o), pays: allPays, change: allChange, tip: allTip });
  closeModal();
  toast(
    (o.type === 'mesa' ? 'Mesa ' + mesaLabel(o.mesa) : 'Pedido #' + o.num) +
      ' cerrado' +
      (change ? ' · Vuelto ' + money(change) : ''),
    3500,
  );
  if (pr) {
    if (prev.length)
      printDoc('part', P.k, o, {
        rec: { amount: tot - tip, tip, pays: P.pays, change, desc: 'Saldo final', ts },
        n: prev.length + 1,
      });
    else printDoc('rec', P.k, o);
  }
  if (o.type === 'mesa') S.sel = null;
  render();
}
