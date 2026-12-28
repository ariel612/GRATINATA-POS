import type { Order } from '../core/types';

export const stPill = (o: Order): string =>
  o.void
    ? '<span class="pill gray">Anulada</span>'
    : o.status === 'cerrada'
      ? '<span class="pill green">Cerrada</span>'
      : o.status === 'pagando'
        ? '<span class="pill blue">Pagando</span>'
        : '<span class="pill red">En curso</span>';
export const stCls = (o: Order): string =>
  o.void ? 'b-gray' : o.status === 'cerrada' ? 'b-green' : o.status === 'pagando' ? 'b-blue' : 'b-red';
