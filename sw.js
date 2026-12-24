// Primero la red (siempre la última versión) y, si no hay internet, lo guardado.
const CACHE = 'gastos-hogar-v6';
const ARCHIVOS = [
  './', 'css/estilos.css', 'css/paletas.css', 'manifest.webmanifest',
  'js/app.js', 'js/calculos.js', 'js/datos.js', 'js/formato.js', 'js/hojas.js', 'js/lector.js', 'js/nube.js', 'js/paletas.js', 'js/recibo.js', 'js/sincro.js', 'js/vistas.js',
  'icons/icono-180.png', 'icons/icono-192.png', 'icons/icono-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('gastos-hogar-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Firebase: cada versión tiene su dirección y nunca cambia, así que se descarga una sola vez.
const FIREBASE = 'https://www.gstatic.com/firebasejs/';

self.addEventListener('fetch', (e) => {
  if (e.request.url.startsWith(FIREBASE)) {
    e.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const guardado = await cache.match(e.request.url);
      if (guardado) return guardado;
      const r = await fetch(e.request);
      if (r.ok) e.waitUntil(cache.put(e.request.url, r.clone()));
      return r;
    })());
    return;
  }
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const r = await fetch(e.request);
      if (r.ok) e.waitUntil(cache.put(e.request, r.clone()));
      return r;
    } catch {
      return (await cache.match(e.request, { ignoreSearch: true })) ?? Response.error();
    }
  })());
});
