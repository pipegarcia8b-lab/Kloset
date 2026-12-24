// Prueba la app completa en un celular simulado, con el quitafondos real.
// Uso: npm test   (necesita Playwright con Chromium)
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { servir } from './servidor.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const raiz = new URL('../', import.meta.url);
let s, nav, foto;
before(async () => {
  s = await servir();
  nav = await chromium.launch();
  const p = await nav.newPage();
  // Una camiseta roja dibujada: el repositorio es público y no lleva fotos reales.
  foto = Buffer.from(await p.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 900, height: 1200 }), g = c.getContext('2d');
    const l = g.createLinearGradient(0, 0, 900, 1200); l.addColorStop(0, '#d0c8ba'); l.addColorStop(1, '#8f897e');
    g.fillStyle = l; g.fillRect(0, 0, 900, 1200);
    g.fillStyle = '#c0272d'; g.beginPath();
    for (const [x, y] of [[330, 250], [450, 290], [570, 250], [760, 400], [690, 520], [610, 460], [610, 950], [290, 950], [290, 460], [210, 520], [140, 400]]) g.lineTo(x, y);
    g.fill();
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  }), 'base64');
  await p.close();
});
after(async () => { await nav.close(); s.cerrar(); });

async function celular() {
  const x = await nav.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, locale: 'es-CO' });
  const p = await x.newPage();
  p.errores = []; p.motor = [];
  p.on('pageerror', (e) => p.errores.push(e.message));
  x.on('request', (r) => { if (/\.(onnx|wasm)$/.test(r.url())) p.motor.push(r.url()); });
  await p.goto(s.url);
  await p.waitForFunction(() => crossOriginIsolated);
  await p.getByText('Tu clóset está vacío').waitFor();
  return p;
}
/** Dibuja una camiseta con el fondo pedido; sin fondo, sale un PNG transparente. */
const dibujar = async (p, fondo, color, name) => ({ name, mimeType: fondo ? 'image/jpeg' : 'image/png', buffer: Buffer.from(await p.evaluate(([f, k]) => {
  const c = Object.assign(document.createElement('canvas'), { width: 800, height: 1000 }), g = c.getContext('2d');
  if (f) { g.fillStyle = f; g.fillRect(0, 0, 800, 1000); }
  g.fillStyle = k; g.strokeStyle = '#c9c9c9'; g.lineWidth = 8; g.beginPath();
  for (const [x, y] of [[280, 200], [400, 230], [520, 200], [680, 330], [610, 430], [550, 380], [550, 800], [250, 800], [250, 380], [190, 430], [120, 330]]) g.lineTo(x, y);
  g.closePath(); g.fill(); g.stroke();
  return c.toDataURL(f ? 'image/jpeg' : 'image/png', 0.9).split(',')[1];
}, [fondo, color]), 'base64') });
const boton = (p, name) => p.getByRole('button', { name, exact: true });
const subir = (p) => p.setInputFiles('#entrada-galeria', { name: 'f.jpg', mimeType: 'image/jpeg', buffer: foto });
async function llenar(p) {
  await boton(p, 'Camiseta').click(); await boton(p, 'Plan tranquilo').click(); await boton(p, 'Fresca').click();
  await boton(p, 'Guardar').click();
}
/** Color de la esquina y del centro de la foto que se ve. */
const pixeles = (p, sel) => p.locator(sel).evaluate(async (i) => {
  await i.decode();
  const g = Object.assign(document.createElement('canvas'), { width: 100, height: 100 }).getContext('2d');
  g.drawImage(i, 0, 0, 100, 100);
  return [[2, 2], [2, 97], [50, 50]].map(([x, y]) => [...g.getImageData(x, y, 1, 1).data.slice(0, 3)]);
});

test('sw.js está al día y lista archivos que existen', () => {
  execFileSync(process.execPath, [new URL('scripts/version.mjs', raiz).pathname, '--revisar']);
  const sw = readFileSync(new URL('sw.js', raiz), 'utf8');
  for (const [, a] of sw.match(/ARCHIVOS = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)) assert.ok(existsSync(new URL(a, raiz)), a);
});

test('las ocasiones de la primera versión pasan a las nuevas', async () => {
  const { ocasionesAlDia } = await import('../app/catalogo.js');
  assert.deepEqual(ocasionesAlDia(['diario', 'salida', 'estudio', 'deporte', 'x']), ['tranquilo', 'trabajo', 'deporte']);
  assert.deepEqual(ocasionesAlDia(undefined), []);
});

test('agregar, filtrar, copiar, borrar, restaurar y abrir sin internet', async () => {
  const p = await celular();
  await subir(p);
  await boton(p, 'Quitar el fondo').click();
  await p.locator('.muestra[aria-pressed=true]', { hasText: 'Rojo' }).waitFor();
  const [a, b, c] = await pixeles(p, '.foto img');
  for (const v of [...a, ...b]) assert.ok(v > 250, 'el fondo queda blanco');
  assert.ok(c[0] > 150 && c[1] < 90, 'la prenda sigue roja');
  await llenar(p);
  await p.locator('.prenda', { hasText: 'Camiseta' }).waitFor();

  await p.getByLabel('Ocasión').selectOption('formal');
  await p.getByText('Ninguna prenda coincide').waitFor();
  await boton(p, 'Quitar filtros').click();
  await p.getByLabel('Color').selectOption('rojo');
  assert.equal(await p.locator('.prenda').count(), 1);

  await p.getByRole('link', { name: 'Copia y ajustes' }).click();
  await boton(p, 'Crear copia').click();
  const [d] = await Promise.all([p.waitForEvent('download'), boton(p, 'Descargar al celular').click()]);
  const copia = join(tmpdir(), `kloset-prueba-${process.pid}.txt`);
  await d.saveAs(copia);
  await p.getByRole('link', { name: 'Clóset' }).click();
  await p.locator('.prenda').click();
  await boton(p, 'Eliminar prenda').click();
  await boton(p, 'Eliminar').click();
  await p.getByText('Tu clóset está vacío').waitFor();

  await p.getByRole('link', { name: 'Copia y ajustes' }).click();
  const rota = copia + '.rota.txt';
  writeFileSync(rota, readFileSync(copia, 'utf8').slice(0, -500));
  await p.setInputFiles('#entrada-copia', rota);
  await p.getByText('incompleta o dañada').waitFor();
  await p.setInputFiles('#entrada-copia', copia);
  await p.locator('.prenda', { hasText: 'Rojo' }).waitFor();
  assert.ok((await pixeles(p, '.prenda img'))[2][0] > 150, 'la foto volvió');

  await p.context().setOffline(true);
  await p.reload();
  await p.locator('.prenda', { hasText: 'Camiseta' }).waitFor();
  await subir(p); // el quitafondos también sirve sin internet
  await boton(p, 'Quitar el fondo').click();
  await boton(p, 'Usar la foto sin recortar').waitFor();
  assert.equal(await p.locator('.foto .error').count(), 0);
  assert.deepEqual(p.errores, []);
  await p.context().close();
});

test('guardar antes de que termine el recorte no pierde nada', async () => {
  const p = await celular();
  // Demora la descarga del modelo, para alcanzar a guardar antes.
  await p.context().route('**/*.onnx', async (r) => { await new Promise((ok) => setTimeout(ok, 4000)); await r.continue().catch(() => {}); });
  await subir(p);
  await boton(p, 'Quitar el fondo').click();
  await p.locator('.foto .avance').waitFor();
  await llenar(p);
  await p.locator('.marca', { hasText: 'Recortando' }).waitFor();
  await p.reload(); // como si Chrome se cerrara a mitad del recorte
  await p.getByText('Revisa el recorte').waitFor();
  await p.locator('.prenda').click();
  await boton(p, 'Usar la foto sin recortar').click();
  await boton(p, 'Quitar el fondo').waitFor();
  await boton(p, 'Girar').click();
  await boton(p, 'Guardar').click();
  await p.locator('.prenda').waitFor();
  assert.equal(await p.locator('.marca').count(), 0);
  assert.deepEqual(p.errores, []);
  await p.context().close();
});

test('las fotos ya recortadas entran tal cual, varias a la vez y sin descargar el quitafondos', async () => {
  const p = await celular();
  const fotos = [await dibujar(p, null, '#1f2f56', 'a.png'), await dibujar(p, '#ffffff', '#c42b2f', 'b.jpg'), await dibujar(p, '#ffffff', '#fdfdfd', 'c.jpg')];
  await p.setInputFiles('#entrada-galeria', [...fotos, { name: 'x.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('no es una foto') }]);
  await p.getByText('3 prendas agregadas').waitFor();
  assert.deepEqual((await p.locator('.pie small').allInnerTexts()).sort(), ['Azul oscuro', 'Blanco', 'Rojo']);
  for (const i of [0, 1, 2]) {
    const [a, b] = await pixeles(p, `.prenda:nth-child(${i + 1}) img`);
    for (const v of [...a, ...b]) assert.ok(v > 250, 'el fondo queda blanco');
  }
  await p.locator('.prenda', { hasText: 'Rojo' }).click();
  await boton(p, 'Girar').waitFor();
  await p.waitForTimeout(300);
  assert.equal(await boton(p, 'Quitar el fondo').count(), 0, 'ya viene sin fondo');
  await llenar(p);
  await p.locator('.prenda').nth(2).waitFor();
  assert.equal(await p.locator('.marca').count(), 2);
  assert.deepEqual(p.motor, []);
  assert.deepEqual(p.errores, []);
  await p.context().close();
});
