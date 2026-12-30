import { S } from '../../core/state';
import { toast } from '../../core/toast';
import { arr, esc } from '../../core/utils';
import { DB, writeErr } from '../../data/db';
import { phoneWA } from '../../domain/customers';
import type { Handlers } from '../../ui/actions';
import { ask, confirmBox } from '../../ui/modal';
import { render } from '../../ui/render';
import { saveCfg } from '../productos/productos';
import { blankAddress, deleteAddress, fillCustomer, newRider, openWA, pickAddress, waText } from './clientes';

/** Acciones data-act de clientes. */
export const handlers: Handlers = {
  wa: ({ k, o }) => {
    if (!o) return;
    const r = arr(S.cfg.riders).find((x) => x.id === o.rider);
    if (!r) return;
    openWA(r.phone || '', waText(o));
    if (o.dstatus === 'prep') {
      DB.multi({ ['orders/' + k + '/dstatus']: 'enviado', ['orders/' + k + '/sentTs']: Date.now() }).catch(writeErr);
      toast('Pedido marcado como Enviado');
    }
  },
  csel: ({ d }) => {
    fillCustomer(d.k);
  },
  caddr: ({ d }) => {
    pickAddress(+d.i);
  },
  caddrnew: () => blankAddress(),
  caddrdel: ({ d }) => deleteAddress(+d.i),
  addrider: async () => {
    if (await newRider()) render();
  },
  edrider: async ({ d }) => {
    const rd = arr(S.cfg.riders).find((x) => x.id === d.id);
    if (!rd) return;
    const r = await ask(
      'Editar repartidor',
      [
        { id: 'n', label: 'Nombre', value: rd.name },
        { id: 'p', label: 'WhatsApp', value: rd.phone },
      ],
      'Guardar',
    );
    if (!r) return;
    if (phoneWA(r.p).length < 11) return toast('Revisa el número');
    rd.name = r.n.trim() || rd.name;
    rd.phone = r.p.trim();
    saveCfg('riders');
    render();
  },
  delrider: async ({ d }) => {
    const rd = arr(S.cfg.riders).find((x) => x.id === d.id);
    if (!rd) return;
    if (await confirmBox('¿Eliminar a <b>' + esc(rd.name) + '</b>?', 'Eliminar', true)) {
      S.cfg.riders = arr(S.cfg.riders).filter((x) => x.id !== d.id);
      saveCfg('riders');
      render();
    }
  },
};
