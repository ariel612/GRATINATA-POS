import { S } from '../../core/state';
import { dtStr, esc, money } from '../../core/utils';
import { addr, riderName } from '../../domain/customers';
import { open, ordersArr, total } from '../../domain/orders';
import { stCls, stPill } from '../../ui/format';
import type { OrderK } from '../../core/types';

/** Columna de tabla: [título, celda HTML, clase css opcional ('hm' = oculta en móvil, 'amt' = monto)]. */
export type Col = [title: string, cell: (o: OrderK) => string, cls?: string];

export function orderRows(list: OrderK[], cols: Col[]): string {
  if (!list.length) return `<tr><td class="no" colspan="${cols.length}">No hay pedidos</td></tr>`;
  return list
    .map(
      (o) =>
        `<tr class="${stCls(o)} ${S.sel && S.sel.k === o.k ? 'sel' : ''}" data-act="selo" data-k="${o.k}">${cols.map((c) => `<td class="${c[2] || ''}">${c[1](o)}</td>`).join('')}</tr>`,
    )
    .join('');
}
export function mostradorHTML(): string {
  const os = ordersArr().filter((o) => o.type === 'mostrador');
  const cur = os.filter(open).sort((a, b) => b.ts - a.ts),
    cl = os
      .filter((o) => !open(o))
      .sort((a, b) => (b.closedTs || b.ts) - (a.closedTs || a.ts))
      .slice(0, 5);
  const cols: Col[] = [
    ['ID', (o) => esc(o.num)],
    ['Hora Inicio', (o) => dtStr(o.ts), 'hm'],
    ['Estado', stPill],
    ['Cliente', (o) => esc((o.client && o.client.name) || '')],
    ['Total', (o) => money(total(o)), 'amt'],
  ];
  const th = `<thead><tr>${cols.map((c) => `<th class="${c[2] === 'hm' ? 'hm' : ''}">${c[0]}</th>`).join('')}</tr></thead>`;
  return `<div class="bar"><h1>Mostrador</h1><button class="btn dk" data-act="newo" data-v="mostrador">＋ Nuevo Pedido</button></div>
 <div class="sec"><h4>En curso</h4><table class="t">${th}<tbody>${orderRows(cur, cols)}</tbody></table>
 <h4>Cerradas (últimas 5)</h4><table class="t">${th}<tbody>${orderRows(cl, cols)}</tbody></table></div>`;
}
export function deliveryHTML(): string {
  const os = ordersArr().filter((o) => o.type === 'delivery' && !o.void);
  const prep = os.filter((o) => o.dstatus === 'prep').sort((a, b) => a.ts - b.ts),
    env = os.filter((o) => o.dstatus === 'enviado').sort((a, b) => a.ts - b.ts),
    ent = os
      .filter((o) => o.dstatus === 'entregado')
      .sort((a, b) => b.ts - a.ts)
      .slice(0, 10);
  const cols: Col[] = [
    ['ID', (o) => esc(o.num)],
    ['Hora Inicio', (o) => dtStr(o.ts), 'hm'],
    [
      'Dirección',
      (o) =>
        esc(addr(o.client)) + (o.zone ? `<br><small style="color:#888;font-weight:400">${esc(o.zone)}</small>` : ''),
    ],
    ['Teléfono', (o) => esc((o.client && o.client.phone) || ''), 'hm'],
    ['Cliente', (o) => esc((o.client && o.client.name) || '')],
    ['Repartidor', (o) => esc(riderName(o.rider)), 'hm'],
    ['Tiempo', (o) => Math.round((Date.now() - o.ts) / 60000) + "'", 'hm'],
    [
      'Total',
      (o) =>
        money(total(o)) +
        (o.status === 'cerrada'
          ? '<br><span class="pill green" style="font-weight:700;padding:0">✓ Pagado</span>'
          : '<br><small style="color:#e33;font-weight:400">Por cobrar</small>'),
      'amt',
    ],
  ];
  const th = `<thead><tr>${cols.map((c) => `<th class="${c[2] === 'hm' ? 'hm' : ''}">${c[0]}</th>`).join('')}</tr></thead>`;
  return `<div class="bar"><h1>Delivery</h1><button class="btn go" data-act="newo" data-v="delivery">＋ Nuevo Pedido</button></div>
 <div class="sec"><h4 class="pr">··· En preparación ( ${prep.length} )</h4><table class="t pr">${th}<tbody>${orderRows(prep, cols)}</tbody></table>
 <h4 class="en">⇢ Enviados ( ${env.length} )</h4><table class="t en">${th}<tbody>${orderRows(env, cols)}</tbody></table>
 <h4 class="ok">✓ Entregados</h4><table class="t ok">${th}<tbody>${orderRows(ent, cols)}</tbody></table></div>`;
}
