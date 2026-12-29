import { S } from '../core/state';
import { arr, esc } from '../core/utils';
import type { Item, ItemK, ModGroup, Order, OrderK, PartK, Promo } from '../core/types';

/** Ítems de la orden con su clave, en orden de ingreso. */
export const oItems = (o: Order): ItemK[] =>
  Object.entries(o.items || {})
    .map(([ik, i]) => ({ ...i, ik }))
    .sort((a, b) => (a.ts || 0) - (b.ts || 0));
/** Ítems no cancelados. */
export const live = (o: Order): ItemK[] => oItems(o).filter((i) => !i.canceled);
export const extSum = (i: Item): number => arr(i.ext).reduce((a, e) => a + (+e.p || 0), 0);
/** Precio unitario con extras. */
export const unitP = (i: Item): number => (+i.price || 0) + extSum(i);
export const lineAmt = (i: Item): number => unitP(i) * i.qty;
export const extTxt = (i: Item): string =>
  arr(i.ext).length
    ? `<small>${arr(i.ext)
        .map((e) => '+ ' + esc(e.n))
        .join(' · ')}</small>`
    : '';
/** Grupos de adicionales aplicables a un producto (por categoría). */
export const extGroups = (pid: number | undefined): ModGroup[] => {
  const m = S.cfg.menu.find((x) => x.id === pid);
  return m ? arr(S.cfg.mods).filter((g) => arr(g.cats).includes(m.cat)) : [];
};
/** Subtotal (sin descuento ni envío). */
export const sub = (o: Order): number => live(o).reduce((a, i) => a + lineAmt(i), 0);
/** Categoría de un producto del menú. */
export const catOf = (pid: number | undefined): string | undefined => S.cfg.menu.find((m) => m.id === pid)?.cat;
/** true si la lista de precios de la orden aplica a este ítem. */
export const inPromo = (o: Order, i: Item): boolean =>
  !!o.promo && +o.promo.pct > 0 && (!arr(o.promo.cats).length || arr(o.promo.cats).includes(catOf(i.pid) || ''));
/** Factor de precio del ítem por la lista de precios (1 = sin promoción). */
export const promoFactor = (o: Order, i: Item): number => (inPromo(o, i) ? 1 - +(o.promo as Promo).pct / 100 : 1);
/** Monto rebajado por la lista de precios (redondeado). */
export const promoDisc = (o: Order): number =>
  o.promo
    ? Math.round(
        (live(o)
          .filter((i) => inPromo(o, i))
          .reduce((a, i) => a + lineAmt(i), 0) *
          (+o.promo.pct || 0)) /
          100,
      )
    : 0;
/** Monto del descuento (% sobre el subtotal ya rebajado por la lista de precios, redondeado). */
export const disc = (o: Order): number => Math.round((sub(o) - promoDisc(o)) * ((o.disc || 0) / 100));
/** Total a cobrar: subtotal − lista de precios − descuento + envío. */
export const total = (o: Order): number => sub(o) - promoDisc(o) - disc(o) + (+o.fee || 0);
export const open = (o: Order): boolean => o.status !== 'cerrada' && !o.void;
/** Pagos parciales (cuenta dividida), en orden. */
export const partsOf = (o: Order): PartK[] =>
  Object.entries(o.parts || {})
    .map(([pk, p]) => ({ ...p, pk }))
    .sort((a, b) => a.ts - b.ts);
export const paidSum = (o: Order): number => partsOf(o).reduce((a, p) => a + p.amount, 0);
/** Saldo por cobrar (nunca negativo). */
export const remaining = (o: Order): number => Math.max(0, total(o) - paidSum(o));
/**
 * true si la orden, tras un cambio (`next`), quedaría con un total menor a lo ya cobrado en
 * pagos parciales. Ese cambio se bloquea: si no, el sobrepago desaparece del cierre de caja (QA #1).
 */
export const belowPaid = (o: Order, next: Order): boolean => total(next) < paidSum(o);
export const ordersArr = (): OrderK[] => Object.entries(S.orders).map(([k, o]) => ({ ...o, k }));
export const mesaLabel = (id: string | null | undefined): string => S.cfg.tables.find((t) => t.id === id)?.label || '?';
export const mesaOrders = (id: string): OrderK[] =>
  ordersArr()
    .filter((o) => o.type === 'mesa' && o.mesa === id && open(o))
    .sort((a, b) => a.ts - b.ts);
export const mesaOrder = (id: string): OrderK | undefined => mesaOrders(id)[0];
export const whereOf = (o: Order): string =>
  o.type === 'mesa' ? 'Mesa ' + mesaLabel(o.mesa) : o.type === 'delivery' ? 'Delivery' : 'Mostrador';
