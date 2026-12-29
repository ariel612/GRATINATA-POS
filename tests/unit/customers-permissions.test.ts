import { beforeEach, describe, expect, it } from 'vitest';
import { S } from '../../src/core/state';
import { addr, custKey, phoneWA, riderName, zoneName } from '../../src/domain/customers';
import { canEdit, isAdmin, modsFor, subsFor } from '../../src/domain/permissions';

describe('clientes', () => {
  beforeEach(() => {
    S.cfg.zones = [{ id: 'z1', name: 'Centro', fee: 1500 }];
    S.cfg.riders = [{ id: 'r1', name: 'Rafa', phone: '912345678' }];
  });
  it('phoneWA normaliza celulares chilenos', () => {
    expect(phoneWA('9 1234 5678')).toBe('56912345678');
    expect(phoneWA('1234 5678')).toBe('56912345678');
    expect(phoneWA('+56 9 1234 5678')).toBe('56912345678');
    expect(phoneWA(null)).toBe('');
  });
  it('custKey usa los últimos 9 dígitos', () => {
    expect(custKey({ phone: '+56 9 1234 5678' })).toBe('p912345678');
    expect(custKey({ phone: '123' })).toBeNull();
  });
  it('addr arma la dirección', () => {
    expect(addr({ street: 'Prat', number: '10', apt: '3', hood: 'Centro' })).toBe('Prat 10 Dpto 3 Centro');
    expect(addr(undefined)).toBe('');
  });
  it('zoneName y riderName', () => {
    expect(zoneName('z1')).toBe('Centro');
    expect(zoneName('__manual')).toBe('Otro monto');
    expect(zoneName('')).toBe('');
    expect(zoneName('zz')).toBe('');
    expect(riderName('r1')).toBe('Rafa');
    expect(riderName('x')).toBe('');
  });
});

describe('permisos por rol', () => {
  it('admin ve todo; caja no ve productos ni cierre', () => {
    S.user = { id: 'u1', name: 'A', role: 'admin' };
    expect(isAdmin()).toBe(true);
    expect(modsFor()).toEqual(['rest', 'cocina', 'ventas', 'productos', 'usuarios']);
    S.user = { id: 'u2', name: 'C', role: 'caja' };
    expect(isAdmin()).toBe(false);
    expect(modsFor()).toEqual(['rest', 'cocina', 'ventas', 'usuarios']);
    expect(subsFor('ventas').map((s) => s[0])).toEqual(['historial', 'ranking', 'fudo']);
    expect(subsFor('usuarios').map((s) => s[0])).toEqual(['repartidores', 'equipo']);
  });
  it('cocina solo ve comandas', () => {
    S.user = { id: 'u3', name: 'K', role: 'cocina' };
    expect(modsFor()).toEqual(['cocina']);
  });
  it('canEdit exige datos cargados en modo Firebase', () => {
    document.body.innerHTML = '<div id="toast"></div>';
    S.mode = 'local';
    expect(canEdit()).toBe(true);
    S.mode = 'firebase';
    S.loaded = false;
    expect(canEdit()).toBe(false);
    S.loaded = true;
    expect(canEdit()).toBe(true);
  });
});
