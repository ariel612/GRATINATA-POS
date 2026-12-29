import { S } from '../../core/state';
import { DB, writeErr } from '../../data/db';
import type { Handlers } from '../../ui/actions';
import { kitchenHTML, printTicket } from '../../ui/print';

/** Acciones data-act de cocina. */
export const handlers: Handlers = {
  tst: ({ d }) => {
    DB.multi({ ['tickets/' + d.k + '/status']: d.v }).catch(writeErr);
  },
  treprint: ({ d }) => {
    const t = S.tickets[d.k];
    if (t) printTicket(kitchenHTML(t));
  },
};
