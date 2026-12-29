import { S } from '../../core/state';

export function loginHTML() {
  return `<div class="login"><div class="lg">GRATI<br>NATA</div><div style="color:#777">Ingresa tu PIN</div><div class="dots">${[0, 1, 2, 3].map((i) => `<i class="${i < S.pin.length ? 'f' : ''}"></i>`).join('')}</div>
 <div class="keys">${[1, 2, 3, 4, 5, 6, 7, 8, 9, '⌫', 0, 'C'].map((k) => `<button data-act="pin" data-v="${k}">${k}</button>`).join('')}</div><div style="margin-top:14px;font-size:12px;color:#999">${S.mode === 'local' ? '⚠ Modo local: los datos no se comparten entre equipos' : ''}</div></div>`;
}
