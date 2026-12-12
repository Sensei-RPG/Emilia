// Service worker: un "portero" entre la app y la red.
// Guarda los archivos de la app la primera vez y luego los sirve desde el móvil,
// por eso funciona sin conexión.

// Cada vez que cambies cualquier archivo de la app, sube este número (v7, v8...)
// para que el iPhone descargue la versión nueva. ("Buscar actualización" en Ajustes lee este número.)
const CACHE = 'emilia-v9';

// Si un archivo de esta lista no existe, la instalación entera falla: revisa que no falte ni sobre ninguno.
const ARCHIVOS = [
  './',
  './index.html',
  './db.js',
  './campos.js',
  './cripto.js',
  './prediccion.js',
  './fase.js',
  './ui.js',
  './registro.js',
  './reglas.js',
  './gestos.js',
  './arrastrar.js',
  './calendario.js',
  './hoy.js',
  './analisis.js',
  './personalizar.js',
  './calculo.js',
  './recordatorios.js',
  './pdf.js',
  './informe.js',
  './copia.js',
  './exportar.js',
  './ajustes.js',
  './app.js',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

// Al instalarse: descarga y guarda todos los archivos.
// cache: 'reload' obliga a pedirlos a la red y saltarse la caché del navegador;
// sin esto, GitHub Pages puede devolver copias antiguas (las guarda unos 10 minutos)
// y la "versión nueva" acabaría guardando archivos viejos.
self.addEventListener('install', e => {
  const peticiones = ARCHIVOS.map(url => new Request(url, { cache: 'reload' }));
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(peticiones)));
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
