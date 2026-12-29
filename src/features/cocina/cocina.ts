import { S } from '../../core/state';
import { arr, esc, timeStr } from '../../core/utils';
import type { Ticket } from '../../core/types';

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

/** Pitido corto al llegar una comanda nueva (cocina). */
export function beep(): void {
  try {
    const c = new (window.AudioContext || (window as AudioWindow).webkitAudioContext!)();
    const o = c.createOscillator();
    o.frequency.value = 880;
    o.connect(c.destination);
    o.start();
    setTimeout(() => {
      o.stop();
      c.close();
    }, 350);
  } catch {
    /* sin audio */
  }
}
export function cocinaHTML(): string {
  const ts = Object.entries(S.tickets)
    .map(([k, t]) => ({ ...t, k }))
    .filter((t) => t.status !== 'entregado' && !t.kind)
    .sort((a, b) => a.ts - b.ts);
  const nx: Record<Ticket['status'], [Ticket['status'], string]> = {
    nuevo: ['preparando', '▶ Preparar'],
    preparando: ['listo', '✔ Listo'],
    listo: ['entregado', 'Entregado'],
    entregado: ['entregado', 'Entregado'],
  };
  return `<div class="bar"><h1>Comandas</h1><span>${ts.length} activas</span></div><div class="pg"><div class="kds">${
    ts
      .map(
        (
          t,
        ) => `<div class="kc ${t.status}"><div class="h"><span>#${esc(t.num)} · ${esc(t.where)}${t.people ? ' · ' + t.people + 'p' : ''}</span><span>${timeStr(t.ts)} · ${Math.round((Date.now() - t.ts) / 60000)}'</span></div>
 <ul>${arr(t.items)
   .map(
     (i) =>
       `<li${i.canceled ? ' class="cx" style="color:#999"' : ''}><b>${i.qty}</b> × ${i.canceled ? `<s>${esc(i.name)}</s> <em style="color:#e33;font-style:normal;font-weight:700">CANCELADO</em>` : esc(i.name)}${arr(
         i.ext,
       )
         .map((e) => `<em style="color:#a88a34">+ ${esc(e)}</em>`)
         .join('')}${i.note ? `<em>» ${esc(i.note)}</em>` : ''}</li>`,
   )
   .join('')}</ul>${t.note ? `<div style="padding:0 12px 8px;color:#e33">NOTA: ${esc(t.note)}</div>` : ''}
 <div class="f"><button class="btn dk sm" data-act="tst" data-k="${t.k}" data-v="${nx[t.status][0]}">${nx[t.status][1]}</button><button class="btn sm" data-act="treprint" data-k="${t.k}" aria-label="Reimprimir comanda">🖨</button></div></div>`,
      )
      .join('') || '<div style="color:#888">Sin comandas pendientes</div>'
  }</div></div>`;
}
