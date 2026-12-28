import type { Dict, Ticket, Writes } from '../core/types';

/**
 * Escrituras para marcar como cancelado, en todas las comandas que lo contengan, el ítem `ik`
 * de una orden (QA #2: antes cocina nunca se enteraba de la cancelación).
 */
export function cancelInTickets(tickets: Dict<Ticket>, ik: string): Writes {
  const w: Writes = {};
  for (const [tk, t] of Object.entries(tickets))
    (t.items || []).forEach((it, idx) => {
      if (it.ik === ik) w['tickets/' + tk + '/items/' + idx + '/canceled'] = true;
    });
  return w;
}
