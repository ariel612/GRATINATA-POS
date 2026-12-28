import { S } from '../../core/state';
import { toast } from '../../core/toast';
import { sha } from '../../core/utils';
import { modsFor, subsFor } from '../../domain/permissions';
import { dropDraft } from '../../ui/drafts';
import { render } from '../../ui/render';

export const saveUser = () => (localStorage.gpos_user = JSON.stringify(S.user));
export function logout() {
  dropDraft('delivery');
  dropDraft('mostrador');
  S.user = null;
  S.pin = '';
  S.sel = null;
  localStorage.removeItem('gpos_user');
  render();
}
export async function tryPin() {
  const pin = S.pin;
  let found = null;
  for (const u of S.cfg.users) {
    if ((await sha(pin + ':' + u.id)) === u.h) {
      found = u;
      break;
    }
  }
  S.pin = '';
  if (found) {
    S.user = { id: found.id, name: found.name, role: found.role };
    saveUser();
    S.mod = modsFor()[0];
    S.sub = subsFor(S.mod)[0][0];
    S.sel = null;
    render();
  } else {
    toast('PIN incorrecto');
    render();
  }
}
