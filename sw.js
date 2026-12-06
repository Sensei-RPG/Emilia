// Service worker: un "portero" entre la app y la red.
// Guarda los archivos de la app la primera vez y luego los sirve desde el móvil,
// por eso funciona sin conexión.

// Cada vez que cambies cualquier archivo de la app, sube este número (v2, v3...)
// para que el iPhone descargue la versión nueva.
const CACHE = 'emilia-v2';

const ARCHIVOS = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

// Al instalarse: descarga y guarda todos los archivos
self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARCHIVOS)));
  self.skipWaiting();
});

// Al activarse: borra las versiones antiguas guardadas
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(claves => Promise.all(claves.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// En cada petición: primero mira en lo guardado; si no está, va a la red
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(caches.match(e.request).then(guardado => guardado || fetch(e.request)));
});
