/**
 * Service worker de Gratinata POS: permite abrir el POS sin internet.
 *
 * Mantiene el comportamiento del sw.js original:
 *  - La página se pide primero a internet (para recibir actualizaciones); si no responde en 4 s,
 *    se usa la copia guardada.
 *  - Al activarse borra cachés viejas (la del sw.js original era `gpos-v1`).
 * Además guarda todos los archivos del build (JS/CSS, incluido el SDK de Firebase, que antes venía
 * del CDN), porque ahora la app no es un único HTML. La lista la inyecta vite-plugin-pwa.
 *
 * El prefijo de caché NO empieza con `gpos-`: así el sw.js de /legacy/ (que borra toda caché `gpos-*`
 * distinta de la suya) no borra la de esta versión.
 */
declare const self: ServiceWorkerGlobalScope & { __WB_MANIFEST: { url: string; revision: string | null }[] };
export {};

const MANIFEST = self.__WB_MANIFEST;
const rev = MANIFEST.map((e) => e.url + '@' + (e.revision ?? '')).join('|');
let h = 0;
for (let i = 0; i < rev.length; i++) h = (h * 31 + rev.charCodeAt(i)) | 0;
const PREFIX = 'gratinata-app-';
const CACHE = PREFIX + (h >>> 0).toString(36);
const LEGACY_ROOT_CACHE = 'gpos-v1';
const INDEX = new URL('./', self.registration.scope).href;
const ASSETS = new Set(MANIFEST.map((e) => new URL(e.url, self.registration.scope).href));

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll([...ASSETS]))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((ks) =>
        Promise.all(
          ks
            .filter((k) => k === LEGACY_ROOT_CACHE || (k.startsWith(PREFIX) && k !== CACHE))
            .map((k) => caches.delete(k)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  // /legacy/ tiene su propio service worker
  if (url.pathname.includes('/legacy/')) return;

  if (req.mode === 'navigate') {
    const net = fetch(req).then((res) => {
      if (res.ok) {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(INDEX, copy));
      }
      return res;
    });
    // la copia de la última visita, o el index.html del build si aún no hubo visita controlada
    const saved = () =>
      caches
        .match(INDEX, { cacheName: CACHE })
        .then((hit) => hit || caches.match(INDEX + 'index.html', { cacheName: CACHE }));
    e.respondWith(
      Promise.race([net, new Promise<Response>((_, no) => setTimeout(no, 4000))]).catch(() =>
        saved().then((hit) => hit || net),
      ),
    );
    e.waitUntil(net.catch(() => undefined));
    return;
  }

  // Archivos del build: tienen hash en el nombre, así que la copia guardada siempre es válida.
  const key = url.origin + url.pathname;
  if (ASSETS.has(key)) e.respondWith(caches.match(key, { cacheName: CACHE }).then((hit) => hit || fetch(req)));
});
