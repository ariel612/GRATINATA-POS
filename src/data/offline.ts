import { RT } from '../core/runtime';
import { S } from '../core/state';
import { toast } from '../core/toast';
import { clean } from '../core/utils';
import type { Writes } from '../core/types';
import { writeErr } from './db';
import { fb } from './firebase';
import { softRender } from '../ui/render';
import { LS, PX } from './practice';

/* ===== Guardado sin internet =====
   cache: última copia conocida de los datos (para abrir sin internet)
   outbox: cambios que la base de datos aún no confirma; se reenvían hasta que confirme */

export interface OutboxEntry {
  id: string;
  w: Writes;
}
type Node = Record<string, unknown>;

export const OFF = {
  online: false,
  failed: false,
  got: {} as Record<string, boolean>,
  cache: {} as Record<string, unknown>,
  subs: {} as Record<string, (v: unknown) => void>,
  flight: new Set<string>(),
};
/** Claves de localStorage (contrato: no cambiar). */
export const OB = 'gpos_outbox' + LS,
  CK = (p: string) => 'gpos_cache_' + (LS ? 'P_' : '') + p;

export const readJSON = <T>(k: string, d: T): T => {
  try {
    return JSON.parse(localStorage.getItem(k) as string) ?? d;
  } catch {
    return d;
  }
};
export const keepLocal = (k: string, v: unknown): void => {
  try {
    localStorage.setItem(k, JSON.stringify(v));
  } catch {
    toast('⚠ No se pudo guardar en este equipo: memoria llena', 8000);
  }
};
export const outbox = (): OutboxEntry[] => readJSON<OutboxEntry[]>(OB, []);

/** Mientras no haya datos del servidor, los cambios se aplican sobre la copia guardada. */
export function applyLocal(w: Writes, only?: string): void {
  const touched = new Set<string>();
  for (const [p, v] of Object.entries(w)) {
    const [root, ...ks] = p.split('/');
    if (!OFF.subs[root] || OFF.got[root] || (only && root !== only)) continue;
    if (!ks.length) OFF.cache[root] = v;
    else {
      let o = (OFF.cache[root] ??= {}) as Node;
      for (const x of ks.slice(0, -1)) {
        if (o[x] == null || typeof o[x] !== 'object') o[x] = {};
        o = o[x] as Node;
      }
      const last = ks[ks.length - 1];
      if (v === null) delete o[last];
      else o[last] = v;
    }
    touched.add(root);
  }
  for (const r of touched) {
    keepLocal(CK(r), OFF.cache[r]);
    OFF.subs[r](clean(OFF.cache[r]));
  }
}

export function send(e: OutboxEntry): Promise<void> {
  if (OFF.flight.has(e.id)) return Promise.resolve();
  OFF.flight.add(e.id);
  return fb()
    .D.update(fb().D.ref(fb().db), PX(e.w))
    .then(
      () => {
        OFF.flight.delete(e.id);
        const rest = outbox().filter((x) => x.id !== e.id);
        keepLocal(OB, rest);
        const was = OFF.failed;
        if (!rest.length) OFF.failed = false;
        if (S.offline || was) softRender();
      },
      (err) => {
        OFF.flight.delete(e.id);
        OFF.failed = true;
        softRender();
        throw err;
      },
    );
}

/** Escribe en Firebase pasando por el outbox (salvo `volatile`, que no se reintenta). */
export function write(paths: Writes, volatile?: boolean): Promise<void> {
  const w: Writes = clean(paths);
  if (volatile) return fb().D.update(fb().D.ref(fb().db), PX(w));
  const e = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8), w };
  keepLocal(OB, [...outbox(), e]);
  const p = send(e);
  applyLocal(w);
  if (S.offline) softRender();
  return p;
}

/** Reenvía todo lo pendiente del outbox. */
export function flush(): void {
  if (RT.FB && RT.FB.auth.currentUser) outbox().forEach((e) => send(e).catch(writeErr));
}
