import { $ } from '../../core/utils';
import type { Handlers } from '../../ui/actions';
import { EX, openExtras, renderExtras, saveExtras } from './extras';

/** Acciones data-act de extras. */
export const handlers: Handlers = {
  ext: ({ d, k }) => {
    if (k) openExtras(k, d.ik);
  },
  extt: ({ d }) => {
    EX.sel[d.v] = !EX.sel[d.v];
    {
      const qv = $('#exq') && $('#exq').value;
      renderExtras();
      if (qv && $('#exq')) $('#exq').value = qv;
    }
  },
  exok: () => {
    saveExtras();
  },
};
