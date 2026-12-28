import { S, me } from '../../core/state';
import { toast } from '../../core/toast';
import { arr, dayStr, dtStr, errMsg, esc, money, withTO } from '../../core/utils';
import { DB } from '../../data/db';
import { outbox } from '../../data/offline';
import { open, ordersArr } from '../../domain/orders';
import { TL, stats } from '../../domain/stats';
import { kpis, kvList, rankHTML } from './views';
import { confirmBox } from '../../ui/modal';
import { render } from '../../ui/render';
import type { ClosingSummary } from '../../core/state';
import type { Order, OrderType, Writes } from '../../core/types';

const typeLabel = (k: string): string => TL[k as OrderType] || k;

export function cierreHTML(): string {
  const all = ordersArr();
  const cl = all.filter((o) => !open(o));
  const st = stats(all);
  const op = all.filter(open);
  return `<div class="bar"><h1>Cierre del día</h1></div><div class="pg">${kpis(st)}
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px"><div class="card"><b>Por tipo de venta</b>${kvList(st.byType, typeLabel)}</div><div class="card"><b>Por medio de pago</b> <small style="color:#888">(incluye propinas)</small>${kvList(st.byPay)}</div></div>
 <div class="card">Al cerrar el día, las ventas cerradas y anuladas (${cl.length}) se <b>archivan</b> en "Cierres anteriores"; no se borran.
 ${op.length ? `<br><span style="color:#e33">Hay ${op.length} pedido(s) abiertos: siguen abiertos y pasan al día siguiente.</span>` : '<br>La numeración de pedidos vuelve a 1.'}
 <div style="margin-top:12px;text-align:right"><button class="btn dk" data-act="cierre" ${cl.length ? '' : 'disabled'}>Cerrar día</button></div></div>
 <div class="card"><b>Respaldo</b><br>Descarga una copia de toda la base de datos (contiene datos de clientes: guárdala en un lugar privado). Hazlo al menos una vez por semana.<div style="margin-top:12px;text-align:right"><button class="btn" data-act="backup">⬇ Descargar respaldo</button></div></div></div>`;
}
/** Archiva las ventas cerradas en closing_orders/, guarda el resumen en closings/ y reinicia la numeración si no quedan abiertas. */
export async function doCierre(): Promise<void> {
  if (S.mode === 'firebase' && !S.conn) {
    toast('Sin conexión: no se puede cerrar ahora', 4000);
    return;
  }
  if (S.mode === 'firebase' && outbox().length) {
    toast('Aún hay cambios subiendo: intenta en un momento', 4000);
    return;
  }
  const all = ordersArr();
  const cl = all.filter((o) => !open(o));
  if (!cl.length) {
    toast('No hay ventas cerradas');
    return;
  }
  if (!(await confirmBox(`¿Cerrar el día? Se archivarán ${cl.length} venta(s).`, 'Cerrar día'))) return;
  const st = stats(cl);
  const ck = DB.key('closings');
  const ts = cl.map((o) => o.ts);
  const op = all.filter(open);
  const sum: ClosingSummary = {
    ts: Date.now(),
    user: me().name,
    from: Math.min(...ts),
    to: Math.max(...ts),
    total: st.total,
    tips: st.tips,
    n: st.n,
    people: st.people,
    mesaT: st.mesaT,
    voids: st.voids,
    byType: st.byType,
    byPay: st.byPay,
    top: st.rank.slice(0, 30),
  };
  const w: Writes = { ['closings/' + ck]: sum };
  const keep = new Set(op.map((o) => o.k));
  cl.forEach((o) => {
    const { k, ...r }: { k: string } & Order = o;
    w['closing_orders/' + ck + '/' + k] = r;
    w['orders/' + k] = null;
  });
  Object.entries(S.tickets).forEach(([tk, t]) => {
    if (!keep.has(t.ok)) w['tickets/' + tk] = null;
  });
  if (!op.length) w.counter = 0;
  try {
    await withTO(DB.multi(w, true), 12000);
    if (!op.length) localStorage.gpos_ln = '0';
    toast('Día cerrado y archivado');
    S.sub = 'cierres';
    loadHist();
  } catch (e) {
    toast('No se confirmó el cierre: ' + ((e as Error).message || e), 5000);
  }
}
export async function loadHist(): Promise<void> {
  S.hist = 'loading';
  render();
  try {
    const v = (await DB.get('closings', 60)) as Record<string, ClosingSummary> | null;
    S.hist = Object.entries(v || {})
      .map(([k, c]) => ({ ...c, k }))
      .sort((a, b) => b.ts - a.ts);
  } catch (e) {
    S.hist = [];
    toast('No se pudo leer: ' + errMsg(e));
  }
  render();
}
export function cierresHTML(): string {
  if (S.hist == null) {
    setTimeout(loadHist, 0);
    return '<div class="pg">Cargando…</div>';
  }
  if (S.hist === 'loading') return '<div class="pg">Cargando…</div>';
  const sel = S.histSel && S.hist.find((c) => c.k === S.histSel);
  return `<div class="pg"><div style="display:grid;grid-template-columns:minmax(200px,280px) 1fr;gap:14px;align-items:start"><table class="t"><thead><tr><th>Cierre</th><th>Total</th></tr></thead><tbody>${S.hist.map((c) => `<tr class="b-green ${sel && sel.k === c.k ? 'sel' : ''}" data-act="hsel" data-k="${c.k}"><td>${dayStr(c.to)}<br><small style="font-weight:400;color:#888">${c.n} ventas</small></td><td class="amt">${money(c.total)}</td></tr>`).join('') || '<tr><td class="no" colspan="2">Aún no hay cierres</td></tr>'}</tbody></table>
 <div>${
   sel
     ? `${kpis(sel)}<div style="color:#777;margin:-8px 0 12px">${dtStr(sel.from)} → ${dtStr(sel.to)} · cerrado por ${esc(sel.user)} · anuladas: ${sel.voids || 0}</div>
 <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px"><div class="card"><b>Por tipo</b>${kvList(sel.byType || {}, typeLabel)}</div><div class="card"><b>Por pago</b>${kvList(sel.byPay || {})}</div></div>
 <div class="card"><b>Más vendidos</b>${rankHTML(arr(sel.top), 30)}</div><button class="btn" data-act="hcsv" data-k="${sel.k}">⬇ CSV de ventas</button>`
     : '<div class="card" style="color:#888">Selecciona un cierre</div>'
 }</div></div></div>`;
}
