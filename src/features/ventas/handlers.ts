import { S, me } from '../../core/state';
import { toast } from '../../core/toast';
import type { Dict, Order } from '../../core/types';
import { dayStr, errMsg, esc, money } from '../../core/utils';
import { DB, writeErr } from '../../data/db';
import { open, total } from '../../domain/orders';
import { isAdmin } from '../../domain/permissions';
import { filtered } from '../../domain/stats';
import type { Handlers } from '../../ui/actions';
import { confirmBox } from '../../ui/modal';
import { printDoc } from '../station/station';
import { render } from '../../ui/render';
import { doCierre } from './cierre';
import { csvOf, download } from './export';

/** Acciones data-act de ventas. */
export const handlers: Handlers = {
  vsel: ({ d }) => {
    S.vsel = d.k;
    render();
  },
  vdesel: () => {
    S.vsel = null;
    render();
  },
  vprint: () => {
    const vo = S.vsel ? S.orders[S.vsel] : undefined;
    if (vo && S.vsel) printDoc(open(vo) ? 'pre' : 'rec', S.vsel, vo);
  },
  void: async ({ d }) => {
    const vo = S.orders[d.k];
    if (vo && (await confirmBox(`¿Anular la venta <b>#${esc(vo.num)}</b> por ${money(total(vo))}?`, 'Anular', true))) {
      DB.multi({
        ['orders/' + d.k + '/void']: true,
        ['orders/' + d.k + '/voidBy']: me().name,
        ['orders/' + d.k + '/voidTs']: Date.now(),
      }).catch(writeErr);
      toast('Venta anulada');
    }
  },
  csv: () => {
    download('ventas_' + S.f.from + '_' + S.f.to + '.csv', csvOf(filtered().reverse()));
  },
  cierre: () => {
    doCierre();
  },
  backup: async () => {
    if (!isAdmin()) return;
    if (S.mode !== 'firebase' || !S.conn) return toast('El respaldo necesita internet', 4000);
    toast('Preparando respaldo…', 4000);
    try {
      // por secciones (compatible con reglas que cierran la raíz); en práctica, las de práctica
      const v: Dict<unknown> = {};
      for (const n of ['cfg7', 'orders', 'tickets', 'customers', 'counter', 'closings', 'closing_orders', 'historico'])
        v[n] = await DB.get(n, 0, 90000);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(v)], { type: 'application/json' }));
      a.download = 'respaldo_gratinata_' + dayStr(Date.now()) + '.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    } catch (e) {
      toast('No se pudo descargar: ' + errMsg(e), 5000);
    }
  },
  hsel: ({ d }) => {
    S.histSel = d.k;
    render();
  },
  hcsv: async ({ d }) => {
    try {
      const v = await DB.get('closing_orders/' + d.k);
      const list = Object.values((v || {}) as Dict<Order>).sort((a, b) => a.ts - b.ts);
      download('cierre_' + d.k + '.csv', csvOf(list));
    } catch (e) {
      toast('No se pudo leer: ' + errMsg(e));
    }
  },
};
