import { RT } from '../../core/runtime';
import { S, me } from '../../core/state';
import { toast } from '../../core/toast';
import { arr, money } from '../../core/utils';
import { DB, nextNum, writeErr } from '../../data/db';
import { belowPaid, oItems, open, paidSum, whereOf } from '../../domain/orders';
import { canEdit } from '../../domain/permissions';
import { kitchenHTML, printTicket } from '../../ui/print';
import { localPrint } from '../station/station';
import { renderList, renderPanel } from '../../ui/render';
import type { Item, MenuItem, Order, OrderType, Ticket, Writes } from '../../core/types';

/** Crea un pedido y devuelve su clave (o null si no se puede editar todavía). */
/** Avisa y devuelve true si el cambio dejaría el total por debajo de lo ya cobrado (QA #1). */
export function blockedBelowPaid(o: Order, next: Order): boolean {
  if (!belowPaid(o, next)) return false;
  toast('Ya se cobró ' + money(paidSum(o)) + ': no se puede bajar el total por debajo de lo pagado', 5000);
  return true;
}
export async function createOrder(type: OrderType, extra?: Partial<Order>): Promise<string | null> {
  if (!canEdit()) return null;
  const k = DB.key('orders');
  const num = await nextNum();
  const o: Order = {
    num,
    ts: Date.now(),
    type,
    status: 'en_curso',
    user: me().name,
    uid: me().id,
    items: {},
    disc: 0,
    fee: 0,
    ...extra,
  };
  if (type === 'delivery') o.dstatus = 'prep';
  DB.multi({ ['orders/' + k]: o }).catch(writeErr);
  S.orders[k] = o;
  return k;
}
/** Agrega productos; si ya hay una línea igual sin enviar ni modificar, suma la cantidad. */
export function addItems(k: string, list: { m: MenuItem; qty: number }[]): void {
  const o = S.orders[k];
  if (!o || !open(o)) return;
  const w: Writes = {};
  list.forEach(({ m, qty }) => {
    const ex = oItems(o).find(
      (i) => i.pid === m.id && !i.sent && !i.canceled && !i.note && !arr(i.ext).length && !i.paid,
    );
    if (ex) {
      ex.qty += qty;
      w['orders/' + k + '/items/' + ex.ik + '/qty'] = ex.qty;
      o.items[ex.ik].qty = ex.qty;
    } else {
      const ik = DB.key('x');
      const it: Item = {
        pid: m.id,
        name: m.name,
        price: m.price,
        qty,
        note: '',
        sent: false,
        ts: Date.now() + ++RT.seqN / 1000,
        by: me().name,
      };
      w['orders/' + k + '/items/' + ik] = it;
      (o.items ??= {})[ik] = it;
    }
  });
  if (o.status === 'pagando') {
    w['orders/' + k + '/status'] = 'en_curso';
    o.status = 'en_curso';
  }
  DB.multi(w).catch(writeErr);
  renderPanel();
  renderList();
}
/** Envía a cocina los ítems no enviados (crea un ticket y lo imprime). */
export function sendComanda(k: string, print = true): boolean {
  const o = S.orders[k];
  if (!o) return false;
  const us = oItems(o).filter((i) => !i.sent && !i.canceled);
  if (!us.length) return false;
  const tk = DB.key('tickets');
  const ts = Date.now();
  const lp = print && localPrint();
  const t: Ticket = {
    printed: lp ? ts : 0,
    ok: k,
    num: o.num,
    where: whereOf(o),
    people: o.people || null,
    ts,
    status: 'nuevo',
    by: me().name,
    note: o.note || '',
    items: us.map((i) => ({ ik: i.ik, qty: i.qty, name: i.name, note: i.note || '', ext: arr(i.ext).map((e) => e.n) })),
  };
  const w: Writes = { ['tickets/' + tk]: t };
  us.forEach((i) => {
    w['orders/' + k + '/items/' + i.ik + '/sent'] = true;
    o.items[i.ik].sent = true;
  });
  DB.multi(w).catch(writeErr);
  if (lp) printTicket(kitchenHTML(t));
  toast(
    lp || !S.cfg.station
      ? 'Comanda enviada a cocina'
      : 'Comanda enviada · se imprime en ' + (S.cfg.station.name || 'la estación'),
  );
  renderPanel();
  return true;
}
