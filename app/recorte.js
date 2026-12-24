// Turno de recortes: uno a la vez, y el motor se apaga cuando no hay trabajo
// para devolverle la memoria al celular.
import { MODELOS } from './catalogo.js';

let obrero = null, apagado = 0, turno = Promise.resolve();

export function apagarMotor() {
  clearTimeout(apagado);
  obrero?.terminate();
  obrero = null;
}

function pedir(foto, modelo, informar) {
  clearTimeout(apagado);
  obrero ??= new Worker(new URL('./recorte-worker.js', import.meta.url), { type: 'module' });
  const w = obrero;
  return new Promise((ok, mal) => {
    w.onmessage = ({ data }) => {
      if (data.avance) return informar?.(data.avance);
      if (data.listo) ok(data.listo);
      else { console.warn('Recorte:', data.detalle); mal(new Error(data.error)); }
    };
    w.onerror = (e) => { console.warn('Recorte:', e.message); mal(new Error('motor')); };
    w.postMessage({ foto, modelo });
  }).catch((e) => { if (e.message !== 'vacio') apagarMotor(); throw e; })
    .finally(() => { clearTimeout(apagado); apagado = setTimeout(apagarMotor, 45000); });
}

/** antes() corre cuando llega el turno; si devuelve null, el trabajo se salta. */
export function quitarFondo(antes, modelo, informar) {
  const r = turno.then(async () => {
    const foto = await antes();
    return foto ? pedir(foto, modelo(), informar) : null;
  });
  turno = r.catch(() => {});
  return r;
}

export async function borrarModelo(modelo) {
  const c = await caches.open('kloset-motor');
  await c.delete(new URL('../' + MODELOS[modelo].archivo, import.meta.url).href);
}

const aBlob = (c, tipo, q) => new Promise((ok, mal) => c.toBlob((b) => (b ? ok(b) : mal(new Error('foto'))), tipo, q));

/** Achica la foto de la cámara. Si trae transparencia (PNG o WebP), la conserva. */
export async function achicar(archivo) {
  const f = await createImageBitmap(archivo);
  const e = Math.min(1, 1280 / Math.max(f.width, f.height));
  const c = Object.assign(document.createElement('canvas'), {
    width: Math.max(1, Math.round(f.width * e)), height: Math.max(1, Math.round(f.height * e)),
  });
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(f, 0, 0, c.width, c.height);
  f.close();
  return /png|webp/.test(archivo.type) ? aBlob(c, 'image/webp', 0.92) : aBlob(c, 'image/jpeg', 0.9);
}

/** La foto completa, sin recortar, centrada en un cuadrado blanco. */
export async function cuadrar(foto) {
  const f = await createImageBitmap(foto);
  const c = Object.assign(document.createElement('canvas'), { width: 800, height: 800 });
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.fillStyle = '#fff';
  g.fillRect(0, 0, 800, 800);
  const e = 800 / Math.max(f.width, f.height);
  g.drawImage(f, (800 - f.width * e) / 2, (800 - f.height * e) / 2, f.width * e, f.height * e);
  f.close();
  return aBlob(c, 'image/webp', 0.85);
}

export async function girar(foto) {
  if (!foto) return null;
  const f = await createImageBitmap(foto);
  const c = Object.assign(document.createElement('canvas'), { width: f.height, height: f.width });
  const g = c.getContext('2d');
  g.translate(c.width, 0);
  g.rotate(Math.PI / 2);
  g.drawImage(f, 0, 0);
  f.close();
  return aBlob(c, foto.type, 0.92);
}
