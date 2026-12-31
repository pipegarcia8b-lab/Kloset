// Turno de recortes: uno a la vez, y el motor se apaga cuando no hay trabajo
// para devolverle la memoria al celular.
import { MODELO, coloresDe } from './catalogo.js';

let obrero = null, apagado = 0, turno = Promise.resolve();

export function apagarMotor() {
  clearTimeout(apagado);
  obrero?.terminate();
  obrero = null;
}

function pedir(foto, informar) {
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
    w.postMessage(foto);
  }).catch((e) => { if (e.message !== 'vacio') apagarMotor(); throw e; })
    .finally(() => { clearTimeout(apagado); apagado = setTimeout(apagarMotor, 45000); });
}

/** antes() corre cuando llega el turno; si devuelve null, el trabajo se salta. */
export function quitarFondo(antes, informar) {
  const r = turno.then(async () => {
    const foto = await antes();
    return foto ? pedir(foto, informar) : null;
  });
  turno = r.catch(() => {});
  return r;
}

/** Borra del celular modelos que ya no se usan. */
export async function borrarModelosViejos() {
  const c = await caches.open('kloset-prueba-motor');
  for (const r of await c.keys()) if (r.url.endsWith('.onnx') && !r.url.endsWith(MODELO.archivo)) await c.delete(r);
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

/**
 * Deja la foto tal cual, centrada en un cuadrado. Si ya viene recortada (fondo
 * transparente o de un solo color), solo ajusta el margen y sugiere el color.
 * No usa el quitafondos ni descarga nada.
 */
export async function acomodar(foto) {
  const f = await createImageBitmap(foto);
  const n = 256;
  const m = Object.assign(document.createElement('canvas'), { width: n, height: n }).getContext('2d', { willReadFrequently: true });
  m.drawImage(f, 0, 0, n, n);
  const im = m.getImageData(0, 0, n, n), px = im.data;
  const orilla = [];
  for (let i = 0; i < n; i++) orilla.push(i, (n - 1) * n + i, i * n, i * n + n - 1);

  let claros = 0;
  for (let i = 3; i < px.length; i += 4) if (px[i] < 20) claros++;
  const transparente = claros > n * n * 0.02;
  const fondo = [0, 1, 2].map((c) => orilla.map((p) => px[p * 4 + c]).sort((a, b) => a - b)[orilla.length >> 1]);
  const esFondo = transparente
    ? (p) => px[p * 4 + 3] < 20
    : (p) => Math.max(...fondo.map((v, c) => Math.abs(px[p * 4 + c] - v))) <= 10;
  let fondoListo = transparente || orilla.filter(esFondo).length > orilla.length * 0.95;

  let caja = [0, 0, n, n], colores = { color: null, color2: null };
  if (fondoListo) {
    // Avanza desde la orilla: así una prenda blanca sobre blanco conserva su interior.
    const afuera = new Uint8Array(n * n), pila = [];
    const visitar = (p) => { if (!afuera[p] && esFondo(p)) { afuera[p] = 1; pila.push(p); } };
    orilla.forEach(visitar);
    while (pila.length) {
      const p = pila.pop(), x = p % n;
      if (x > 0) visitar(p - 1);
      if (x < n - 1) visitar(p + 1);
      if (p >= n) visitar(p - n);
      if (p < n * (n - 1)) visitar(p + n);
    }
    let x0 = n, y0 = n, x1 = -1, y1 = -1, area = 0;
    for (let p = 0; p < n * n; p++) {
      if (afuera[p]) { px[p * 4 + 3] = 0; continue; }
      area++;
      const x = p % n, y = (p / n) | 0;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (area > n * n * 0.01) {
      caja = [Math.max(0, x0 - 2), Math.max(0, y0 - 2), Math.min(n, x1 + 3), Math.min(n, y1 + 3)];
      colores = coloresDe(px);
      // Prenda blanca sobre blanco: solo se distinguen el borde y las sombras.
      const lleno = area / ((x1 - x0 + 1) * (y1 - y0 + 1));
      if (!transparente && lleno < 0.3 && ['blanco', 'gris'].includes(colores.color) && Math.min(...fondo) >= 235) colores = { color: 'blanco', color2: null };
    } else {
      fondoListo = false;
      if (!transparente && Math.min(...fondo) >= 235) colores.color = 'blanco';
    }
  }

  const [sx, sy] = [caja[0] / n * f.width, caja[1] / n * f.height];
  const [sw, sh] = [caja[2] / n * f.width - sx, caja[3] / n * f.height - sy];
  const c = Object.assign(document.createElement('canvas'), { width: 800, height: 800 });
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.fillStyle = fondoListo && !transparente ? `rgb(${fondo})` : '#fff';
  g.fillRect(0, 0, 800, 800);
  const e = (fondoListo ? 730 : 800) / Math.max(sw, sh);
  g.drawImage(f, sx, sy, sw, sh, (800 - sw * e) / 2, (800 - sh * e) / 2, sw * e, sh * e);
  f.close();
  return { recorte: await aBlob(c, 'image/webp', 0.88), fondoListo, ...colores };
}

/** Color de la mitad de la foto, para prendas fotografiadas con cualquier fondo. */
export async function colorCentro(foto) {
  const f = await createImageBitmap(foto);
  const g = Object.assign(document.createElement('canvas'), { width: 64, height: 64 }).getContext('2d', { willReadFrequently: true });
  g.drawImage(f, f.width * 0.3, f.height * 0.3, f.width * 0.4, f.height * 0.4, 0, 0, 64, 64);
  f.close();
  return coloresDe(g.getImageData(0, 0, 64, 64).data).color;
}

/** Colores de una foto ya guardada o recién subida; siempre propone alguno. */
export async function identificarColor(foto) {
  const { color, color2 } = await acomodar(foto);
  return { color: color ?? await colorCentro(foto), color2 };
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
