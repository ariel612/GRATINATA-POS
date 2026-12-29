import { S } from '../../core/state';
import { toast } from '../../core/toast';
import { esc } from '../../core/utils';
import type { Writes } from '../../core/types';
import { DB, writeErr } from '../../data/db';
import { mesaLabel, mesaOrder, open, partsOf } from '../../domain/orders';
import { closeModal, confirmBox, modal } from '../../ui/modal';
import { render } from '../../ui/render';

/** Elegir otra mesa: libre = mover la cuenta; ocupada = juntar las dos cuentas. */
export function openMove(k: string): void {
  const o = S.orders[k];
  if (!o) return;
  const zones = [...new Set(S.cfg.tables.map((x) => x.zone))];
  modal(
    'Mesa ' + mesaLabel(o.mesa) + ' · cambiar o juntar',
    `<div class="mbd"><div style="color:#666">Toca una mesa <b style="color:#2c9c5a">libre</b> para mover la cuenta, o una <b style="color:#428df1">ocupada</b> para juntar las dos cuentas en una.</div>
 ${zones
   .map(
     (z) =>
       `<b>${esc(z)}</b><div style="display:flex;flex-wrap:wrap;gap:6px">${S.cfg.tables
         .filter((x) => x.zone === z && x.id !== o.mesa)
         .map((x) => {
           const ox = mesaOrder(x.id);
           return `<button class="btn" style="min-width:64px;${ox ? 'background:#428df1;color:#fff;border-color:#428df1' : 'background:#79df9d;border-color:#5cc983'}" data-act="mvto" data-id="${esc(x.id)}">${esc(x.label)}<br><small>${ox ? 'juntar' : 'mover'}</small></button>`;
         })
         .join('')}</div>`,
   )
   .join('')}</div>`,
    `<button class="btn" data-x="c">Volver</button>`,
  );
}

/** Escrituras para mover la cuenta `k` a la mesa libre `id`. */
export function moveWrites(k: string, id: string): Writes {
  const dest = S.cfg.tables.find((x) => x.id === id);
  const w: Writes = { ['orders/' + k + '/mesa']: id };
  for (const [tk, t] of Object.entries(S.tickets))
    if (t && t.ok === k) w['tickets/' + tk + '/where'] = 'Mesa ' + (dest?.label || '?');
  return w;
}

/** Escrituras para juntar la cuenta `k` dentro de la cuenta `kt` (que queda en su mesa). */
export function joinWrites(k: string, kt: string): Writes {
  const o = S.orders[k],
    ko = S.orders[kt];
  const w: Writes = {};
  for (const [ik, i] of Object.entries(o.items || {})) w['orders/' + kt + '/items/' + ik] = i;
  w['orders/' + kt + '/people'] = (+(ko.people || 0) || 0) + (+(o.people || 0) || 0);
  if (o.note) w['orders/' + kt + '/note'] = [ko.note, o.note].filter(Boolean).join(' · ');
  if (ko.status === 'pagando') w['orders/' + kt + '/status'] = 'en_curso';
  for (const [tk, t] of Object.entries(S.tickets))
    if (t && t.ok === k) {
      w['tickets/' + tk + '/ok'] = kt;
      w['tickets/' + tk + '/where'] = 'Mesa ' + mesaLabel(ko.mesa);
    }
  w['orders/' + k] = null;
  return w;
}

export async function moveTo(k: string, id: string): Promise<void> {
  const o = S.orders[k];
  if (!o || !open(o)) return closeModal();
  const dest = S.cfg.tables.find((x) => x.id === id);
  if (!dest) return;
  const ko = mesaOrder(id);
  if (!ko) {
    DB.multi(moveWrites(k, id)).catch(writeErr);
    o.mesa = id;
    closeModal();
    S.sel = { kind: 'order', k, mesa: id };
    toast('Cuenta movida a la mesa ' + dest.label);
    render();
    return;
  }
  if (partsOf(o).length) {
    toast('Esta cuenta ya tiene pagos parciales: ciérrala antes de juntarla', 5000);
    return;
  }
  if (
    !(await confirmBox(
      `¿Juntar la mesa <b>${esc(mesaLabel(o.mesa))}</b> con la mesa <b>${esc(dest.label)}</b>? Quedará una sola cuenta en la mesa ${esc(dest.label)}.`,
      'Juntar mesas',
    ))
  )
    return;
  DB.multi(joinWrites(k, ko.k)).catch(writeErr);
  closeModal();
  S.sel = { kind: 'order', k: ko.k, mesa: id };
  toast('Mesas juntadas en la mesa ' + dest.label, 3500);
  render();
}
