import type { Item, Order } from '../../src/core/types';

let seq = 0;
/** Ítem mínimo válido; `ts` creciente para conservar el orden de ingreso. */
export const item = (p: Partial<Item> = {}): Item => ({
  pid: 1,
  name: 'Pizza',
  price: 1000,
  qty: 1,
  note: '',
  sent: false,
  ts: ++seq,
  by: 'Admin',
  ...p,
});

/** Orden mínima válida (mostrador, en curso). */
export const order = (p: Partial<Order> = {}): Order => ({
  num: 1,
  ts: Date.parse('2026-12-28T13:00:00-03:00'),
  type: 'mostrador',
  status: 'en_curso',
  user: 'Admin',
  items: {},
  disc: 0,
  fee: 0,
  ...p,
});
