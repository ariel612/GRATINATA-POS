import { S, me } from '../../core/state';
import { esc } from '../../core/utils';
import type { Handlers } from '../../ui/actions';
import { confirmBox } from '../../ui/modal';
import { render } from '../../ui/render';
import { logout, tryPin } from './session';

/** Acciones data-act de login. */
export const handlers: Handlers = {
  pin: ({ d }) => {
    const v = d.v;
    if (v === 'C') S.pin = '';
    else if (v === '⌫') S.pin = S.pin.slice(0, -1);
    else if (S.pin.length < 4) S.pin += v;
    render();
    if (S.pin.length === 4) tryPin();
  },
  logout: async () => {
    if (await confirmBox('¿Cerrar sesión de ' + esc(me().name) + '?', 'Salir')) logout();
  },
};
