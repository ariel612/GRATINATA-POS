import { S, me } from '../../core/state';
import { toast } from '../../core/toast';
import { $, arr, esc, money } from '../../core/utils';
import { DB, writeErr } from '../../data/db';
import { live, mesaLabel, oItems, open, paidSum, partsOf, remaining, total } from '../../domain/orders';
import { sendComanda } from '../orders/actions';
import { finishPart } from '../split/split';
import { closeModal, modal } from '../../ui/modal';
import { partHTML, printTicket, receiptHTML } from '../../ui/print';
import { render } from '../../ui/render';

export const P = { pays: [], m: 'Efectivo', amt: '', k: null, part: null, tip: 0, tipMode: '10' };
export const due = () => {
  const o = S.orders[P.k];
  return P.part ? P.part.amount : remaining(o);
};
export const tipCalc = () =>
  P.tipMode === '0' ? 0 : P.tipMode === '10' ? Math.round(due() * 0.1) : Math.max(0, Math.round(+P.tip || 0));
export const dueT = () => due() + tipCalc();
export function openClose(k, part = null) {
  const o = S.orders[k];
  if (!o) return;
  if (!live(o).length) return toast('El pedido no tiene productos');
  if (oItems(o).some((i) => !i.sent && !i.canceled)) sendComanda(k, true);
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
export function renderClose() {
  const o = S.orders[P.k];
  if (!o) return closeModal();
  const base = due(),
    tip = tipCalc(),
    tot = base + tip;
  const paid = P.pays.reduce((a, p) => a + p.a, 0);
  const rest = Math.max(0, tot - paid);
  const cash = P.pays.filter((p) => p.m === 'Efectivo').reduce((a, p) => a + p.a, 0);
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
 ${P.pays.length ? `<div class="pays">${P.pays.map((p, i) => `<div><span>${esc(p.m)}</span><span>${money(p.a)} <button class="btn sm" data-act="cpdel" data-i="${i}">✕</button></span></div>`).join('')}</div>` : ''}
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
export function addPay() {
  const rest = Math.max(0, dueT() - P.pays.reduce((a, p) => a + p.a, 0));
  const a = Math.round(+String(P.amt).replace(/\D/g, '') || rest);
  if (!a) return;
  if (P.m !== 'Efectivo' && a > rest) return toast('Con ' + P.m + ' no puede superar lo que falta');
  P.pays.push({ m: P.m, a });
  P.amt = '';
  renderClose();
}
export function finishClose() {
  const o = S.orders[P.k];
  if (!o || !open(o) || remaining(o) !== P.seen) {
    closeModal();
    render();
    return toast('Esta cuenta cambió en otro equipo: revísala antes de cobrar', 6000);
  }
  const tip = tipCalc();
  const tot = due() + tip;
  let paid = P.pays.reduce((a, p) => a + p.a, 0);
  if (paid < tot) {
    const a = Math.round(+String(P.amt).replace(/\D/g, '') || tot - paid);
    if (P.m !== 'Efectivo' && a > tot - paid) return toast('Monto mayor a lo que falta');
    P.pays.push({ m: P.m, a });
    paid += a;
  }
  if (paid < tot) return (renderClose(), toast('Falta ' + money(tot - paid)));
  const pr = $('#pprint') ? $('#pprint').checked : true;
  const change = paid - tot;
  const ts = Date.now();
  if (P.part) return finishPart(o, tot - tip, change, pr, tip);
  const prev = partsOf(o);
  const allPays = [...prev.flatMap((p) => arr(p.pays)), ...P.pays];
  const allChange = prev.reduce((a, p) => a + (p.change || 0), 0) + change;
  const allTip = prev.reduce((a, p) => a + (p.tip || 0), 0) + tip;
  const w = {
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
  if (pr)
    printTicket(
      prev.length
        ? partHTML(o, { amount: tot - tip, tip, pays: P.pays, change, desc: 'Saldo final' }, prev.length + 1)
        : receiptHTML(o),
    );
  if (o.type === 'mesa') S.sel = null;
  render();
}
