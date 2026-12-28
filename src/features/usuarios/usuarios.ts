import { CFG } from '../../config/defaults';
import { S } from '../../core/state';
import { arr, dayStr, esc } from '../../core/utils';
import { DB, writeErr } from '../../data/db';
import { ordersArr } from '../../domain/orders';
import { canEdit } from '../../domain/permissions';

export function ridersHTML() {
  return `<div class="bar"><h1>Repartidores</h1><button class="btn go" data-act="addrider">＋ Nuevo repartidor</button></div><div class="sec"><h4>Repartidores</h4><table class="t"><thead><tr><th>Nombre</th><th>WhatsApp</th><th class="hm">Pedidos hoy</th><th></th></tr></thead><tbody>${
    arr(S.cfg.riders)
      .map(
        (r) =>
          `<tr class="b-gray" style="cursor:default"><td>${esc(r.name)}</td><td>${esc(r.phone)}</td><td class="hm">${ordersArr().filter((o) => o.rider === r.id && dayStr(o.ts) === dayStr(Date.now())).length}</td><td style="white-space:nowrap"><button class="btn sm" data-act="edrider" data-id="${r.id}">Editar</button> <button class="btn sm" data-act="delrider" data-id="${r.id}">Eliminar</button></td></tr>`,
      )
      .join('') || '<tr><td class="no" colspan="4">Aún no hay repartidores</td></tr>'
  }</tbody></table>
 <h4>Cómo abrir WhatsApp en este equipo</h4><div class="card" style="display:flex;flex-direction:column;gap:8px">${[
   [
     'app',
     'App de WhatsApp instalada (WhatsApp para Mac/Windows o del celular): abre el chat del repartidor con el mensaje listo, sin pestañas. Recomendado.',
   ],
   ['copy', 'Copiar el mensaje: no abre nada; lo pegas en tu pestaña de WhatsApp Web ya abierta.'],
   ['web', 'WhatsApp Web: abre una pestaña nueva en cada envío (WhatsApp no permite reutilizarla).'],
   ['auto', 'Automático: app en el celular, WhatsApp Web en el computador.'],
 ]
   .map(
     (x) =>
       `<label style="display:flex;gap:8px;align-items:flex-start;cursor:pointer"><input type="radio" name="wamode" value="${x[0]}" ${(localStorage.gpos_wa || 'auto') === x[0] ? 'checked' : ''}> <span>${x[1]}</span></label>`,
   )
   .join('')}<small style="color:#888">Este ajuste se guarda solo en este equipo.</small></div>
 <p style="color:#888;font-size:12px">El botón de WhatsApp abre un chat con el repartidor con el pedido ya escrito (cliente, dirección con link a Google Maps, productos y monto a cobrar). Solo falta tocar "Enviar" en WhatsApp.</p></div>`;
}
export function usuariosHTML() {
  return `<div class="bar"><h1>Usuarios</h1><button class="btn go" data-act="adduser">＋ Nuevo usuario</button></div><div class="sec"><h4>Usuarios</h4><table class="t"><thead><tr><th>Nombre</th><th>Rol</th><th></th></tr></thead><tbody>${S.cfg.users
    .map(
      (u) =>
        `<tr class="b-gray" style="cursor:default"><td>${esc(u.name)}</td><td><select data-uf="role" data-id="${u.id}">${[
          ['admin', 'Administrador'],
          ['caja', 'Caja / garzón'],
          ['cocina', 'Cocina'],
        ]
          .map((r) => `<option value="${r[0]}" ${u.role === r[0] ? 'selected' : ''}>${r[1]}</option>`)
          .join(
            '',
          )}</select></td><td style="white-space:nowrap"><button class="btn sm" data-act="userpin" data-id="${u.id}">Cambiar PIN</button> <button class="btn sm" data-act="deluser" data-id="${u.id}">Eliminar</button></td></tr>`,
    )
    .join('')}</tbody></table>
 <p style="color:#888;font-size:12px">Los PIN se guardan como hash. Un PIN de 4 dígitos identifica al operador; no es una seguridad fuerte.</p></div>`;
}
export function saveUsers() {
  if (!canEdit()) return false;
  localStorage.gpos7_cfg = JSON.stringify(S.cfg);
  DB.set(CFG + '/users', S.cfg.users).catch(writeErr);
  return true;
}
