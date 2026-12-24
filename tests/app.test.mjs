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
    g.fillStyle = '#b9b2a6'; g.fillRect(0, 0, 900, 1200);
    g.fillStyle = '#c0272d'; g.beginPath();
    for (const [x, y] of [[330, 250], [450, 290], [570, 250], [760, 400], [690, 520], [610, 460], [610, 950], [290, 950], [290, 460], [210, 520], [140, 400]]) g.lineTo(x, y);
    g.fill();
    return c.toDataURL('image/jpeg', 0.9).split(',')[1];
  }), 'base64');
  await p.close();
});
after(async () => { await nav.close(); s.cerrar(); });

async function celular({ modelo = 'rapido' } = {}) {
  const x = await nav.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, locale: 'es-CO' });
  const p = await x.newPage();
  p.errores = [];
  p.on('pageerror', (e) => p.errores.push(e.message));
  await p.goto(s.url);
  await p.waitForFunction(() => crossOriginIsolated);
  await p.getByText('Tu clóset está vacío').waitFor();
  await p.evaluate((m) => new Promise((ok) => {
    indexedDB.open('kloset').onsuccess = (e) => { const t = e.target.result.transaction('ajustes', 'readwrite'); t.objectStore('ajustes').put(m, 'modelo'); t.oncomplete = ok; };
  }), modelo);
  await p.reload();
  await p.getByText('Tu clóset está vacío').waitFor();
  return p;
}
const boton = (p, name) => p.getByRole('button', { name, exact: true });
const subir = (p) => p.setInputFiles('#entrada-galeria', { name: 'f.jpg', mimeType: 'image/jpeg', buffer: foto });
async function llenar(p) {
  await boton(p, 'Camiseta').click(); await boton(p, 'Diario').click(); await boton(p, 'Fresca').click();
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

test('agregar, filtrar, copiar, borrar, restaurar y abrir sin internet', async () => {
  const p = await celular();
  await subir(p);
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
  await p.locator('.foto .avance').waitFor({ state: 'detached' });
  assert.equal(await p.locator('.foto .error').count(), 0);
  assert.deepEqual(p.errores, []);
  await p.context().close();
});

test('guardar antes de que termine el recorte no pierde nada', async () => {
  const p = await celular({ modelo: 'detallado' }); // el lento, para alcanzar a guardar antes
  await subir(p);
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

test('la prueba de velocidad mide los dos modelos y deja solo el elegido', async () => {
  const p = await celular();
  await p.getByRole('link', { name: 'Probar la velocidad del recorte' }).click();
  await p.setInputFiles('#entrada-prueba', { name: 'f.jpg', mimeType: 'image/jpeg', buffer: foto });
  await boton(p, 'Copiar el resultado').waitFor({ timeout: 60000 });
  assert.match(await p.locator('pre').innerText(), /Rápido: \d+,\d s[\s\S]*Detallado: \d+,\d s/);
  await boton(p, 'Usar el detallado').click();
  await p.getByText('Tu clóset está vacío').waitFor();
  const claves = await p.evaluate(async () => (await (await caches.open('kloset-motor')).keys()).map((r) => r.url));
  assert.ok(claves.some((u) => u.includes('detallado')) && !claves.some((u) => u.includes('rapido')));
  assert.deepEqual(p.errores, []);
  await p.context().close();
});
