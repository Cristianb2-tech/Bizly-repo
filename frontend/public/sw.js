// frontend/public/sw.js
// Service Worker ligero de Bizly — Estrategia Network-First exclusivamente para App Shell y assets estáticos.
// NUNCA intercepta peticiones mutadoras (POST/PUT/PATCH/DELETE/OPTIONS), llamadas a /api/ ni dominios externos (ej. onrender.com).

const CACHE_NAME = 'bizly-shell-v2';
const APP_SHELL_ASSETS = [
  '/',
  '/index.html',
  '/manifest.json',
  '/logo-bizly.png',
];

const DEV_BYPASS_PREFIXES = [
  '/@vite',
  '/@react-refresh',
  '/@fs',
  '/@id',
  '/node_modules',
];

const STATIC_DESTINATIONS = new Set([
  'document',
  'style',
  'script',
  'image',
  'font',
  'manifest',
]);

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL_ASSETS))
      .catch(() => {
        // Ignorar si algún asset opcional aún no existe en desarrollo
      })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((oldKey) => caches.delete(oldKey))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;

  // 1. Nunca interceptar métodos distintos de GET (POST, PUT, PATCH, DELETE, OPTIONS, HEAD, etc.)
  if (request.method !== 'GET') {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // 2. Ignorar esquemas no HTTP(S) y cualquier origen externo (ej. backend en onrender.com o localhost:5000)
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return;
  }
  if (
    url.origin !== self.location.origin ||
    url.hostname.endsWith('.onrender.com') ||
    url.hostname === 'onrender.com'
  ) {
    return;
  }

  // 3. Nunca interceptar rutas /api/ ni internals de Vite HMR
  if (
    url.pathname === '/api' ||
    url.pathname.startsWith('/api/') ||
    url.pathname.includes('/api/') ||
    DEV_BYPASS_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
  ) {
    return;
  }

  // 4. Solo interceptar navegaciones SPA o assets estáticos reales (nunca llamadas fetch/XHR de datos)
  const esNavegacion = request.mode === 'navigate';
  if (!esNavegacion && !STATIC_DESTINATIONS.has(request.destination)) {
    return;
  }

  // 5. Estrategia Network-First: siempre intenta la red primero y solo usa caché si falla la conexión
  event.respondWith(
    fetch(request)
      .then((networkResponse) => {
        if (
          networkResponse &&
          networkResponse.status === 200 &&
          networkResponse.type === 'basic'
        ) {
          const responseClone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => {
            cache.put(request, responseClone).catch(() => {});
          });
        }
        return networkResponse;
      })
      .catch(async () => {
        const cachedMatch = await caches.match(request);
        if (cachedMatch) {
          return cachedMatch;
        }
        if (esNavegacion) {
          const cachedShell =
            (await caches.match('/index.html')) || (await caches.match('/'));
          if (cachedShell) {
            return cachedShell;
          }
        }
        return new Response('Sin conexión a internet', {
          status: 503,
          statusText: 'Offline',
          headers: { 'Content-Type': 'text/plain; charset=utf-8' },
        });
      })
  );
});
