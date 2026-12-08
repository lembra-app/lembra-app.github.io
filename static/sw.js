/* Service worker do Lembra: abre sem internet e atualiza só quando a pessoa pedir.
   A lista abaixo e a versão são escritas por tools/build-sw.mjs (npm run build): não edite à mão. */
/* BUILD:START */
const VERSION = "4e6b29b937de";
const PRECACHE = [
  "app.js",
  "backup.js",
  "confete.js",
  "filas.js",
  "fonts/OFL-fredoka.txt",
  "fonts/OFL-nunito.txt",
  "fonts/fredoka-latin-500-normal.woff2",
  "fonts/fredoka-latin-600-normal.woff2",
  "fonts/nunito-latin-400-normal.woff2",
  "fonts/nunito-latin-600-normal.woff2",
  "fonts/nunito-latin-700-normal.woff2",
  "icon.svg",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/icon-maskable-512.png",
  "index.html",
  "local-api.js",
  "manifest.webmanifest",
  "mensagens.js",
  "pwa.js",
  "scheduler.js",
  "store.js",
  "style.css",
  "theme.js",
  "version.js"
];
/* BUILD:END */

const CACHE_PREFIX = 'lembra-';
const CACHE = CACHE_PREFIX + VERSION;

self.addEventListener('install', (event) => {
  // Sem skipWaiting aqui: a versão nova espera até a pessoa tocar em "Atualizar" (mensagem abaixo).
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // cache: 'reload' ignora o cache HTTP do navegador, para guardar mesmo a versão nova
    await Promise.all(PRECACHE.map(async (url) => {
      const res = await fetch(new Request(url, { cache: 'reload' }));
      if (!res.ok) throw new Error(`Falha ao guardar ${url}: ${res.status}`);
      await cache.put(url, res);
    }));
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const k of await caches.keys()) {
      if (k.startsWith(CACHE_PREFIX) && k !== CACHE) await caches.delete(k);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data && event.data.type === 'GET_VERSION' && event.source) event.source.postMessage({ type: 'VERSION', version: VERSION });
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // nada de fora do próprio site
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    // abrir o app (qualquer endereço dentro dele) sempre entrega o index.html guardado
    if (req.mode === 'navigate') {
      const page = await cache.match('index.html');
      if (page) return page;
      return fetch(req);
    }
    const hit = await cache.match(req, { ignoreSearch: true });
    if (hit) return hit;
    return fetch(req);
  })());
});
