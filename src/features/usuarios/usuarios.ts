import { CFG } from '../../config/defaults';
import { S } from '../../core/state';
import { arr, dayStr, esc } from '../../core/utils';
import { DB, deviceTag, writeErr } from '../../data/db';
import { ordersArr } from '../../domain/orders';
import { cuentaHTML } from '../cuenta/cuenta';
import { canEdit, isAdmin } from '../../domain/permissions';
import { PRAC } from '../../data/practice';
import { isMobile, isStation } from '../station/station';
import { CFGK } from '../../data/practice';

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
export function equipoHTML() {
  const st = S.cfg.station;
  const me = deviceTag();
  const ph = localStorage.gpos_printhere || 'auto';
  return `<div class="bar"><h1>Este equipo</h1><span style="font-weight:400">Código del equipo: <b>${esc(me)}</b></span></div><div class="sec">
 ${S.mode === 'firebase' ? `<h4>Cuenta del local</h4><div class="card" style="display:flex;flex-direction:column;gap:8px">${cuentaHTML()}</div>` : ''}
 <h4>Impresión</h4><div class="card" style="display:flex;flex-direction:column;gap:10px">
 <div><b>Estación de impresión:</b> ${st ? `<b style="color:#2c9c5a">${esc(st.name || '')}</b> (equipo ${esc(st.dev)})${st.dev === me ? ' — <b>es este equipo</b>' : ''}` : '<span style="color:#888">ninguna</span>'}</div>
 <div style="color:#666">La estación es el PC del local con la impresora. Recibe e imprime sola las comandas, anulaciones y precuentas que se hagan desde cualquier celular. Debe quedar con el POS abierto.</div>
 ${isAdmin() ? `<div>${isStation() ? '<button class="btn" data-act="stoff">Dejar de ser estación</button>' : '<button class="btn go" data-act="ston">Usar este equipo como estación de impresión</button>'}</div>` : ''}
 <label style="display:flex;gap:8px;align-items:center">Imprimir en este equipo: <select id="phere"><option value="auto" ${ph === 'auto' ? 'selected' : ''}>Automático (${isMobile() ? 'no, es celular' : 'sí'})</option><option value="1" ${ph === '1' ? 'selected' : ''}>Sí</option><option value="0" ${ph === '0' ? 'selected' : ''}>No (mandar a la estación)</option></select></label>
 <small style="color:#888">Para que el PC imprima sin mostrar el diálogo, ábrelo con el acceso directo "Gratinata POS impresion automatica" (ver docs/IMPRESION.md).</small></div>
 ${
   isAdmin()
     ? `<h4>Modo práctica</h4><div class="card" style="display:flex;flex-direction:column;gap:10px">
 <div style="color:#666">Usa una zona aparte de la base de datos para ensayar con varios equipos sin tocar las ventas reales. Se activa por equipo: actívalo en todos los equipos que participen. Copia el menú, los usuarios y las mesas actuales.</div>
 <div>${PRAC ? '<b style="color:#c47f00">🧪 Activado en este equipo</b> <button class="btn" data-act="pracoff">Volver al modo real</button> <button class="btn rd" data-act="pracwipe">Borrar pedidos de práctica</button> <button class="btn go" data-act="websim">🌐 Simular pedido web</button>' : '<button class="btn" data-act="pracon">🧪 Activar modo práctica en este equipo</button>'}</div></div>`
     : ''
 }
 </div>`;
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
  localStorage[CFGK] = JSON.stringify(S.cfg);
  DB.set(CFG + '/users', S.cfg.users).catch(writeErr);
  return true;
}
