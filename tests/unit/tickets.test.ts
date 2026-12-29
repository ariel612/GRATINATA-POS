import { describe, expect, it } from 'vitest';
import type { Ticket } from '../../src/core/types';
import { cancelInTickets } from '../../src/domain/tickets';

const t = (items: Ticket['items'], status: Ticket['status'] = 'nuevo'): Ticket => ({
  ok: 'o1',
  num: 1,
  where: 'Mostrador',
  people: null,
  ts: 1,
  status,
  by: 'A',
  note: '',
  items,
});

describe('QA #2: cancelar un ítem enviado se marca en las comandas', () => {
  it('marca el ítem por su clave en cada comanda que lo contiene', () => {
    const tickets = {
      t1: t([
        { ik: 'a', qty: 2, name: 'Pizza', note: '', ext: [] },
        { ik: 'b', qty: 1, name: 'Bebida', note: '', ext: [] },
      ]),
      t2: t([{ ik: 'c', qty: 1, name: 'Otra', note: '', ext: [] }]),
    };
    expect(cancelInTickets(tickets, 'b')).toEqual({ 'tickets/t1/items/1/canceled': true });
    expect(cancelInTickets(tickets, 'zz')).toEqual({});
  });
  it('comandas antiguas sin clave de ítem no se tocan', () => {
    expect(cancelInTickets({ t1: t([{ qty: 1, name: 'Pizza', note: '', ext: [] }]) }, 'a')).toEqual({});
  });
});
