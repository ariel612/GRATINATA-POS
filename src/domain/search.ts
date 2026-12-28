import type { MenuItem } from '../core/types';

/** Minúsculas y sin acentos ("Champiñones" → "champinones"). */
export const norm = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/** El producto coincide con la búsqueda por nombre o categoría, sin importar acentos (QA #8). */
export const menuMatch = (m: MenuItem, q: string): boolean => {
  const n = norm(q.trim());
  return !n || norm(m.name).includes(n) || norm(m.cat).includes(n);
};

/** Sugerencias del buscador: primero las que coinciden por nombre, luego solo por categoría. */
export const searchMenu = (menu: MenuItem[], q: string, limit = 12): MenuItem[] => {
  const n = norm(q.trim());
  const live = menu.filter((m) => !m.out && menuMatch(m, q));
  const byName = live.filter((m) => norm(m.name).includes(n));
  return [...byName, ...live.filter((m) => !byName.includes(m))].slice(0, limit);
};
