// Puente. En un celular que ya tiene la app actual, su service worker responde
// a /prueba/ con el index.html de la app actual, y ese index pide «app/app.js»:
// este archivo. Aquí se instala el service worker de la prueba y se recarga, para
// que desde entonces abra su propio index.html. La app actual no se toca.
const VECES = 'puentePrueba';

async function cruzar() {
  const reg = await navigator.serviceWorker.register('sw.js');
  const sw = reg.installing ?? reg.waiting ?? reg.active;
  if (sw.state !== 'activated') {
    await new Promise((ok, mal) => {
      setTimeout(() => mal(new Error('tardó')), 30000);
      sw.addEventListener('statechange', () => { if (sw.state === 'activated') ok(); if (sw.state === 'redundant') mal(new Error('no se instaló')); });
    });
  }
  const n = Number(sessionStorage[VECES] ?? 0);
  if (n >= 3) throw new Error('sigue abriendo la app actual');
  sessionStorage[VECES] = n + 1;
  location.reload();
}

document.title = 'Kloset prueba';
const barra = document.querySelector('#barra');
if (barra) barra.hidden = true;
const zona = document.querySelector('#vista-closet') ?? document.body;
zona.hidden = false;
zona.textContent = 'Preparando la versión de prueba…';
cruzar().catch((e) => {
  console.error(e);
  zona.textContent = 'No se pudo preparar la versión de prueba. Revisa tu conexión y vuelve a abrir el enlace.';
});
