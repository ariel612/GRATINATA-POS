import { pinOwner } from '../../domain/users';
import { S, me } from '../../core/state';
import { toast } from '../../core/toast';
import type { Role } from '../../core/types';
import { clean, errMsg, esc, sha, withTO } from '../../core/utils';
import { CFG } from '../../config/defaults';
import { RT } from '../../core/runtime';
import { DB, deviceTag, writeErr } from '../../data/db';
import { fb } from '../../data/firebase';
import { OFF } from '../../data/offline';
import { PRAC } from '../../data/practice';
import { canEdit } from '../../domain/permissions';
import { saveCfg } from '../productos/productos';
import type { Handlers } from '../../ui/actions';
import { ask, confirmBox } from '../../ui/modal';
import { render } from '../../ui/render';
import { saveUsers } from './usuarios';

/** Acciones data-act de usuarios. */
export const handlers: Handlers = {
  adduser: async () => {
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
    if (!r) return;
    if (!r.n.trim() || !/^\d{4}$/.test(r.p)) return toast('Nombre y PIN de 4 dígitos');
    const dup = await pinOwner(S.cfg.users, r.p);
    if (dup) return toast('Ese PIN ya lo usa ' + dup.name + ': elige otro');
    const id = 'u' + Date.now().toString(36);
    S.cfg.users = [...S.cfg.users, { id, name: r.n.trim(), role: r.r as Role, h: await sha(r.p + ':' + id) }];
    if (saveUsers()) render();
  },
  userpin: async ({ d }) => {
    const u = S.cfg.users.find((x) => x.id === d.id);
    if (!u) return;
    const r = await ask('Nuevo PIN de ' + u.name, [{ id: 'p', label: 'PIN (4 dígitos)', pin: true }], 'Guardar');
    if (!r) return;
    if (!/^\d{4}$/.test(r.p)) return toast('El PIN debe tener 4 dígitos');
    const dup = await pinOwner(S.cfg.users, r.p, u.id);
    if (dup) return toast('Ese PIN ya lo usa ' + dup.name + ': elige otro');
    u.h = await sha(r.p + ':' + u.id);
    if (saveUsers()) toast('PIN actualizado');
  },
  ston: async () => {
    if (!canEdit()) return;
    const r = await ask(
      'Estación de impresión',
      [{ id: 'n', label: 'Nombre de este equipo', value: 'PC del local' }],
      'Usar como estación',
    );
    if (!r) return;
    localStorage.gpos_station = '1';
    S.cfg.station = { dev: deviceTag(), name: r.n.trim() || 'PC del local', ts: Date.now() };
    saveCfg('station');
    toast('Este equipo imprimirá todo lo que llegue', 3500);
    render();
  },
  stoff: () => {
    localStorage.removeItem('gpos_station');
    S.cfg.station = null;
    saveCfg('station');
    render();
  },
  pracon: async () => {
    if (
      !(await confirmBox(
        '¿Activar el <b>modo práctica</b> en este equipo? Verás una base de datos separada, sin las ventas reales.',
        'Activar',
      ))
    )
      return;
    if (RT.FB && OFF.online) {
      try {
        const r = fb().D.ref(fb().db, 'practica/' + CFG);
        const ex = await withTO(fb().D.get(r), 8000);
        if (!ex.exists()) await withTO(fb().D.set(r, clean({ ...S.cfg, station: null })), 8000);
      } catch (e) {
        return toast('No se pudo preparar la práctica: ' + errMsg(e), 5000);
      }
    }
    localStorage.gpos_prac = '1';
    location.reload();
  },
  pracoff: () => {
    localStorage.removeItem('gpos_prac');
    location.reload();
  },
  pracwipe: async () => {
    if (!PRAC) return;
    if (
      !(await confirmBox(
        '¿Borrar todos los pedidos, comandas, clientes y cierres de <b>práctica</b>? Las ventas reales no se tocan.',
        'Borrar práctica',
        true,
      ))
    )
      return;
    DB.multi({
      orders: null,
      tickets: null,
      customers: null,
      closings: null,
      closing_orders: null,
      pedidos_web: null,
      counter: 0,
    }).catch(writeErr);
    toast('Práctica limpia');
  },
  deluser: async ({ d }) => {
    const u = S.cfg.users.find((x) => x.id === d.id);
    if (!u) return;
    if (u.id === me().id) return toast('No puedes eliminarte a ti mismo');
    if (await confirmBox('¿Eliminar a <b>' + esc(u.name) + '</b>?', 'Eliminar', true)) {
      S.cfg.users = S.cfg.users.filter((x) => x.id !== u.id);
      if (saveUsers()) render();
    }
  },
};
