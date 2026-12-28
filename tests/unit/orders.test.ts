import { beforeEach, describe, expect, it } from 'vitest';
import { S } from '../../src/core/state';
import {
  belowPaid,
  disc,
  extGroups,
  extSum,
  extTxt,
  lineAmt,
  live,
  mesaLabel,
  mesaOrder,
  mesaOrders,
  oItems,
  open,
  ordersArr,
  paidSum,
  partsOf,
  remaining,
  sub,
  total,
  unitP,
  whereOf,
} from '../../src/domain/orders';
import { item, order } from './helpers';

describe('montos de un pedido', () => {
  const o = order({
    items: {
      a: item({ price: 10990, qty: 1 }),
      b: item({ price: 7500, qty: 2, ext: [{ n: 'Queso', p: 1500 }] }),
      c: item({ price: 99999, qty: 1, canceled: true }),
    },
    disc: 10,
    fee: 2000,
  });

  it('ignora ítems cancelados', () => {
    expect(live(o).map((i) => i.ik)).toEqual(['a', 'b']);
    expect(oItems(o)).toHaveLength(3);
  });
  it('suma extras al precio unitario', () => {
    expect(extSum(o.items.b)).toBe(1500);
    expect(unitP(o.items.b)).toBe(9000);
    expect(lineAmt(o.items.b)).toBe(18000);
  });
  it('subtotal, descuento redondeado y total con envío', () => {
    expect(sub(o)).toBe(28990);
    expect(disc(o)).toBe(2899);
    expect(total(o)).toBe(28990 - 2899 + 2000);
  });
  it('precio vacío o no numérico cuenta como 0', () => {
    const x = order({ items: { a: item({ price: '' as unknown as number }) } });
    expect(total(x)).toBe(0);
  });
  it('extTxt escapa los nombres de extras', () => {
    expect(extTxt(item({ ext: [{ n: '<b>', p: 0 }] }))).toBe('<small>+ &lt;b&gt;</small>');
    expect(extTxt(item())).toBe('');
  });
});

describe('pagos parciales', () => {
  const o = order({
    items: { a: item({ price: 22980 }) },
    parts: {
      p2: { ts: 2, amount: 5000, tip: 0, pays: [], change: 0, kind: 'eq', by: 'A', desc: '' },
      p1: { ts: 1, amount: 11490, tip: 1149, pays: [], change: 0, kind: 'eq', by: 'A', desc: '' },
    },
  });
  it('ordena partes por fecha y suma lo pagado (sin propina)', () => {
    expect(partsOf(o).map((p) => p.pk)).toEqual(['p1', 'p2']);
    expect(paidSum(o)).toBe(16490);
    expect(remaining(o)).toBe(6490);
  });
  it('el saldo nunca es negativo', () => {
    expect(remaining({ ...o, items: { a: item({ price: 1000 }) } })).toBe(0);
  });
});

describe('estado y ubicación', () => {
  beforeEach(() => {
    S.cfg.tables = [{ id: 'm7', label: '7', shape: 'round', zone: 'Salón', x: 0, y: 0 }];
    S.orders = {
      k2: order({ type: 'mesa', mesa: 'm7', ts: 2 }),
      k1: order({ type: 'mesa', mesa: 'm7', ts: 1 }),
      k3: order({ type: 'mesa', mesa: 'm7', ts: 0, status: 'cerrada' }),
      k4: order({ type: 'delivery' }),
    };
  });
  it('open: cerrada o anulada no está abierta', () => {
    expect(open(order())).toBe(true);
    expect(open(order({ status: 'cerrada' }))).toBe(false);
    expect(open(order({ void: true }))).toBe(false);
  });
  it('mesaOrders devuelve solo las abiertas de esa mesa, más antigua primero', () => {
    expect(mesaOrders('m7').map((o) => o.k)).toEqual(['k1', 'k2']);
    expect(mesaOrder('m7')?.k).toBe('k1');
    expect(mesaOrder('m9')).toBeUndefined();
    expect(ordersArr()).toHaveLength(4);
  });
  it('etiquetas legibles', () => {
    expect(mesaLabel('m7')).toBe('7');
    expect(mesaLabel('zz')).toBe('?');
    expect(whereOf(S.orders.k1)).toBe('Mesa 7');
    expect(whereOf(S.orders.k4)).toBe('Delivery');
    expect(whereOf(order())).toBe('Mostrador');
  });
  it('extGroups filtra grupos de extras por categoría del producto', () => {
    S.cfg.menu = [{ id: 1, cat: 'Pizzas', name: 'P', price: 1, out: false, fav: false }];
    S.cfg.mods = [
      { id: 'g1', name: 'Ingredientes', cats: ['Pizzas'], items: [{ n: 'Queso', p: 1 }] },
      { id: 'g2', name: 'Bebidas', cats: ['Bebidas'], items: [] },
    ];
    expect(extGroups(1).map((g) => g.name)).toEqual(['Ingredientes']);
    expect(extGroups(99)).toEqual([]);
  });
});

describe('QA #1: no bajar el total por debajo de lo ya pagado', () => {
  const paid = order({
    items: { a: item({ price: 10990, qty: 2 }), b: item({ price: 1000 }) },
    parts: { p1: { ts: 1, amount: 11490, tip: 0, pays: [], change: 0, kind: 'eq', by: 'A', desc: '' } },
  });
  it('cancelar un ítem que deja el total bajo lo pagado queda bloqueado', () => {
    const next = { ...paid, items: { ...paid.items, a: { ...paid.items.a, canceled: true } } };
    expect(belowPaid(paid, next)).toBe(true);
  });
  it('un descuento que deja el total bajo lo pagado queda bloqueado', () => {
    expect(belowPaid(paid, { ...paid, disc: 100 })).toBe(true);
    expect(belowPaid(paid, { ...paid, disc: 50 })).toBe(false); // queda justo en lo pagado
    expect(belowPaid(paid, { ...paid, disc: 10 })).toBe(false);
  });
  it('sin pagos parciales no bloquea nada', () => {
    const o = order({ items: { a: item() } });
    expect(belowPaid(o, { ...o, items: {} })).toBe(false);
  });
});
