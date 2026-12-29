import { arr, esc, money } from '../../core/utils';
import { DB } from '../../data/db';
import { toast } from '../../core/toast';
import { kvList, opt, rankHTML } from '../ventas/views';
import { render } from '../../ui/render';
import type { Dict } from '../../core/types';
import type { RankRow } from '../../domain/stats';

/**
 * Venta histórica importada desde Fudo (historico/{año}), guardada como arreglo posicional
 * para ahorrar espacio. Tipo: L = mesa, M = mostrador, D = delivery. Fecha 'dd-mm-aaaa'.
 */
export type FudoRow = [
  id: number,
  type: string,
  mesa: string | number,
  people: number,
  client: string,
  x5: unknown,
  pay: string,
  total: number,
  disc: number,
  tip: number,
  fee: number,
  date: string,
  start: string,
  end: string,
  x14: unknown,
  anulada: unknown,
  items: [qty: number, name: string, amount: number][],
];
/** Fila + fecha ISO (aaaa-mm-dd) para filtrar por rango. */
export interface FudoEntry {
  r: FudoRow;
  d: string;
}

/** Estado de la pantalla "Histórico Fudo" (con caché por año). */
export const H = {
  cache: {} as Dict<FudoEntry[]>,
  year: null as string | null,
  loading: false,
  err: '',
  from: '',
  to: '',
  type: '',
  pay: '',
  q: '',
  sel: null as number | null,
  lim: 200,
  /** mostrar la comparación con el año anterior */
  cmp: false,
  /** años que se están cargando (para comparar) */
  ld: {} as Dict<boolean>,
  /** debounce de la búsqueda */
  qt: undefined as ReturnType<typeof setTimeout> | undefined,
};
export const HT: Dict<string> = { L: 'Mesa', M: 'Mostrador', D: 'Delivery' };
export const MES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
export const hDate = (f: string): string => f.slice(6, 10) + '-' + f.slice(3, 5) + '-' + f.slice(0, 2);
export async function hLoad(y: string): Promise<void> {
  H.year = y;
  H.sel = null;
  if (H.cache[y]) {
    hDefaults();
    render();
    return;
  }
  H.loading = true;
  H.err = '';
  render();
  try {
    const v = await DB.get('historico/' + y, 0, 90000);
    H.cache[y] = arr(v)
      .filter((r): r is FudoRow => Array.isArray(r) && r.length >= 17)
      .map((r) => ({ r, d: hDate(r[11]) }));
    hDefaults();
  } catch (e) {
    const x = e as { code?: string; message?: string };
    H.err = x?.code || x?.message || 'error';
  }
  H.loading = false;
  render();
}
export function hDefaults(): void {
  const l = (H.year && H.cache[H.year]) || [];
  const ds = l.map((x) => x.d).sort();
  H.from = ds[0] || '';
  H.to = ds[ds.length - 1] || '';
}
export function hFiltered(): FudoEntry[] {
  const l = (H.year && H.cache[H.year]) || [];
  return l.filter(
    ({ r, d }) =>
      d >= H.from && d <= H.to && (!H.type || r[1] === H.type) && (!H.pay || (r[6] || 'Sin pago').includes(H.pay)),
  );
}
export function hStats(list: FudoEntry[]) {
  const rank: Dict<RankRow> = {};
  const s = {
    n: 0,
    tot: 0,
    ppl: 0,
    mesaT: 0,
    tip: 0,
    disc: 0,
    fee: 0,
    anul: 0,
    byT: {} as Dict<number>,
    byP: {} as Dict<number>,
    byM: Array<number>(12).fill(0),
    byW: Array<number>(7).fill(0),
    rank: [] as RankRow[],
  };
  for (const { r, d } of list) {
    if (r[15]) {
      s.anul++;
      continue;
    }
    s.n++;
    s.tot += r[7];
    s.tip += r[9];
    s.disc += r[8];
    s.fee += r[10];
    if (r[1] === 'L') {
      s.ppl += r[3];
      s.mesaT += r[7];
    }
    s.byT[HT[r[1]] || r[1]] = (s.byT[HT[r[1]] || r[1]] || 0) + r[7];
    const p = r[6] || 'Sin medio de pago';
    s.byP[p] = (s.byP[p] || 0) + r[7];
    s.byM[+d.slice(5, 7) - 1] += r[7];
    s.byW[new Date(d + 'T12:00:00').getDay()] += r[7];
    for (const [q, n, a] of r[16]) {
      const k = n.trim();
      const x = (rank[k] ??= { name: k, qty: 0, amt: 0 });
      x.qty += q;
      x.amt += a;
    }
  }
  s.rank = Object.values(rank).sort((a, b) => b.qty - a.qty);
  return s;
}
/** Carga un año sin cambiar el año seleccionado (para comparar). */
export async function hFetch(y: string): Promise<void> {
  if (H.cache[y] || H.ld[y]) return;
  H.ld[y] = true;
  try {
    const v = await DB.get('historico/' + y, 0, 90000);
    H.cache[y] = arr(v)
      .filter((r): r is FudoRow => Array.isArray(r) && r.length >= 17)
      .map((r) => ({ r, d: hDate(r[11]) }));
  } catch {
    toast('No se pudo cargar ' + y);
  }
  H.ld[y] = false;
  render();
}
/** Mismo rango de fechas, tipo y pago, en el año anterior. */
export function hPrevFiltered(py: string): FudoEntry[] {
  const sh = (d: string) => py + d.slice(4);
  const f = sh(H.from),
    to = sh(H.to);
  return (H.cache[py] || []).filter(
    ({ r, d }) => d >= f && d <= to && (!H.type || r[1] === H.type) && (!H.pay || (r[6] || 'Sin pago').includes(H.pay)),
  );
}
export function cmpHTML(s: ReturnType<typeof hStats>): string {
  const py = String(+(H.year || 0) - 1);
  if (!H.cmp)
    return `<div style="margin:-8px 0 14px"><button class="btn sm" data-act="hcmp">📈 Comparar con ${py}</button></div>`;
  if (+py < 2024)
    return `<div class="card">No hay datos de ${py} para comparar. <button class="btn sm" data-act="hcmp">Ocultar</button></div>`;
  if (!H.cache[py]) {
    hFetch(py);
    return `<div class="card">Cargando ${py} para comparar…</div>`;
  }
  const p = hStats(hPrevFiltered(py));
  const n = (x: number) => x.toLocaleString('es-CL');
  const row = (lab: string, a: number, b: number, fmt: (x: number) => string) => {
    const ch = b ? ((a - b) / b) * 100 : null;
    return `<tr class="b-gray" style="cursor:default"><td>${lab}</td><td class="amt">${fmt(a)}</td><td class="amt">${fmt(b)}</td><td class="amt" style="color:${ch == null ? '#888' : ch >= 0 ? '#2c9c5a' : '#c0392b'}">${ch == null ? '—' : (ch >= 0 ? '▲ ' : '▼ ') + Math.abs(ch).toFixed(1) + ' %'}</td></tr>`;
  };
  return `<div class="card"><div style="display:flex;justify-content:space-between;align-items:center"><b>${H.year} vs ${py} · mismas fechas (${H.from.slice(8)}/${H.from.slice(5, 7)} al ${H.to.slice(8)}/${H.to.slice(5, 7)})</b><button class="btn sm" data-act="hcmp">Ocultar</button></div>
 <table class="t" style="margin-top:8px"><thead><tr><th></th><th>${H.year}</th><th>${py}</th><th>Variación</th></tr></thead><tbody>
 ${row('Ventas', s.n, p.n, n)}${row('Total', s.tot, p.tot, money)}${row('Promedio por venta', s.n ? s.tot / s.n : 0, p.n ? p.tot / p.n : 0, money)}${row('Personas (mesas)', s.ppl, p.ppl, n)}${row('Promedio por persona', s.ppl ? s.mesaT / s.ppl : 0, p.ppl ? p.mesaT / p.ppl : 0, money)}${row('Propinas', s.tip, p.tip, money)}${row('Delivery', s.byT['Delivery'] || 0, p.byT['Delivery'] || 0, money)}</tbody></table>
 ${H.year === '2026' && H.to > '2026-11-28' ? '<small style="color:#888">El histórico de 2026 llega hasta el 28/11.</small>' : ''}</div>`;
}
export function barsHTML(vals: number[], labels: string[]): string {
  const mx = Math.max(1, ...vals);
  return `<div style="display:flex;gap:6px;align-items:flex-end;height:150px;padding-top:10px">${vals.map((v, i) => `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;height:100%" title="${labels[i]}: ${money(v)}"><small style="font-size:10px;color:#777;white-space:nowrap">${v ? Math.round((v / 1e6) * 10) / 10 + 'M' : ''}</small><div style="width:100%;background:var(--g);height:${(v / mx) * 100}%;min-height:${v ? 2 : 0}px;border-radius:2px 2px 0 0"></div><small style="margin-top:4px">${labels[i]}</small></div>`).join('')}</div>`;
}
export function fudoHTML(): string {
  const years = ['2026', '2025', '2024'];
  if (!H.year) {
    setTimeout(() => hLoad(years[0]), 0);
    return '<div class="pg">Cargando histórico…</div>';
  }
  const ysel = `<label>Año<select id="hy">${years.map((y) => `<option ${y === H.year ? 'selected' : ''}>${y}</option>`).join('')}</select></label>`;
  if (H.loading)
    return `<div class="pg"><div class="flt">${ysel}</div><div class="card">Cargando ventas de ${H.year} desde Firebase… (puede tardar unos segundos)</div></div>`;
  if (H.err)
    return `<div class="pg"><div class="flt">${ysel}</div><div class="card" style="color:#c00">No se pudo cargar el histórico: ${esc(H.err)} <button class="btn sm" data-act="hretry">Reintentar</button></div></div>`;
  const list = hFiltered();
  const s = hStats(list);
  const q = H.q.trim().toLowerCase();
  const rows = list
    .filter(({ r }) => !q || String(r[0]).includes(q) || (r[4] || '').toLowerCase().includes(q))
    .slice(0, H.lim);
  const cur = H.cache[H.year] || [];
  const pays = [...new Set(cur.map((x) => x.r[6] || 'Sin pago'))].filter((p) => !p.includes('-'));
  return `<div class="pg"><div class="flt">${ysel}<label>Desde<input type="date" data-h="from" value="${H.from}"></label><label>Hasta<input type="date" data-h="to" value="${H.to}"></label>
 <label>Tipo de venta<select data-h="type">${opt(
   [
     ['', 'Todos'],
     ['L', 'Mesa'],
     ['M', 'Mostrador'],
     ['D', 'Delivery'],
   ],
   H.type,
 )}</select></label>
 <label>Medio de pago<select data-h="pay">${opt([['', 'Todos'], ...pays.map((p) => [p, p])], H.pay)}</select></label><button class="btn sm" data-act="hcsvf">⬇ CSV</button></div>
 <div class="kp"><div><small>Ventas</small><b>${s.n.toLocaleString('es-CL')}</b></div><div><small>Total</small><b>${money(s.tot)}</b></div><div><small>Promedio por venta</small><b>${money(s.n ? s.tot / s.n : 0)}</b></div><div><small>Personas (mesas)</small><b>${s.ppl.toLocaleString('es-CL')}</b></div><div><small>Promedio por persona</small><b>${money(s.ppl ? s.mesaT / s.ppl : 0)}</b></div><div><small>Propinas</small><b>${money(s.tip)}</b></div><div><small>Descuentos</small><b>${money(s.disc)}</b></div><div><small>Envíos</small><b>${money(s.fee)}</b></div><div><small>Anuladas</small><b>${s.anul}</b></div></div>
 ${cmpHTML(s)}<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:14px"><div class="card"><b>Ventas por mes</b>${barsHTML(s.byM, MES)}</div><div class="card"><b>Ventas por día de la semana</b>${barsHTML(
   [1, 2, 3, 4, 5, 6, 0].map((i) => s.byW[i]),
   ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'],
 )}</div>
 <div class="card"><b>Por tipo de venta</b>${kvList(s.byT)}</div><div class="card"><b>Por medio de pago</b>${kvList(s.byP)}</div></div>
 <div class="card"><div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px"><b>Productos más vendidos</b><small style="color:#888">${s.rank.length} productos distintos</small></div>${rankHTML(s.rank, 40)}</div>
 <div style="display:flex;gap:8px;align-items:center;margin:6px 0 10px"><b style="font-size:15px">Ventas</b><input id="hq" placeholder="Buscar por N° o cliente" value="${esc(H.q)}" style="border:1px solid #ccc;border-radius:3px;padding:7px 9px;flex:1;max-width:280px"><small style="color:#888">mostrando ${rows.length} de ${list.length}</small></div>
 <table class="t"><thead><tr><th>ID</th><th>Fecha</th><th class="hm">Hora</th><th>Tipo</th><th class="hm">Cliente / Mesa</th><th>Pago</th><th>Total</th></tr></thead><tbody>${rows.map(({ r }) => `<tr class="${r[15] ? 'b-gray' : 'b-green'} ${H.sel === r[0] ? 'sel' : ''}" data-act="hsel2" data-v="${r[0]}"><td>${r[0]}</td><td>${r[11].replace(/-/g, '/')}</td><td class="hm">${esc(r[12])}</td><td>${r[15] ? '<span class="pill gray">Anulada</span>' : HT[r[1]] || esc(r[1])}</td><td class="hm">${r[1] === 'L' ? 'Mesa ' + r[2] + (r[3] ? ' · ' + r[3] + 'p' : '') : esc(r[4])}</td><td>${esc(r[6])}</td><td class="amt">${money(r[7])}</td></tr>`).join('') || '<tr><td class="no" colspan="7">Sin ventas</td></tr>'}</tbody></table>
 ${list.length > rows.length && !q ? `<div style="text-align:center;margin:12px"><button class="btn" data-act="hmore">Mostrar más resultados</button></div>` : ''}
 <p style="color:#888;font-size:12px">Datos importados desde Fudo. Último registro de ${H.year}: ${esc(cur[0]?.r[11] ?? '—')}.</p></div>`;
}
export function fudoPanel(): string {
  const x = H.sel != null && H.year ? (H.cache[H.year] || []).find((x) => x.r[0] === H.sel) : undefined;
  if (!x) return '<div class="empty">‹ Selecciona una venta</div>';
  const r = x.r;
  return `<div class="ph ${r[15] ? 'red' : 'blue'}"><button class="ib back" data-act="hdesel" aria-label="Volver">‹</button><h2>ID #${r[0]} · ${HT[r[1]] || r[1]}</h2></div>
 <div class="kv"><span>Fecha</span><b>${r[11].replace(/-/g, '/')}</b><span>Hora inicio</span><b>${esc(r[12])}</b><span>Hora cierre</span><b>${esc(r[13]) || '—'}</b>${r[1] === 'L' ? `<span>Mesa</span><b>${r[2]}</b><span>Personas</span><b>${r[3]}</b>` : ''}${r[4] ? `<span>Cliente</span><b>${esc(r[4])}</b>` : ''}<span>Pago</span><b>${esc(r[6]) || '—'}</b>${r[15] ? '<span>Estado</span><b>Anulada</b>' : ''}</div>
 <div class="items">${r[16].map(([q, n, a]) => `<div class="it" style="cursor:default"><span class="q">${q}</span><span class="n">${esc(n)}</span><span class="p">${money(a)}</span></div>`).join('')}</div>
 ${r[8] ? `<div class="subt"><span>Descuento</span><span>-${money(r[8])}</span></div>` : ''}${r[10] ? `<div class="subt"><span>Envío</span><span>${money(r[10])}</span></div>` : ''}
 <div class="tot"><span>Total:</span><b>${money(r[7])}</b></div>${r[9] ? `<div class="subt"><span>Propina</span><span>${money(r[9])}</span></div>` : ''}`;
}
