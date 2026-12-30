import { bloqueoHTML } from '../features/cuenta/cuenta';
import { paintAddresses } from '../features/clientes/clientes';
import { RT } from '../core/runtime';
import { S, me } from '../core/state';
import { $, esc } from '../core/utils';
import { OFF, outbox } from '../data/offline';
import { MODS, modsFor, subsFor } from '../domain/permissions';
import { cocinaHTML } from '../features/cocina/cocina';
import { H, fudoHTML, fudoPanel } from '../features/fudo/fudo';
import { loginHTML } from '../features/login/view';
import { mesasHTML } from '../features/mesas/view';
import { panelHTML } from '../features/panel/view';
import { modsHTML, productosHTML, promosHTML, zonesHTML } from '../features/productos/productos';
import { PRAC } from '../data/practice';
import { webBarHTML } from '../features/web/web';
import { deliveryHTML, mostradorHTML } from '../features/rest/lists';
import { equipoHTML, ridersHTML, usuariosHTML } from '../features/usuarios/usuarios';
import { cierreHTML, cierresHTML } from '../features/ventas/cierre';
import { historialHTML, rankingHTML, ventaPanel } from '../features/ventas/views';
import { restoreDraft, saveDraft } from './drafts';
import { svg } from './icons';

export function softRender() {
  const a = document.activeElement;
  if (a && /INPUT|TEXTAREA|SELECT/.test(a.tagName) && $('#app').contains(a)) {
    RT.pending = true;
    if (S.user && !a.closest('#L')) renderList();
    return;
  }
  render();
}
export function status() {
  if (S.mode === 'local') return ['warn', 'Modo local'];
  if (/permission/i.test(S.netErr)) return ['err', 'Acceso denegado'];
  if (!S.conn) return ['warn', 'Sin conexión'];
  return ['ok', 'En línea'];
}
export const scrollers = () => [...document.querySelectorAll('#app .L, #app .R, #app .side')];
export function render() {
  const app = $('#app');
  saveDraft();
  const view = S.mod + '/' + S.sub,
    tops = view === RT.lastView ? scrollers().map((x) => x.scrollTop) : [];
  RT.lastView = view;
  if (S.denied || /admin-restricted|operation-not-allowed/.test(S.authErr || '')) {
    app.innerHTML = bloqueoHTML();
    return;
  }
  if (!S.user) {
    app.innerHTML = loginHTML();
    return;
  }
  const mods = modsFor();
  if (!mods.includes(S.mod)) {
    S.mod = mods[0];
    S.sub = subsFor(S.mod)[0][0];
  }
  const subs = subsFor(S.mod);
  if (!subs.find((s) => s[0] === S.sub)) S.sub = subs[0][0];
  const [sc, sl] = status();
  const nT = Object.values(S.tickets).filter((t) => t.status === 'nuevo' && !t.kind).length;
  let banner = '';
  if (S.mode === 'firebase' && (/permission/i.test(S.netErr) || (S.authErr && S.conn)))
    banner = `<div class="banner"><b>Firebase rechazó el acceso.</b> Revisa docs/SECURITY.md.${S.authErr ? ' Detalle: ' + esc(S.authErr) : ''}</div>`;
  if (!banner && S.mode === 'local')
    banner = `<div class="banner"><b>⚠ No se pudo conectar con la base de datos (modo local).</b> Los pedidos que crees ahora quedan solo en este equipo: no llegan a cocina ni a otros equipos y no se sincronizan después. Revisa el internet y <button class="btn sm" data-act="reload">Reintentar</button></div>`;
  else if (!banner && S.mode === 'firebase') {
    const n = outbox().length;
    if (S.offline)
      banner = `<div class="banner"><b>⚠ Sin internet.</b> Ingresa y maneja los pedidos <b>solo desde recepción</b> (el equipo de la impresora). Los cambios quedan guardados en este equipo y se suben solos al volver la conexión.${n ? ` <b>Cambios por subir: ${n}</b>` : ''}</div>`;
    else if (OFF.failed && n)
      banner = `<div class="banner"><b>⚠ Hay ${n} cambio(s) sin subir.</b> Siguen guardados en este equipo. <button class="btn sm" data-act="reload">Reintentar</button></div>`;
  }
  app.innerHTML = `<div class="top"><div class="lg"><b>GRATI<br>NATA</b></div><div class="ic">${mods.map((m) => `<button class="${S.mod === m ? 'on' : ''}" title="${MODS[m].t}" aria-label="${MODS[m].t}" data-act="mod" data-v="${m}">${svg(m)}${m === 'cocina' && nT ? `<span class="bd">${nT}</span>` : ''}</button>`).join('')}</div>
 <div class="rt"><span class="sq" title="${sl}"><i class="dot ${sc}"></i><span>${sl}</span></span><button class="sq" data-act="logout" title="Cerrar sesión" aria-label="Cerrar sesión de ${esc(me().name)}">👤 <span>${esc(me().name)}</span></button></div></div>
 <div class="subn">${subs.map((s) => `<button class="${S.sub === s[0] ? 'on' : ''}" data-act="sub" data-v="${s[0]}">${s[1]}</button>`).join('')}${S.mod === 'rest' && S.sub === 'mesas' ? `<div class="srch">⌕<input id="tq" placeholder="Ir a mesa" value="${esc(S.tq)}"></div>` : ''}</div>
 ${PRAC ? '<div class="prac">🧪 MODO PRÁCTICA: estos pedidos no son reales y no afectan las ventas</div>' : ''}${banner}${webBarHTML()}<div class="split" id="split">${safeBody()}</div>`;
  restoreDraft();
  paintAddresses();
  scrollers().forEach((x, i) => {
    if (tops[i]) x.scrollTop = tops[i];
  });
}
export function safeBody() {
  try {
    return bodyHTML();
  } catch (e) {
    console.error(e);
    return `<div class="L"><div class="pg"><div class="card">No se pudo mostrar esta pantalla (${esc((e as Error).message)}). <button class="btn sm" data-act="reload">Recargar</button></div></div></div>`;
  }
}
export function bodyHTML() {
  if (S.mod === 'rest')
    return `<div class="L" id="L">${S.sub === 'mesas' ? mesasHTML() : S.sub === 'delivery' ? deliveryHTML() : mostradorHTML()}</div><div class="R ${S.sel ? 'show' : ''}" id="R">${panelHTML()}</div>`;
  if (S.mod === 'cocina') return `<div class="L">${cocinaHTML()}</div>`;
  if (S.mod === 'ventas') {
    if (S.sub === 'historial')
      return `<div class="L" id="L">${historialHTML()}</div><div class="R ${S.vsel ? 'show' : ''}" id="R">${ventaPanel()}</div>`;
    if (S.sub === 'fudo')
      return `<div class="L" id="L">${fudoHTML()}</div><div class="R ${H.sel != null ? 'show' : ''}" id="R">${fudoPanel()}</div>`;
    return `<div class="L">${S.sub === 'ranking' ? rankingHTML() : S.sub === 'cierre' ? cierreHTML() : cierresHTML()}</div>`;
  }
  if (S.mod === 'productos')
    return S.sub === 'adicionales'
      ? `<div class="L">${modsHTML()}</div>`
      : S.sub === 'zonas'
        ? `<div class="L">${zonesHTML()}</div>`
        : S.sub === 'promos'
          ? `<div class="L">${promosHTML()}</div>`
          : productosHTML();
  if (S.mod === 'usuarios')
    return `<div class="L">${S.sub === 'repartidores' ? ridersHTML() : S.sub === 'equipo' ? equipoHTML() : usuariosHTML()}</div>`;
  return '';
}
export function renderList() {
  const l = $('#L');
  if (!l || S.mod !== 'rest') return;
  const st = l.scrollTop;
  l.innerHTML = S.sub === 'mesas' ? mesasHTML() : S.sub === 'delivery' ? deliveryHTML() : mostradorHTML();
  l.scrollTop = st;
}
export function renderPanel() {
  const r = $('#R');
  if (!r) return;
  saveDraft();
  if (S.sub === 'fudo' && S.mod === 'ventas') {
    r.className = 'R' + (H.sel != null ? ' show' : '');
    r.innerHTML = fudoPanel();
    return;
  }
  const st = r.scrollTop;
  r.className = 'R' + ((S.mod === 'rest' ? S.sel : S.vsel) ? ' show' : '');
  r.innerHTML = S.mod === 'rest' ? panelHTML() : ventaPanel();
  restoreDraft();
  paintAddresses();
  r.scrollTop = st;
}
