import { S } from '../../core/state';
import { arr, dtStr, esc, money } from '../../core/utils';
import { addr, riderName } from '../../domain/customers';
import {
  disc,
  extGroups,
  extTxt,
  lineAmt,
  live,
  mesaLabel,
  mesaOrders,
  oItems,
  open,
  partsOf,
  promoDisc,
  remaining,
  sub,
  total,
} from '../../domain/orders';
import { render, renderPanel } from '../../ui/render';
import type { Order } from '../../core/types';

export function panelHTML() {
  const s = S.sel;
  if (!s) return `<div class="empty">‹ ${S.sub === 'mesas' ? 'Selecciona una mesa' : 'Crear un nuevo pedido'}</div>`;
  if (s.kind === 'new') return newFormHTML(s.type);
  if (s.kind === 'opentable') {
    const t = S.cfg.tables.find((x) => x.id === s.mesa);
    return `<div class="ph gold"><button class="ib back" data-act="desel" aria-label="Volver">‹</button><h2>Mesa ${esc(t ? t.label : '')}</h2></div>
  <form class="frm" data-form="opentable"><label>Personas</label><input name="people" type="number" min="1" value="2" inputmode="numeric" autofocus><label>Comentario</label><input name="note"><div class="full" style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-act="desel">Cancelar</button><button class="btn dk">Abrir mesa</button></div></form>`;
  }
  const o = S.orders[s.k];
  if (!o) return `<div class="empty">El pedido ya no existe</div>`;
  const isOpen = open(o);
  const its = oItems(o);
  const unsent = its.filter((i) => !i.sent && !i.canceled).length;
  const title = o.type === 'mesa' ? 'Mesa ' + esc(mesaLabel(o.mesa)) : 'ID #' + esc(o.num);
  const info =
    o.type === 'mesa'
      ? `<div class="kv" style="grid-template-columns:1fr"><div><b>${o.people || '?'} personas,</b> ${dtStr(o.ts)} · #${esc(o.num)}</div>${o.note ? `<div>${esc(o.note)}</div>` : ''}</div>`
      : `<div class="kv"><span>Hora Inicio</span><b>${dtStr(o.ts)}</b><span>Cliente</span><b>${esc((o.client && o.client.name) || '—')}</b>${o.client && o.client.phone ? `<span>Teléfono</span><b>${esc(o.client.phone)}</b>` : ''}${
          o.type === 'delivery'
            ? `<span>Dirección</span><b>${esc(addr(o.client))}</b>${o.zone ? `<span>Zona</span><b>${esc(o.zone)} · ${o.fee ? money(o.fee) : 'Gratis'}</b>` : ''}<span>Estado envío</span><b>${{ prep: 'En preparación', enviado: 'Enviado', entregado: 'Entregado' }[o.dstatus || 'prep']}</b><span>Repartidor</span><select data-rider="1" style="border:1px solid #ccc;border-radius:3px;padding:6px;background:#fff"><option value="">— Elegir —</option>${arr(
                S.cfg.riders,
              )
                .map(
                  (r) => `<option value="${esc(r.id)}" ${o.rider === r.id ? 'selected' : ''}>${esc(r.name)}</option>`,
                )
                .join('')}<option value="__new">＋ Nuevo repartidor…</option></select>`
            : ''
        }${o.note ? `<span>Comentario</span><b>${esc(o.note)}</b>` : ''}${
          !isOpen
            ? `<span>Pago</span><b>${esc(
                arr(o.pays)
                  .map((p) => p.m)
                  .join(' + '),
              )}</b>`
            : ''
        }</div>`;
  const favs = S.cfg.menu.filter((m) => m.fav && !m.out);
  const lines = its
    .map((i) =>
      i.canceled
        ? `<div class="it cx"><span class="q">${i.qty}</span><span class="n">${esc(i.name)}<small>- CANCELADO: ${esc(i.reason || '')}</small></span><span class="p">${money(lineAmt(i))}</span><span style="width:22px"></span></div>`
        : i.paid
          ? `<div class="it" style="border-left-color:#2fbf71;background:#f3fbf6;cursor:default"><span class="q">${i.qty}</span><span class="n">${esc(i.name)}${extTxt(i)}<small style="color:#2c9c5a">✓ Pagado (cuenta dividida)</small></span><span class="p">${money(lineAmt(i))}</span><span style="width:22px"></span></div>`
          : `<div class="it ${i.sent ? '' : 'unsent'}" data-act="item" data-ik="${i.ik}"><span class="q">${i.qty}</span><span class="n">${esc(i.name)}${extTxt(i)}${i.note ? `<small>» ${esc(i.note)}</small>` : ''}${i.sent ? '' : `<small>Sin enviar a cocina${extGroups(i.pid).length ? ' · <a data-act="ext" data-ik="' + i.ik + '" style="color:var(--gd);font-weight:700;text-decoration:underline">＋ Extras</a>' : ''}</small>`}</span><span class="p">${money(lineAmt(i))}</span>${isOpen ? `<button class="x" data-act="cxi" data-ik="${i.ik}" aria-label="Quitar producto">✕</button>` : ''}</div>`,
    )
    .join('');
  const ps = partsOf(o);
  const hb = [];
  if (isOpen) {
    hb.push(
      `<button class="ib" title="${o.status === 'pagando' ? 'Volver a En curso' : 'Pedir cuenta (Pagando)'}" aria-label="${o.status === 'pagando' ? 'Volver a En curso' : 'Pedir cuenta (Pagando)'}" data-act="pagando">☑</button>`,
    );
    if (o.type === 'mesa')
      hb.push(
        `<button class="ib" title="Cambiar o juntar mesa" aria-label="Cambiar o juntar mesa" data-act="movetbl">⇄</button>`,
      );
  }
  hb.push(
    `<button class="ib" title="Imprimir ${isOpen ? 'precuenta' : 'ticket'}" data-act="precuenta" aria-label="Imprimir ${isOpen ? 'precuenta' : 'ticket'}">🧾</button>`,
  );
  if (isOpen)
    hb.push(`<button class="ib" title="Editar datos" data-act="editinfo" aria-label="Editar datos">✎</button>`);
  const d = disc(o);
  const pd = promoDisc(o);
  const dup = o.type === 'mesa' && isOpen ? mesaOrders(o.mesa as string) : [];
  const dupHTML =
    dup.length > 1
      ? `<div class="banner"><b>⚠ Esta mesa tiene ${dup.length} cuentas abiertas.</b> ${dup.map((x, i) => `<button class="btn sm ${x.k === s.k ? 'dk' : ''}" data-act="selo" data-k="${x.k}">Cuenta ${i + 1} · ${money(total(x))}</button>`).join(' ')}</div>`
      : '';
  return `<div class="ph blue"><button class="ib back" data-act="desel" aria-label="Volver">‹</button><h2>${title}</h2>${hb.join('')}</div>${dupHTML}${info}
 ${
   isOpen
     ? `<div class="adh"><span>Adicionar</span></div><div class="adw"><button class="plus" data-act="catalog">+</button><input id="ps" placeholder="Buscar producto..." autocomplete="off"><div class="sugg" id="sugg" style="display:none"></div></div>
 <div class="favs">${favs.map((m) => `<button data-act="fav" data-id="${m.id}" title="${esc(m.name)}">${esc(m.name)}</button>`).join('')}</div>${promoSelect(o)}`
     : ''
 }
 <div class="items">${lines || '<div style="padding:18px;color:#aaa;text-align:center">Sin productos</div>'}</div>
 ${unsent && isOpen ? `<div class="sendc"><button class="btn go" style="flex:1;padding:12px" data-act="send">🖨 Enviar comanda a cocina (${unsent})</button></div>` : ''}
 ${d || o.fee || pd ? `<div class="subt"><span>Subtotal</span><span>${money(sub(o))}</span></div>${pd && o.promo ? `<div class="subt"><span>${esc(o.promo.name)} −${o.promo.pct}%</span><span>-${money(pd)}</span></div>` : ''}${d ? `<div class="subt"><span>Descuento ${o.disc}%</span><span>-${money(d)}</span></div>` : ''}${o.fee ? `<div class="subt"><span>Envío</span><span>${money(o.fee)}</span></div>` : ''}` : ''}
 <div class="tot"><span>Total:</span><b>${money(total(o))}</b></div>
 ${
   ps.length
     ? `${ps
         .map(
           (p, n) =>
             `<div class="subt" style="background:#eef8f1;color:#2c7a4b"><span>✓ Pago parcial ${n + 1}${p.kind === 'eq' ? ' (parte igual)' : ''} · ${esc(
               arr(p.pays)
                 .map((x) => x.m)
                 .join(' + '),
             )}</span><span>-${money(p.amount)}</span></div>`,
         )
         .join(
           '',
         )}${isOpen ? `<div class="tot" style="background:#3a3a3a"><span>Restante:</span><b>${money(remaining(o))}</b></div>` : ''}`
     : ''
 }
 ${(o.type === 'mesa' || o.type === 'delivery') && !o.void && its.some((i) => i.sent && !i.canceled) ? `<div class="acts" style="padding-bottom:0"><button class="btn" style="flex:1" data-act="recmd">🖨 Reimprimir comanda de cocina</button></div>` : ''}
 <div class="acts">${
   isOpen
     ? `<button class="btn" data-act="disc">％ Descuento</button><button class="btn" data-act="split">⑃ Dividir cuenta</button><button class="btn dk" data-act="close">${o.type === 'mesa' ? 'Cerrar mesa ' + esc(mesaLabel(o.mesa)) : 'Cerrar Pedido'}</button>`
     : `<span style="color:#2c9c5a;font-weight:700;align-self:center">${o.void ? 'Anulado' : 'Cerrado ' + dtStr(o.closedTs || o.ts)}</span>`
 }</div>
 ${o.type === 'delivery' && isOpen ? `<div class="acts" style="padding-top:0"><button class="btn" style="flex:1;border-color:#2fbf71;color:#2c9c5a;font-weight:700" data-act="paidnow">✓ Pagado (registrar pago antes de enviar)</button></div>` : ''}
 ${o.type === 'delivery' && !o.void && o.status === 'cerrada' && o.dstatus !== 'entregado' ? `<div style="margin:0 18px 10px;padding:8px 10px;background:#eef8f1;color:#2c7a4b;border-radius:3px;font-weight:700">✓ Pagado: el repartidor no debe cobrar</div>` : ''}
 ${o.type === 'delivery' && !o.void && o.rider ? `<div class="acts" style="padding-top:0"><button class="btn" style="flex:1;background:#25d366;border-color:#1ebe5a;color:#fff;font-weight:700" data-act="wa">📲 Enviar pedido a ${esc(riderName(o.rider))} por WhatsApp</button></div>` : ''}
 ${o.type === 'delivery' && !o.void ? `<div class="acts" style="padding-top:0">${o.dstatus === 'prep' ? '<button class="btn" style="flex:1" data-act="dst" data-v="enviado">⇢ Marcar enviado</button>' : ''}${o.dstatus === 'enviado' ? '<button class="btn" style="flex:1" data-act="dst" data-v="entregado">✓ Marcar entregado</button>' : ''}</div>` : ''}
 ${isOpen && !live(o).length && !its.length ? `<div class="acts" style="padding-top:0"><button class="btn rd" style="flex:1" data-act="delempty">Eliminar pedido vacío</button></div>` : ''}`;
}
/** Selector "Lista de precios" (solo si hay listas creadas). */
function promoSelect(o: Order): string {
  const ps = arr(S.cfg.promos);
  if (!ps.length) return '';
  return `<div class="frm" style="padding:4px 18px 8px"><label>Lista de precios</label><select data-promo="1"><option value="">Precio normal</option>${ps
    .map(
      (p) =>
        `<option value="${esc(p.id)}" ${o.promo && o.promo.id === p.id ? 'selected' : ''}>${esc(p.name)} (−${p.pct} %${arr(p.cats).length ? ' en ' + esc(arr(p.cats).join(', ')) : ''})</option>`,
    )
    .join('')}</select></div>`;
}
export function newFormHTML(type: string): string {
  const del = type === 'delivery';
  return `<div class="ph gold"><button class="ib back" data-act="desel" aria-label="Volver">‹</button><h2>Nuevo pedido</h2></div><form class="frm" data-form="new" data-type="${type}">
 ${del ? `<label><b style="color:#333">Buscar cliente</b></label><div style="position:relative"><input id="cs" placeholder="Por nombre o teléfono" autocomplete="off"><div class="sugg" id="csug" style="display:none;left:0;right:0;top:40px"></div></div><div class="full" style="border-top:1px solid #ddd"></div>` : ''}
 <label>Teléfono${del ? ' *' : ''}</label><input name="phone" inputmode="tel" placeholder="+56" ${del ? 'required' : ''}>
 <label>Nombre${del ? ' *' : ''}</label><input name="name" ${del ? 'required' : ''} autofocus>
 ${
   del
     ? `<div class="full" id="addrpick" style="display:none"></div><label>Dirección *</label><input name="street" placeholder="Calle" required><span></span><div style="display:flex;gap:6px"><input name="number" placeholder="Número"><input name="apt" placeholder="Piso / Depto"></div><span></span><input name="hood" placeholder="Barrio"><label>Guardar como</label><select name="alabel"><option value="">—</option><option>Casa</option><option>Trabajo</option><option>Otra</option></select><label>Zona de envío *</label><select name="zone" data-zsel="1" required data-msg="Elige la zona de envío"><option value="">— Elegir zona —</option>${arr(
         S.cfg.zones,
       )
         .map((z) => `<option value="${esc(z.id)}">${esc(z.name)} · ${z.fee ? money(z.fee) : 'Gratis'}</option>`)
         .join('')}<option value="__manual">Otro monto (escribir)</option></select>
 <label>Costo de envío</label><input name="fee" inputmode="numeric" placeholder="$0" data-feein="1"><label>Repartidor</label><select name="rider"><option value="">—</option>${arr(
   S.cfg.riders,
 )
   .map((r) => `<option value="${esc(r.id)}">${esc(r.name)}</option>`)
   .join('')}</select>`
     : ''
 }
 <label>Comentario</label><textarea name="note" rows="2"></textarea>
 <div class="full" style="display:flex;justify-content:flex-end;gap:8px"><button type="button" class="btn" data-act="cancelnew">Cancelar</button><button class="btn dk">Crear pedido</button></div></form>`;
}
export function selOrder(k: string): void {
  const o = S.orders[k];
  if (!o) return;
  if (S.mod === 'ventas') {
    S.vsel = k;
    renderPanel();
    return;
  }
  S.sel = { kind: 'order', k, mesa: o.type === 'mesa' ? o.mesa : null };
  render();
}
