import { S, me } from '../../core/state';
import { toast } from '../../core/toast';
import type { Dict, OrderType, Ticket } from '../../core/types';
import { $, arr, money, parseCLP } from '../../core/utils';
import { DB, writeErr } from '../../data/db';
import { oItems, open, whereOf } from '../../domain/orders';
import type { Handlers } from '../../ui/actions';
import { dropDraft } from '../../ui/drafts';
import type { AskField } from '../../ui/modal';
import { ask, confirmBox } from '../../ui/modal';
import { cancelHTML, printTicket } from '../../ui/print';
import { localPrint, printDoc, reprintComanda } from '../station/station';
import { cancelInTickets } from '../../domain/tickets';
import { render, renderList, renderPanel } from '../../ui/render';
import { selOrder } from '../panel/view';
import { addItems, blockedBelowPaid, sendComanda } from './actions';

/** Acciones data-act de orders. */
export const handlers: Handlers = {
  newo: ({ d }) => {
    S.sel = { kind: 'new', type: d.v as OrderType };
    render();
    setTimeout(() => {
      const i = $('#R input[name=name]');
      i?.focus();
    }, 30);
  },
  cancelnew: () => {
    if (S.sel?.type) dropDraft(S.sel.type);
    S.sel = null;
    render();
  },
  selo: ({ d }) => {
    selOrder(d.k);
  },
  fav: ({ a, d, k }) => {
    const m = S.cfg.menu.find((x) => String(x.id) === d.id);
    if (m && k) {
      addItems(k, [{ m, qty: 1 }]);
      if (a === 'sug') {
        const i = $('#ps');
        if (i) {
          i.value = '';
          i.focus();
        }
        {
          const sg = $<HTMLElement>('#sugg');
          if (sg) sg.style.display = 'none';
        }
      }
    }
  },
  sug: (c) => handlers.fav(c),
  item: async ({ d, k, o }) => {
    if (!o || !open(o)) return;
    const i = o.items[d.ik];
    if (!i || i.paid) return;
    if (i.sent) {
      const r = await ask(
        i.name,
        [
          {
            id: 'n',
            label: 'Nota (ya enviado a cocina: para cambiar cantidad cancela y vuelve a agregar)',
            value: i.note || '',
          },
        ],
        'Guardar',
      );
      if (r) {
        DB.multi({ ['orders/' + k + '/items/' + d.ik + '/note']: r.n.trim() }).catch(writeErr);
      }
      return;
    }
    const r = await ask(
      i.name,
      [
        { id: 'q', label: 'Cantidad', type: 'number', value: i.qty, num: true },
        { id: 'n', label: 'Nota para cocina', value: i.note || '', ph: 'sin cebolla, bien cocida…' },
      ],
      'Guardar',
    );
    if (r) {
      const q = Math.max(0, Math.round(+r.q || 0));
      const items = { ...o.items };
      if (q) items[d.ik] = { ...i, qty: q };
      else delete items[d.ik];
      if (blockedBelowPaid(o, { ...o, items })) return;
      DB.multi(
        q
          ? {
              ['orders/' + k + '/items/' + d.ik + '/qty']: q,
              ['orders/' + k + '/items/' + d.ik + '/note']: r.n.trim(),
            }
          : { ['orders/' + k + '/items/' + d.ik]: null },
      ).catch(writeErr);
    }
  },
  cxi: async ({ d, k, o }) => {
    if (!o) return;
    const i = o.items[d.ik];
    if (!i || i.paid) return;
    if (blockedBelowPaid(o, { ...o, items: { ...o.items, [d.ik]: { ...i, canceled: true } } })) return;
    if (!i.sent) {
      DB.multi({ ['orders/' + k + '/items/' + d.ik]: null }).catch(writeErr);
      delete o.items[d.ik];
      renderPanel();
      renderList();
      return;
    }
    const r = await ask(
      'Cancelar ' + i.name,
      [
        {
          id: 'r',
          label: 'Motivo',
          type: 'select',
          value: 'Error de registro',
          options: ['Error de registro', 'Cambio de producto', 'Cliente se arrepintió', 'Producto agotado', 'Otro'].map(
            (x) => [x, x],
          ),
        },
      ],
      'Cancelar producto',
      false,
      'Volver', // "Cancelar" junto a "Cancelar producto" era ambiguo (QA #13)
    );
    if (r) {
      DB.multi({
        ['orders/' + k + '/items/' + d.ik + '/canceled']: true,
        ['orders/' + k + '/items/' + d.ik + '/reason']: r.r,
        ['orders/' + k + '/items/' + d.ik + '/cby']: me().name,
        ...cancelInTickets(S.tickets, d.ik),
      }).catch(writeErr);
      // aviso impreso para cocina: aquí o en la estación de impresión
      const lp = localPrint();
      const vk = DB.key('tickets');
      const vt: Ticket = {
        kind: 'void',
        ok: k as string,
        num: o.num,
        where: whereOf(o),
        people: o.people || null,
        ts: Date.now(),
        status: 'entregado',
        by: me().name,
        note: '',
        items: [{ qty: i.qty, name: i.name, note: '', ext: arr(i.ext).map((e) => e.n), reason: r.r }],
        printed: lp ? Date.now() : 0,
      };
      DB.multi({ ['tickets/' + vk]: vt }).catch(writeErr);
      if (lp) printTicket(cancelHTML(o, i, r.r));
    }
  },
  send: ({ k }) => {
    if (k) sendComanda(k);
  },
  pagando: ({ k, o }) => {
    if (!o || !k) return;
    {
      const ns = o.status === 'pagando' ? 'en_curso' : 'pagando';
      DB.multi({
        ['orders/' + k + '/status']: ns,
        ['orders/' + k + '/payTs']: ns === 'pagando' ? Date.now() : null,
      }).catch(writeErr);
      if (ns === 'pagando') {
        if (oItems(o).some((i) => !i.sent && !i.canceled)) sendComanda(k);
        printDoc('pre', k, o);
        toast('Precuenta impresa · estado Pagando');
      }
    }
  },
  recmd: ({ k, o }) => {
    if (o && k) reprintComanda(k, o);
  },
  precuenta: ({ k, o }) => {
    if (o && k) printDoc(open(o) ? 'pre' : 'rec', k, o);
  },
  editinfo: async ({ k, o }) => {
    if (!o) return;
    const c = o.client || {};
    const f: AskField[] =
      o.type === 'mesa'
        ? [
            { id: 'people', label: 'Personas', type: 'number', value: o.people || 1, num: true },
            { id: 'note', label: 'Comentario', value: o.note || '' },
          ]
        : [
            { id: 'name', label: 'Nombre', value: c.name || '' },
            { id: 'phone', label: 'Teléfono', value: c.phone || '' },
            ...(o.type === 'delivery'
              ? [
                  { id: 'street', label: 'Calle', value: c.street || '' },
                  { id: 'number', label: 'Número', value: c.number || '' },
                  { id: 'apt', label: 'Depto', value: c.apt || '' },
                  { id: 'hood', label: 'Barrio', value: c.hood || '' },
                  {
                    id: 'zone',
                    label: 'Zona de envío',
                    type: 'select',
                    value: (arr(S.cfg.zones).find((z) => z.name === o.zone) || {}).id || '__manual',
                    options: [
                      ...arr(S.cfg.zones).map((z): [string, string] => [
                        z.id,
                        z.name + ' · ' + (z.fee ? money(z.fee) : 'Gratis'),
                      ]),
                      ['__manual', 'Otro monto (usar el valor de abajo)'],
                    ] as [string, string][],
                  },
                  { id: 'fee', label: 'Costo de envío (si es otro monto)', value: o.fee || '', num: true },
                ]
              : []),
            { id: 'note', label: 'Comentario', value: o.note || '' },
          ];
    const r = await ask('Editar pedido', f, 'Guardar');
    if (!r) return;
    const w: Dict<unknown> = { ['orders/' + k + '/note']: r.note || '' };
    if (o.type === 'mesa') w['orders/' + k + '/people'] = Math.max(1, +r.people || 1);
    else {
      const { note, fee, zone, ...cl } = r;
      w['orders/' + k + '/client'] = { ...c, ...cl };
      if (o.type === 'delivery') {
        const z = arr(S.cfg.zones).find((x) => x.id === zone);
        const manual = String(fee ?? '').trim() ? parseCLP(fee) : 0;
        if (!z && Number.isNaN(manual)) return toast('Costo de envío inválido: escribe solo números');
        w['orders/' + k + '/fee'] = z ? +z.fee || 0 : manual;
        w['orders/' + k + '/zone'] = z ? z.name : 'Otro monto';
      }
    }
    DB.multi(w).catch(writeErr);
  },
  disc: async ({ k, o }) => {
    if (!o) return;
    const r = await ask(
      'Aplicar descuento',
      [
        {
          id: 'p',
          label: 'Descuento %',
          type: 'select',
          value: String(o.disc || 0),
          options: [0, 5, 10, 15, 20, 25, 30, 50, 100].map((x) => [String(x), x ? x + ' %' : 'Sin descuento']),
        },
      ],
      'Aplicar',
    );
    if (!r || blockedBelowPaid(o, { ...o, disc: +r.p })) return;
    DB.multi({ ['orders/' + k + '/disc']: +r.p }).catch(writeErr);
  },
  dst: ({ d, k, o }) => {
    if (o) {
      DB.multi({ ['orders/' + k + '/dstatus']: d.v }).catch(writeErr);
      toast(d.v === 'enviado' ? 'Pedido enviado' : 'Pedido entregado');
    }
  },
  delempty: async ({ k, o }) => {
    if (o && !oItems(o).length && (await confirmBox('¿Eliminar este pedido vacío?', 'Eliminar', true))) {
      DB.multi({ ['orders/' + k]: null }).catch(writeErr);
      S.sel = null;
      render();
    }
  },
};
