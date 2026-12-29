import type { Writes } from '../core/types';

/**
 * Modo práctica: este equipo usa la zona `practica/` de la base de datos para ensayar sin tocar
 * las ventas reales. Se activa por equipo (localStorage `gpos_prac`). El histórico de Fudo se sigue
 * leyendo del real (solo lectura).
 */
export const PRAC: boolean = typeof localStorage !== 'undefined' && localStorage.getItem('gpos_prac') === '1';

/** Rutas que no se separan en práctica. */
const SHARED = /^(historico|\.info)(\/|$)/;

/** Ruta real en la base de datos para una ruta lógica de la app. */
export const prefixPath = (p: string, prac: boolean = PRAC): string =>
  prac && p && !SHARED.test(p) ? 'practica/' + p : p;
export const PP = (p: string): string => prefixPath(p);

/** Escritura multi-ruta con las rutas traducidas a la zona de práctica. */
export const prefixWrites = (w: Writes, prac: boolean = PRAC): Writes =>
  prac ? Object.fromEntries(Object.entries(w).map(([k, v]) => [prefixPath(k, true), v])) : w;
export const PX = (w: Writes): Writes => prefixWrites(w);

/** Sufijo de las claves de localStorage para no mezclar la copia local de práctica con la real. */
export const LS = PRAC ? '_P' : '';
export const CFGK = 'gpos7_cfg' + LS;
export const LROOTK = 'gpos7' + LS;
