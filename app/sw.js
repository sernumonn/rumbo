// Service worker de Rumbo: lo que hace que la web se abra sin conexión y se
// pueda instalar como app (ver src/lib/pwa.js).
//
// Estrategia:
//   - Páginas (el index.html): primero internet (para tener siempre la
//     versión nueva); si no hay conexión, la última guardada.
//   - Archivos de la app con nombre único (_expo/static, assets, fuentes):
//     de la caché si están (nunca cambian: si cambia el código, cambia el nombre).
//   - Datos preparados (destinos populares, mapas de regiones y ciudades):
//     se sirve lo guardado al momento y se actualiza por detrás.
//   - Lo de otras webs (Wikidata, mapas, banderas...) no se toca.
//
// Si cambias cómo funciona este archivo, sube VERSION para borrar lo viejo.

const VERSION = 'rumbo-v1';

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

const putInCache = async (request, response) => {
  if (!response || !response.ok || response.type === 'opaque') return response;
  const cache = await caches.open(VERSION);
  cache.put(request, response.clone());
  return response;
};

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((res) => putInCache(new Request(self.registration.scope), res))
        .catch(async () => (await caches.match(new Request(self.registration.scope))) || caches.match(request)),
    );
    return;
  }

  if (/\/(_expo\/static|assets)\//.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((hit) => hit || fetch(request).then((res) => putInCache(request, res))),
    );
    return;
  }

  if (/\/(popular|regions|cities)\//.test(url.pathname) || /\.(png|json)$/.test(url.pathname)) {
    event.respondWith(
      caches.match(request).then((hit) => {
        const fresh = fetch(request).then((res) => putInCache(request, res)).catch(() => hit);
        return hit || fresh;
      }),
    );
  }
});
