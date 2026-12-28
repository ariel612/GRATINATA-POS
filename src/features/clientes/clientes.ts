import { S } from '../../core/state';
import { toast } from '../../core/toast';
import { $, arr, money } from '../../core/utils';
import { DB } from '../../data/db';
import { addr, custKey, phoneWA } from '../../domain/customers';
import { live, total } from '../../domain/orders';
import { canEdit } from '../../domain/permissions';
import { saveCfg } from '../productos/productos';
import { ask } from '../../ui/modal';
import type { Client, Customer, Order, Rider } from '../../core/types';

type NewOrderForm = HTMLFormElement & Record<string, HTMLInputElement | undefined>;

/** Guarda/actualiza el cliente (por teléfono) para autocompletar el próximo delivery. */
export function saveCustomer(c: Client, fee?: number | null, zone?: string | null): void {
  const key = custKey(c);
  if (!key || !c.name) return;
  const prev: Customer = S.customers[key] || {};
  const rec: Customer = {
    ...prev,
    name: c.name,
    phone: c.phone,
    street: c.street || prev.street || '',
    number: c.number || prev.number || '',
    apt: c.apt || prev.apt || '',
    hood: c.hood || prev.hood || '',
    n: (prev.n || 0) + 1,
    last: Date.now(),
  };
  if (fee != null) rec.fee = fee;
  if (zone) rec.zone = zone;
  S.customers[key] = rec;
  DB.multi({ ['customers/' + key]: rec }).catch(() => {});
}
/** Hasta 8 clientes por nombre o teléfono (≥3 dígitos), más frecuentes primero. */
export function custSearch(q: string): (Customer & { k: string })[] {
  q = q.trim().toLowerCase();
  const qd = q.replace(/\D/g, '');
  if (q.length < 2) return [];
  return Object.entries(S.customers)
    .map(([k, c]) => ({ ...c, k }))
    .filter(
      (c) =>
        (c.name || '').toLowerCase().includes(q) ||
        (qd.length >= 3 &&
          String(c.phone || '')
            .replace(/\D/g, '')
            .includes(qd)),
    )
    .sort((a, b) => (b.n || 0) - (a.n || 0))
    .slice(0, 8);
}
export function fillCustomer(k: string): void {
  const c = S.customers[k];
  const f = $<NewOrderForm>('#R form[data-form=new]');
  if (!c || !f) return;
  for (const x of ['phone', 'name', 'street', 'number', 'apt', 'hood'] as const) {
    const el = f[x];
    if (el) el.value = c[x] || '';
  }
  if (f.zone && f.fee && c.zone && arr(S.cfg.zones).some((z) => z.id === c.zone)) {
    f.zone.value = c.zone;
    f.fee.value = String(arr(S.cfg.zones).find((z) => z.id === c.zone)?.fee || 0);
  } else if (f.fee && c.fee != null) {
    f.fee.value = String(c.fee);
    if (f.zone) f.zone.value = '__manual';
  }
  $<HTMLElement>('#csug').style.display = 'none';
  $('#cs').value = '';
  toast('Cliente cargado: ' + c.name, 1500);
}
/** Mensaje de WhatsApp para el repartidor. */
export function waText(o: Order): string {
  const c: Client = o.client || {};
  const its = live(o);
  const paid = o.status === 'cerrada';
  const maps = 'https://maps.google.com/?q=' + encodeURIComponent(addr(c) + ', Limache, Chile');
  return [
    `*GRATINATA · Pedido #${o.num}*`,
    `👤 ${c.name || ''}`,
    c.phone ? `📞 ${c.phone}` : '',
    `📍 ${addr(c)}`,
    maps,
    '',
    ...its.map(
      (i) =>
        `• ${i.qty} x ${i.name}${arr(i.ext)
          .map((e) => ' +' + e.n)
          .join('')}`,
    ),
    '',
    o.note ? `📝 ${o.note}` : '',
    paid
      ? `✅ *PEDIDO PAGADO — NO COBRAR* (${arr(o.pays)
          .map((p) => p.m)
          .join(' + ')})`
      : `💵 *COBRAR: ${money(total(o))}*`,
    o.fee ? `(incluye envío ${money(o.fee)}${o.zone ? ' · ' + o.zone : ''})` : o.zone ? `Envío gratis · ${o.zone}` : '',
  ]
    .filter((x, i, a) => x !== '' || a[i - 1] !== '')
    .join('\n');
}
/** Abre WhatsApp (app, web o copia al portapapeles según localStorage.gpos_wa). */
export async function openWA(phone: string, text: string): Promise<void> {
  const p = phoneWA(phone),
    q = encodeURIComponent(text),
    m = localStorage.gpos_wa || 'auto',
    mobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  if (m === 'app' || (m === 'auto' && mobile)) {
    location.href = 'whatsapp://send?phone=' + p + '&text=' + q;
    return;
  }
  if (m === 'copy') {
    const done = () => toast('Mensaje copiado: pégalo en el chat del repartidor (cmd+V)', 4000);
    if (navigator.clipboard && navigator.clipboard.writeText)
      navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done));
    else fallbackCopy(text, done);
    return;
  }
  const w = window.open('https://web.whatsapp.com/send?phone=' + p + '&text=' + q, 'gratinata_whatsapp');
  if (w)
    try {
      w.focus();
    } catch {
      /* ventana de otro origen */
    }
}
export function fallbackCopy(text: string, done: () => void): void {
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  try {
    document.execCommand('copy');
    done();
  } catch {
    toast('No se pudo copiar');
  }
  ta.remove();
}
export async function newRider(): Promise<Rider | null> {
  const r = await ask(
    'Nuevo repartidor',
    [
      { id: 'n', label: 'Nombre' },
      { id: 'p', label: 'WhatsApp (ej: 9 1234 5678)', ph: '+56 9…' },
    ],
    'Guardar',
  );
  if (!r || !r.n.trim()) return null;
  if (phoneWA(r.p).length < 11) {
    toast('Revisa el número: debe ser un celular chileno');
    return null;
  }
  if (!canEdit()) return null;
  const rd: Rider = { id: 'r' + Date.now().toString(36), name: r.n.trim(), phone: r.p.trim() };
  S.cfg.riders = [...arr(S.cfg.riders), rd];
  saveCfg('riders');
  return rd;
}
