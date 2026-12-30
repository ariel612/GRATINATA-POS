import { S } from '../../core/state';
import { toast } from '../../core/toast';
import { $, arr, esc, money } from '../../core/utils';
import { DB, writeErr } from '../../data/db';
import { addr, addressesOf, custKey, mergeAddress, phoneWA, sameAddress } from '../../domain/customers';
import { live, total } from '../../domain/orders';
import { canEdit } from '../../domain/permissions';
import { saveCfg } from '../productos/productos';
import { ask, confirmBox } from '../../ui/modal';
import type { Address, Client, Customer, Order, Rider } from '../../core/types';

type NewOrderForm = HTMLFormElement & Record<string, HTMLInputElement | undefined>;

/** Guarda/actualiza el cliente (por teléfono) para autocompletar el próximo delivery. */
export function saveCustomer(c: Client, fee?: number | null, zone?: string | null, label?: string): void {
  const key = custKey(c);
  if (!key || !c.name) return;
  const prev: Customer = S.customers[key] || {};
  const rec: Customer = {
    ...prev,
    name: c.name,
    phone: c.phone,
    // con calle nueva se toman todos sus datos juntos, sin mezclar con los de otra dirección
    street: c.street || prev.street || '',
    number: c.street ? c.number || '' : prev.number || '',
    apt: c.street ? c.apt || '' : prev.apt || '',
    hood: c.street ? c.hood || '' : prev.hood || '',
    n: (prev.n || 0) + 1,
    last: Date.now(),
  };
  if (fee != null) rec.fee = fee;
  if (zone) rec.zone = zone;
  if (c.street) {
    const a: Address = {
      street: c.street,
      number: c.number || '',
      apt: c.apt || '',
      hood: c.hood || '',
      last: rec.last,
    };
    if (fee != null) a.fee = fee;
    // zone undefined (pedido web) no borra la zona ya guardada; null = otro monto
    if (zone !== undefined) a.zone = zone || '';
    if (label) a.label = label;
    rec.addresses = mergeAddress(addressesOf(prev), a);
  }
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
  for (const x of ['phone', 'name'] as const) {
    const el = f[x];
    if (el) el.value = c[x] || '';
  }
  // la última dirección usada
  const list = addressesOf(c);
  const a = list.find((x) => sameAddress(x, c)) || list[0];
  if (a) fillAddress(f, a);
  paintAddresses();
  $<HTMLElement>('#csug').style.display = 'none';
  $('#cs').value = '';
  toast('Cliente cargado: ' + c.name, 1500);
}
/** Escribe una dirección (o la deja en blanco) en el formulario de delivery. */
function fillAddress(f: NewOrderForm, a: Address): void {
  for (const x of ['street', 'number', 'apt', 'hood'] as const) {
    const el = f[x];
    if (el) el.value = a[x] || '';
  }
  if (f.alabel) f.alabel.value = a.label || '';
  const z = arr(S.cfg.zones).find((x) => x.id === a.zone);
  if (f.zone) f.zone.value = z ? z.id : a.fee != null && a.fee !== '' ? '__manual' : '';
  if (f.fee) f.fee.value = z ? String(z.fee || 0) : a.fee != null ? String(a.fee) : '';
}
/** Cliente guardado que corresponde al teléfono escrito en el formulario. */
function formCustomer(): { f: NewOrderForm; k: string; c: Customer } | null {
  const f = $<NewOrderForm>('#R form[data-form=new][data-type=delivery]');
  const k = f?.phone ? custKey({ phone: f.phone.value }) : null;
  const c = k ? S.customers[k] : null;
  return f && k && c ? { f, k, c } : null;
}
/** Botones con las direcciones guardadas del cliente, sobre los campos de dirección. */
export function paintAddresses(): void {
  const box = $<HTMLElement>('#addrpick');
  if (!box) return;
  const x = formCustomer();
  const list = x ? addressesOf(x.c) : [];
  const now = x ? { street: x.f.street?.value, number: x.f.number?.value, apt: x.f.apt?.value } : {};
  box.style.display = list.length ? 'flex' : 'none';
  box.innerHTML = list.length
    ? '<small>Direcciones guardadas</small>' +
      list
        .map(
          (a, i) =>
            `<span class="achip${sameAddress(a, now) ? ' on' : ''}"><button type="button" data-act="caddr" data-i="${i}">${a.label ? `<b>${esc(a.label)}</b> · ` : ''}${esc(addr(a))}</button><button type="button" data-act="caddrdel" data-i="${i}" aria-label="Borrar dirección ${esc(addr(a))}">✕</button></span>`,
        )
        .join('') +
      '<button type="button" class="btn sm" data-act="caddrnew">＋ Otra dirección</button>'
    : '';
}
export function pickAddress(i: number): void {
  const x = formCustomer();
  const a = x && addressesOf(x.c)[i];
  if (!x || !a) return;
  fillAddress(x.f, a);
  paintAddresses();
}
export function blankAddress(): void {
  const x = formCustomer();
  if (!x) return;
  fillAddress(x.f, { street: '' });
  paintAddresses();
  x.f.street?.focus();
}
export async function deleteAddress(i: number): Promise<void> {
  const x = formCustomer();
  const a = x && addressesOf(x.c)[i];
  if (!x || !a) return;
  if (!(await confirmBox('¿Borrar la dirección <b>' + esc(addr(a)) + '</b>?', 'Borrar', true))) return;
  const rest = addressesOf(x.c).filter((_, n) => n !== i);
  const top = rest[0];
  const rec: Customer = {
    ...x.c,
    addresses: rest,
    street: top?.street || '',
    number: top?.number || '',
    apt: top?.apt || '',
    hood: top?.hood || '',
    zone: top?.zone || '',
    fee: top?.fee ?? '',
  };
  S.customers[x.k] = rec;
  DB.multi({ ['customers/' + x.k]: rec }).catch(writeErr);
  paintAddresses();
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
