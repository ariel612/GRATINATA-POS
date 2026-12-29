import { S } from '../../core/state';
import { arr, dtStr, esc, money, timeStr } from '../../core/utils';
import { lineAmt, mesaLabel, oItems, open, ordersArr, total, whereOf } from '../../domain/orders';
import { isAdmin } from '../../domain/permissions';
import { TL, filtered, stats } from '../../domain/stats';
import { stCls, stPill } from '../../ui/format';
import type { Col } from '../rest/lists';
import type { Dict, OrderType } from '../../core/types';
import type { RankRow, Stats } from '../../domain/stats';

const typeLabel = (k: string): string => TL[k as OrderType] || k;

/** <option>s de un select: [[valor, etiqueta], …]. */
export const opt = (a: string[][], sel: string): string =>
  a.map((x) => `<option value="${esc(x[0])}" ${x[0] === sel ? 'selected' : ''}>${esc(x[1])}</option>`).join('');
export function filtersHTML(withSt = true): string {
  const F = S.f;
  const users = [...new Set(ordersArr().map((o) => o.user))];
  return `<div class="flt"><label>Desde<input type="date" data-f="from" value="${F.from}"></label><label>Hasta<input type="date" data-f="to" value="${F.to}"></label>
 ${
   withSt
     ? `<label>Estado<select data-f="st">${opt(
         [
           ['', 'Todos'],
           ['encurso', 'En curso / Pagando'],
           ['cerrada', 'Cerrada'],
           ['anulada', 'Anulada'],
         ],
         F.st,
       )}</select></label>`
     : ''
 }
 <label>Tipo de venta<select data-f="type">${opt(
   [
     ['', 'Todos'],
     ['mostrador', 'Mostrador'],
     ['mesa', 'Mesa'],
     ['delivery', 'Delivery'],
   ],
   F.type,
 )}</select></label>
 <label>Usuario<select data-f="user">${opt([['', 'Todos'], ...users.map((u) => [u, u])], F.user)}</select></label>
 <label>Medio de pago<select data-f="pay">${opt([['', 'Todos'], ...['Efectivo', 'Débito', 'Crédito', 'Transferencia'].map((x) => [x, x])], F.pay)}</select></label>
 <button class="btn sm" data-act="csv">⬇ CSV</button></div>`;
}
export function kpis(st: Pick<Stats, 'n' | 'total' | 'people' | 'mesaT'> & { tips?: number | null }): string {
  return `<div class="kp"><div><small>Ventas</small><b>${st.n}</b></div><div><small>Promedio por venta</small><b>${money(st.n ? st.total / st.n : 0)}</b></div><div><small>Personas</small><b>${st.people}</b></div><div><small>Promedio por persona</small><b>${money(st.people ? st.mesaT / st.people : 0)}</b></div><div><small>Total</small><b>${money(st.total)}</b></div>${st.tips != null ? `<div><small>Propinas</small><b>${money(st.tips)}</b></div>` : ''}</div>`;
}
export function historialHTML(): string {
  const os = filtered();
  const st = stats(os);
  const cols: Col[] = [
    ['Hora Inicio', (o) => dtStr(o.ts)],
    ['Hora cierre', (o) => (o.closedTs ? timeStr(o.closedTs) : ''), 'hm'],
    ['Estado', stPill],
    ['Mesa', (o) => (o.type === 'mesa' ? esc(mesaLabel(o.mesa)) : '')],
    ['Tipo', (o) => TL[o.type], 'hm'],
    ['Cliente', (o) => esc((o.client && o.client.name) || ''), 'hm'],
    ['Total', (o) => money(total(o)), 'amt'],
  ];
  return `<div class="pg">${filtersHTML()}${kpis(st)}<table class="t"><thead><tr>${cols.map((c) => `<th class="${c[2] === 'hm' ? 'hm' : ''}">${c[0]}</th>`).join('')}</tr></thead><tbody>${os.length ? os.map((o) => `<tr class="${stCls(o)} ${S.vsel === o.k ? 'sel' : ''}" data-act="vsel" data-k="${o.k}">${cols.map((c) => `<td class="${c[2] || ''}">${c[1](o)}</td>`).join('')}</tr>`).join('') : `<tr><td class="no" colspan="7">Sin ventas en el período</td></tr>`}</tbody></table></div>`;
}
export function ventaPanel(): string {
  const o = S.vsel && S.orders[S.vsel];
  if (!o) return '<div class="empty">‹ Selecciona un item del listado</div>';
  return `<div class="ph ${o.void ? 'red' : 'blue'}"><button class="ib back" data-act="vdesel" aria-label="Volver">‹</button><h2>${esc(whereOf(o))} · #${esc(o.num)}</h2><button class="ib" title="Reimprimir ticket" data-act="vprint" aria-label="Reimprimir ticket">🧾</button></div>
 <div class="kv"><span>Hora Inicio</span><b>${dtStr(o.ts)}</b>${o.closedTs ? `<span>Hora cierre</span><b>${dtStr(o.closedTs)}</b>` : ''}${o.tip ? `<span>Propina</span><b>${money(o.tip)}</b>` : ''}<span>Estado</span><b>${stPill(o)}</b><span>Usuario</span><b>${esc(o.user)}</b>${o.people ? `<span>Personas</span><b>${o.people}</b>` : ''}${o.client && o.client.name ? `<span>Cliente</span><b>${esc(o.client.name)}</b>` : ''}${
   o.pays
     ? `<span>Pago</span><b>${arr(o.pays)
         .map((p) => esc(p.m) + ' ' + money(p.a))
         .join('<br>')}${o.change ? '<br>Vuelto ' + money(o.change) : ''}</b>`
     : ''
 }${o.void ? `<span>Anulada por</span><b>${esc(o.voidBy || '')}</b>` : ''}</div>
 <div class="items">${oItems(o)
   .map(
     (i) =>
       `<div class="it ${i.canceled ? 'cx' : ''}" style="cursor:default"><span class="q">${i.qty}</span><span class="n">${esc(i.name)}${i.canceled ? `<small>- CANCELADO: ${esc(i.reason || '')}</small>` : ''}</span><span class="p">${money(lineAmt(i))}</span></div>`,
   )
   .join('')}</div>
 <div class="tot"><span>Total:</span><b>${money(total(o))}</b></div>
 <div class="acts">${open(o) ? '<span style="color:#888">Pedido abierto: ciérralo desde Restaurante</span>' : ''}${isAdmin() && !o.void && o.status === 'cerrada' ? `<button class="btn rd" data-act="void" data-k="${S.vsel}">Anular venta</button>` : ''}</div>`;
}
export function rankHTML(rank: Pick<RankRow, 'name' | 'qty' | 'amt'>[], max = 40): string {
  const mx = Math.max(1, ...rank.map((r) => r.qty));
  return (
    rank
      .slice(0, max)
      .map(
        (r) =>
          `<div class="rk"><span>${esc(r.name)}</span><div><div class="br" style="width:${(r.qty / mx) * 100}%"></div></div><b>${r.qty}</b><span>${money(r.amt)}</span></div>`,
      )
      .join('') || '<div style="color:#999">Sin datos</div>'
  );
}
export function kvList(obj: Dict<number>, lab: (k: string) => string = (k) => k): string {
  return (
    Object.entries(obj)
      .map(
        ([k, v]) =>
          `<div style="display:flex;justify-content:space-between;padding:5px 0;border-bottom:1px solid #f0f0f0"><span>${esc(lab(k))}</span><b>${money(v)}</b></div>`,
      )
      .join('') || '<div style="color:#999">—</div>'
  );
}
export function rankingHTML(): string {
  const F = S.f;
  const mc = Object.fromEntries(S.cfg.menu.map((m) => [m.id, m.cat]));
  const os = filtered();
  const st = stats(
    F.cat
      ? os.map((o) => ({
          ...o,
          items: Object.fromEntries(
            Object.entries(o.items || {}).filter(([, i]) => i.pid != null && mc[i.pid] === F.cat),
          ),
        }))
      : os,
  );
  const cats = [...new Set(S.cfg.menu.map((m) => m.cat))];
  return `<div class="pg">${filtersHTML(false)}<div class="card" style="border-top:0"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><b style="font-size:15px">Productos más vendidos</b><select data-f="cat" style="padding:6px;border:1px solid #ccc;border-radius:3px"><option value="">Todas las categorías</option>${cats.map((c) => `<option ${F.cat === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></div>${rankHTML(st.rank)}</div>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px"><div class="card"><b>Por tipo de venta</b>${kvList(stats(os).byType, typeLabel)}</div><div class="card"><b>Por medio de pago</b> <small style="color:#888">(incluye propinas)</small>${kvList(stats(os).byPay)}</div><div class="card"><b>Propinas por usuario</b>${kvList(stats(os).tipBy)}</div></div></div>`;
}
