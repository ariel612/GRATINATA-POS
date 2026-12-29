import { pinOwner } from '../../domain/users';
import { S, me } from '../../core/state';
import { toast } from '../../core/toast';
import type { Role } from '../../core/types';
import { esc, sha } from '../../core/utils';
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
