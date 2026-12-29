import type { FBHandle } from '../data/firebase';

/**
 * Estado de ejecución mutable compartido entre módulos
 * (antes: `let` globales del script único; un binding importado no se puede reasignar).
 */
export const RT = {
  /** null → modo local */
  FB: null as FBHandle | null,
  offT: undefined as ReturnType<typeof setTimeout> | undefined,
  seeding: false,
  /** cantidad de comandas vistas (para el pitido en cocina) */
  lastT: -1,
  seqN: 0,
  /** render pendiente mientras se edita un campo */
  pending: false,
  lastView: '',
  printQ: Promise.resolve() as Promise<unknown>,
  /** arrastre de una mesa en el editor de salas */
  drag: null as null | {
    el: HTMLElement;
    id: string;
    dx: number;
    dy: number;
    sx: number;
    sy: number;
    x?: number;
    y?: number;
    moved: boolean;
  },
  saving: false,
  /** último estado visto de cada comanda (para avisar cuando pasa a "listo") */
  prevTS: null as Record<string, string> | null,
  /** pedidos web ya vistos (para avisar solo los nuevos) */
  prevWeb: null as Record<string, boolean> | null,
};
