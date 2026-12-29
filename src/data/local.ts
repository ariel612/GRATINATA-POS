import { clean } from '../core/utils';
import { LROOTK } from './practice';

type Json = unknown;
type Node = Record<string, Json>;

/**
 * Base de datos en memoria + localStorage (clave `gpos7`) para el modo local.
 * Imita la API de rutas de Firebase: 'orders/abc/items'.
 */
export const L: { root: Node; subs: Record<string, ((v: Json) => void)[]> } = { root: {}, subs: {} };

export const lget = (p: string): Json => {
  let o: Json = L.root;
  for (const k of p.split('/').filter(Boolean)) {
    if (o == null || typeof o !== 'object') return null;
    o = (o as Node)[k];
  }
  return o === undefined ? null : o;
};

export function lset(p: string, v: Json): void {
  const ks = p.split('/').filter(Boolean);
  let o: Node = L.root;
  for (let i = 0; i < ks.length - 1; i++) {
    if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {};
    o = o[ks[i]] as Node;
  }
  if (v === null || v === undefined) delete o[ks[ks.length - 1]];
  else o[ks[ks.length - 1]] = clean(v);
}

/** Persiste en localStorage y notifica a los suscriptores. */
export function lnotify(): void {
  try {
    localStorage[LROOTK] = JSON.stringify(L.root);
  } catch {
    /* memoria llena: se mantiene en memoria */
  }
  for (const [p, cbs] of Object.entries(L.subs)) cbs.forEach((cb) => cb(clean(lget(p))));
}
