import { describe, expect, it } from 'vitest';
import { addressesOf, mergeAddress } from '../../src/domain/customers';

describe('direcciones guardadas del cliente', () => {
  it('un cliente antiguo aparece con su única dirección', () => {
    expect(addressesOf({ name: 'Ana', street: 'Prat', number: '1' })).toHaveLength(1);
    expect(addressesOf({ name: 'Ana' })).toEqual([]);
  });

  it('actualiza la misma dirección sin duplicarla y conserva la etiqueta', () => {
    const list = mergeAddress([{ street: 'Prat', number: '1', label: 'Casa', last: 1 }], {
      street: 'prat',
      number: '1',
      last: 2,
    });
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ label: 'Casa', last: 2 });
  });

  it('guarda 3 como máximo: sale la menos usada recientemente', () => {
    const list = [
      { street: 'A', last: 3 },
      { street: 'B', last: 1 },
      { street: 'C', last: 2 },
    ];
    expect(mergeAddress(list, { street: 'D', last: 4 }).map((a) => a.street)).toEqual(['A', 'C', 'D']);
  });
});
