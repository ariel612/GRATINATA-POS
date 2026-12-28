import { S } from '../../core/state';
import { subsFor } from '../../domain/permissions';
import type { Handlers } from '../../ui/actions';
import { render } from '../../ui/render';

/** Acciones data-act de nav. */
export const handlers: Handlers = {
  mod: ({ d }) => {
    S.mod = d.v;
    S.sub = subsFor(d.v)[0][0];
    S.sel = null;
    S.vsel = null;
    S.edit = false;
    render();
  },
  sub: ({ d }) => {
    S.sub = d.v;
    S.sel = null;
    S.vsel = null;
    S.edit = false;
    if (d.v === 'cierres') S.hist = null;
    render();
  },
  reload: () => {
    location.reload();
  },
  desel: () => {
    S.sel = null;
    render();
  },
};
