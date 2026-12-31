// Service worker de la versión de prueba: solo maneja /prueba/ y sus propias cachés.
// Deja la app disponible sin internet y activa los varios núcleos del quitafondos.
// VERSION la escribe prueba/version.mjs: cambia cuando cambia algún archivo.
const VERSION = '872ef399f6';
const ARCHIVOS = [
  './', 'manifest.webmanifest',
  'app/kloset.js', 'app/app.js', 'app/base.js', 'app/catalogo.js', 'app/copia.js', 'app/estilo.css', 'app/iconos.js', 'app/recorte.js', 'app/ui.js', 'app/outfits.js', 'app/pregunta.js', 'app/compras.js', 'app/vista-outfits.js', 'app/vista-comprar.js', 'app/vista-deseos.js', 'app/vista-categorias.js', 'app/recorte-worker.js',
  'fuentes/outfit.woff2', 'fuentes/rubik.woff2',
  'vendor/onnxruntime/ort.wasm.min.mjs', 'vendor/onnxruntime/ort-wasm-simd-threaded.mjs',
  'iconos/icono-192.png', 'iconos/icono-512.png', 'iconos/icono-maskable-512.png',
];
const CACHE = 'kloset-prueba-app-' + VERSION;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE)
    .then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' }))))
    .then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys()
    .then((ks) => Promise.all(ks.filter((k) => k.startsWith('kloset-prueba-app-') && k !== CACHE).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// GitHub Pages no permite configurar estas cabeceras, y sin ellas Chrome no da varios hilos.
function aislar(r) {
  if (!r || r.type === 'opaque' || r.status === 0) return r;
  const cabeceras = new Headers(r.headers);
  cabeceras.set('Cross-Origin-Opener-Policy', 'same-origin');
  cabeceras.set('Cross-Origin-Embedder-Policy', 'require-corp');
  return new Response(r.body, { status: r.status, statusText: r.statusText, headers: cabeceras });
}

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('.onnx') || url.pathname.endsWith('.wasm')) return; // los guarda recorte-worker.js
  const clave = e.request.mode === 'navigate' ? './' : e.request;
  e.respondWith(caches.open(CACHE).then((c) => c.match(clave, { ignoreSearch: true })).then(async (r) => aislar(r ?? await fetch(e.request))));
});
