import { RT } from '../../core/runtime';
import { S, me } from '../../core/state';
import { toast } from '../../core/toast';
import { dtStr, esc, money, withTO } from '../../core/utils';
import type { Order, WebOrder, Writes } from '../../core/types';
import { DB, writeErr } from '../../data/db';
import { fb } from '../../data/firebase';
import { lset, lnotify } from '../../data/local';
import { OFF } from '../../data/offline';
import { PP } from '../../data/practice';
import { addr } from '../../domain/customers';
import { total } from '../../domain/orders';
import { canEdit } from '../../domain/permissions';
import { pendingWeb, webItems, webToOrder } from '../../domain/web';
import { closeModal, confirmBox, modal } from '../../ui/modal';
import { render } from '../../ui/render';
import { openWA, saveCustomer } from '../clientes/clientes';
import { createOrder } from '../orders/actions';

/** Ruta en Firebase (en modo práctica queda en practica/pedidos_web). */
export const WEB = 'pedidos_web';

/** Franja de aviso arriba de la pantalla cuando hay pedidos web por aceptar. */
export function webBarHTML(): string {
  if (!S.user || me().role === 'cocina') return '';
  const n = pendingWeb(S.web).length;
  if (!n) return '';
  return `<div class="webbar" role="status"><b>🌐 ${n === 1 ? '1 pedido web' : n + ' pedidos web'} por aceptar</b><button class="btn sm dk" data-act="webopen">Ver ${n === 1 ? 'pedido' : 'pedidos'}</button></div>`;
}

/** Vista previa: cómo quedaría el pedido en el POS (con los precios del POS). */
function preview(w: WebOrder, id: string) {
  const cv = webToOrder(w, id, S.cfg, (i) => 'p' + i, 0, '');
  const o = { ...cv.extra, type: cv.type, disc: 0, status: 'en_curso', ts: 0, num: 0, user: '' } as Order;
  return { cv, tot: total(o) };
}

function cardHTML(w: WebOrder & { id: string }): string {
  const { cv, tot } = preview(w, w.id);
  const c = w.cliente || {};
  const warn = [
    cv.missing.length ? '⚠ No están en el menú del POS (no se agregan): ' + cv.missing.join(', ') : '',
    cv.out.length ? '⚠ Marcados como agotados: ' + cv.out.join(', ') : '',
    cv.zoneUnknown ? '⚠ La zona "' + (w.zona || '') + '" no existe en el POS: se usa el envío de la web' : '',
    w.total != null && Math.round(+w.total) !== tot
      ? '⚠ El cliente vio ' + money(+w.total) + ' y en el POS da ' + money(tot) + ' (revisa precios o cupón)'
      : '',
  ].filter(Boolean);
  return `<div class="card webc" data-wid="${esc(w.id)}">
 <div class="webh"><b>${w.tipo === 'delivery' ? '🛵 Delivery' : '🏪 Retiro'} · ${esc(c.name || 'Sin nombre')}</b><span>${dtStr(w.ts)}</span></div>
 <div class="kv"><span>Teléfono</span><b>${esc(c.phone || '—')}</b>${w.tipo === 'delivery' ? `<span>Dirección</span><b>${esc(addr(c) || '—')}${c.ref ? ' · ' + esc(c.ref) : ''}</b><span>Zona</span><b>${esc(cv.extra.zone || '—')} · ${cv.extra.fee ? money(cv.extra.fee) : 'Gratis'}</b>` : ''}${w.programado ? `<span>Para</span><b>⏰ ${dtStr(w.programado)}</b>` : ''}${w.pago ? `<span>Pago</span><b>${esc(w.pago)}</b>` : ''}${w.cupon && w.cupon.code ? `<span>Cupón</span><b>${esc(w.cupon.code)}${w.cupon.pct ? ' −' + esc(w.cupon.pct) + '%' : ''}${w.cupon.desc ? ' (' + esc(w.cupon.desc) + ')' : ''}</b>` : ''}${w.nota ? `<span>Comentario</span><b>${esc(w.nota)}</b>` : ''}</div>
 <ul class="webi">${webItems(w)
   .map(
     (i) =>
       `<li><b>${esc(i.qty)}×</b> ${esc(i.name)}${(i.ext || []).length ? ' <small>+ ' + esc((i.ext || []).join(', ')) + '</small>' : ''}${i.note ? ' <small>» ' + esc(i.note) + '</small>' : ''}</li>`,
   )
   .join('')}</ul>
 ${warn.map((x) => `<div class="webw">${esc(x)}</div>`).join('')}
 <div class="webf"><span>Total en el POS: <b>${money(tot)}</b></span><button class="btn rd" data-act="webno" data-id="${esc(w.id)}">Rechazar</button><button class="btn go" data-act="webok" data-id="${esc(w.id)}">Aceptar</button></div></div>`;
}

export function openWeb(): void {
  const list = pendingWeb(S.web);
  if (!list.length) {
    closeModal();
    return;
  }
  modal(
    'Pedidos web por aceptar',
    `<div class="mbd">${list.map(cardHTML).join('')}</div>`,
    `<button class="btn" data-x="c">Cerrar</button>`,
    true,
  );
}

/** Acepta el pedido web: crea el pedido en Delivery o Mostrador con los precios del POS. */
export async function acceptWeb(id: string): Promise<void> {
  const w = S.web[id];
  if (!w || w.status !== 'nuevo' || !canEdit()) return;
  const now = Date.now();
  const cv = webToOrder(w, id, S.cfg, () => DB.key('x'), now, me().name);
  if (!Object.keys(cv.extra.items || {}).length) {
    toast('Ningún producto de este pedido está en el menú del POS: recházalo o créalo a mano', 5000);
    return;
  }
  // se reserva con una transacción: si dos equipos aceptan a la vez, solo uno crea el pedido
  if (!(await claimWeb(id))) {
    toast('Este pedido ya lo tomó otro equipo, o no hay internet', 4500);
    return;
  }
  S.web[id] = { ...w, status: 'aceptado', by: me().name, ats: now };
  const k = await createOrder(cv.type, cv.extra);
  if (!k) {
    S.web[id] = w;
    DB.multi({ [WEB + '/' + id + '/status']: 'nuevo' }).catch(writeErr);
    return;
  }
  const wr: Writes = {
    [WEB + '/' + id + '/by']: me().name,
    [WEB + '/' + id + '/ats']: now,
    [WEB + '/' + id + '/ok']: k,
  };
  DB.multi(wr).catch(writeErr);
  if (cv.extra.client) saveCustomer(cv.extra.client, cv.type === 'delivery' ? cv.extra.fee : null);
  S.mod = 'rest';
  S.sub = cv.type === 'delivery' ? 'delivery' : 'mostrador';
  S.sel = { kind: 'order', k };
  if (pendingWeb(S.web).length) openWeb();
  else closeModal();
  render();
  toast('Pedido web aceptado: revísalo y envía la comanda a cocina', 4500);
}

/** Cambia el estado de "nuevo" a "aceptado" solo si nadie lo cambió antes. */
async function claimWeb(id: string): Promise<boolean> {
  if (!RT.FB) {
    lset(WEB + '/' + id + '/status', 'aceptado');
    lnotify();
    return true;
  }
  if (!OFF.online) return false;
  try {
    const r = await withTO(
      fb().D.runTransaction(fb().D.ref(fb().db, PP(WEB + '/' + id + '/status')), (v: string | null) =>
        v === 'nuevo' ? 'aceptado' : undefined,
      ),
      6000,
    );
    return r.committed;
  } catch {
    return false;
  }
}

/** Rechaza el pedido web y ofrece avisarle al cliente por WhatsApp. */
export async function rejectWeb(id: string): Promise<void> {
  const w = S.web[id];
  if (!w || w.status !== 'nuevo') return;
  const c = w.cliente || {};
  if (
    !(await confirmBox(
      `¿Rechazar el pedido web de <b>${esc(c.name || 'sin nombre')}</b>? ${c.phone ? 'Después se abre WhatsApp para avisarle.' : ''}`,
      'Rechazar',
      true,
    ))
  )
    return openWeb();
  const now = Date.now();
  S.web[id] = { ...w, status: 'rechazado', by: me().name, ats: now };
  DB.multi({
    [WEB + '/' + id + '/status']: 'rechazado',
    [WEB + '/' + id + '/by']: me().name,
    [WEB + '/' + id + '/ats']: now,
  }).catch(writeErr);
  openWeb();
  render();
  if (c.phone)
    openWA(
      c.phone,
      `Hola ${c.name || ''}, te escribimos de Gratinata Pizza por tu pedido en gratinata.cl. Lamentablemente no podemos tomarlo en este momento. `,
    );
}

/** Aviso y sonido cuando llega un pedido web nuevo (no en cocina). */
export function onWeb(v: Record<string, WebOrder> | null, beep: () => void): void {
  const nv = v || {};
  const isNew = Object.keys(nv).filter((id) => nv[id] && nv[id].status === 'nuevo' && RT.prevWeb && !RT.prevWeb[id]);
  if (isNew.length && S.user && me().role !== 'cocina') {
    toast('🌐 Llegó un pedido web nuevo', 6000);
    beep();
    setTimeout(beep, 300);
    setTimeout(beep, 600);
  }
  RT.prevWeb = Object.fromEntries(Object.keys(nv).map((id) => [id, true]));
  S.web = nv;
}

/** Pedido de prueba (solo en modo práctica), para ensayar sin la página web. */
export function simulateWeb(): void {
  const id = DB.key(WEB);
  const m = S.cfg.menu.filter((x) => !x.out);
  const pz = m.find((x) => x.cat === 'Pizzas') || m[0];
  const bb = m.find((x) => x.cat === 'Bebidas') || m[1];
  const z = S.cfg.zones.find((x) => +x.fee > 0) || S.cfg.zones[0];
  const w: WebOrder = {
    ts: Date.now(),
    status: 'nuevo',
    tipo: 'delivery',
    cliente: {
      name: 'Cliente de prueba',
      phone: '+56 9 1234 5678',
      street: 'Av. Urmeneta',
      number: '612',
      ref: 'Casa con reja verde',
    },
    zona: z ? z.name : null,
    envio: z ? +z.fee || 0 : 0,
    items: [
      pz && { pid: pz.id, name: pz.name, qty: 1, note: 'Bien cocida' },
      bb && { pid: bb.id, name: bb.name, qty: 2 },
    ].filter(Boolean) as WebOrder['items'],
    pago: 'Efectivo',
    programado: null,
    nota: 'Pedido de prueba',
  };
  DB.multi({ [WEB + '/' + id]: w }).catch(writeErr);
  toast('Pedido web de prueba enviado');
}
