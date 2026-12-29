import type { User } from '../core/types';
import { sha } from '../core/utils';

/**
 * Usuario que ya usa este PIN (el hash es sha256(pin + ':' + id), así que hay que probar con cada uno).
 * `exceptId` excluye al propio usuario cuando cambia su PIN. Con PIN repetidos el login siempre
 * entraba como el primero de la lista (QA #3).
 */
export async function pinOwner(users: User[], pin: string, exceptId?: string): Promise<User | null> {
  for (const u of users) if (u.id !== exceptId && (await sha(pin + ':' + u.id)) === u.h) return u;
  return null;
}
