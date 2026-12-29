import { beforeEach, describe, expect, it } from 'vitest';
import { S } from '../../src/core/state';
import { filtered, stats } from '../../src/domain/stats';
import { csvOf } from '../../src/features/ventas/export';
import { item, order } from './helpers';

const day = (d: string, h = 13) => Date.parse(`${d}T${String(h).padStart(2, '0')}:00:00-03:00`);

describe('stats', () => {
  const list = [
    order({
      type: 'mesa',
      status: 'cerrada',
      people: 2,
      tip: 1000,
      items: { a: item({ name: 'Pizza', price: 10000, qty: 2, ext: [{ n: 'Queso', p: 500 }] }) },
      pays: [
        { m: 'Débito', a: 20000 },
        { m: 'Efectivo', a: 5000 },
      ],
      change: 3000,
    }),
    order({
      status: 'cerrada',
      items: { a: item({ name: 'Bebida', price: 2000 }) },
      pays: [{ m: 'Efectivo', a: 2000 }],
    }),
    order({ status: 'cerrada', void: true, items: { a: item({ price: 50000 }) } }),
    order({ items: { a: item({ price: 7000 }) } }),
  ];
  const st = stats(list);

  it('solo cuenta ventas cerradas no anuladas', () => {
    expect(st.n).toBe(2);
    expect(st.total).toBe(21000 + 2000);
    expect(st.open).toBe(1);
    expect(st.voids).toBe(1);
  });
  it('desglosa por tipo y por medio de pago (efectivo neto de vuelto)', () => {
    expect(st.byType).toEqual({ mesa: 21000, mostrador: 2000 });
    expect(st.byPay).toEqual({ Débito: 20000, Efectivo: 5000 - 3000 + 2000 });
  });
  it('acumula propinas, personas y venta de mesas', () => {
    expect(st.tips).toBe(1000);
    expect(st.people).toBe(2);
    expect(st.mesaT).toBe(21000);
  });
  it('ranking por cantidad, con extras como filas propias', () => {
    expect(st.rank.map((r) => [r.name, r.qty, r.amt])).toEqual([
      ['Pizza', 2, 20000],
      ['+ Queso', 2, 1000],
      ['Bebida', 1, 2000],
    ]);
  });
});

describe('filtered (filtros de Ventas)', () => {
  beforeEach(() => {
    S.orders = {
      a: order({ ts: day('2026-12-27'), status: 'cerrada', type: 'mesa', user: 'Ana', pays: [{ m: 'Débito', a: 1 }] }),
      b: order({ ts: day('2026-12-28', 12), status: 'cerrada', user: 'Beto', pays: [{ m: 'Efectivo', a: 1 }] }),
      c: order({ ts: day('2026-12-28', 14), status: 'cerrada', void: true }),
      d: order({ ts: day('2026-12-28', 15) }),
    };
    S.f = { from: '2026-12-28', to: '2026-12-28', type: '', user: '', pay: '', st: '', cat: '' };
  });
  it('rango de fechas en hora de Chile, más reciente primero', () => {
    expect(filtered().map((o) => o.k)).toEqual(['d', 'c', 'b']);
  });
  it('por estado', () => {
    S.f.st = 'cerrada';
    expect(filtered().map((o) => o.k)).toEqual(['b']);
    S.f.st = 'anulada';
    expect(filtered().map((o) => o.k)).toEqual(['c']);
    S.f.st = 'encurso';
    expect(filtered().map((o) => o.k)).toEqual(['d']);
  });
  it('por tipo, usuario y medio de pago', () => {
    S.f.from = '2026-12-01';
    S.f.type = 'mesa';
    expect(filtered().map((o) => o.k)).toEqual(['a']);
    S.f.type = '';
    S.f.user = 'Beto';
    expect(filtered().map((o) => o.k)).toEqual(['b']);
    S.f.user = '';
    S.f.pay = 'Débito';
    expect(filtered().map((o) => o.k)).toEqual(['a']);
  });
});

describe('csvOf', () => {
  it('BOM, encabezado y neutraliza fórmulas (=, @)', () => {
    const csv = csvOf([
      order({ num: 7, client: { name: '=HYPERLINK("x")' }, items: { a: item({ qty: 2, name: 'P' }) } }),
    ]);
    expect(csv.startsWith('\ufeffnumero,inicio')).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toContain('"2x P"');
  });
});
