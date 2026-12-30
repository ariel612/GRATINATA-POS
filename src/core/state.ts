import { DEF_TABLES, DEF_USERS, DEF_ZONES } from '../config/defaults';
import { DEF_MODS, MENU } from '../config/menu';
import { dayStr } from './utils';
import type { Cfg, Customer, Dict, Order, OrderStatus, OrderType, SessionUser, Ticket, WebOrder } from './types';

export type Selection =
  | { kind: 'order'; k: string; mesa?: string | null; type?: undefined }
  | { kind: 'opentable'; mesa: string; k?: undefined; type?: undefined }
  | { kind: 'new'; type: OrderType; k?: undefined; mesa?: undefined };

/** Resumen guardado en closings/{k} al cerrar el día. */
export interface ClosingSummary {
  ts: number;
  user: string;
  from: number;
  to: number;
  total: number;
  tips: number;
  n: number;
  people: number;
  mesaT: number;
  voids: number;
  byType: Dict<number>;
  byPay: Dict<number>;
  /** ranking de productos (top 30) */
  top: { name: string; pid?: number; qty: number; amt: number }[];
  /** propinas por usuario que atendió */
  tipBy?: Dict<number>;
  /** arqueo de efectivo (si se hizo) */
  arqueo?: Arqueo | null;
}
export interface Arqueo {
  fondo: number;
  contado: number;
  esperado: number;
  dif: number;
}
export type Closing = ClosingSummary & { k: string };

export interface Filters {
  from: string;
  to: string;
  type: string;
  user: string;
  pay: string;
  st: string;
  cat: string;
}

export interface AppState {
  customers: Dict<Customer>;
  cfg: Cfg;
  loaded: boolean;
  orders: Dict<Order>;
  tickets: Dict<Ticket>;
  /** pedidos de la página web (pedidos_web/) */
  web: Dict<WebOrder>;
  user: SessionUser | null;
  mod: string;
  sub: string;
  sel: Selection | null;
  pin: string;
  zone: string;
  edit: boolean;
  q: string;
  tq: string;
  pq?: string;
  f: Filters;
  pcat: string;
  hist: Closing[] | 'loading' | null;
  histSel: string | null;
  vsel: string | null;
  conn: boolean;
  offline?: boolean;
  netErr: string;
  /** la base rechazó la lectura: este equipo no está autorizado */
  denied: boolean;
  authErr: string;
  mode: 'local' | 'firebase';
}

/** Estado global de la app (antes: `const S` del script único). */
export const S: AppState = {
  customers: {},
  cfg: { menu: MENU, users: DEF_USERS, tables: DEF_TABLES(), mods: DEF_MODS, riders: [], zones: DEF_ZONES },
  loaded: false,
  orders: {},
  tickets: {},
  web: {},
  user: null,
  mod: 'rest',
  sub: 'mostrador',
  sel: null,
  pin: '',
  zone: 'Servir',
  edit: false,
  q: '',
  tq: '',
  f: { from: dayStr(Date.now()), to: dayStr(Date.now()), type: '', user: '', pay: '', st: '', cat: '' },
  pcat: '',
  hist: null,
  histSel: null,
  vsel: null,
  conn: true,
  netErr: '',
  denied: false,
  authErr: '',
  mode: 'local',
};

/** Estados válidos en el esquema v7; órdenes con otro estado se ignoran. */
export const V7ST: OrderStatus[] = ['en_curso', 'pagando', 'cerrada'];

/** Usuario en sesión. Solo llamar en código que corre con sesión iniciada. */
export const me = (): SessionUser => {
  if (!S.user) throw new Error('sin sesión');
  return S.user;
};
