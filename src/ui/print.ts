import { RT } from '../core/runtime';
import { me } from '../core/state';
import { $, arr, dtStr, esc, money } from '../core/utils';
import { addr } from '../domain/customers';
import { disc, lineAmt, live, promoDisc, remaining, sub, total, whereOf } from '../domain/orders';
import type { Client, Item, Order, Part, Ticket, TicketItem } from '../core/types';

/* Tickets térmicos 80 mm: el HTML se pinta en #ticket y se imprime con window.print(). */

/** Ticket de un pago parcial (cuenta dividida). */
export function partHTML(o: Order, p: Partial<Part> & Pick<Part, 'amount'>, n: number): string {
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
export const TH = (t: string): string => `<h1>GRATINATA PIZZA</h1><div class="c">${t}</div><hr>`;
/** Comanda de cocina. */
export function kitchenHTML(t: Ticket): string {
  return (
    TH(t.reprint ? '*** REIMPRESIÓN COCINA ***' : '*** COMANDA COCINA ***') +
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
/** Precuenta (pre=true) o control de recepción con pagos. */
/** Aviso para cocina: un producto ya enviado se canceló (QA #2). */
export function cancelHTML(o: Order, i: Item, reason: string): string {
  return (
    TH('*** ANULAR ***') +
    `<div class="r big"><span>#${esc(o.num)}</span><span>${esc(whereOf(o).toUpperCase())}</span></div><div>${dtStr(Date.now())} · ${esc(me().name)}</div><hr>` +
    `<div class="big">❌ ${i.qty} x ${esc(i.name)}</div>${reason ? `<div class="nt">» ${esc(reason)}</div>` : ''}` +
    '<hr><div class="c">&nbsp;</div>'
  );
}
/** Aviso de anulación para la estación de impresión (mismo formato que cancelHTML). */
export function voidHTML(t: Pick<Ticket, 'num' | 'where' | 'by' | 'ts'>, its: TicketItem[]): string {
  return (
    TH('*** ANULAR ***') +
    `<div class="r big"><span>#${esc(t.num)}</span><span>${esc(t.where.toUpperCase())}</span></div><div>${dtStr(t.ts)} · ${esc(t.by)}</div><hr>` +
    its
      .map(
        (i) =>
          `<div class="big">❌ ${i.qty} x ${esc(i.name)}</div>${i.reason ? `<div class="nt">» ${esc(i.reason)}</div>` : ''}`,
      )
      .join('') +
    '<hr><div class="c">&nbsp;</div>'
  );
}
export function receiptHTML(o: Order, pre = false): string {
  const c: Client = o.client || {};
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
    (disc(o) || o.fee || promoDisc(o)
      ? `<div class="r"><span>Subtotal</span><span>${money(sub(o))}</span></div>`
      : '') +
    (promoDisc(o) && o.promo
      ? `<div class="r"><span>${esc(o.promo.name)} -${o.promo.pct}%</span><span>-${money(promoDisc(o))}</span></div>`
      : '') +
    (disc(o) ? `<div class="r"><span>Descuento ${o.disc}%</span><span>-${money(disc(o))}</span></div>` : '') +
    (o.fee ? `<div class="r"><span>Envío</span><span>${money(o.fee)}</span></div>` : '') +
    `<div class="r big"><span>TOTAL</span><span>${money(total(o))}</span></div>` +
    (pre
      ? `<div class="r"><span>Propina sugerida 10%</span><span>${money(Math.round(total(o) * 0.1))}</span></div><div class="r"><span>Total con propina</span><span>${money(Math.round(total(o) * 1.1))}</span></div>`
      : '') +
    (!pre && o.tip
      ? `<div class="r"><span>Propina</span><span>${money(o.tip)}</span></div><div class="r big"><span>TOTAL PAGADO</span><span>${money(total(o) + (o.tip || 0))}</span></div>`
      : '') +
    (!pre && o.pays
      ? arr(o.pays)
          .map((p) => `<div class="r"><span>${esc(p.m)}</span><span>${money(p.a)}</span></div>`)
          .join('') + (o.change ? `<div class="r"><span>Vuelto</span><span>${money(o.change)}</span></div>` : '')
      : '') +
    (pre && o.people && o.people > 1
      ? `<div class="r"><span>Por persona (${o.people})</span><span>${money(total(o) / o.people)}</span></div>`
      : '') +
    '<hr><div class="c">¡Gracias por preferirnos!</div><div class="c">&nbsp;</div>'
  );
}
/** Encola la impresión (una a la vez). */
export function printTicket(html: string): void {
  RT.printQ = RT.printQ.then(
    () =>
      new Promise((r) => {
        $('#ticket').innerHTML = html;
        document.body.classList.add('printing');
        setTimeout(() => {
          try {
            window.print();
          } catch {
            /* sin efecto: se ignora */
          }
          document.body.classList.remove('printing');
          setTimeout(r, 300);
        }, 120);
      }),
  );
}
