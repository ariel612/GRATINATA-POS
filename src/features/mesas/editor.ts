import { CFG } from '../../config/defaults';
import { S } from '../../core/state';
import { toast } from '../../core/toast';
import { DB, writeErr } from '../../data/db';
import { mesaOrder } from '../../domain/orders';
import { canEdit } from '../../domain/permissions';
import { ask } from '../../ui/modal';
import { render } from '../../ui/render';
import { CFGK } from '../../data/practice';

export function saveTables(): void {
  localStorage[CFGK] = JSON.stringify(S.cfg);
  DB.set(CFG + '/tables', S.cfg.tables).catch(writeErr);
}
export async function editTable(id: string): Promise<void> {
  const t = S.cfg.tables.find((x) => x.id === id);
  if (!t) return;
  const zones = [...new Set(S.cfg.tables.map((x) => x.zone))];
  const r = await ask(
    'Editar mesa',
    [
      { id: 'label', label: 'Nombre / número', value: t.label },
      {
        id: 'shape',
        label: 'Forma',
        type: 'select',
        value: t.shape,
        options: [
          ['round', 'Redonda'],
          ['sq', 'Cuadrada'],
          ['rect', 'Rectangular'],
        ],
      },
      { id: 'zone', label: 'Sala', type: 'select', value: t.zone, options: zones.map((z) => [z, z]) },
    ],
    'Guardar',
    true,
  );
  if (!r || !canEdit()) return;
  if (r.__del) {
    if (mesaOrder(id)) {
      toast('La mesa tiene un pedido abierto');
      return;
    }
    S.cfg.tables = S.cfg.tables.filter((x) => x.id !== id);
  } else Object.assign(t, { label: r.label.trim() || t.label, shape: r.shape, zone: r.zone });
  saveTables();
  render();
}
export function addTable(shape: string): void {
  if (!canEdit()) return;
  const n = Math.max(0, ...S.cfg.tables.map((t) => +String(t.id).replace(/\D/g, '') || 0)) + 1;
  S.cfg.tables = [...S.cfg.tables, { id: 'm' + n, label: String(n), shape, zone: S.zone, x: 280, y: 320 }];
  saveTables();
  render();
}
