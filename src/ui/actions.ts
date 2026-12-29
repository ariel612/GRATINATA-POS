import { S } from '../core/state';
import type { Order } from '../core/types';
import type { El } from '../core/utils';

/**
 * Atributos data-* del elemento clicado. Los botones los genera el propio render,
 * así que cada acción puede contar con los atributos que su plantilla escribe.
 */
export type ActData = Record<string, string>;

/** Contexto de una acción: nombre, data-*, elemento, y el pedido seleccionado (si hay). */
export interface ActCtx {
  a: string;
  d: ActData;
  el?: El;
  /** clave del pedido seleccionado en el panel */
  k?: string;
  o?: Order;
}
export type Handler = (c: ActCtx) => unknown;
export type Handlers = Record<string, Handler>;

const registry = new Map<string, Handler>();

/** Registra handlers `data-act`. Cada feature exporta los suyos (ver src/ui/handlers.ts). */
export function register(hs: Handlers): void {
  for (const [name, h] of Object.entries(hs)) {
    if (registry.has(name)) throw new Error('acción duplicada: ' + name);
    registry.set(name, h);
  }
}

/** Despacha una acción `data-act` (clics en toda la app). Acciones desconocidas se ignoran. */
export async function act(a: string, d: ActData, el?: El): Promise<void> {
  const k = S.sel?.k;
  const o = k ? S.orders[k] : undefined;
  await registry.get(a)?.({ a, d, el, k, o });
}
