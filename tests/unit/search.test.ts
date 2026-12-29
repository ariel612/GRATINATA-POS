import { describe, expect, it } from 'vitest';
import type { MenuItem } from '../../src/core/types';
import { menuMatch, norm, searchMenu } from '../../src/domain/search';

const m = (name: string, cat: string): MenuItem => ({ id: 1, name, cat, price: 1, out: false, fav: false });

describe('QA #8: búsqueda de productos', () => {
  it('norm quita acentos y mayúsculas', () => {
    expect(norm('Champiñones CAFÉ')).toBe('champinones cafe');
  });
  it('ignora acentos en ambos sentidos', () => {
    expect(menuMatch(m('Champiñones', 'EXTRAS'), 'champinon')).toBe(true);
    expect(menuMatch(m('CAFE PERSONAL', 'BEBIDAS'), 'café')).toBe(true);
  });
  it('también busca por categoría', () => {
    expect(menuMatch(m('MED Margarita', 'PIZZAS'), 'pizza')).toBe(true);
    expect(menuMatch(m('MED Margarita', 'PIZZAS'), 'bebida')).toBe(false);
  });
  it('búsqueda vacía coincide con todo', () => {
    expect(menuMatch(m('X', 'Y'), '  ')).toBe(true);
  });
  it('searchMenu: primero coincidencias por nombre, sin agotados, con límite', () => {
    const menu = [
      { ...m('LATTE', 'CAFETERÍA'), id: 1 },
      { ...m('CAFE PERSONAL', 'BEBIDAS'), id: 2 },
      { ...m('CAFÉ HELADO', 'BEBIDAS'), id: 3, out: true },
    ];
    expect(searchMenu(menu, 'cafe').map((x) => x.id)).toEqual([2, 1]);
    expect(searchMenu(menu, 'cafe', 1).map((x) => x.id)).toEqual([2]);
  });
});
