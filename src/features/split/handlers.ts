import type { Handlers } from '../../ui/actions';
import { SP, openSplit, renderSplit, splitGo } from './split';

/** Acciones data-act de split. */
export const handlers: Handlers = {
  split: () => {
    openSplit();
  },
  spm: ({ d }) => {
    SP.mode = d.v as 'items' | 'eq';
    renderSplit();
  },
  spq: ({ d, o }) => {
    const it = o && o.items[d.ik];
    if (!it) return;
    SP.sel[d.ik] = Math.max(0, Math.min(it.qty, (SP.sel[d.ik] || 0) + +d.v));
    renderSplit();
  },
  spall: ({ d, o }) => {
    const it = o && o.items[d.ik];
    if (it) {
      SP.sel[d.ik] = SP.sel[d.ik] === it.qty ? 0 : it.qty;
      renderSplit();
    }
  },
  spgo: () => {
    splitGo();
  },
};
