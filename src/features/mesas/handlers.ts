import { S } from '../../core/state';
import { toast } from '../../core/toast';
import { mesaOrder } from '../../domain/orders';
import { canEdit, isAdmin } from '../../domain/permissions';
import type { Handlers } from '../../ui/actions';
import { ask } from '../../ui/modal';
import { render } from '../../ui/render';
import { addTable } from './editor';
import { moveTo, openMove } from './move';

/** Acciones data-act de mesas. */
export const handlers: Handlers = {
  zone: ({ d }) => {
    S.zone = d.v;
    S.sel = null;
    render();
  },
  tmenu: () => {
    if (!isAdmin()) return toast('Solo un administrador puede configurar mesas');
    if (!canEdit()) return;
    S.edit = !S.edit;
    S.sel = null;
    render();
  },
  addtbl: ({ d }) => {
    addTable(d.v);
  },
  addzone: async () => {
    const r = await ask('Nueva sala', [{ id: 'z', label: 'Nombre' }], 'Crear');
    if (r && r.z.trim()) {
      S.zone = r.z.trim();
      addTable('sq');
    }
  },
  movetbl: ({ k }) => {
    if (k) openMove(k);
  },
  mvto: ({ d, k }) => {
    if (k) return moveTo(k, d.id);
  },
  tbl: ({ d }) => {
    if (S.edit) return;
    const mo = mesaOrder(d.id);
    S.sel = mo ? { kind: 'order', k: mo.k, mesa: d.id } : { kind: 'opentable', mesa: d.id };
    render();
  },
};
