import { $ } from '../../core/utils';
import type { Handlers } from '../../ui/actions';
import { P, addPay, finishClose, openClose, renderClose } from './cobro';

/** Acciones data-act de cobro. */
export const handlers: Handlers = {
  close: ({ k }) => {
    if (k) openClose(k);
  },
  paidnow: ({ k, o }) => {
    if (k && o) {
      openClose(k);
      P.m = 'Transferencia';
      P.tipMode = '0';
      renderClose();
      $('#modal .mh span').textContent = 'Registrar pago · Pedido #' + o.num;
    }
  },
  cpm: ({ d }) => {
    P.m = d.v;
    P.amt = '';
    renderClose();
  },
  cpq: ({ d }) => {
    P.amt = String(d.v);
    addPay();
  },
  cpadd: () => {
    addPay();
  },
  cpdel: ({ d }) => {
    P.pays.splice(+d.i, 1);
    renderClose();
  },
  cpok: () => {
    finishClose();
  },
  tipm: ({ d }) => {
    P.tipMode = d.v;
    renderClose();
    if (d.v === 'otro') {
      const i = $('#tipv');
      i?.focus();
    }
  },
};
