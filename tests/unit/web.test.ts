import { describe, expect, it } from 'vitest';
import { extFor, findMenu, norm, pendingWeb, webNote, webToOrder, zoneFor } from '../../src/domain/web';
import type { MenuItem, ModGroup, WebOrder, Zone } from '../../src/core/types';

const menu: MenuItem[] = [
  { id: 3, cat: 'Pizzas', name: 'MED Margarita', price: 10990, out: false, fav: false },
  { id: 2, cat: 'Pizzas', name: 'MED Camaron Ajillo', price: 15990, out: true, fav: false },
  { id: 68, cat: 'Bebidas', name: 'VASO MICHELADA', price: 1000, out: false, fav: false },
];
const mods: ModGroup[] = [{ id: 'g1', name: 'Extras pizza', cats: ['Pizzas'], items: [{ n: 'Aceitunas', p: 1500 }] }];
const zones: Zone[] = [
  { id: 'z1', name: 'Centro Limache', fee: 0 },
  { id: 'z2', name: 'San Francisco', fee: 2000 },
];
const web = (x: Partial<WebOrder> = {}): WebOrder => ({
  ts: 1000,
  status: 'nuevo',
  tipo: 'delivery',
  cliente: { name: ' Juan ', phone: '+56912345678', street: 'Urmeneta', number: '612', ref: 'reja verde' },
  zona: 'san francisco',
  envio: 9999,
  items: [
    { pid: 3, name: 'MED Margarita', qty: 2, ext: ['aceitunas', 'Piña'], note: 'bien cocida' },
    { name: 'vaso michelada', qty: 1 },
  ],
  pago: 'Efectivo',
  ...x,
});
const cfg = { menu, mods, zones };
const key = (i: number) => 'k' + i;

describe('pedidos web', () => {
  it('normaliza nombres sin tildes ni mayúsculas', () => {
    expect(norm('  Camarón   AJILLO ')).toBe('camaron ajillo');
    expect(norm(null)).toBe('');
  });

  it('busca el producto por id y, si no coincide, por nombre', () => {
    expect(findMenu({ pid: 3, name: 'MED Margarita', qty: 1 }, menu)?.id).toBe(3);
    expect(findMenu({ name: 'med margarita', qty: 1 }, menu)?.id).toBe(3);
    // id viejo de otro producto: manda el nombre
    expect(findMenu({ pid: 68, name: 'MED Margarita', qty: 1 }, menu)?.id).toBe(3);
    // id correcto aunque el nombre cambió en la web
    expect(findMenu({ pid: 68, name: 'Michelada grande', qty: 1 }, menu)?.id).toBe(68);
    expect(findMenu({ name: 'Pepsi', qty: 1 }, menu)).toBeUndefined();
  });

  it('cobra los adicionales del POS y deja escritos los que no existen', () => {
    const r = extFor(['ACEITUNAS', 'Piña'], menu[0], mods);
    expect(r.ext).toEqual([{ n: 'Aceitunas', p: 1500 }]);
    expect(r.rest).toEqual(['Piña']);
    expect(extFor(['Aceitunas'], menu[2], mods).ext).toEqual([]);
  });

  it('usa el envío de la zona del POS, o el de la web si la zona no existe', () => {
    expect(zoneFor(web(), zones)).toEqual({ zone: 'San Francisco', fee: 2000, known: true });
    expect(zoneFor(web({ zona: 'Olmué', envio: 3500 }), zones)).toEqual({ zone: 'Olmué', fee: 3500, known: false });
    expect(zoneFor(web({ zona: null, envio: -5 }), zones)).toEqual({ zone: 'Web', fee: 0, known: false });
    expect(zoneFor(web({ tipo: 'retiro' }), zones)).toEqual({ zone: null, fee: 0, known: true });
  });

  it('convierte el pedido con los precios del POS', () => {
    const cv = webToOrder(web(), 'w1', cfg, key, 5000, 'Caja');
    expect(cv.type).toBe('delivery');
    expect(cv.extra.fee).toBe(2000);
    expect(cv.extra.zone).toBe('San Francisco');
    expect(cv.extra.web).toBe('w1');
    expect(cv.extra.client).toMatchObject({ name: 'Juan', phone: '+56912345678', street: 'Urmeneta', number: '612' });
    expect(cv.extra.items).toEqual({
      k0: {
        pid: 3,
        name: 'MED Margarita',
        price: 10990,
        qty: 2,
        note: 'bien cocida · Con: Piña',
        ext: [{ n: 'Aceitunas', p: 1500 }],
        sent: false,
        ts: 5000,
        by: 'Caja',
      },
      k1: { pid: 68, name: 'VASO MICHELADA', price: 1000, qty: 1, note: '', sent: false, ts: 5000.001, by: 'Caja' },
    });
    expect(cv.missing).toEqual([]);
    expect(cv.zoneUnknown).toBe(false);
  });

  it('avisa lo que no está en el menú y lo agotado; retiro va a mostrador', () => {
    const cv = webToOrder(
      web({
        tipo: 'retiro',
        items: { a: { name: 'Pepsi', qty: 2 }, b: { name: 'MED Camaron Ajillo', qty: 1 }, c: { name: '', qty: 1 } },
      }),
      'w2',
      cfg,
      key,
      0,
      'Caja',
    );
    expect(cv.type).toBe('mostrador');
    expect(cv.extra.fee).toBe(0);
    expect(cv.missing).toEqual(['2× Pepsi']);
    expect(cv.out).toEqual(['MED Camaron Ajillo']);
    expect(cv.extra.note).toContain('⚠ No está en el menú: 2× Pepsi');
  });

  it('arma la nota con pago, referencia, cupón, hora programada y comentario', () => {
    const n = webNote(
      web({
        programado: Date.parse('2026-12-29T20:30:00-03:00'),
        cupon: { code: 'PZ', pct: 15, desc: 'pizzas' },
        nota: 'Timbre',
      }),
    );
    expect(n).toContain('🌐 Pedido web');
    expect(n).toContain('Paga con Efectivo');
    expect(n).toContain('Ref: reja verde');
    expect(n).toContain('Cupón PZ −15% (pizzas): aplicar descuento');
    expect(n).toContain('⏰ Programado:');
    expect(n).toContain('Timbre');
    expect(webNote({ ...web(), cliente: undefined as never, pago: null, cupon: { code: 'X' } })).toBe(
      '🌐 Pedido web · Cupón X: aplicar descuento',
    );
  });

  it('lista solo los pendientes, el más antiguo primero', () => {
    const l = pendingWeb({
      b: web({ ts: 20 }),
      a: web({ ts: 10 }),
      c: web({ ts: 5, status: 'aceptado' }),
    });
    expect(l.map((x) => x.id)).toEqual(['a', 'b']);
    expect(pendingWeb(null as never)).toEqual([]);
  });
});
