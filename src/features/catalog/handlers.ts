import { S } from '../../core/state';
import type { MenuItem } from '../../core/types';
import type { Handlers } from '../../ui/actions';
import { closeModal } from '../../ui/modal';
import { addItems } from '../orders/actions';
import { C, openCatalog, renderCatalog } from './catalog';

/** Acciones data-act de catalog. */
export const handlers: Handlers = {
  catalog: () => {
    openCatalog();
  },
  ccat: ({ d }) => {
    C.cat = d.v;
    renderCatalog();
  },
  cpick: ({ d }) => {
    C.pick[d.id] = (C.pick[d.id] || 0) + 1;
    renderCatalog();
  },
  cunpick: ({ d }) => {
    if (--C.pick[d.id] <= 0) delete C.pick[d.id];
    renderCatalog();
  },
  ccont: ({ k }) => {
    const list = Object.entries(C.pick)
      .map(([id, qty]) => ({ m: S.cfg.menu.find((x) => String(x.id) === id), qty }))
      .filter((x): x is { m: MenuItem; qty: number } => !!x.m);
    closeModal();
    if (k) addItems(k, list);
  },
};
