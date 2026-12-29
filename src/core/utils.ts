import type { Dict } from './types';

/**
 * Elemento de formulario/DOM genérico. El código original trata cualquier nodo como input
 * (value, checked, dataset, focus…), así que se tipa como HTMLInputElement.
 */
export type El = HTMLInputElement;

/** querySelector sin null: igual que el original, falla si el selector no existe. */
export const $ = <T extends Element = El>(s: string, r: ParentNode = document): T => r.querySelector(s) as T;

const ESC: Dict<string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
/** Escapa texto para interpolarlo en HTML. Usar SIEMPRE en datos ingresados por usuarios. */
export const esc = (s: unknown): string => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

/** Formato CLP: 12990 → "$12.990". */
export const money = (n: number | null | undefined): string => '$' + Math.round(n || 0).toLocaleString('es-CL');

export const TZ = 'America/Santiago';
type TS = number | string | Date | undefined | null;
const valid = (ts: TS) => ts != null && isFinite(+new Date(ts));
/** Día en zona Chile, formato YYYY-MM-DD. */
export const dayStr = (ts: number | Date): string => new Date(ts).toLocaleDateString('en-CA', { timeZone: TZ });
export const timeStr = (ts: TS): string =>
  !valid(ts)
    ? '—'
    : new Date(ts as number).toLocaleTimeString('es-CL', { timeZone: TZ, hour: '2-digit', minute: '2-digit' });
/** "dd/mm/aa hh:mm:ss" en zona Chile; "—" si la fecha es inválida. */
export const dtStr = (ts: TS): string => {
  if (!valid(ts)) return '—';
  const p = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: TZ,
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    })
      .formatToParts(new Date(ts as number))
      .map((x) => [x.type, x.value]),
  );
  return `${p.day}/${p.month}/${p.year} ${p.hour}:${p.minute}:${p.second}`;
};

/** Firebase guarda arrays como objetos {0:..,1:..}; esto normaliza a array sin nulos. */
export const arr = <T>(v: T[] | Dict<T> | null | undefined): T[] =>
  !v ? [] : Array.isArray(v) ? v.filter((x) => x != null) : Object.values(v);

/** Copia profunda apta para JSON (undefined → null), como exige Firebase. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const clean = (v: any): any => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
/** Texto legible de un error de Firebase/JS (code > message > String). */
export const errMsg = (e: unknown): string => {
  const x = e as { code?: string; message?: string } | null;
  return x?.code || x?.message || String(e);
};
/**
 * Monto en pesos escrito por el usuario: dígitos con puntos o espacios de miles y "$" opcional.
 * Devuelve NaN si está vacío o trae signo, letras o decimales: antes "-5000" se tomaba como 5000
 * y un precio vacío como 0 (QA #6 y #7).
 */
export const parseCLP = (v: unknown): number => {
  const s = String(v ?? '').trim();
  if (!/^\$?\s*\d[\d.\s]*$/.test(s)) return NaN;
  return Number(s.replace(/[$.\s]/g, ''));
};
export const wait = <T>(ms: number, v?: T): Promise<T | undefined> => new Promise((r) => setTimeout(() => r(v), ms));
export const withTO = <T>(p: Promise<T>, ms: number): Promise<T> =>
  Promise.race([
    p,
    wait(ms).then(() => {
      throw new Error('timeout');
    }),
  ]);
export async function sha(s: string): Promise<string> {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
}
