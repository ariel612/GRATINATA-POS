import type { El } from '../core/utils';
import { $, esc } from '../core/utils';

export function closeModal() {
  $('#modal').innerHTML = '';
}
export function modal(title, body, foot, big = false) {
  $('#modal').innerHTML =
    `<div class="ov"><div class="md ${big ? 'big' : ''}"><div class="mh"><span>${esc(title)}</span><button data-x="c">✕</button></div>${body}${foot ? `<div class="mft">${foot}</div>` : ''}</div></div>`;
}
export function ask(title, fields, ok = 'Guardar', del = false) {
  return new Promise((res) => {
    const inp = (f) =>
      f.type === 'select'
        ? `<select name="${f.id}">${f.options.map((o) => `<option value="${esc(o[0])}" ${o[0] == f.value ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select>`
        : `<input name="${f.id}" type="${f.type || 'text'}" value="${esc(f.value ?? '')}" ${f.ph ? `placeholder="${esc(f.ph)}"` : ''} ${f.num ? 'inputmode="numeric"' : ''} ${f.pin ? 'inputmode="numeric" maxlength="4"' : ''}>`;
    $('#modal').innerHTML =
      `<div class="ov"><form class="md" id="askf"><div class="mh"><span>${esc(title)}</span><button type="button" data-x="c">✕</button></div><div class="mbd">${fields.map((f) => `<label>${esc(f.label)}${inp(f)}</label>`).join('')}</div><div class="mft">${del ? '<button type="button" class="btn rd" data-x="d" style="margin-right:auto">Eliminar</button>' : ''}<button type="button" class="btn" data-x="c">Cancelar</button><button class="btn dk">${esc(ok)}</button></div></form></div>`;
    const f = $('#askf');
    const first = f.querySelector('input,select');
    if (first) {
      first.focus();
      first.select && first.select();
    }
    f.onsubmit = (e) => {
      e.preventDefault();
      const d = Object.fromEntries(new FormData(f));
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
        res({ __del: true });
      }
    };
  });
}
export function confirmBox(msg, ok = 'Aceptar', danger = false) {
  return new Promise((res) => {
    $('#modal').innerHTML =
      `<div class="ov"><div class="md"><div class="mbd" style="font-size:14px">${msg}</div><div class="mft"><button class="btn" data-x="c">Cancelar</button><button class="btn ${danger ? 'rd' : 'dk'}" data-x="o">${esc(ok)}</button></div></div></div>`;
    $('#modal .md').onclick = (e) => {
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
