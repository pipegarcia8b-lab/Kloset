// La versión de prueba (/prueba/) convive con la app actual en el mismo celular
// sin leer, cambiar ni borrar nada suyo. Uso: npm test
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { servir } from './servidor.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const carpeta = new URL('../prueba/', import.meta.url);
let s, nav;
before(async () => { s = await servir(); nav = await chromium.launch(); });
after(async () => { await nav.close(); s.cerrar(); });

const boton = (p, name) => p.getByRole('button', { name, exact: true });
const camiseta = async (p, color) => ({ name: 'c.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(await p.evaluate((k) => {
  const c = Object.assign(document.createElement('canvas'), { width: 600, height: 600 }), g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 600);
  g.fillStyle = k; g.fillRect(150, 100, 300, 400);
  return c.toDataURL('image/jpeg').split(',')[1];
}, color), 'base64') });
async function agregar(p, color) {
  await p.setInputFiles('#entrada-galeria', await camiseta(p, color));
  await boton(p, 'Camiseta').click(); await boton(p, 'Plan tranquilo').click(); await boton(p, 'Fresca').click();
  await boton(p, 'Guardar').click();
  await p.locator('.prenda').first().waitFor();
}
/** Todo lo que la app actual tiene guardado, para comparar antes y después. */
const huella = (p) => p.evaluate(async () => {
  const b = await new Promise((ok) => { indexedDB.open('kloset').onsuccess = (e) => ok(e.target.result); });
  const leer = (a) => new Promise((ok) => { b.transaction(a).objectStore(a).getAll().onsuccess = (e) => ok(e.target.result); });
  const fotos = await Promise.all((await leer('fotos')).map(async (f) => [f.id, f.recorte.size, f.recorte.type]));
  const r = JSON.stringify([await leer('prendas'), fotos, await leer('ajustes')]);
  b.close();
  const cajas = (await caches.keys()).filter((k) => !k.startsWith('kloset-prueba-')).sort();
  return r + JSON.stringify(await Promise.all(cajas.map(async (k) => [k, (await (await caches.open(k)).keys()).length])));
});

test('prueba/sw.js está al día y lista archivos que existen', () => {
  execFileSync(process.execPath, [fileURLToPath(new URL('version.mjs', carpeta)), '--revisar']);
  const lista = readFileSync(new URL('sw.js', carpeta), 'utf8').match(/ARCHIVOS = \[([\s\S]*?)\]/)[1];
  for (const [, a] of lista.matchAll(/'([^']+)'/g)) assert.ok(existsSync(new URL(a, carpeta)), a);
});

test('con la app actual instalada, la prueba abre aparte y no toca su ropa', async () => {
  const x = await nav.newContext({ viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true, locale: 'es-CO', acceptDownloads: true });
  const p = await x.newPage(), errores = [];
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => errores.push(e.message));
  await p.goto(s.url);
  await p.waitForFunction(() => crossOriginIsolated && navigator.serviceWorker.controller);
  await agregar(p, '#c42b2f');
  await p.goto(s.url); // deja asentada la app actual
  await p.locator('.prenda', { hasText: 'Rojo' }).waitFor();
  const antes = await huella(p);

  // El service worker de la app actual responde primero a /prueba/: el puente lo resuelve.
  await p.goto(s.url + 'prueba/');
  await p.getByText('Tu clóset está vacío').waitFor();
  assert.equal(await p.title(), 'Kloset prueba');
  assert.ok((await p.evaluate(() => navigator.serviceWorker.controller.scriptURL)).endsWith('/prueba/sw.js'));
  await agregar(p, '#2f7d4c');
  await p.locator('.prenda', { hasText: 'Verde' }).click();
  await boton(p, 'Eliminar prenda').click();
  await boton(p, 'Eliminar').click();
  await p.getByText('Tu clóset está vacío').waitFor();
  await agregar(p, '#2f7d4c');

  // Las dos siguen abriendo lo suyo, también sin internet.
  await x.setOffline(true);
  await p.goto(s.url + 'prueba/');
  await p.locator('.prenda', { hasText: 'Verde' }).waitFor();
  assert.equal(await p.locator('.prenda').count(), 1);
  await p.goto(s.url);
  await p.locator('.prenda', { hasText: 'Rojo' }).waitFor();
  assert.equal(await p.title(), 'Kloset');
  assert.equal(await p.locator('.prenda').count(), 1);
  assert.equal(await huella(p), antes, 'la app actual quedó igual');
  await x.setOffline(false);

  // La copia de la app actual se puede traer a la prueba.
  await p.getByRole('link', { name: 'Ajustes', exact: true }).click();
  await boton(p, 'Crear copia').click();
  const [d] = await Promise.all([p.waitForEvent('download'), boton(p, 'Descargar al celular').click()]);
  const copia = await d.path();
  await p.goto(s.url + 'prueba/');
  await p.locator('.prenda').waitFor();
  await p.setInputFiles('#entrada-copia', { name: 'copia.txt', mimeType: 'text/plain', buffer: readFileSync(copia) });
  await p.locator('.prenda', { hasText: 'Rojo' }).waitFor();
  assert.equal(await p.locator('.prenda').count(), 2);
  assert.deepEqual(errores, []);
  await x.close();
});

test('los datos que faltan se señalan junto a cada campo', async () => {
  const p = await nav.newPage();
  p.setDefaultTimeout(12000);
  await p.goto(s.url + 'prueba/');
  await p.waitForFunction(() => crossOriginIsolated);
  await p.setInputFiles('#entrada-galeria', await camiseta(p, '#c42b2f'));
  await boton(p, 'Guardar').click();
  await p.getByRole('group', { name: 'Tipo' }).getByText('Elige qué tipo de prenda es.').waitFor();
  assert.equal(await p.locator('.falta').count(), 3);
  await boton(p, 'Plan tranquilo').click();
  assert.equal(await p.locator('.falta').count(), 2);
  await boton(p, 'Camiseta').click();
  await p.waitForFunction(() => document.querySelectorAll('.falta').length === 1);
  await p.close();
});
