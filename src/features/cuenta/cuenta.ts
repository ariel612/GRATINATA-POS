import { RT } from '../../core/runtime';
import { toast } from '../../core/toast';
import { $, esc } from '../../core/utils';
import { errCode, fb } from '../../data/firebase';

/*
 * Cuenta del local: cada equipo inicia sesión UNA vez con correo y contraseña. Las reglas de la
 * base solo dejan entrar a los UID anotados en `autorizados/`. El PIN sigue identificando quién atiende.
 */

/** Correo de la sesión de este equipo, o '' si es anónima (o no hay). */
export const cuentaEmail = (): string => (RT.FB && RT.FB.auth.currentUser?.email) || '';
export const cuentaUid = (): string => (cuentaEmail() ? RT.FB!.auth.currentUser!.uid : '');

export function cuentaHTML(): string {
  const email = cuentaEmail();
  if (email)
    return `<div>Equipo conectado con <b>${esc(email)}</b></div><small style="color:#888">ID de la cuenta: <code style="user-select:all">${esc(cuentaUid())}</code></small><div><button class="btn sm" data-act="reload">Reintentar</button></div>`;
  return `<form data-form="cuenta" style="display:flex;flex-direction:column;gap:8px;max-width:320px">
 <input name="email" type="email" required placeholder="Correo del local" autocomplete="username" aria-label="Correo del local">
 <input name="pass" type="password" required placeholder="Contraseña" autocomplete="current-password" aria-label="Contraseña">
 <button class="btn go">Conectar este equipo</button></form>`;
}

/** Pantalla que reemplaza a todo cuando la base rechaza a este equipo. */
export function bloqueoHTML(): string {
  return `<div class="login"><div class="lg">GRATI<br>NATA</div>
 <p style="color:#555">${cuentaEmail() ? 'Esta cuenta todavía no está autorizada en la base de datos.' : 'Este equipo no está autorizado. Ingresa la cuenta del local (solo una vez).'}</p>
 <div style="display:flex;flex-direction:column;gap:8px;align-items:center">${cuentaHTML()}</div></div>`;
}

const MSG: Record<string, string> = {
  'auth/invalid-credential': 'Correo o contraseña incorrectos',
  'auth/too-many-requests': 'Demasiados intentos: espera unos minutos',
  'auth/network-request-failed': 'Sin internet',
  'auth/operation-not-allowed': 'Falta habilitar "Correo/contraseña" en Firebase',
};

export async function conectar(email: string, pass: string): Promise<void> {
  if (!RT.FB) return toast('Sin conexión con la base de datos', 4000);
  const btn = $('[data-form="cuenta"] button') as HTMLButtonElement | null;
  if (btn) btn.disabled = true;
  try {
    await fb().Au.signInWithEmailAndPassword(fb().auth, email.trim(), pass);
    // las suscripciones rechazadas quedan canceladas: hay que volver a cargar
    location.reload();
  } catch (e) {
    const c = errCode(e);
    toast(MSG[c] || 'No se pudo conectar: ' + c, 5000);
    if (btn) btn.disabled = false;
  }
}
