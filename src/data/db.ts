import { RT } from '../core/runtime';
import { CFG, DEF_TABLES, DEF_USERS, DEF_ZONES } from '../config/defaults';
import { DEF_MODS, MENU } from '../config/menu';
import { S } from '../core/state';
import { toast } from '../core/toast';
import { clean, withTO } from '../core/utils';
import type { Writes } from '../core/types';
import { L, lget, lnotify, lset } from './local';
import { CK, OFF, applyLocal, keepLocal, outbox, readJSON, write } from './offline';
import { errCode, fb } from './firebase';
import { render } from '../ui/render';
import { PP } from './practice';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Listener = (v: any) => void;

/**
 * Fachada de datos: misma API para Firebase (con outbox offline) y para modo local.
 * Las rutas son el contrato con la base de datos de producción.
 */
export const DB = {
  listen(p: string, cb: Listener): void {
    if (!RT.FB) {
      (L.subs[p] ??= []).push(cb);
      setTimeout(() => cb(clean(lget(p))), 0);
      return;
    }
    OFF.subs[p] = cb;
    OFF.cache[p] = readJSON(CK(p), null);
    fb().D.onValue(
      fb().D.ref(fb().db, PP(p)),
      (s) => {
        if (!OFF.online && !OFF.got[p]) return;
        OFF.got[p] = true;
        S.netErr = '';
        keepLocal(CK(p), s.val());
        cb(s.val());
      },
      (e) => {
        const x = e as Error & { code?: string };
        S.netErr = (x.code || '') + ' ' + (x.message || '');
        if (/permission/i.test(S.netErr)) S.denied = true;
        render();
      },
    );
    setTimeout(() => {
      if (OFF.got[p]) return;
      outbox().forEach((e) => applyLocal(e.w, p));
      if (OFF.cache[p] != null) cb(clean(OFF.cache[p]));
    }, 0);
  },
  set(p: string, v: unknown): Promise<void> {
    return RT.FB ? write({ [p]: v }) : (lset(p, v), lnotify(), Promise.resolve());
  },
  multi(o: Writes, volatile?: boolean): Promise<void> {
    return RT.FB
      ? write(o, volatile)
      : (Object.entries(o).forEach(([k, v]) => lset(k, v)), lnotify(), Promise.resolve());
  },
  /** Nueva clave única (push key en Firebase). */
  key(p: string): string {
    return RT.FB
      ? (fb().D.push(fb().D.ref(fb().db, PP(p))).key as string)
      : Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  },
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  async get(p: string, limit?: number, to = 10000): Promise<any> {
    if (RT.FB) {
      const { ref, get, query, limitToLast } = fb().D;
      const r = limit ? query(ref(fb().db, PP(p)), limitToLast(limit)) : ref(fb().db, PP(p));
      return (await withTO(get(r), to)).val();
    }
    return clean(lget(p));
  },
};

export const writeErr = (e: unknown): void => {
  const m: string = (e ? errCode(e) : '') || 'error';
  if (/permission/i.test(m)) {
    S.netErr = m;
    render();
  }
  toast('No se pudo guardar: ' + m, 4000);
};

/** Sufijo por equipo para números de pedido creados sin conexión. */
export const deviceTag = (): string =>
  localStorage.gpos_dev || (localStorage.gpos_dev = Math.random().toString(36).slice(2, 4).toUpperCase());

/** Número correlativo del pedido; sin conexión usa 'L<n>-<equipo>'. */
export async function nextNum(): Promise<number | string> {
  if (!RT.FB) {
    const n = ((lget('counter') as number) || 0) + 1;
    lset('counter', n);
    lnotify();
    return n;
  }
  try {
    if (!OFF.online) throw 0;
    const r = await withTO(
      fb().D.runTransaction(fb().D.ref(fb().db, PP('counter')), (v: number | null) => (v || 0) + 1),
      3000,
    );
    return r.snapshot.val();
  } catch {
    const n = (+localStorage.gpos_ln || 0) + 1;
    localStorage.gpos_ln = n;
    return 'L' + n + '-' + deviceTag();
  }
}

/** Crea la configuración por defecto si la base está vacía. */
export async function trySeed(): Promise<void> {
  if (RT.seeding) return;
  RT.seeding = true;
  const def = { menu: MENU, users: DEF_USERS, tables: DEF_TABLES(), mods: DEF_MODS, riders: [], zones: DEF_ZONES };
  try {
    if (RT.FB)
      await fb().D.runTransaction(fb().D.ref(fb().db, PP(CFG)), (c) =>
        c && c.menu && c.users && c.tables ? undefined : def,
      );
    else if (!lget(CFG)) {
      lset(CFG, def);
      lnotify();
    }
  } catch (e) {
    console.warn(e);
  }
  RT.seeding = false;
}
