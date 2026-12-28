import type { El } from '../core/utils';
import { $, esc } from '../core/utils';

export interface AskField {
  id: string;
  label: string;
  type?: 'text' | 'number' | 'select' | string;
  value?: string | number;
  options?: [value: string, label: string][];
  ph?: string;
  num?: boolean;
  pin?: boolean;
}
/** Respuesta de `ask`: valores por id de campo. `__del` si se pulsó "Eliminar". */
export type AskResult = Record<string, string> & { __del?: boolean };

export function closeModal(): void {
  $('#modal').innerHTML = '';
}
/** Muestra un modal. `body` y `foot` son HTML ya escapado; el título se escapa aquí. */
export function modal(title: string, body: string, foot?: string, big = false): void {
  $('#modal').innerHTML =
    `<div class="ov"><div class="md ${big ? 'big' : ''}"><div class="mh"><span>${esc(title)}</span><button data-x="c" aria-label="Cerrar">✕</button></div>${body}${foot ? `<div class="mft">${foot}</div>` : ''}</div></div>`;
}
/** Formulario modal simple. Resuelve con los valores, o null si se cancela. */
export function ask(
  title: string,
  fields: AskField[],
  ok = 'Guardar',
  del = false,
  /** texto del botón que cierra sin guardar */
  cancel = 'Cancelar',
): Promise<AskResult | null> {
  return new Promise((res) => {
    const inp = (f: AskField) =>
      f.type === 'select'
        ? `<select name="${f.id}">${(f.options || []).map((o) => `<option value="${esc(o[0])}" ${o[0] === String(f.value) ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`
        : `<input name="${f.id}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ''} ${f.num ? 'inputmode="numeric"' : ''} ${f.pin ? 'inputmode="numeric" maxlength="4"' : ''}>`;
    $('#modal').innerHTML =
      `<div class="ov"><form class="md" id="askf"><div class="mh"><span>${esc(title)}</span><button type="button" data-x="c" aria-label="Cerrar">✕</button></div><div class="mbd">${fields.map((f) => `<label>${esc(f.label)}${inp(f)}</label>`).join('')}</div><div class="mft">${del ? '<button type="button" class="btn rd" data-x="d" style="margin-right:auto">Eliminar</button>' : ''}<button type="button" class="btn" data-x="c">${esc(cancel)}</button><button class="btn dk">${esc(ok)}</button></div></form></div>`;
    const f = $<HTMLFormElement>('#askf');
    const first = f.querySelector<HTMLInputElement>('input,select');
    if (first) {
      first.focus();
      if (first.select) first.select();
    }
    f.onsubmit = (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f)) as AskResult;
      closeModal();
      res(d);
    };
    f.onclick = (e) => {
      const x = (e.target as El).dataset && (e.target as El).dataset.x;
      if (x === 'c') {
        closeModal();
        res(null);
      }
      if (x === 'd') {
        closeModal();
        res({ __del: true } as AskResult);
      }
    };
  });
}
/** Confirmación. `msg` es HTML (escapar datos de usuario antes de pasarlos). */
export function confirmBox(msg: string, ok = 'Aceptar', danger = false): Promise<boolean> {
  return new Promise((res) => {
    $('#modal').innerHTML =
      `<div class="ov"><div class="md"><div class="mbd" style="font-size:14px">${msg}</div><div class="mft"><button class="btn" data-x="c">Cancelar</button><button class="btn ${danger ? 'rd' : 'dk'}" data-x="o">${esc(ok)}</button></div></div></div>`;
    $<HTMLElement>('#modal .md').onclick = (e) => {
      const x = (e.target as El).dataset && (e.target as El).dataset.x;
      if (x === 'c') {
        closeModal();
        res(false);
      }
      if (x === 'o') {
        closeModal();
        res(true);
      }
    };
  });
}
