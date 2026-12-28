import { arr, dtStr } from '../../core/utils';
import { riderName } from '../../domain/customers';
import { live, mesaLabel, total } from '../../domain/orders';
import type { Order } from '../../core/types';

/** CSV de ventas (con BOM para Excel). Celdas que empiezan con = o @ se neutralizan (inyección de fórmulas). */
export function csvOf(list: Order[]): string {
  const q = (s: unknown) =>
    '"' +
    String(s ?? '')
      .replace(/^(?=[=@])/, "'")
      .replace(/"/g, '""') +
    '"';
  return (
    '\ufeff' +
    [
      'numero,inicio,cierre,estado,tipo,mesa,personas,cliente,usuario,pago,descuento_pct,envio,total,propina,repartidor,detalle',
      ...list.map((o) =>
        [
          o.num,
          dtStr(o.ts),
          o.closedTs ? dtStr(o.closedTs) : '',
          o.void ? 'anulada' : o.status,
          o.type,
          o.mesa ? mesaLabel(o.mesa) : '',
          o.people || '',
          o.client && o.client.name,
          o.user,
          arr(o.pays)
            .map((p) => p.m + ' ' + p.a)
            .join(' + '),
          o.disc || 0,
          o.fee || 0,
          total(o),
          o.tip || 0,
          riderName(o.rider),
          live(o)
            .map(
              (i) =>
                i.qty +
                'x ' +
                i.name +
                arr(i.ext)
                  .map((e) => ' +' + e.n)
                  .join(''),
            )
            .join(' | '),
        ]
          .map(q)
          .join(','),
      ),
    ].join('\n')
  );
}
export function download(name: string, text: string): void {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
