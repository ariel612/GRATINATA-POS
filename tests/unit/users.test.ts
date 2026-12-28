import { describe, expect, it } from 'vitest';
import type { User } from '../../src/core/types';
import { sha } from '../../src/core/utils';
import { pinOwner } from '../../src/domain/users';

const user = async (id: string, name: string, pin: string): Promise<User> => ({
  id,
  name,
  role: 'caja',
  h: await sha(pin + ':' + id),
});

describe('QA #3: PIN único por usuario', () => {
  it('encuentra al usuario que ya usa el PIN', async () => {
    const users = [await user('u1', 'Ariel', '4826'), await user('u2', 'Caja', '5555')];
    expect((await pinOwner(users, '4826'))?.name).toBe('Ariel');
    expect(await pinOwner(users, '9999')).toBeNull();
  });
  it('al cambiar el PIN propio se ignora al mismo usuario', async () => {
    const users = [await user('u1', 'Ariel', '4826')];
    expect(await pinOwner(users, '4826', 'u1')).toBeNull();
  });
});
