import { S } from '../core/state';
import { arr } from '../core/utils';

export const zoneName = (id) =>
  id === '__manual' || !id ? (id ? 'Otro monto' : '') : (arr(S.cfg.zones).find((z) => z.id === id) || {}).name || '';
export const riderName = (id) => {
  const r = arr(S.cfg.riders).find((x) => x.id === id);
  return r ? r.name : '';
};
export const phoneWA = (p) => {
  let d = String(p || '').replace(/\D/g, '');
  if (d.length === 9 && d[0] === '9') d = '56' + d;
  else if (d.length === 8) d = '569' + d;
  return d;
};
export const custKey = (c) => {
  const d = String(c.phone || '')
    .replace(/\D/g, '')
    .slice(-9);
  return d.length >= 8 ? 'p' + d : null;
};
export const addr = (c) =>
  c ? [c.street, c.number, c.apt ? 'Dpto ' + c.apt : '', c.hood].filter(Boolean).join(' ') : '';
