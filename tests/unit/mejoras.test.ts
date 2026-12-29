import { beforeEach, describe, expect, it } from 'vitest';
import { S } from '../../src/core/state';
import { disc, promoDisc, promoFactor, total } from '../../src/domain/orders';
import { stats } from '../../src/domain/stats';
import { prefixPath, prefixWrites } from '../../src/data/practice';
import { arqCalc, cashExpected } from '../../src/features/ventas/cierre';
import type { Order } from '../../src/core/types';

const pizza = { id: 1, cat: 'Pizzas', name: 'MED Margarita', price: 10000, out: false, fav: false };
const bebida = { id: 2, cat: 'Bebidas', name: 'COCA COLA', price: 2000, out: false, fav: false };
const order = (extra: Partial<Order> = {}): Order => ({
  num: 1,
  ts: 1,
  type: 'mesa',
  status: 'en_curso',
  user: 'Ariel',
  disc: 0,
  fee: 0,
  items: {
    a: { pid: 1, name: pizza.name, price: pizza.price, qty: 2, ts: 1 },
    b: { pid: 2, name: bebida.name, price: bebida.price, qty: 1, ts: 2 },
  },
  ...extra,
});

describe('listas de precios', () => {
  beforeEach(() => {
    S.cfg.menu = [pizza, bebida];
  });
  it('rebaja solo las categorías de la lista', () => {
    const o = order({ promo: { id: 'p', name: 'PROMO 25', pct: 25, cats: ['Pizzas'] } });
    expect(promoDisc(o)).toBe(5000);
    expect(total(o)).toBe(17000);
    expect(promoFactor(o, o.items.a)).toBe(0.75);
    expect(promoFactor(o, o.items.b)).toBe(1);
  });
  it('sin categorías aplica a todo el menú', () => {
    expect(total(order({ promo: { id: 'p', name: 'TODO', pct: 10, cats: [] } }))).toBe(19800);
  });
  it('el descuento se aplica sobre el subtotal ya rebajado', () => {
    const o = order({ disc: 10, promo: { id: 'p', name: 'PROMO', pct: 25, cats: ['Pizzas'] } });
    expect(disc(o)).toBe(1700);
    expect(total(o)).toBe(15300);
  });
  it('sin lista de precios el total no cambia', () => {
    expect(total(order())).toBe(22000);
    expect(promoDisc(order())).toBe(0);
  });
});

describe('propinas por usuario', () => {
  it('suma la propina según quién atendió', () => {
    const c = (user: string, tip: number): Order => ({ ...order(), status: 'cerrada', user, tip, pays: [] });
    expect(stats([c('Ana', 1000), c('Ana', 500), c('Luis', 300), c('Luis', 0)]).tipBy).toEqual({
      Ana: 1500,
      Luis: 300,
    });
  });
});

describe('modo práctica', () => {
  it('traduce las rutas a practica/ salvo el histórico', () => {
    expect(prefixPath('orders/x', true)).toBe('practica/orders/x');
    expect(prefixPath('historico/2026', true)).toBe('historico/2026');
    expect(prefixPath('.info/connected', true)).toBe('.info/connected');
    expect(prefixPath('orders/x', false)).toBe('orders/x');
    expect(prefixWrites({ 'orders/a': 1, counter: 2 }, true)).toEqual({
      'practica/orders/a': 1,
      'practica/counter': 2,
    });
  });
});

describe('arqueo de efectivo', () => {
  it('compara lo contado con fondo + efectivo neto + devoluciones', () => {
    const st = { byPay: { Efectivo: 50000, Débito: 20000, Devolución: -2000 } };
    expect(cashExpected(st)).toBe(48000);
    expect(arqCalc(st, { f: '10.000', c: '57.000' })).toEqual({ f: 10000, c: 57000, esp: 58000, dif: -1000 });
    expect(arqCalc(st, { f: '', c: '' }).dif).toBeNull();
    expect(Number.isNaN(arqCalc(st, { f: '-5', c: '' }).f)).toBe(true);
  });
});
