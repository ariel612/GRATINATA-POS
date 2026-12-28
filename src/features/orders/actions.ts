import { RT } from '../../core/runtime';
import { S, me } from '../../core/state';
import { toast } from '../../core/toast';
import { arr } from '../../core/utils';
import { DB, nextNum, writeErr } from '../../data/db';
import { oItems, open, whereOf } from '../../domain/orders';
import { canEdit } from '../../domain/permissions';
import { kitchenHTML, printTicket } from '../../ui/print';
import { renderList, renderPanel } from '../../ui/render';

export async function createOrder(type, extra) {
  if (!canEdit()) return null;
  const k = DB.key('orders');
  const num = await nextNum();
  const o = {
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
export function addItems(k, list) {
  const o = S.orders[k];
  if (!o || !open(o)) return;
  const w = {};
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
      const it = {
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
export function sendComanda(k, print = true) {
  const o = S.orders[k];
  if (!o) return;
  const us = oItems(o).filter((i) => !i.sent && !i.canceled);
  if (!us.length) return false;
  const tk = DB.key('tickets');
  const ts = Date.now();
  const t = {
    ok: k,
    num: o.num,
    where: whereOf(o),
    people: o.people || null,
    ts,
    status: 'nuevo',
    by: me().name,
    note: o.note || '',
    items: us.map((i) => ({ qty: i.qty, name: i.name, note: i.note || '', ext: arr(i.ext).map((e) => e.n) })),
  };
  const w = { ['tickets/' + tk]: t };
  us.forEach((i) => {
    w['orders/' + k + '/items/' + i.ik + '/sent'] = true;
    o.items[i.ik].sent = true;
  });
  DB.multi(w).catch(writeErr);
  if (print) printTicket(kitchenHTML(t));
  toast('Comanda enviada a cocina');
  renderPanel();
  return true;
}
