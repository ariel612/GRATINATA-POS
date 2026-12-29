import type { Handlers } from '../../ui/actions';
import { render, renderPanel } from '../../ui/render';
import { download } from '../ventas/export';
import { H, HT, hFiltered, hLoad } from './fudo';

/** Acciones data-act de fudo. */
export const handlers: Handlers = {
  hcmp: () => {
    H.cmp = !H.cmp;
    render();
  },
  hretry: () => {
    if (H.year) hLoad(H.year);
  },
  hsel2: ({ d, el }) => {
    H.sel = +d.v;
    renderPanel();
    document.querySelectorAll('#L tr.sel').forEach((x) => x.classList.remove('sel'));
    el?.classList.add('sel');
  },
  hdesel: () => {
    H.sel = null;
    renderPanel();
  },
  hmore: () => {
    H.lim += 300;
    render();
  },
  hcsvf: () => {
    const q = (s: unknown) => '"' + String(s ?? '').replace(/"/g, '""') + '"';
    download(
      'fudo_' + H.from + '_' + H.to + '.csv',
      '\ufeff' +
        [
          'id,fecha,hora_inicio,hora_cierre,tipo,mesa,personas,cliente,pago,total,descuento,propina,envio,anulada,detalle',
          ...hFiltered().map(({ r }) =>
            [
              r[0],
              r[11],
              r[12],
              r[13],
              HT[r[1]] || r[1],
              r[2] || '',
              r[3] || '',
              r[4],
              r[6],
              r[7],
              r[8],
              r[9],
              r[10],
              r[15] ? 'SI' : '',
              r[16].map((i) => i[0] + 'x ' + i[1]).join(' | '),
            ]
              .map(q)
              .join(','),
          ),
        ].join('\n'),
    );
  },
};
