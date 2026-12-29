import { S } from '../../core/state';
import { toast } from '../../core/toast';
import { arr, esc, parseCLP } from '../../core/utils';
import { canEdit } from '../../domain/permissions';
import type { Handlers } from '../../ui/actions';
import { ask, confirmBox } from '../../ui/modal';
import { render } from '../../ui/render';
import { saveCfg, saveMenu } from './productos';

const splitCats = (s: string): string[] =>
  String(s || '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);

/** Acciones data-act de productos. */
export const handlers: Handlers = {
  addzone2: async () => {
    const r = await ask(
      'Nueva zona de envío',
      [
        { id: 'n', label: 'Nombre (ej: Los Laureles, Sector Huinganal)' },
        { id: 'p', label: 'Costo de envío (0 = gratis)', num: true },
      ],
      'Agregar',
    );
    if (!r || !r.n.trim()) return;
    const fee = String(r.p ?? '').trim() ? parseCLP(r.p) : 0;
    if (Number.isNaN(fee)) return toast('Costo de envío inválido: escribe solo números');
    if (!canEdit()) return;
    S.cfg.zones = [
      ...arr(S.cfg.zones),
      {
        id: 'z' + Date.now().toString(36),
        name: r.n.trim(),
        fee,
      },
    ];
    saveCfg('zones');
    render();
  },
  addpromo: async () => {
    const r = await ask(
      'Nueva lista de precios',
      [
        { id: 'n', label: 'Nombre (ej: PROMO 25 %)' },
        { id: 'p', label: 'Descuento %', num: true },
        { id: 'c', label: 'Categorías (separadas por coma; vacío = todo el menú)', ph: 'Pizzas' },
      ],
      'Crear',
    );
    if (!r || !r.n.trim()) return;
    const pct = parseCLP(r.p);
    if (!(pct > 0 && pct <= 100)) return toast('Porcentaje inválido: de 1 a 100');
    if (!canEdit()) return;
    S.cfg.promos = [
      ...arr(S.cfg.promos),
      { id: 'p' + Date.now().toString(36), name: r.n.trim(), pct, cats: splitCats(r.c) },
    ];
    saveCfg('promos');
    render();
  },
  delpromo: async ({ d }) => {
    const p = arr(S.cfg.promos)[+d.i];
    if (p && (await confirmBox('¿Eliminar <b>' + esc(p.name) + '</b>?', 'Eliminar', true))) {
      S.cfg.promos = arr(S.cfg.promos).filter((_, i) => i !== +d.i);
      saveCfg('promos');
      render();
    }
  },
  delzone: async ({ d }) => {
    const z = arr(S.cfg.zones)[+d.i];
    if (z && (await confirmBox('¿Eliminar la zona <b>' + esc(z.name) + '</b>?', 'Eliminar', true))) {
      S.cfg.zones = arr(S.cfg.zones).filter((_, i) => i !== +d.i);
      saveCfg('zones');
      render();
    }
  },
  addgrp: async ({ a, d }) => {
    const cats = [...new Set(S.cfg.menu.map((m) => m.cat))];
    const g = a === 'edgrp' ? S.cfg.mods[+d.i] : { id: 'g' + Date.now().toString(36), name: '', cats: [], items: [] };
    const r = await ask(
      a === 'edgrp' ? 'Editar grupo' : 'Nuevo grupo de extras',
      [
        { id: 'n', label: 'Nombre', value: g.name },
        {
          id: 'c',
          label: 'Categorías donde se ofrece (separadas por coma)',
          value: arr(g.cats).join(', '),
          ph: cats.slice(0, 3).join(', '),
        },
      ],
      'Guardar',
      a === 'edgrp',
    );
    if (!r) return;
    if (r.__del) {
      S.cfg.mods = S.cfg.mods.filter((x) => x !== g);
    } else {
      g.name = r.n.trim() || 'Extras';
      g.cats = r.c
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);
      if (a === 'addgrp') S.cfg.mods = [...arr(S.cfg.mods), g];
    }
    saveCfg('mods');
    render();
  },
  edgrp: (c) => handlers.addgrp(c),
  addmi: async ({ d }) => {
    const r = await ask(
      'Nuevo extra',
      [
        { id: 'n', label: 'Nombre' },
        { id: 'p', label: 'Precio', num: true },
      ],
      'Agregar',
    );
    if (!r || !r.n.trim()) return;
    const p = String(r.p ?? '').trim() ? parseCLP(r.p) : 0;
    if (Number.isNaN(p)) return toast('Precio inválido: escribe solo números');
    const g = S.cfg.mods[+d.i];
    g.items = [...arr(g.items), { n: r.n.trim(), p }];
    saveCfg('mods');
    render();
  },
  delmi: ({ d }) => {
    const g = S.cfg.mods[+d.i];
    g.items = arr(g.items).filter((_, i) => i !== +d.e);
    saveCfg('mods');
    render();
  },
  pcat: ({ d }) => {
    S.pcat = d.v;
    S.pq = '';
    render();
  },
  addprod: async () => {
    const cats = [...new Set(S.cfg.menu.map((m) => m.cat))];
    const r = await ask(
      'Nuevo producto',
      [
        { id: 'n', label: 'Nombre' },
        {
          id: 'c',
          label: 'Categoría',
          type: 'select',
          value: S.pcat || cats[0],
          options: [...cats.map((c): [string, string] => [c, c]), ['__new', '+ Nueva categoría…']],
        },
        { id: 'nc', label: 'Nueva categoría (si corresponde)' },
        { id: 'p', label: 'Precio', num: true },
      ],
      'Crear',
    );
    if (!r) return;
    const cat = r.c === '__new' ? r.nc.trim() : r.c;
    const p = parseCLP(r.p);
    if (!r.n.trim() || !cat || !(p >= 0)) return toast('Completa nombre, categoría y precio');
    if (!canEdit()) return;
    S.cfg.menu = [
      ...S.cfg.menu,
      {
        id: Math.max(0, ...S.cfg.menu.map((m) => m.id)) + 1,
        cat,
        name: r.n.trim(),
        price: p,
        out: false,
        fav: false,
      },
    ];
    saveMenu();
    render();
  },
  delprod: async ({ d }) => {
    const m = S.cfg.menu.find((x) => String(x.id) === d.id);
    if (m && (await confirmBox('¿Eliminar <b>' + esc(m.name) + '</b>?', 'Eliminar', true))) {
      S.cfg.menu = S.cfg.menu.filter((x) => String(x.id) !== d.id);
      saveMenu();
      render();
    }
  },
};
