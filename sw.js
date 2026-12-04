const CACHE_NAME = 'busvas-v2';
const STATIC_ASSETS = [
  '/',
  '/index.html',
  '/style.css',
  '/script.js',
  '/img/logos/busvasLogo2.png',
  '/img/logos/android-chrome-192x192.png',
  '/img/logos/android-chrome-512x512.png'
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);

  // No interceptar scripts de terceros (AdSense, GTM, Analytics)
  if (
    url.hostname.includes('googlesyndication') ||
    url.hostname.includes('googletagmanager') ||
    url.hostname.includes('google-analytics') ||
    url.hostname.includes('googleads') ||
    url.hostname.includes('doubleclick')
  ) {
    return;
  }

  // Solo cachear GET del mismo origen
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) {
    return;
  }

  // Network-first: siempre intenta traer la versión más nueva del servidor;
  // solo recurre a la copia en caché si no hay conexión. Antes era al revés
  // (cache-first), por eso ningún cambio se veía reflejado aunque se subiera
  // una versión nueva: siempre devolvía la primera copia que se guardó, para
  // siempre, y solo actualizaba el caché en segundo plano para "la próxima"
  // (que nunca llegaba a usarse).
  event.respondWith(
    fetch(event.request)
      .then((response) => {
        if (response && response.status === 200) {
          const clone = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }
        return response;
      })
      .catch(() => caches.match(event.request))
  );
});
