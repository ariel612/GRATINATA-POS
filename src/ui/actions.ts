import { fb } from '../data/firebase';
import { S, me } from '../core/state';
import { toast } from '../core/toast';
import { $, arr, dayStr, errMsg, esc, money, sha, withTO } from '../core/utils';
import type { El } from '../core/utils';
import type { Dict, MenuItem, Order, OrderType, Role } from '../core/types';
import type { AskField } from './modal';
import { DB, writeErr } from '../data/db';
import { phoneWA, zoneName } from '../domain/customers';
import { mesaOrder, oItems, open, total } from '../domain/orders';
import { canEdit, isAdmin, subsFor } from '../domain/permissions';
import { filtered } from '../domain/stats';
import { C, openCatalog, renderCatalog } from '../features/catalog/catalog';
import { fillCustomer, newRider, openWA, saveCustomer, waText } from '../features/clientes/clientes';
import { P, addPay, finishClose, openClose, renderClose } from '../features/cobro/cobro';
import { EX, openExtras, renderExtras, saveExtras } from '../features/extras/extras';
import { H, HT, hFiltered, hLoad } from '../features/fudo/fudo';
import { logout, tryPin } from '../features/login/session';
import { addTable } from '../features/mesas/editor';
import { addItems, createOrder, sendComanda } from '../features/orders/actions';
import { selOrder } from '../features/panel/view';
import { saveCfg, saveMenu } from '../features/productos/productos';
import { SP, openSplit, renderSplit, splitGo } from '../features/split/split';
import { saveUsers } from '../features/usuarios/usuarios';
import { doCierre } from '../features/ventas/cierre';
import { csvOf, download } from '../features/ventas/export';
import { dropDraft } from './drafts';
import { ask, closeModal, confirmBox } from './modal';
import { kitchenHTML, printTicket, receiptHTML } from './print';
import { render, renderList, renderPanel } from './render';

/**
 * Atributos data-* del elemento clicado. Los botones los genera el propio render,
 * así que cada acción puede contar con los atributos que su plantilla escribe.
 */
export type ActData = Record<string, string>;

/** Despacha una acción `data-act` (clics en toda la app). */
export async function act(a: string, d: ActData, el?: El): Promise<void> {
  const k = S.sel?.k;
  const o = k ? S.orders[k] : undefined;
  switch (a) {
    case 'pin': {
      const v = d.v;
      if (v === 'C') S.pin = '';
      else if (v === '⌫') S.pin = S.pin.slice(0, -1);
      else if (S.pin.length < 4) S.pin += v;
      render();
      if (S.pin.length === 4) tryPin();
      break;
    }
    case 'logout':
      if (await confirmBox('¿Cerrar sesión de ' + esc(me().name) + '?', 'Salir')) logout();
      break;
    case 'mod':
      S.mod = d.v;
      S.sub = subsFor(d.v)[0][0];
      S.sel = null;
      S.vsel = null;
      S.edit = false;
      render();
      break;
    case 'sub':
      S.sub = d.v;
      S.sel = null;
      S.vsel = null;
      S.edit = false;
      if (d.v === 'cierres') S.hist = null;
      render();
      break;
    case 'newo':
      S.sel = { kind: 'new', type: d.v as OrderType };
      render();
      setTimeout(() => {
        const i = $('#R input[name=name]');
        i?.focus();
      }, 30);
      break;
    case 'reload':
      location.reload();
      break;
    case 'desel':
      S.sel = null;
      render();
      break;
    case 'cancelnew':
      if (S.sel?.type) dropDraft(S.sel.type);
      S.sel = null;
      render();
      break;
    case 'selo':
      selOrder(d.k);
      break;
    case 'zone':
      S.zone = d.v;
      S.sel = null;
      render();
      break;
    case 'tmenu':
      if (!isAdmin()) return toast('Solo un administrador puede configurar mesas');
      if (!canEdit()) break;
      S.edit = !S.edit;
      S.sel = null;
      render();
      break;
    case 'addtbl':
      addTable(d.v);
      break;
    case 'addzone': {
      const r = await ask('Nueva sala', [{ id: 'z', label: 'Nombre' }], 'Crear');
      if (r && r.z.trim()) {
        S.zone = r.z.trim();
        addTable('sq');
      }
      break;
    }
    case 'tbl': {
      if (S.edit) break;
      const mo = mesaOrder(d.id);
      S.sel = mo ? { kind: 'order', k: mo.k, mesa: d.id } : { kind: 'opentable', mesa: d.id };
      render();
      break;
    }
    case 'catalog':
      openCatalog();
      break;
    case 'ccat':
      C.cat = d.v;
      renderCatalog();
      break;
    case 'cpick':
      C.pick[d.id] = (C.pick[d.id] || 0) + 1;
      renderCatalog();
      break;
    case 'cunpick':
      if (--C.pick[d.id] <= 0) delete C.pick[d.id];
      renderCatalog();
      break;
    case 'ccont': {
      const list = Object.entries(C.pick)
        .map(([id, qty]) => ({ m: S.cfg.menu.find((x) => String(x.id) === id), qty }))
        .filter((x): x is { m: MenuItem; qty: number } => !!x.m);
      closeModal();
      if (k) addItems(k, list);
      break;
    }
    case 'fav':
    case 'sug': {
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
      break;
    }
    case 'item': {
      if (!o || !open(o)) break;
      const i = o.items[d.ik];
      if (!i || i.paid) break;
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
        break;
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
        DB.multi(
          q
            ? {
                ['orders/' + k + '/items/' + d.ik + '/qty']: q,
                ['orders/' + k + '/items/' + d.ik + '/note']: r.n.trim(),
              }
            : { ['orders/' + k + '/items/' + d.ik]: null },
        ).catch(writeErr);
      }
      break;
    }
    case 'cxi': {
      if (!o) break;
      const i = o.items[d.ik];
      if (!i || i.paid) break;
      if (!i.sent) {
        DB.multi({ ['orders/' + k + '/items/' + d.ik]: null }).catch(writeErr);
        delete o.items[d.ik];
        renderPanel();
        renderList();
        break;
      }
      const r = await ask(
        'Cancelar ' + i.name,
        [
          {
            id: 'r',
            label: 'Motivo',
            type: 'select',
            value: 'Error de registro',
            options: [
              'Error de registro',
              'Cambio de producto',
              'Cliente se arrepintió',
              'Producto agotado',
              'Otro',
            ].map((x) => [x, x]),
          },
        ],
        'Cancelar producto',
      );
      if (r) {
        DB.multi({
          ['orders/' + k + '/items/' + d.ik + '/canceled']: true,
          ['orders/' + k + '/items/' + d.ik + '/reason']: r.r,
          ['orders/' + k + '/items/' + d.ik + '/cby']: me().name,
        }).catch(writeErr);
      }
      break;
    }
    case 'send':
      if (k) sendComanda(k);
      break;
    case 'pagando':
      if (!o || !k) break;
      {
        const ns = o.status === 'pagando' ? 'en_curso' : 'pagando';
        DB.multi({ ['orders/' + k + '/status']: ns }).catch(writeErr);
        if (ns === 'pagando') {
          if (oItems(o).some((i) => !i.sent && !i.canceled)) sendComanda(k);
          printTicket(receiptHTML(o, true));
          toast('Precuenta impresa · estado Pagando');
        }
      }
      break;
    case 'precuenta':
      if (o) printTicket(receiptHTML(o, open(o)));
      break;
    case 'editinfo': {
      if (!o) break;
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
      if (!r) break;
      const w: Dict<unknown> = { ['orders/' + k + '/note']: r.note || '' };
      if (o.type === 'mesa') w['orders/' + k + '/people'] = Math.max(1, +r.people || 1);
      else {
        const { note, fee, zone, ...cl } = r;
        w['orders/' + k + '/client'] = { ...c, ...cl };
        if (o.type === 'delivery') {
          const z = arr(S.cfg.zones).find((x) => x.id === zone);
          w['orders/' + k + '/fee'] = z ? +z.fee || 0 : Math.max(0, +String(fee || 0).replace(/\D/g, '') || 0);
          w['orders/' + k + '/zone'] = z ? z.name : 'Otro monto';
        }
      }
      DB.multi(w).catch(writeErr);
      break;
    }
    case 'disc': {
      if (!o) break;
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
      if (r) DB.multi({ ['orders/' + k + '/disc']: +r.p }).catch(writeErr);
      break;
    }
    case 'close':
      if (k) openClose(k);
      break;
    case 'split':
      openSplit();
      break;
    case 'paidnow':
      if (k && o) {
        openClose(k);
        P.m = 'Transferencia';
        P.tipMode = '0';
        renderClose();
        $('#modal .mh span').textContent = 'Registrar pago · Pedido #' + o.num;
      }
      break;
    case 'wa': {
      if (!o) break;
      const r = arr(S.cfg.riders).find((x) => x.id === o.rider);
      if (!r) break;
      openWA(r.phone || '', waText(o));
      if (o.dstatus === 'prep') {
        DB.multi({ ['orders/' + k + '/dstatus']: 'enviado', ['orders/' + k + '/sentTs']: Date.now() }).catch(writeErr);
        toast('Pedido marcado como Enviado');
      }
      break;
    }
    case 'csel':
      fillCustomer(d.k);
      break;
    case 'addrider':
      if (await newRider()) render();
      break;
    case 'edrider': {
      const rd = arr(S.cfg.riders).find((x) => x.id === d.id);
      if (!rd) break;
      const r = await ask(
        'Editar repartidor',
        [
          { id: 'n', label: 'Nombre', value: rd.name },
          { id: 'p', label: 'WhatsApp', value: rd.phone },
        ],
        'Guardar',
      );
      if (!r) break;
      if (phoneWA(r.p).length < 11) return toast('Revisa el número');
      rd.name = r.n.trim() || rd.name;
      rd.phone = r.p.trim();
      saveCfg('riders');
      render();
      break;
    }
    case 'delrider': {
      const rd = arr(S.cfg.riders).find((x) => x.id === d.id);
      if (!rd) break;
      if (await confirmBox('¿Eliminar a <b>' + esc(rd.name) + '</b>?', 'Eliminar', true)) {
        S.cfg.riders = arr(S.cfg.riders).filter((x) => x.id !== d.id);
        saveCfg('riders');
        render();
      }
      break;
    }
    case 'addzone2': {
      const r = await ask(
        'Nueva zona de envío',
        [
          { id: 'n', label: 'Nombre (ej: Los Laureles, Sector Huinganal)' },
          { id: 'p', label: 'Costo de envío (0 = gratis)', num: true },
        ],
        'Agregar',
      );
      if (!r || !r.n.trim()) break;
      if (!canEdit()) break;
      S.cfg.zones = [
        ...arr(S.cfg.zones),
        {
          id: 'z' + Date.now().toString(36),
          name: r.n.trim(),
          fee: Math.max(0, Math.round(+String(r.p).replace(/\D/g, '') || 0)),
        },
      ];
      saveCfg('zones');
      render();
      break;
    }
    case 'delzone': {
      const z = arr(S.cfg.zones)[+d.i];
      if (z && (await confirmBox('¿Eliminar la zona <b>' + esc(z.name) + '</b>?', 'Eliminar', true))) {
        S.cfg.zones = arr(S.cfg.zones).filter((_, i) => i !== +d.i);
        saveCfg('zones');
        render();
      }
      break;
    }
    case 'addgrp':
    case 'edgrp': {
      const cats = [...new Set(S.cfg.menu.map((m) => m.cat))];
      const g = a === 'edgrp' ? S.cfg.mods[+d.i] : { id: 'g' + Date.now().toString(36), name: '', cats: [], items: [] };
      const r = await ask(
        a === 'edgrp' ? 'Editar grupo' : 'Nuevo grupo de extras',
        [
          { id: 'n', label: 'Nombre', value: g.name },
          {
            id: 'c',
            label: 'Categorías donde se ofrece (separadas por coma)',
            value: arr(g.cats).join(', '),
            ph: cats.slice(0, 3).join(', '),
          },
        ],
        'Guardar',
        a === 'edgrp',
      );
      if (!r) break;
      if (r.__del) {
        S.cfg.mods = S.cfg.mods.filter((x) => x !== g);
      } else {
        g.name = r.n.trim() || 'Extras';
        g.cats = r.c
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (a === 'addgrp') S.cfg.mods = [...arr(S.cfg.mods), g];
      }
      saveCfg('mods');
      render();
      break;
    }
    case 'addmi': {
      const r = await ask(
        'Nuevo extra',
        [
          { id: 'n', label: 'Nombre' },
          { id: 'p', label: 'Precio', num: true },
        ],
        'Agregar',
      );
      if (!r || !r.n.trim()) break;
      const g = S.cfg.mods[+d.i];
      g.items = [...arr(g.items), { n: r.n.trim(), p: Math.max(0, Math.round(+String(r.p).replace(/\D/g, '') || 0)) }];
      saveCfg('mods');
      render();
      break;
    }
    case 'delmi': {
      const g = S.cfg.mods[+d.i];
      g.items = arr(g.items).filter((_, i) => i !== +d.e);
      saveCfg('mods');
      render();
      break;
    }
    case 'ext':
      if (k) openExtras(k, d.ik);
      break;
    case 'extt':
      EX.sel[d.v] = !EX.sel[d.v];
      {
        const qv = $('#exq') && $('#exq').value;
        renderExtras();
        if (qv && $('#exq')) $('#exq').value = qv;
      }
      break;
    case 'exok':
      saveExtras();
      break;
    case 'spm':
      SP.mode = d.v as 'items' | 'eq';
      renderSplit();
      break;
    case 'spq': {
      const it = o && o.items[d.ik];
      if (!it) break;
      SP.sel[d.ik] = Math.max(0, Math.min(it.qty, (SP.sel[d.ik] || 0) + +d.v));
      renderSplit();
      break;
    }
    case 'spall': {
      const it = o && o.items[d.ik];
      if (it) {
        SP.sel[d.ik] = SP.sel[d.ik] === it.qty ? 0 : it.qty;
        renderSplit();
      }
      break;
    }
    case 'spgo':
      splitGo();
      break;
    case 'cpm':
      P.m = d.v;
      P.amt = '';
      renderClose();
      break;
    case 'cpq':
      P.amt = String(d.v);
      addPay();
      break;
    case 'cpadd':
      addPay();
      break;
    case 'cpdel':
      P.pays.splice(+d.i, 1);
      renderClose();
      break;
    case 'cpok':
      finishClose();
      break;
    case 'tipm':
      P.tipMode = d.v;
      renderClose();
      if (d.v === 'otro') {
        const i = $('#tipv');
        i?.focus();
      }
      break;
    case 'dst':
      if (o) {
        DB.multi({ ['orders/' + k + '/dstatus']: d.v }).catch(writeErr);
        toast(d.v === 'enviado' ? 'Pedido enviado' : 'Pedido entregado');
      }
      break;
    case 'delempty':
      if (o && !oItems(o).length && (await confirmBox('¿Eliminar este pedido vacío?', 'Eliminar', true))) {
        DB.multi({ ['orders/' + k]: null }).catch(writeErr);
        S.sel = null;
        render();
      }
      break;
    case 'tst':
      DB.multi({ ['tickets/' + d.k + '/status']: d.v }).catch(writeErr);
      break;
    case 'treprint': {
      const t = S.tickets[d.k];
      if (t) printTicket(kitchenHTML(t));
      break;
    }
    case 'vsel':
      S.vsel = d.k;
      render();
      break;
    case 'vdesel':
      S.vsel = null;
      render();
      break;
    case 'vprint': {
      const vo = S.vsel ? S.orders[S.vsel] : undefined;
      if (vo) printTicket(receiptHTML(vo, open(vo)));
      break;
    }
    case 'void': {
      const vo = S.orders[d.k];
      if (
        vo &&
        (await confirmBox(`¿Anular la venta <b>#${esc(vo.num)}</b> por ${money(total(vo))}?`, 'Anular', true))
      ) {
        DB.multi({
          ['orders/' + d.k + '/void']: true,
          ['orders/' + d.k + '/voidBy']: me().name,
          ['orders/' + d.k + '/voidTs']: Date.now(),
        }).catch(writeErr);
        toast('Venta anulada');
      }
      break;
    }
    case 'csv':
      download('ventas_' + S.f.from + '_' + S.f.to + '.csv', csvOf(filtered().reverse()));
      break;
    case 'cierre':
      doCierre();
      break;
    case 'backup': {
      if (!isAdmin()) break;
      if (S.mode !== 'firebase' || !S.conn) return toast('El respaldo necesita internet', 4000);
      toast('Preparando respaldo…', 4000);
      try {
        const v = await withTO(
          new Promise((ok, no) => fb().D.onValue(fb().D.ref(fb().db), (x) => ok(x.val()), no, { onlyOnce: true })),
          90000,
        );
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([JSON.stringify(v)], { type: 'application/json' }));
        a.download = 'respaldo_gratinata_' + dayStr(Date.now()) + '.json';
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      } catch (e) {
        toast('No se pudo descargar: ' + errMsg(e), 5000);
      }
      break;
    }
    case 'hsel':
      S.histSel = d.k;
      render();
      break;
    case 'hcsv': {
      try {
        const v = await DB.get('closing_orders/' + d.k);
        const list = Object.values((v || {}) as Dict<Order>).sort((a, b) => a.ts - b.ts);
        download('cierre_' + d.k + '.csv', csvOf(list));
      } catch (e) {
        toast('No se pudo leer: ' + errMsg(e));
      }
      break;
    }
    case 'hretry':
      if (H.year) hLoad(H.year);
      break;
    case 'hsel2':
      H.sel = +d.v;
      renderPanel();
      document.querySelectorAll('#L tr.sel').forEach((x) => x.classList.remove('sel'));
      el?.classList.add('sel');
      break;
    case 'hdesel':
      H.sel = null;
      renderPanel();
      break;
    case 'hmore':
      H.lim += 300;
      render();
      break;
    case 'hcsvf': {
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
      break;
    }
    case 'pcat':
      S.pcat = d.v;
      S.pq = '';
      render();
      break;
    case 'addprod': {
      const cats = [...new Set(S.cfg.menu.map((m) => m.cat))];
      const r = await ask(
        'Nuevo producto',
        [
          { id: 'n', label: 'Nombre' },
          {
            id: 'c',
            label: 'Categoría',
            type: 'select',
            value: S.pcat || cats[0],
            options: [...cats.map((c): [string, string] => [c, c]), ['__new', '+ Nueva categoría…']],
          },
          { id: 'nc', label: 'Nueva categoría (si corresponde)' },
          { id: 'p', label: 'Precio', num: true },
        ],
        'Crear',
      );
      if (!r) break;
      const cat = r.c === '__new' ? r.nc.trim() : r.c;
      const p = Math.round(+String(r.p).replace(/\D/g, ''));
      if (!r.n.trim() || !cat || !(p >= 0)) return toast('Completa nombre, categoría y precio');
      if (!canEdit()) break;
      S.cfg.menu = [
        ...S.cfg.menu,
        {
          id: Math.max(0, ...S.cfg.menu.map((m) => m.id)) + 1,
          cat,
          name: r.n.trim(),
          price: p,
          out: false,
          fav: false,
        },
      ];
      saveMenu();
      render();
      break;
    }
    case 'delprod': {
      const m = S.cfg.menu.find((x) => String(x.id) === d.id);
      if (m && (await confirmBox('¿Eliminar <b>' + esc(m.name) + '</b>?', 'Eliminar', true))) {
        S.cfg.menu = S.cfg.menu.filter((x) => String(x.id) !== d.id);
        saveMenu();
        render();
      }
      break;
    }
    case 'adduser': {
      const r = await ask(
        'Nuevo usuario',
        [
          { id: 'n', label: 'Nombre' },
          {
            id: 'r',
            label: 'Rol',
            type: 'select',
            value: 'caja',
            options: [
              ['caja', 'Caja / garzón'],
              ['cocina', 'Cocina'],
              ['admin', 'Administrador'],
            ],
          },
          { id: 'p', label: 'PIN (4 dígitos)', pin: true },
        ],
        'Crear',
      );
      if (!r) break;
      if (!r.n.trim() || !/^\d{4}$/.test(r.p)) return toast('Nombre y PIN de 4 dígitos');
      const id = 'u' + Date.now().toString(36);
      S.cfg.users = [...S.cfg.users, { id, name: r.n.trim(), role: r.r as Role, h: await sha(r.p + ':' + id) }];
      if (saveUsers()) render();
      break;
    }
    case 'userpin': {
      const u = S.cfg.users.find((x) => x.id === d.id);
      if (!u) break;
      const r = await ask('Nuevo PIN de ' + u.name, [{ id: 'p', label: 'PIN (4 dígitos)', pin: true }], 'Guardar');
      if (!r) break;
      if (!/^\d{4}$/.test(r.p)) return toast('El PIN debe tener 4 dígitos');
      u.h = await sha(r.p + ':' + u.id);
      if (saveUsers()) toast('PIN actualizado');
      break;
    }
    case 'deluser': {
      const u = S.cfg.users.find((x) => x.id === d.id);
      if (!u) break;
      if (u.id === me().id) return toast('No puedes eliminarte a ti mismo');
      if (await confirmBox('¿Eliminar a <b>' + esc(u.name) + '</b>?', 'Eliminar', true)) {
        S.cfg.users = S.cfg.users.filter((x) => x.id !== u.id);
        if (saveUsers()) render();
      }
      break;
    }
  }
}
/** Envío de formularios de la app (abrir mesa, nuevo pedido). */
export async function submitForm(f: HTMLFormElement): Promise<void> {
  const d = Object.fromEntries(new FormData(f)) as Record<string, string>;
  if (f.dataset.form === 'opentable') {
    const id = S.sel?.mesa;
    if (!id) return;
    const mo = mesaOrder(id);
    if (mo) return selOrder(mo.k);
    const k = await createOrder('mesa', { mesa: id, people: Math.max(1, +d.people || 1), note: d.note || '' });
    if (k) {
      S.sel = { kind: 'order', k, mesa: id };
      render();
    }
  }
  if (f.dataset.form === 'new') {
    const t = f.dataset.type as OrderType;
    const client = { name: d.name.trim(), phone: d.phone.trim() };
    if (t === 'delivery')
      Object.assign(client, {
        street: d.street.trim(),
        number: d.number.trim(),
        apt: d.apt.trim(),
        hood: d.hood.trim(),
      });
    const k = await createOrder(t, {
      client,
      note: d.note || '',
      fee: t === 'delivery' ? Math.max(0, +String(d.fee || 0).replace(/\D/g, '') || 0) : 0,
      rider: d.rider || null,
      zone: t === 'delivery' ? zoneName(d.zone) : null,
    });
    saveCustomer(
      client,
      t === 'delivery' ? Math.max(0, +String(d.fee || 0).replace(/\D/g, '') || 0) : null,
      d.zone && d.zone !== '__manual' ? d.zone : null,
    );
    if (k) {
      dropDraft(t);
      S.sel = { kind: 'order', k };
      render();
      setTimeout(() => {
        const i = $('#ps');
        i?.focus();
      }, 30);
    }
  }
}
