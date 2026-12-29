import { S } from '../core/state';
import { arr, dayStr } from '../core/utils';
import { live, open, ordersArr, total } from './orders';
import type { Dict, Order, OrderK, OrderType } from '../core/types';

export interface RankRow {
  name: string;
  pid?: number;
  qty: number;
  amt: number;
}
export interface Stats {
  total: number;
  n: number;
  people: number;
  mesaT: number;
  tips: number;
  /** propinas por usuario que abrió/atendió el pedido */
  tipBy: Dict<number>;
  open: number;
  voids: number;
  byType: Dict<number>;
  /** neto de vuelto: el efectivo descuenta el vuelto entregado */
  byPay: Dict<number>;
  rank: RankRow[];
}

export const TL: Record<OrderType, string> = { mostrador: 'Mostrador', mesa: 'Mesa', delivery: 'Delivery' };
/** Órdenes que pasan los filtros de Ventas (S.f), más recientes primero. */
export function filtered(): OrderK[] {
  const F = S.f;
  return ordersArr()
    .filter((o) => {
      const d = dayStr(o.ts);
      return (
        d >= F.from &&
        d <= F.to &&
        (!F.type || o.type === F.type) &&
        (!F.user || o.user === F.user) &&
        (!F.pay || arr(o.pays).some((p) => p.m === F.pay)) &&
        (!F.st || (F.st === 'cerrada' ? o.status === 'cerrada' && !o.void : F.st === 'anulada' ? o.void : open(o)))
      );
    })
    .sort((a, b) => b.ts - a.ts);
}
/** Totales de ventas cerradas no anuladas: por tipo, por medio de pago y ranking de productos. */
export function stats(list: Order[]): Stats {
  const v = list.filter((o) => o.status === 'cerrada' && !o.void);
  const byType: Dict<number> = {},
    byPay: Dict<number> = {},
    rank: Dict<RankRow> = {},
    tipBy: Dict<number> = {};
  let people = 0,
    mesaT = 0,
    tips = 0;
  v.forEach((o) => {
    const t = total(o);
    byType[o.type] = (byType[o.type] || 0) + t;
    arr(o.pays).forEach((p) => {
      byPay[p.m] = (byPay[p.m] || 0) + p.a;
    });
    if (o.change) byPay['Efectivo'] = (byPay['Efectivo'] || 0) - o.change;
    tips += Number(o.tip) || 0;
    if (o.tip) tipBy[o.user || '—'] = (tipBy[o.user || '—'] || 0) + Number(o.tip);
    if (o.type === 'mesa') {
      people += Number(o.people) || 0;
      mesaT += t;
    }
    live(o).forEach((i) => {
      const r = (rank[i.name] ??= { name: i.name, pid: i.pid, qty: 0, amt: 0 });
      r.qty += i.qty;
      r.amt += (+i.price || 0) * i.qty;
      arr(i.ext).forEach((e) => {
        const x = (rank['+ ' + e.n] ??= { name: '+ ' + e.n, qty: 0, amt: 0 });
        x.qty += i.qty;
        x.amt += (+e.p || 0) * i.qty;
      });
    });
  });
  return {
    total: v.reduce((a, o) => a + total(o), 0),
    n: v.length,
    people,
    mesaT,
    tips,
    tipBy,
    open: list.filter(open).length,
    voids: list.filter((o) => o.void).length,
    byType,
    byPay,
    rank: Object.values(rank).sort((a, b) => b.qty - a.qty),
  };
}
