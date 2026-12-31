// Base de datos de la versión de prueba. Tiene otro nombre: nunca abre la del clóset real.
let abierta;
function abrir() {
  return (abierta ??= new Promise((ok, mal) => {
    const p = indexedDB.open('kloset-prueba', 1);
    p.onupgradeneeded = () => {
      p.result.createObjectStore('prendas', { keyPath: 'id' });
      p.result.createObjectStore('fotos', { keyPath: 'id' });
      p.result.createObjectStore('ajustes');
    };
    p.onsuccess = () => ok(p.result);
    p.onerror = () => mal(p.error);
  }));
}

async function tx(almacenes, modo, trabajo) {
  const t = (await abrir()).transaction(almacenes, modo);
  return new Promise((ok, mal) => {
    const pedido = trabajo(t);
    t.oncomplete = () => ok(pedido?.result);
    t.onerror = t.onabort = () => mal(t.error);
  });
}

export const leerPrendas = () => tx('prendas', 'readonly', (t) => t.objectStore('prendas').getAll());
export const leerFoto = (id) => tx('fotos', 'readonly', (t) => t.objectStore('fotos').get(id));
export const guardarPrenda = (p) => tx('prendas', 'readwrite', (t) => t.objectStore('prendas').put(p));
/** Guarda datos y foto juntos: o quedan los dos o ninguno. foto = { recorte, original } */
export const guardarConFoto = (p, foto) => tx(['prendas', 'fotos'], 'readwrite', (t) => {
  t.objectStore('fotos').put({ id: p.id, ...foto });
  t.objectStore('prendas').put(p);
});
export const borrarPrenda = (id) => tx(['prendas', 'fotos'], 'readwrite', (t) => {
  t.objectStore('fotos').delete(id);
  t.objectStore('prendas').delete(id);
});
export const guardarFoto = (id, foto) => tx('fotos', 'readwrite', (t) => t.objectStore('fotos').put({ id, ...foto }));
export const borrarFoto = (id) => tx('fotos', 'readwrite', (t) => t.objectStore('fotos').delete(id));
export const leerAjuste = (k) => tx('ajustes', 'readonly', (t) => t.objectStore('ajustes').get(k));
export const ponerAjuste = (k, v) => tx('ajustes', 'readwrite', (t) => t.objectStore('ajustes').put(v, k));
