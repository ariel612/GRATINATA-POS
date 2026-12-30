import { APPCHECK_SITE_KEY, FIREBASE_CFG } from '../config/firebase';
import { RT } from '../core/runtime';
import { S } from '../core/state';
import { withTO } from '../core/utils';

type AppMod = typeof import('firebase/app');
type AuthMod = typeof import('firebase/auth');
type DbMod = typeof import('firebase/database');

export interface FBHandle {
  A: AppMod;
  Au: AuthMod;
  D: DbMod;
  app: import('firebase/app').FirebaseApp;
  auth: import('firebase/auth').Auth;
  db: import('firebase/database').Database;
}

/** Firebase inicializado. Solo usar donde RT.FB ya se comprobó (igual que el original). */
export const fb = (): FBHandle => {
  if (!RT.FB) throw new Error('Firebase no inicializado');
  return RT.FB;
};

const errCode = (e: unknown): string => {
  const x = e as { code?: string; message?: string };
  return x?.code || x?.message || String(e);
};

/**
 * Carga el SDK (chunk aparte, import dinámico) y usa la sesión guardada del equipo (o anónima).
 * Si no carga en 10 s → modo local (localStorage), como el original.
 * VITE_FORCE_LOCAL=1 fuerza modo local (lo usan los tests e2e para no tocar producción).
 */
export async function initFirebase(): Promise<void> {
  try {
    if (import.meta.env.VITE_FORCE_LOCAL === '1') throw new Error('VITE_FORCE_LOCAL');
    const [A, Au, D] = await withTO(
      Promise.all([import('firebase/app'), import('firebase/auth'), import('firebase/database')]),
      10000,
    );
    const app = A.initializeApp(FIREBASE_CFG);
    if (APPCHECK_SITE_KEY) {
      try {
        const AC = await withTO(import('firebase/app-check'), 8000);
        AC.initializeAppCheck(app, {
          provider: new AC.ReCaptchaV3Provider(APPCHECK_SITE_KEY),
          isTokenAutoRefreshEnabled: true,
        });
      } catch (e) {
        console.warn('App Check no disponible', e);
      }
    }
    RT.FB = { A, Au, D, app, auth: Au.getAuth(app), db: D.getDatabase(app) };
    S.mode = 'firebase';
    try {
      // no reemplazar la sesión guardada de la cuenta del local
      await withTO(fb().auth.authStateReady(), 8000);
      if (!fb().auth.currentUser) await withTO(Au.signInAnonymously(fb().auth), 8000);
    } catch (e) {
      S.authErr = errCode(e);
    }
  } catch (e) {
    console.warn('Firebase no disponible, modo local', e);
    RT.FB = null;
  }
}
export { errCode };
