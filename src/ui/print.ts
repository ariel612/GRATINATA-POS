import { RT } from '../core/runtime';
import { S, me } from '../core/state';
import { $, arr, dtStr, esc, money } from '../core/utils';
import { addr } from '../domain/customers';
import { disc, lineAmt, live, remaining, sub, total, whereOf } from '../domain/orders';

export function partHTML(o, p, n) {
  return (
    TH('PAGO PARCIAL ' + n) +
    `<div class="r big"><span>#${esc(o.num)}</span><span>${esc(whereOf(o).toUpperCase())}</span></div><div>${dtStr(p.ts || Date.now())} · ${esc(me().name)}</div><hr>` +
    (p.desc ? `<div>${esc(p.desc)}</div><hr>` : '') +
    `<div class="r big"><span>ESTA PARTE</span><span>${money(p.amount)}</span></div>${p.tip ? `<div class="r"><span>Propina</span><span>${money(p.tip)}</span></div>` : ''}` +
    arr(p.pays)
      .map((x) => `<div class="r"><span>${esc(x.m)}</span><span>${money(x.a)}</span></div>`)
      .join('') +
    (p.change ? `<div class="r"><span>Vuelto</span><span>${money(p.change)}</span></div>` : '') +
    `<hr><div class="r"><span>Total cuenta</span><span>${money(total(o))}</span></div><div class="r"><span>Restante</span><span>${money(remaining(o))}</span></div><hr><div class="c">¡Gracias por preferirnos!</div><div class="c">&nbsp;</div>`
  );
}
export const TH = (t) => `<h1>GRATINATA PIZZA</h1><div class="c">${t}</div><hr>`;
export function kitchenHTML(t) {
  return (
    TH('*** COMANDA COCINA ***') +
    `<div class="r big"><span>#${esc(t.num)}</span><span>${esc(t.where.toUpperCase())}${t.people ? ' · ' + t.people + 'p' : ''}</span></div><div>${dtStr(t.ts)} · ${esc(t.by)}</div><hr>` +
    arr(t.items)
      .map(
        (i) =>
          `<div class="big">${i.qty} x ${esc(i.name)}</div>${arr(i.ext)
            .map((e) => `<div class="nt big">+ ${esc(e)}</div>`)
            .join('')}${i.note ? `<div class="nt">» ${esc(i.note)}</div>` : ''}`,
      )
      .join('') +
    (t.note ? `<hr><div>NOTA: ${esc(t.note)}</div>` : '') +
    '<hr><div class="c">&nbsp;</div>'
  );
}
export function receiptHTML(o, pre = false) {
  const c = o.client || {};
  const its = live(o);
  return (
    TH(pre ? 'PRECUENTA' : 'CONTROL RECEPCIÓN') +
    `<div class="r big"><span>#${esc(o.num)}</span><span>${esc(whereOf(o).toUpperCase())}</span></div><div>${dtStr(o.ts)} · ${esc(o.user)}</div>${o.people ? `<div>${o.people} personas</div>` : ''}${c.name ? `<div>${esc(c.name)} ${esc(c.phone || '')}</div>` : ''}${o.type === 'delivery' ? `<div>${esc(addr(c))}</div>` : ''}<hr>` +
    its
      .map(
        (i) =>
          `<div class="r"><span>${i.qty} x ${esc(i.name)}</span><span>${money(lineAmt(i))}</span></div>${arr(i.ext)
            .map((e) => `<div class="nt">+ ${esc(e.n)}</div>`)
            .join('')}`,
      )
      .join('') +
    '<hr>' +
    (disc(o) || o.fee ? `<div class="r"><span>Subtotal</span><span>${money(sub(o))}</span></div>` : '') +
    (disc(o) ? `<div class="r"><span>Descuento ${o.disc}%</span><span>-${money(disc(o))}</span></div>` : '') +
    (o.fee ? `<div class="r"><span>Envío</span><span>${money(o.fee)}</span></div>` : '') +
    `<div class="r big"><span>TOTAL</span><span>${money(total(o))}</span></div>` +
    (pre
      ? `<div class="r"><span>Propina sugerida 10%</span><span>${money(Math.round(total(o) * 0.1))}</span></div><div class="r"><span>Total con propina</span><span>${money(Math.round(total(o) * 1.1))}</span></div>`
      : '') +
    (!pre && o.tip
      ? `<div class="r"><span>Propina</span><span>${money(o.tip)}</span></div><div class="r big"><span>TOTAL PAGADO</span><span>${money(total(o) + o.tip)}</span></div>`
      : '') +
    (!pre && o.pays
      ? arr(o.pays)
          .map((p) => `<div class="r"><span>${esc(p.m)}</span><span>${money(p.a)}</span></div>`)
          .join('') + (o.change ? `<div class="r"><span>Vuelto</span><span>${money(o.change)}</span></div>` : '')
      : '') +
    (pre && o.people > 1
      ? `<div class="r"><span>Por persona (${o.people})</span><span>${money(total(o) / o.people)}</span></div>`
      : '') +
    '<hr><div class="c">¡Gracias por preferirnos!</div><div class="c">&nbsp;</div>'
  );
}
export function printTicket(html) {
  RT.printQ = RT.printQ.then(
    () =>
      new Promise((r) => {
        $('#ticket').innerHTML = html;
        document.body.classList.add('printing');
        setTimeout(() => {
          try {
            window.print();
          } catch (e) {}
          document.body.classList.remove('printing');
          setTimeout(r, 300);
        }, 120);
      }),
  );
}
