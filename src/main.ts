import type { El } from './core/utils';
import { fb } from './data/firebase';
// El orden de los estilos importa: replica el orden del <style> original.
import './styles/base.css';
import './styles/layout.css';
import './styles/panel.css';
import './styles/mesas.css';
import './styles/modal.css';
import './styles/pages.css';
import './styles/login.css';
import './styles/print.css';
import './styles/responsive.css';
import { RT } from './core/runtime';
import { CFG, DEF_ZONES } from './config/defaults';
import { initFirebase } from './data/firebase';
import { DEF_MODS } from './config/menu';
import { S, V7ST, me } from './core/state';
import { toast } from './core/toast';
import { $, arr, esc, money, parseCLP } from './core/utils';
import type { Filters } from './core/state';
import type { Cfg, Customer, Dict, ModGroup, Order, Promo, Role, Ticket, WebOrder } from './core/types';
import { stationScan } from './features/station/station';
import { WEB, onWeb } from './features/web/web';
import { DB, trySeed, writeErr } from './data/db';
import { L } from './data/local';
import { OFF, flush } from './data/offline';
import { addr, addressesOf, custKey } from './domain/customers';
import { menuMatch, searchMenu } from './domain/search';
import { canEdit } from './domain/permissions';
import { custSearch, fillCustomer, newRider, paintAddresses } from './features/clientes/clientes';
import { P, addPay, renderClose } from './features/cobro/cobro';
import { beep } from './features/cocina/cocina';
import { H, hLoad } from './features/fudo/fudo';
import { logout, saveUser } from './features/login/session';
import { editTable, saveTables } from './features/mesas/editor';
import { mesasHTML } from './features/mesas/view';
import { prodRows, saveCfg, saveMenu } from './features/productos/productos';
import { SP, renderSplit } from './features/split/split';
import { saveUsers } from './features/usuarios/usuarios';
import { arqInput } from './features/ventas/cierre';
import { act } from './ui/actions';
import './ui/handlers';
import { submitForm } from './ui/forms';
import type { ActData } from './ui/actions';
import { closeModal } from './ui/modal';
import { render, renderList, renderPanel, softRender } from './ui/render';
import { blockedBelowPaid } from './features/orders/actions';
import { CFGK, LROOTK } from './data/practice';

try {
  const c = JSON.parse(localStorage[CFGK] || 'null');
  if (c && c.menu && c.users && c.tables)
    S.cfg = {
      menu: arr(c.menu),
      users: arr(c.users),
      tables: arr(c.tables),
      mods: c.mods ? arr(c.mods) : DEF_MODS,
      riders: arr(c.riders),
      zones: c.zones ? arr(c.zones) : DEF_ZONES,
      promos: arr(c.promos),
      station: c.station || null,
    };
} catch {
  /* sin efecto: se ignora */
}
try {
  S.user = JSON.parse(localStorage.gpos_user || 'null');
} catch {
  /* sin efecto: se ignora */
}
try {
  L.root = JSON.parse(localStorage[LROOTK] || '{}');
} catch {
  /* sin efecto: se ignora */
}
await initFirebase();
if (RT.FB)
  fb().D.onValue(fb().D.ref(fb().db, '.info/connected'), (s) => {
    S.conn = !!s.val();
    OFF.online = S.conn;
    if (S.conn)
      (async () => {
        try {
          if (!fb().auth.currentUser) await fb().Au.signInAnonymously(fb().auth);
          S.authErr = '';
          flush();
        } catch (e) {
          const x = e as { code?: string; message?: string };
          S.authErr = x.code || x.message || 'error';
          render();
        }
      })();
    clearTimeout(RT.offT);
    if (S.conn) S.offline = false;
    else
      RT.offT = setTimeout(() => {
        S.offline = true;
        toast('Sin conexión con la base de datos: revisa el internet', 6000);
        softRender();
      }, 5000);
    setTimeout(render, 0);
  });
DB.listen(CFG, (v: Partial<Cfg> | null) => {
  if (v && v.menu && v.users && v.tables) {
    S.cfg = {
      menu: arr(v.menu),
      users: arr(v.users),
      tables: arr(v.tables),
      mods: v.mods ? arr<ModGroup>(v.mods).map((g) => ({ ...g, cats: arr(g.cats), items: arr(g.items) })) : DEF_MODS,
      riders: arr(v.riders),
      zones: v.zones ? arr(v.zones) : DEF_ZONES,
      promos: arr<Promo>(v.promos).map((p) => ({ ...p, cats: arr(p.cats) })),
      station: v.station || null,
    };
    S.loaded = true;
    stationScan();
    try {
      localStorage[CFGK] = JSON.stringify(S.cfg);
    } catch {
      /* sin efecto: se ignora */
    }
    if (S.user) {
      const u = S.cfg.users.find((x) => x.id === me().id);
      if (!u) logout();
      else if (u.role !== me().role) {
        S.user = { id: u.id, name: u.name, role: u.role };
        saveUser();
      }
    }
  } else {
    S.loaded = false;
    trySeed();
  }
  softRender();
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch((e) => console.warn(e));
DB.listen('orders', (v: Dict<Order> | null) => {
  S.orders = Object.fromEntries(
    Object.entries(v || {}).filter(([, o]) => o && o.type && o.ts && V7ST.includes(o.status)),
  );
  softRender();
});
DB.listen('customers', (v: Dict<Customer> | null) => {
  S.customers = v || {};
});
DB.listen('tickets', (v: Dict<Ticket> | null) => {
  const nv = v || {};
  // aviso a garzones/caja cuando cocina marca una comanda como lista
  if (RT.prevTS && S.user && me().role !== 'cocina')
    for (const [tk, t] of Object.entries(nv))
      if (t && !t.kind && t.status === 'listo' && RT.prevTS[tk] && RT.prevTS[tk] !== 'listo') {
        toast('🔔 Listo en cocina: ' + t.where + ' (#' + t.num + ')', 6000);
        beep();
        setTimeout(beep, 450);
      }
  RT.prevTS = Object.fromEntries(Object.entries(nv).map(([k, t]) => [k, t && t.status]));
  S.tickets = nv;
  stationScan();
  const n = Object.values(S.tickets).filter((t) => !t.kind).length;
  if (RT.lastT >= 0 && n > RT.lastT && S.user && S.mod === 'cocina') beep();
  RT.lastT = n;
  softRender();
});
DB.listen(WEB, (v: Dict<WebOrder> | null) => {
  onWeb(v, beep);
  softRender();
});
document.addEventListener('focusout', () => {
  if (RT.pending) {
    RT.pending = false;
    setTimeout(() => {
      const a = document.activeElement;
      if (!(a && /INPUT|TEXTAREA|SELECT/.test(a.tagName))) render();
      else RT.pending = true;
    }, 60);
  }
});
document.addEventListener('pointerdown', (e) => {
  if (!S.edit) return;
  const t = (e.target as El).closest<HTMLElement>('.tb');
  if (!t) return;
  const r = t.getBoundingClientRect();
  RT.drag = {
    el: t,
    id: t.dataset.tid || '',
    dx: e.clientX - r.left,
    dy: e.clientY - r.top,
    moved: false,
    sx: e.clientX,
    sy: e.clientY,
  };
  try {
    t.setPointerCapture(e.pointerId);
  } catch {
    /* sin efecto: se ignora */
  }
  e.preventDefault();
});
document.addEventListener('pointermove', (e) => {
  if (!RT.drag) return;
  if (Math.abs(e.clientX - RT.drag.sx) + Math.abs(e.clientY - RT.drag.sy) < 4 && !RT.drag.moved) return;
  const m = $('#map').getBoundingClientRect();
  RT.drag.x = Math.max(0, Math.round((e.clientX - RT.drag.dx - m.left) / 5) * 5);
  RT.drag.y = Math.max(0, Math.round((e.clientY - RT.drag.dy - m.top) / 5) * 5);
  RT.drag.moved = true;
  RT.drag.el.style.left = RT.drag.x + 'px';
  RT.drag.el.style.top = RT.drag.y + 'px';
});
document.addEventListener('pointerup', () => {
  if (!RT.drag) return;
  const d = RT.drag;
  RT.drag = null;
  if (d.moved) {
    const t = S.cfg.tables.find((t) => t.id === d.id);
    if (t && canEdit()) {
      t.x = d.x ?? t.x;
      t.y = d.y ?? t.y;
      saveTables();
    }
  } else editTable(d.id);
});
document.addEventListener('click', (e) => {
  const x = (e.target as El).closest('[data-x="c"]');
  if (x && x.closest('#modal') && !x.closest('#askf') && !x.closest('.md[onclick]')) {
    if (!$('#askf')) {
      closeModal();
      return;
    }
  }
  const b = (e.target as El).closest<El>('[data-act]');
  if (!b || (b.tagName === 'INPUT' && b.type !== 'checkbox')) return;
  if (b.closest('.tb') && S.edit) return;
  e.stopPropagation();
  act(b.dataset.act || '', b.dataset as ActData, b);
});
// Mensajes de validación en español para campos con data-msg (QA #10: el navegador lo mostraba en inglés)
document.addEventListener(
  'invalid',
  (e) => {
    const t = e.target as El;
    if (t.dataset?.msg && t.validity.valueMissing) t.setCustomValidity(t.dataset.msg);
  },
  true,
);
document.addEventListener('change', (e) => {
  const t = e.target as El;
  if (t.dataset?.msg) t.setCustomValidity('');
});
document.addEventListener('submit', async (e) => {
  const f = e.target as HTMLFormElement;
  if (!f.dataset.form) return;
  e.preventDefault();
  if (RT.saving) return;
  RT.saving = true;
  try {
    await submitForm(f);
  } finally {
    RT.saving = false;
  }
});
document.addEventListener('change', (e) => {
  const t = e.target as El;
  if (t.dataset.f !== undefined) {
    S.f[t.dataset.f as keyof Filters] = t.value;
    render();
  }
  if (t.dataset.promo) {
    const k = S.sel && S.sel.k,
      o = k ? S.orders[k] : undefined;
    if (!o || !k) return;
    const p = arr(S.cfg.promos).find((x) => x.id === t.value);
    const np: Promo | null = p ? { id: p.id, name: p.name, pct: +p.pct, cats: arr(p.cats) } : null;
    if (blockedBelowPaid(o, { ...o, promo: np })) {
      t.value = o.promo ? o.promo.id : '';
      return;
    }
    DB.multi({ ['orders/' + k + '/promo']: np }).catch(writeErr);
    o.promo = np;
    renderPanel();
    renderList();
  }
  if (t.dataset.pr) {
    const p = arr(S.cfg.promos)[Number(t.dataset.i)];
    if (!p) return;
    if (t.dataset.pr === 'pct') {
      const v = parseCLP(t.value);
      if (!(v > 0 && v <= 100)) {
        t.value = String(p.pct);
        toast('Porcentaje inválido: de 1 a 100');
        return;
      }
      p.pct = v;
    } else if (t.dataset.pr === 'cats')
      p.cats = t.value
        .split(',')
        .map((x) => x.trim())
        .filter(Boolean);
    else {
      if (!t.value.trim()) return;
      p.name = t.value.trim();
    }
    saveCfg('promos');
    toast('Guardado', 900);
  }
  if (t.id === 'phere') {
    if (t.value === 'auto') localStorage.removeItem('gpos_printhere');
    else localStorage.gpos_printhere = t.value;
    toast('Guardado en este equipo', 1200);
  }
  if (t.name === 'wamode') {
    localStorage.gpos_wa = t.value;
    toast('Guardado en este equipo', 1200);
  }
  if (t.dataset.zsel) {
    const f = t.form!;
    const z = arr(S.cfg.zones).find((x) => x.id === t.value);
    if (z && f.fee) f.fee.value = z.fee;
    else if (t.value === '__manual' && f.fee) {
      f.fee.value = '';
      f.fee.focus();
    }
  }
  if (t.dataset.zf) {
    const z = arr(S.cfg.zones)[Number(t.dataset.i)];
    if (!z) return;
    if (t.dataset.zf === 'fee') {
      const p = parseCLP(t.value);
      if (!(p >= 0)) {
        toast('Monto inválido: escribe solo números');
        return;
      }
      z.fee = p;
    } else {
      if (!t.value.trim()) return;
      z.name = t.value.trim();
    }
    saveCfg('zones');
    toast('Guardado', 900);
  }
  if (t.dataset.rider) {
    const k = S.sel && S.sel.k;
    if (!k) return;
    if (t.value === '__new') {
      newRider().then((rd) => {
        if (rd) DB.multi({ ['orders/' + k + '/rider']: rd.id }).catch(writeErr);
        render();
      });
      return;
    }
    DB.multi({ ['orders/' + k + '/rider']: t.value || null }).catch(writeErr);
  }
  if (t.dataset.mf) {
    const g = S.cfg.mods[Number(t.dataset.g)],
      e = g && arr(g.items)[Number(t.dataset.e)];
    if (!e) return;
    if (t.dataset.mf === 'p') {
      const p = parseCLP(t.value);
      if (!(p >= 0)) {
        toast('Monto inválido: escribe solo números');
        return;
      }
      e.p = p;
    } else {
      if (!t.value.trim()) return;
      e.n = t.value.trim();
    }
    saveCfg('mods');
    toast('Guardado', 900);
  }
  if (t.dataset.h !== undefined) {
    const hk = t.dataset.h as 'from' | 'to' | 'type' | 'pay' | 'q';
    H[hk] = t.value;
    H.lim = 200;
    render();
  }
  if (t.id === 'hy') hLoad(t.value);
  if (t.dataset.pf) {
    const m = S.cfg.menu.find((x) => String(x.id) === t.dataset.id);
    if (!m) return;
    const k = t.dataset.pf;
    if (k === 'price') {
      const p = Math.round(+t.value);
      if (!(p >= 0)) {
        t.value = String(m.price);
        return;
      }
      m.price = p;
    } else if (k === 'fav' || k === 'out') m[k] = t.checked;
    else if (k === 'name' || k === 'cat') {
      if (!t.value.trim()) {
        t.value = m[k];
        return;
      }
      m[k] = t.value.trim();
    }
    saveMenu();
    toast('Guardado', 900);
  }
  if (t.dataset.uf) {
    const u = S.cfg.users.find((x) => x.id === t.dataset.id);
    if (!u) return;
    if (u.id === me().id && t.value !== 'admin') {
      t.value = 'admin';
      toast('No puedes quitarte el rol de administrador');
      return;
    }
    u.role = t.value as Role;
    saveUsers();
  }
});
document.addEventListener('input', (e) => {
  const t = e.target as El;
  if (t.id === 'ps') {
    const q = t.value.trim().toLowerCase();
    const s = $('#sugg');
    if (!q) {
      s.style.display = 'none';
      return;
    }
    const r = searchMenu(S.cfg.menu, q);
    s.innerHTML =
      r
        .map((m) => `<div data-act="sug" data-id="${m.id}"><span>${esc(m.name)}</span><b>${money(m.price)}</b></div>`)
        .join('') || '<div style="color:#999;cursor:default">Sin resultados</div>';
    s.style.display = 'block';
  } else if (t.id === 'tq') {
    S.tq = t.value;
    const l = $('#L');
    if (l) l.innerHTML = mesasHTML();
    const q = S.tq.trim().toLowerCase();
    if (q) {
      const tb = S.cfg.tables.find((x) => x.label.toLowerCase() === q);
      if (tb && tb.zone !== S.zone) {
        S.zone = tb.zone;
        l.innerHTML = mesasHTML();
      }
    }
  } else if (t.id === 'pq') {
    S.pq = t.value;
    $('#ptb').innerHTML = prodRows(S.cfg.menu.filter((m) => menuMatch(m, t.value)));
  } else if (t.id === 'hq') {
    H.q = t.value;
    clearTimeout(H.qt);
    H.qt = setTimeout(() => {
      const a = document.activeElement === t;
      render();
      if (a) {
        const n = $('#hq');
        n.focus();
        n.setSelectionRange(n.value.length, n.value.length);
      }
    }, 350);
  } else if (t.id === 'spn') {
    const n = Math.max(2, Math.round(+t.value || 2));
    if (n !== SP.n) {
      SP.n = n;
      clearTimeout(SP.t);
      SP.t = setTimeout(() => {
        renderSplit();
        const i = $('#spn');
        if (i) i.focus();
      }, 500);
    }
  } else if (t.dataset.feein) {
    const z = t.form && t.form.zone;
    if (z) {
      const zz = arr(S.cfg.zones).find((x) => x.id === z.value);
      if (!zz || String(zz.fee) !== t.value.replace(/\D/g, '')) z.value = t.value ? '__manual' : '';
    }
  } else if (t.id === 'cs') {
    const r = custSearch(t.value);
    const s = $('#csug');
    if (!r.length) {
      s.style.display = t.value.trim().length >= 2 ? 'block' : 'none';
      s.innerHTML = '<div style="color:#999;cursor:default">Sin clientes guardados con ese dato</div>';
      return;
    }
    s.innerHTML = r
      .map(
        (c) =>
          `<div data-act="csel" data-k="${esc(c.k)}"><span><b>${esc(c.name)}</b><br><small>${esc(c.phone || '')} · ${esc(addr(c))}${addressesOf(c).length > 1 ? ` · ${addressesOf(c).length} direcciones` : ''}</small></span><small>${c.n || 0} ped.</small></div>`,
      )
      .join('');
    s.style.display = 'block';
  } else if (t.id === 'tipv') {
    P.tip = t.value.replace(/\D/g, '');
    clearTimeout(P.tt);
    P.tt = setTimeout(() => {
      renderClose();
      const i = $('#tipv');
      if (i) {
        i.focus();
        i.setSelectionRange(i.value.length, i.value.length);
      }
    }, 600);
  } else if (t.id === 'arqF' || t.id === 'arqC') {
    arqInput(t.id, t.value);
  } else if (t.id === 'pamt') {
    // se guarda tal cual: addPay valida (antes se borraba el signo y −500 pasaba como 500)
    P.amt = t.value;
  }
});
document.addEventListener('focusout', (e) => {
  const t = e.target as El;
  if (t.name === 'phone' && t.form && t.form.dataset.form === 'new' && t.form.dataset.type === 'delivery') {
    const k = custKey({ phone: t.value });
    if (k && S.customers[k] && !(t.form.elements.namedItem('name') as El).value) fillCustomer(k);
    else paintAddresses();
  }
});
document.addEventListener('keydown', (e) => {
  // PIN con teclado físico en la pantalla de ingreso (QA #9)
  if (!S.user && !(e.target as Element).closest?.('input,textarea,select')) {
    const v = /^[0-9]$/.test(e.key) ? e.key : e.key === 'Backspace' ? '⌫' : e.key === 'Escape' ? 'C' : null;
    if (v) {
      e.preventDefault();
      act('pin', { v });
      return;
    }
  }
  if (e.key === 'Enter' && (e.target as El).id === 'ps') {
    const f = $('#sugg [data-act=sug]');
    if (f) {
      e.preventDefault();
      f.click();
    }
  }
  if (e.key === 'Enter' && (e.target as El).id === 'tq') {
    const q = S.tq.trim().toLowerCase();
    const tb = S.cfg.tables.find((x) => x.label.toLowerCase() === q);
    if (tb) {
      S.zone = tb.zone;
      S.tq = '';
      act('tbl', { id: tb.id });
    }
  }
  if (e.key === 'Enter' && (e.target as El).id === 'pamt') {
    e.preventDefault();
    addPay();
  }
  if (e.key === 'Escape' && $('#modal').innerHTML && !$('#askf')) closeModal();
});
document.addEventListener('click', (e) => {
  if (!(e.target as El).closest('.adw')) {
    const s = $('#sugg');
    if (s) s.style.display = 'none';
  }
});
setInterval(() => {
  if (S.user && (S.mod === 'cocina' || (S.mod === 'rest' && S.sub === 'delivery'))) softRender();
}, 30000);
render();
if (RT.FB) setTimeout(flush, 0);
