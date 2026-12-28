import { S } from '../core/state';
import { arr } from '../core/utils';
import type { Client } from '../core/types';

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
