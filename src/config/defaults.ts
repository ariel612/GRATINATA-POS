import type { Table, User, Zone } from '../core/types';

export const DEF_USERS: User[] = [
  { id: 'u1', name: 'Ariel', role: 'admin', h: '2125202a0564db195ae21a27d1d6385b4e63579a4831f175b5b992074be63ac9' },
  { id: 'u2', name: 'Caja', role: 'caja', h: 'a1565046521dda714b3e55d4ebfb82225be11a5dd1560db73de0499f7469b784' },
  { id: 'u3', name: 'Cocina', role: 'cocina', h: '8849fe43afae5ebd8d1db37f610051fd37e59e274d761f7046d3b46abbde10d9' },
];
export const T = (id: number, shape: string, x: number, y: number): Table => ({
  id: 'm' + id,
  label: String(id),
  shape,
  zone: 'Servir',
  x,
  y,
});
export const DEF_TABLES = (): Table[] => [
  T(7, 'round', 20, 18),
  T(5, 'round', 81, 18),
  T(3, 'round', 143, 18),
  T(1, 'round', 204, 18),
  T(8, 'sq', 20, 80),
  T(6, 'round', 81, 80),
  T(4, 'sq', 143, 80),
  T(2, 'round', 204, 80),
  T(9, 'sq', 20, 141),
  T(10, 'sq', 20, 202),
  T(11, 'sq', 20, 263),
  T(15, 'sq', 331, 145),
  T(16, 'sq', 453, 145),
  T(12, 'sq', 327, 202),
  T(13, 'sq', 388, 202),
  T(14, 'sq', 449, 202),
];
export const DEF_ZONES: Zone[] = [{ id: 'z1', name: 'Centro Limache', fee: 0 }];
export const CFG = 'cfg7';
