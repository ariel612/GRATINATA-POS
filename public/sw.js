/* Gratinata POS: permite abrir el POS sin internet */
const CACHE = 'gpos-v1';
const SDK_BASE = 'https://www.gstatic.com/firebasejs/';
const SDK = ['app', 'auth', 'database'].map((n) => SDK_BASE + '10.12.0/firebase-' + n + '.js');

self.addEventListener('install', (e) =>
  e.waitUntil(
    caches
      .open(CACHE)
      .then((c) => c.addAll(['./', ...SDK]))
      .then(() => self.skipWaiting()),
  ),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k.startsWith('gpos-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  ),
);

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.url.startsWith(SDK_BASE)) {
    e.respondWith(
      caches.match(req.url).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(CACHE).then((c) => c.put(req.url, copy));
            }
            return res;
          }),
      ),
    );
    return;
  }
  if (req.mode !== 'navigate') return;
  // La página: primero internet (para recibir actualizaciones); si no responde, la copia guardada
  const net = fetch(req).then((res) => {
    if (res.ok) {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put('./', copy));
    }
    return res;
  });
  const saved = () => caches.match('./');
  e.respondWith(
    Promise.race([net, new Promise((_, no) => setTimeout(no, 4000))]).catch(() => saved().then((hit) => hit || net)),
  );
  e.waitUntil(net.catch(() => {}));
});
