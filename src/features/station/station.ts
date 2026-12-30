import { S, me } from '../../core/state';
import { toast } from '../../core/toast';
import { arr, withTO } from '../../core/utils';
import type { DocType, Order, Part, Ticket } from '../../core/types';
import { DB, deviceTag, writeErr } from '../../data/db';
import { fb } from '../../data/firebase';
import { lnotify, lset } from '../../data/local';
import { OFF } from '../../data/offline';
import { PP } from '../../data/practice';
import { RT } from '../../core/runtime';
import { oItems, whereOf } from '../../domain/orders';
import { kitchenHTML, partHTML, printTicket, receiptHTML, voidHTML } from '../../ui/print';

/*
 * Estación de impresión: el PC del local (con la impresora) imprime solo todo lo que llega desde
 * cualquier equipo: comandas, anulaciones y documentos (precuenta, ticket, pago parcial).
 * Cada impresión se "reclama" con una transacción para que salga una sola vez.
 */

export const isMobile = (): boolean => /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
/** ¿Este equipo imprime lo suyo? (ajuste por equipo; por defecto sí en computador, no en celular) */
export const printHere = (): boolean =>
  localStorage.gpos_printhere ? localStorage.gpos_printhere === '1' : !isMobile();
export const isStation = (): boolean =>
  !!(S.cfg.station && S.cfg.station.dev === deviceTag() && localStorage.gpos_station === '1');
/** ¿Lo que se genera en este equipo se imprime aquí mismo? */
export const localPrint = (): boolean => isStation() || (printHere() && !S.cfg.station);

const PRINTING = new Set<string>();

type PartRec = Partial<Part> & Pick<Part, 'amount'>;
const docHTML = (dt: DocType, o: Order, rec?: PartRec, n?: number): string =>
  dt === 'pre' ? receiptHTML(o, true) : dt === 'part' && rec ? partHTML(o, rec, n || 1) : receiptHTML(o, false);

/**
 * Imprime una precuenta, ticket o pago parcial. Si este equipo no imprime y hay estación,
 * lo manda a la estación.
 */
export function printDoc(dt: DocType, k: string, o: Order, extra: { rec?: PartRec; n?: number } = {}): void {
  if (printHere() || isStation() || !S.cfg.station) {
    printTicket(docHTML(dt, o, extra.rec, extra.n));
    return;
  }
  const tk = DB.key('tickets');
  const t: Ticket = {
    kind: 'doc',
    dt,
    ok: k,
    num: o.num,
    where: whereOf(o),
    people: o.people || null,
    ts: Date.now(),
    status: 'entregado',
    by: me().name,
    note: '',
    items: [],
    printed: 0,
    ...(extra.rec ? { rec: extra.rec } : {}),
    ...(extra.n ? { n: extra.n } : {}),
  };
  DB.multi({ ['tickets/' + tk]: t }).catch(writeErr);
  toast('Enviado a imprimir en ' + (S.cfg.station.name || 'la estación'), 2500);
}

/**
 * Vuelve a imprimir para cocina lo ya enviado de un pedido. No crea una comanda nueva en la pantalla de
 * cocina; si este equipo no imprime y hay estación, lo manda a la estación.
 */
export function reprintComanda(k: string, o: Order): void {
  const its = oItems(o).filter((i) => i.sent && !i.canceled);
  if (!its.length) return;
  const t: Ticket = {
    reprint: true,
    ok: k,
    num: o.num,
    where: whereOf(o),
    people: o.people || null,
    ts: Date.now(),
    status: 'entregado',
    by: me().name,
    note: o.note || '',
    items: its.map((i) => ({ qty: i.qty, name: i.name, note: i.note || '', ext: arr(i.ext).map((e) => e.n) })),
    printed: 0,
  };
  if (localPrint() || !S.cfg.station) {
    printTicket(kitchenHTML(t));
    return;
  }
  DB.multi({ ['tickets/' + DB.key('tickets')]: { ...t, kind: 'doc', dt: 'cmd' } }).catch(writeErr);
  toast('Comanda enviada a imprimir en ' + (S.cfg.station.name || 'la estación'), 2500);
}

/** Marca la impresión como tomada por este equipo (true = le toca imprimir). */
async function claimPrint(tk: string): Promise<boolean> {
  if (!RT.FB) {
    lset('tickets/' + tk + '/printed', Date.now());
    lnotify();
    return true;
  }
  if (!OFF.online) return false;
  try {
    const r = await withTO(
      fb().D.runTransaction(fb().D.ref(fb().db, PP('tickets/' + tk + '/printed')), (v: number | null) =>
        v ? undefined : Date.now(),
      ),
      5000,
    );
    return r.committed;
  } catch {
    return false;
  }
}

/** En la estación: imprime lo pendiente (llamar cada vez que cambian las comandas o la config). */
export function stationScan(): void {
  if (!isStation()) return;
  const since = +(S.cfg.station?.ts || 0);
  for (const [tk, t] of Object.entries(S.tickets)) {
    if (!t || t.printed || (t.ts || 0) < since || PRINTING.has(tk)) continue;
    PRINTING.add(tk);
    claimPrint(tk).then((ok) => {
      if (!ok) {
        PRINTING.delete(tk);
        return;
      }
      if (t.kind === 'void') printTicket(voidHTML(t, arr(t.items)));
      else if (t.kind === 'doc' && t.dt !== 'cmd') {
        const o = S.orders[t.ok];
        if (o) printTicket(docHTML(t.dt || 'rec', o, t.rec, t.n));
      } else printTicket(kitchenHTML(t));
    });
  }
}
