import { S } from '../../core/state';
import { esc } from '../../core/utils';
import { mesaOrder, mesaOrders } from '../../domain/orders';

export function mesasHTML() {
  const tables = S.cfg.tables;
  const zones = [...new Set(tables.map((t) => t.zone))];
  if (!zones.length) zones.push('Servir');
  if (!zones.includes(S.zone)) S.zone = zones[0];
  const q = S.tq.trim().toLowerCase();
  const tabs = zones
    .map((z) => {
      const n = tables.filter((t) => t.zone === z && mesaOrder(t.id)).length;
      return `<button class="${S.zone === z ? 'on' : ''}" data-act="zone" data-v="${esc(z)}">${esc(z)} <i>${n}</i></button>`;
    })
    .join('');
  const tb = tables
    .filter((t) => t.zone === S.zone)
    .map((t) => {
      const o = mesaOrder(t.id);
      const cls = o ? (o.status === 'pagando' ? 'payg' : 'occ') : 'free';
      const hide = q && !t.label.toLowerCase().includes(q);
      return `<div class="tb ${t.shape} ${cls} ${S.sel && S.sel.mesa === t.id ? 'sel' : ''}" style="left:${t.x}px;top:${t.y}px;${hide ? 'opacity:.2' : ''}" data-tid="${esc(t.id)}" data-act="tbl" data-id="${esc(t.id)}">${esc(t.label)}${mesaOrders(t.id).length > 1 ? `<i>⚠${mesaOrders(t.id).length}</i>` : o && o.people ? `<i>${o.people}</i>` : ''}</div>`;
    })
    .join('');
  return `<div class="stabs">${tabs}<button class="mn" data-act="tmenu" title="Configurar salas y mesas">☰</button></div>
 ${S.edit ? `<div class="edb"><b>Configurar salas y mesas:</b><button class="btn sm" data-act="addtbl" data-v="round">+ Redonda</button><button class="btn sm" data-act="addtbl" data-v="sq">+ Cuadrada</button><button class="btn sm" data-act="addtbl" data-v="rect">+ Rectangular</button><button class="btn sm" data-act="addzone">+ Sala</button><span style="color:#888">Arrastra para mover · toca para editar</span><button class="btn sm dk" data-act="tmenu" style="margin-left:auto">Listo</button></div>` : ''}
 <div class="map ${S.edit ? 'ed' : ''}" id="map">${tb}</div>`;
}
