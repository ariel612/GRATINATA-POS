import { S } from '../core/state';
import { arr } from '../core/utils';
import type { Address, Client, Customer } from '../core/types';

export const zoneName = (id: string | null | undefined): string =>
  id === '__manual' || !id ? (id ? 'Otro monto' : '') : arr(S.cfg.zones).find((z) => z.id === id)?.name || '';
export const riderName = (id: string | null | undefined): string => {
  const r = arr(S.cfg.riders).find((x) => x.id === id);
  return r ? r.name : '';
};
export const phoneWA = (p: unknown): string => {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 9 && d[0] === '9') d = '56' + d;
  else if (d.length === 8) d = '569' + d;
  return d;
};
/** Clave de cliente por teléfono (últimos 9 dígitos), o null si no hay teléfono válido. */
export const custKey = (c: Client): string | null => {
  const d = String(c.phone || '')
    .replace(/\D/g, '')
    .slice(-9);
  return d.length >= 8 ? 'p' + d : null;
};
export const addr = (c: Client | null | undefined): string =>
  c ? [c.street, c.number, c.apt ? 'Dpto ' + c.apt : '', c.hood].filter(Boolean).join(' ') : '';

export const MAX_ADDRESSES = 3;
const norm = (v: unknown): string =>
  String(v || '')
    .toLowerCase()
    .replace(/\s+/g, '');
export const sameAddress = (a: Client | Address, b: Client | Address): boolean =>
  norm(a.street) === norm(b.street) && norm(a.number) === norm(b.number) && norm(a.apt) === norm(b.apt);
/** Direcciones de un cliente; los guardados antes tienen solo una, en los campos sueltos. */
export function addressesOf(c: Customer | null | undefined): Address[] {
  if (!c) return [];
  const list = arr(c.addresses);
  if (list.length) return list;
  if (!c.street) return [];
  const a: Address = { street: c.street, number: c.number || '', apt: c.apt || '', hood: c.hood || '' };
  if (c.zone) a.zone = c.zone;
  if (c.fee != null) a.fee = c.fee;
  if (c.last) a.last = c.last;
  return [a];
}
/** Agrega o actualiza una dirección; si pasan de 3, sale la que se usó hace más tiempo. */
export function mergeAddress(list: Address[], a: Address): Address[] {
  const out = list.slice();
  const i = out.findIndex((x) => sameAddress(x, a));
  if (i >= 0) out[i] = { ...out[i], ...a, ...(a.label || !out[i].label ? {} : { label: out[i].label }) };
  else out.push(a);
  while (out.length > MAX_ADDRESSES) {
    let old = -1;
    out.forEach((x, n) => {
      if (!sameAddress(x, a) && (old < 0 || (x.last || 0) < (out[old].last || 0))) old = n;
    });
    out.splice(old, 1);
  }
  return out;
}
