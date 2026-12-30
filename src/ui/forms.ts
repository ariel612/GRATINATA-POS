import { toast } from '../core/toast';
import { S } from '../core/state';
import type { OrderType } from '../core/types';
import { $, parseCLP } from '../core/utils';
import { zoneName } from '../domain/customers';
import { mesaOrder } from '../domain/orders';
import { saveCustomer } from '../features/clientes/clientes';
import { conectar } from '../features/cuenta/cuenta';
import { createOrder } from '../features/orders/actions';
import { selOrder } from '../features/panel/view';
import { dropDraft } from './drafts';
import { render } from './render';

/** Envío de formularios de la app (abrir mesa, nuevo pedido). */
export async function submitForm(f: HTMLFormElement): Promise<void> {
  const d = Object.fromEntries(new FormData(f)) as Record<string, string>;
  if (f.dataset.form === 'cuenta') return conectar(d.email, d.pass);
  if (f.dataset.form === 'opentable') {
    const id = S.sel?.mesa;
    if (!id) return;
    const mo = mesaOrder(id);
    if (mo) return selOrder(mo.k);
    const k = await createOrder('mesa', { mesa: id, people: Math.max(1, +d.people || 1), note: d.note || '' });
    if (k) {
      S.sel = { kind: 'order', k, mesa: id };
      render();
    }
  }
  if (f.dataset.form === 'new') {
    const t = f.dataset.type as OrderType;
    const client = { name: d.name.trim(), phone: d.phone.trim() };
    if (t === 'delivery')
      Object.assign(client, {
        street: d.street.trim(),
        number: d.number.trim(),
        apt: d.apt.trim(),
        hood: d.hood.trim(),
      });
    const rawFee = String(d.fee ?? '').trim();
    const fee = t === 'delivery' && rawFee ? parseCLP(rawFee) : 0;
    if (Number.isNaN(fee)) {
      toast('Costo de envío inválido: escribe solo números');
      return;
    }
    const k = await createOrder(t, {
      client,
      note: d.note || '',
      fee,
      rider: d.rider || null,
      zone: t === 'delivery' ? zoneName(d.zone) : null,
    });
    saveCustomer(client, t === 'delivery' ? fee : null, d.zone && d.zone !== '__manual' ? d.zone : null, d.alabel);
    if (k) {
      dropDraft(t);
      S.sel = { kind: 'order', k };
      render();
      setTimeout(() => {
        const i = $('#ps');
        i?.focus();
      }, 30);
    }
  }
}
