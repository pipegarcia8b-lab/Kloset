// Quita el fondo dentro del celular. La foto nunca sale de este archivo.
import * as ort from '../vendor/onnxruntime/ort.wasm.min.mjs';
import { MODELOS, coloresDe } from './catalogo.js';

const RAIZ = new URL('../', import.meta.url).href;
const MOTOR = { archivo: 'vendor/onnxruntime/ort-wasm-simd-threaded.wasm', bytes: 14848852 };
const LADO_FINAL = 800;

ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
ort.env.wasm.wasmPaths = RAIZ + 'vendor/onnxruntime/';
ort.env.logLevel = 'error';

let cargado = null; // { modelo, sesion }

async function traer({ archivo, bytes }, avance) {
  const url = RAIZ + archivo;
  const cache = await caches.open('kloset-motor');
  const previo = await cache.match(url);
  if (previo) {
    const b = await previo.arrayBuffer();
    if (b.byteLength === bytes) return b;
  }
  const r = await fetch(url, { cache: 'no-store' });
  if (!r.ok) throw new Error('descarga');
  const datos = new Uint8Array(bytes);
  let n = 0;
  for (const lector = r.body.getReader(); ;) {
    const { done, value } = await lector.read();
    if (done) break;
    if (n + value.length > bytes) throw new Error('descarga');
    datos.set(value, n);
    n += value.length;
    avance(n);
  }
  if (n !== bytes) throw new Error('descarga');
  await cache.put(url, new Response(datos));
  return datos.buffer;
}

async function preparar(modelo, informar) {
  if (cargado?.modelo === modelo) return 0;
  await cargado?.sesion.release();
  cargado = null;
  const m = MODELOS[modelo];
  const total = m.bytes + MOTOR.bytes;
  let a = 0, b = 0;
  const avance = () => informar({ fase: 'descarga', parte: (a + b) / total, mb: Math.round(total / 1e6) });
  const baja = async (que, pone) => {
    try { return await traer(que, (n) => { pone(n); avance(); }); }
    catch (e) { throw e.name === 'QuotaExceededError' ? e : new Error('descarga'); }
  };
  ort.env.wasm.wasmBinary ??= await baja(MOTOR, (n) => { a = n; });
  const datos = await baja(m, (n) => { b = n; });
  informar({ fase: 'preparar' });
  const t = performance.now();
  const sesion = await ort.InferenceSession.create(new Uint8Array(datos), {
    executionProviders: ['wasm'], graphOptimizationLevel: 'all', enableCpuMemArena: false,
  });
  cargado = { modelo, sesion };
  return performance.now() - t;
}

function lienzo(w, h) {
  const c = new OffscreenCanvas(w, h);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingQuality = 'high';
  return [c, g];
}

async function mascara(foto, modelo) {
  const n = MODELOS[modelo].lado;
  const [, g] = lienzo(n, n);
  g.drawImage(foto, 0, 0, n, n);
  const px = g.getImageData(0, 0, n, n).data;
  const total = n * n;
  const x = new Float32Array(3 * total);
  if (modelo === 'rapido') {
    let max = 1;
    for (let i = 0; i < px.length; i++) if (i % 4 !== 3 && px[i] > max) max = px[i];
    const media = [0.485, 0.456, 0.406], desv = [0.229, 0.224, 0.225];
    for (let i = 0; i < total; i++)
      for (let c = 0; c < 3; c++) x[c * total + i] = (px[i * 4 + c] / max - media[c]) / desv[c];
  } else {
    for (let i = 0; i < total; i++)
      for (let c = 0; c < 3; c++) x[c * total + i] = (px[i * 4 + c] - 128) / 256;
  }
  const { sesion } = cargado;
  const entrada = new ort.Tensor('float32', x, [1, 3, n, n]);
  const salida = await sesion.run({ [sesion.inputNames[0]]: entrada }, [sesion.outputNames[0]]);
  const y = salida[sesion.outputNames[0]].data;
  let min = 0, max = 1;
  if (modelo === 'rapido') {
    min = Infinity; max = -Infinity;
    for (const v of y) { if (v < min) min = v; if (v > max) max = v; }
  }
  const alfa = new Uint8ClampedArray(total);
  // Endurece un poco el borde para que no quede un halo del fondo.
  for (let i = 0; i < total; i++) alfa[i] = (((y[i] - min) / (max - min || 1)) - 0.15) / 0.7 * 255;
  return { alfa, n };
}

const FIRME = 128; // desde aquí un píxel cuenta como prenda y no como borde o duda

/** Borra manchas y zonas dudosas: deja las piezas firmes de al menos 8 % de la más grande y su borde. */
function limpiar(alfa, n) {
  const marca = new Int32Array(n * n);
  const pila = new Int32Array(n * n);
  const areas = [0];
  for (let s = 0; s < alfa.length; s++) {
    if (alfa[s] < FIRME || marca[s]) continue;
    const id = areas.length;
    let fin = 0, area = 0;
    pila[fin++] = s; marca[s] = id;
    while (fin) {
      const p = pila[--fin]; area++;
      const x = p % n;
      for (const q of [x > 0 ? p - 1 : -1, x < n - 1 ? p + 1 : -1, p - n, p + n])
        if (q >= 0 && q < alfa.length && !marca[q] && alfa[q] >= FIRME) { marca[q] = id; pila[fin++] = q; }
    }
    areas.push(area);
  }
  const mayor = areas.reduce((a, b) => Math.max(a, b), 0);
  const vale = (p) => marca[p] > 0 && areas[marca[p]] >= mayor * 0.08;
  const borde = Math.max(1, Math.round(n / 340));
  const cerca = (p) => {
    const x = p % n, y = (p / n) | 0;
    for (let v = Math.max(0, y - borde); v <= Math.min(n - 1, y + borde); v++)
      for (let u = Math.max(0, x - borde); u <= Math.min(n - 1, x + borde); u++) if (vale(v * n + u)) return true;
    return false;
  };
  let x0 = n, y0 = n, x1 = -1, y1 = -1;
  for (let p = 0; p < alfa.length; p++) {
    if (!alfa[p]) continue;
    if (!vale(p) && !(alfa[p] < FIRME && cerca(p))) { alfa[p] = 0; continue; }
    const x = p % n, y = (p / n) | 0;
    if (x < x0) x0 = x; if (x > x1) x1 = x;
    if (y < y0) y0 = y; if (y > y1) y1 = y;
  }
  return { mayor, caja: [x0, y0, x1 + 1, y1 + 1] };
}

async function recortar({ foto: archivo, modelo }, informar) {
  const foto = await createImageBitmap(archivo);
  const { width: w, height: h } = foto;
  const [c, g] = lienzo(w, h);
  g.drawImage(foto, 0, 0);
  const tiempos = { preparar: 0, recortar: 0 };
  let caja;

  // Si ya viene recortada desde otra herramienta (PNG transparente), no hace falta el modelo.
  const [, gm] = lienzo(256, 256);
  gm.drawImage(foto, 0, 0, 256, 256);
  const mini = gm.getImageData(0, 0, 256, 256).data;
  const alfaMini = new Uint8ClampedArray(256 * 256).map((_, i) => mini[i * 4 + 3]);
  if (alfaMini.reduce((s, v) => s + (v < 20), 0) > 256 * 256 * 0.02) {
    caja = limpiar(alfaMini, 256).caja.map((v) => v / 256);
  } else {
    tiempos.preparar = await preparar(modelo, informar);
    informar({ fase: 'recortar' });
    const t = performance.now();
    const { alfa, n } = await mascara(foto, modelo);
    const { mayor, caja: k } = limpiar(alfa, n);
    if (mayor < n * n * 0.01) { foto.close(); throw new Error('vacio'); }
    caja = k.map((v) => v / n);
    const [cm, gma] = lienzo(n, n);
    const im = gma.createImageData(n, n);
    for (let i = 0; i < alfa.length; i++) im.data[i * 4 + 3] = alfa[i];
    gma.putImageData(im, 0, 0);
    g.globalCompositeOperation = 'destination-in';
    g.drawImage(cm, 0, 0, w, h);
    tiempos.recortar = performance.now() - t;
  }
  foto.close();

  const [bx, by] = [caja[0] * w, caja[1] * h];
  const [bw, bh] = [Math.max(1, caja[2] * w - bx), Math.max(1, caja[3] * h - by)];
  const e = (LADO_FINAL * 0.9) / Math.max(bw, bh);

  const [, gc] = lienzo(96, 96);
  gc.drawImage(c, bx, by, bw, bh, 0, 0, 96, 96);
  const colores = coloresDe(gc.getImageData(0, 0, 96, 96).data);

  const [f, gf] = lienzo(LADO_FINAL, LADO_FINAL);
  gf.fillStyle = '#fff';
  gf.fillRect(0, 0, LADO_FINAL, LADO_FINAL);
  gf.drawImage(c, bx, by, bw, bh, (LADO_FINAL - bw * e) / 2, (LADO_FINAL - bh * e) / 2, bw * e, bh * e);
  const recorte = await f.convertToBlob({ type: 'image/webp', quality: 0.85 });
  return { recorte, ...colores, tiempos, hilos: ort.env.wasm.numThreads };
}

self.onmessage = async ({ data }) => {
  try {
    const r = await recortar(data, (avance) => self.postMessage({ avance }));
    self.postMessage({ listo: r });
  } catch (e) {
    self.postMessage({ error: ['descarga', 'vacio'].includes(e.message) ? e.message : e.name === 'QuotaExceededError' ? 'espacio' : 'motor', detalle: String(e) });
  }
};
