import { S, me } from '../core/state';
import { toast } from '../core/toast';
import type { Role } from '../core/types';

export type Sub = [id: string, label: string];
/** 1 = acceso a todas las subsecciones; array = solo esas. */
type Access = 1 | string[];

export const MODS: Record<string, { t: string; subs: Sub[] }> = {
  rest: {
    t: 'Restaurante',
    subs: [
      ['mostrador', 'Mostrador'],
      ['delivery', 'Delivery'],
      ['mesas', 'Mesas'],
    ],
  },
  cocina: { t: 'Cocina', subs: [['kds', 'Comandas']] },
  ventas: {
    t: 'Ventas',
    subs: [
      ['historial', 'Historial'],
      ['ranking', 'Productos vendidos'],
      ['cierre', 'Cierre del día'],
      ['cierres', 'Cierres anteriores'],
      ['fudo', 'Histórico Fudo'],
    ],
  },
  productos: {
    t: 'Productos',
    subs: [
      ['lista', 'Productos'],
      ['adicionales', 'Adicionales'],
      ['zonas', 'Zonas de envío'],
      ['promos', 'Listas de precios'],
    ],
  },
  usuarios: {
    t: 'Usuarios',
    subs: [
      ['lista', 'Usuarios'],
      ['repartidores', 'Repartidores'],
      ['equipo', 'Este equipo'],
    ],
  },
};
export const ROLE: Record<Role, Record<string, Access>> = {
  admin: {
    rest: 1,
    cocina: 1,
    ventas: ['historial', 'ranking', 'cierre', 'cierres', 'fudo'],
    productos: 1,
    usuarios: 1,
  },
  caja: { rest: 1, cocina: 1, ventas: ['historial', 'ranking', 'fudo'], usuarios: ['repartidores', 'equipo'] },
  cocina: { cocina: 1 },
};
export const modsFor = (): string[] => Object.keys(MODS).filter((m) => S.user && ROLE[me().role][m]);
export const subsFor = (m: string): Sub[] => {
  const r = ROLE[me().role][m];
  return MODS[m].subs.filter((s) => r === 1 || (Array.isArray(r) && r.includes(s[0])));
};
export const isAdmin = (): boolean => !!S.user && me().role === 'admin';
export function canEdit(): boolean {
  if (S.mode === 'local' || S.loaded) return true;
  toast('Aún sin conexión con la base de datos');
  return false;
}
