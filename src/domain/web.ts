import { arr, dtStr } from '../core/utils';
import type {
  Client,
  Dict,
  Extra,
  Item,
  MenuItem,
  ModGroup,
  Order,
  OrderType,
  WebItem,
  WebOrder,
  Zone,
} from '../core/types';

/**
 * Pedidos de la página web → pedidos del POS.
 * La web solo dice QUÉ pidió el cliente; los precios, el envío y el total los pone el POS
 * con su propio menú, para que nadie pueda cambiar un precio desde el navegador.
 */

/** Texto comparable: minúsculas, sin tildes y con espacios simples. */
export const norm = (s: unknown): string =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();

export const webItems = (w: WebOrder): WebItem[] => arr(w.items).filter((i) => i && i.name && +i.qty > 0);

/** Pedidos web por aceptar, el más antiguo primero. */
export const pendingWeb = (d: Dict<WebOrder>): (WebOrder & { id: string })[] =>
  Object.entries(d || {})
    .filter(([, w]) => w && w.status === 'nuevo')
    .map(([id, w]) => ({ ...w, id }))
    .sort((a, b) => a.ts - b.ts);

/** Producto del menú: primero por id, si no por nombre. */
export function findMenu(it: WebItem, menu: MenuItem[]): MenuItem | undefined {
  if (it.pid != null) {
    const m = menu.find((x) => x.id === +it.pid!);
    if (m && norm(m.name) === norm(it.name)) return m;
    // id que no coincide con el nombre: manda el nombre (el menú pudo cambiar)
    if (m && !menu.some((x) => norm(x.name) === norm(it.name))) return m;
  }
  const n = norm(it.name);
  return menu.find((x) => norm(x.name) === n);
}

/** Adicionales elegidos que existen para la categoría del producto (con su precio) y los que no. */
export function extFor(names: string[] | undefined, m: MenuItem, mods: ModGroup[]): { ext: Extra[]; rest: string[] } {
  const ext: Extra[] = [],
    rest: string[] = [];
  const opts = mods.filter((g) => arr(g.cats).includes(m.cat)).flatMap((g) => arr(g.items));
  for (const name of arr(names)) {
    const o = opts.find((x) => norm(x.n) === norm(name));
    if (o) ext.push({ n: o.n, p: +o.p || 0 });
    else rest.push(String(name));
  }
  return { ext, rest };
}

/** Zona y envío: la del POS si existe con ese nombre; si no, lo que calculó la web. */
export function zoneFor(w: WebOrder, zones: Zone[]): { zone: string | null; fee: number; known: boolean } {
  if (w.tipo !== 'delivery') return { zone: null, fee: 0, known: true };
  const z = zones.find((x) => norm(x.name) === norm(w.zona));
  if (z) return { zone: z.name, fee: +z.fee || 0, known: true };
  return { zone: w.zona ? String(w.zona) : 'Web', fee: Math.max(0, Math.round(+(w.envio || 0) || 0)), known: false };
}

/** Datos que no tienen campo propio en el pedido: van en la nota que ven caja y cocina. */
export function webNote(w: WebOrder, missing: string[] = []): string {
  const c = w.cliente || {};
  return [
    '🌐 Pedido web',
    w.programado ? '⏰ Programado: ' + dtStr(w.programado) : '',
    w.pago ? 'Paga con ' + w.pago : '',
    c.ref ? 'Ref: ' + c.ref : '',
    w.cupon && w.cupon.code
      ? 'Cupón ' +
        w.cupon.code +
        (w.cupon.pct ? ' −' + w.cupon.pct + '%' : '') +
        (w.cupon.desc ? ' (' + w.cupon.desc + ')' : '') +
        ': aplicar descuento'
      : '',
    missing.length ? '⚠ No está en el menú: ' + missing.join(', ') : '',
    w.nota ? String(w.nota) : '',
  ]
    .filter(Boolean)
    .join(' · ');
}

export interface WebConversion {
  type: OrderType;
  extra: Partial<Order>;
  /** productos que no se encontraron en el menú ("2× Nombre") */
  missing: string[];
  /** productos marcados como agotados en el POS */
  out: string[];
  /** la zona no existe en el POS: se usó el envío que calculó la web */
  zoneUnknown: boolean;
}

/** Convierte un pedido web en los datos de un pedido del POS (sin número ni usuario). */
export function webToOrder(
  w: WebOrder,
  id: string,
  cfg: { menu: MenuItem[]; mods: ModGroup[]; zones: Zone[] },
  key: (i: number) => string,
  now: number,
  by: string,
): WebConversion {
  const items: Dict<Item> = {},
    missing: string[] = [],
    out: string[] = [];
  webItems(w).forEach((it, i) => {
    const qty = Math.max(1, Math.round(+it.qty));
    const m = findMenu(it, arr(cfg.menu));
    if (!m) {
      missing.push(qty + '× ' + it.name);
      return;
    }
    if (m.out) out.push(m.name);
    const { ext, rest } = extFor(it.ext, m, arr(cfg.mods));
    const note = [it.note || '', rest.length ? 'Con: ' + rest.join(', ') : ''].filter(Boolean).join(' · ');
    const x: Item = { pid: m.id, name: m.name, price: m.price, qty, note, sent: false, ts: now + i / 1000, by };
    if (ext.length) x.ext = ext;
    items[key(i)] = x;
  });
  const c = w.cliente || {};
  const client: Client = {
    name: String(c.name || '').trim(),
    phone: String(c.phone || '').trim(),
    street: c.street || '',
    number: c.number || '',
    apt: c.apt || '',
    hood: c.hood || '',
  };
  const type: OrderType = w.tipo === 'delivery' ? 'delivery' : 'mostrador';
  const z = zoneFor(w, arr(cfg.zones));
  return {
    type,
    extra: { client, zone: z.zone, fee: z.fee, note: webNote(w, missing), items, web: id },
    missing,
    out,
    zoneUnknown: !z.known,
  };
}
