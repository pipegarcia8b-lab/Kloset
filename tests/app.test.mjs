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
  p.setDefaultTimeout(12000);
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
  await boton(p, 'Usar la foto sin recortar').waitFor();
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

  await p.getByRole('link', { name: 'Ajustes', exact: true }).click();
  await boton(p, 'Crear copia').click();
  const [d] = await Promise.all([p.waitForEvent('download'), boton(p, 'Descargar al celular').click()]);
  const copia = join(tmpdir(), `kloset-prueba-${process.pid}.txt`);
  await d.saveAs(copia);
  await p.getByRole('link', { name: 'Clóset' }).click();
  await p.locator('.prenda').click();
  await boton(p, 'Eliminar prenda').click();
  await boton(p, 'Eliminar').click();
  await p.getByText('Tu clóset está vacío').waitFor();

  await p.getByRole('link', { name: 'Ajustes', exact: true }).click();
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

/** Sube y completa una prenda dibujada. */
async function prenda(p, hex, tipo, ocasiones = ['Trabajo casual', 'Plan tranquilo'], abrigo = 'Fresca') {
  await p.setInputFiles('#entrada-galeria', await dibujar(p, '#ffffff', hex, 'p.jpg'));
  await p.getByText('Prenda nueva').waitFor();
  await boton(p, tipo).click();
  for (const b of await p.locator('fieldset', { hasText: 'Ocasión' }).getByRole('button').all()) {
    if (ocasiones.includes(await b.innerText()) !== (await b.getAttribute('aria-pressed') === 'true')) await b.click();
  }
  await boton(p, abrigo).click();
  await boton(p, 'Guardar').click();
  await p.locator('.rejilla').waitFor();
}

test('outfits: por prenda, con palabras, cambiar, guardar y copiar; compras y ¿Me la llevo?', async () => {
  const p = await celular();
  for (const [hex, tipo, o, a] of [['#c42b2f', 'Camiseta'], ['#1b1b1d', 'Camiseta'], ['#1f2f56', 'Jean', undefined, 'Media'], ['#d3c0a0', 'Pantaloneta'], ['#8b8d90', 'Tenis'],
    ['#2f62b5', 'Camiseta', ['Gimnasio']]]) await prenda(p, hex, tipo, o, a);

  await p.getByRole('link', { name: 'Outfits' }).click();
  await p.locator('.outfit').first().waitFor();
  assert.equal(await p.locator('.outfit').count(), 4, '2 camisetas x 2 partes de abajo');

  await p.locator('#pregunta').fill('Algo para salir con la camiseta roja y bermuda');
  await boton(p, 'Armar').click();
  await p.getByText('Entendí: con camiseta roja').waitFor();
  assert.equal(await p.locator('.outfit').count(), 1);
  assert.deepEqual(await p.locator('.pieza').evaluateAll((l) => l.map((x) => x.getAttribute('aria-label'))), ['Cambiar Camiseta, rojo', 'Cambiar Pantaloneta, beige', 'Cambiar Tenis, gris']);
  await p.getByLabel('Cambiar Pantaloneta, beige').click();
  await p.locator('#elegir').getByRole('button', { name: 'Jean' }).click();
  await p.getByLabel('Cambiar Jean, azul oscuro').waitFor();
  await p.locator('.outfit').getByRole('button', { name: 'Guardar' }).click();
  await boton(p, 'Guardados (1)').click();
  assert.equal(await p.locator('.outfit').count(), 1);

  // La copia lleva los outfits, y borrar una prenda borra los suyos.
  await p.getByRole('link', { name: 'Ajustes', exact: true }).click();
  await boton(p, 'Crear copia').click();
  const [d] = await Promise.all([p.waitForEvent('download'), boton(p, 'Descargar al celular').click()]);
  const copia = join(tmpdir(), `kloset-outfits-${process.pid}.txt`);
  await d.saveAs(copia);
  await p.getByRole('link', { name: 'Clóset' }).click();
  await p.locator('.prenda', { hasText: 'Rojo' }).click();
  await boton(p, 'Eliminar prenda').click();
  await boton(p, 'Eliminar').click();
  await p.getByText('5 prendas').waitFor();
  await p.getByRole('link', { name: 'Outfits' }).click();
  await boton(p, 'Guardados (0)').waitFor();
  await p.getByRole('link', { name: 'Ajustes', exact: true }).click();
  await p.setInputFiles('#entrada-copia', copia);
  await p.getByText('Copia restaurada: 1 prenda y 1 outfit.').waitFor();
  await p.locator('.prenda', { hasText: 'Rojo' }).click();
  await p.getByRole('link', { name: 'Ver outfits con esta prenda' }).click();
  await p.getByLabel('Quitar Camiseta, rojo').waitFor();
  assert.equal(await p.locator('.outfit').count(), 2);

  await p.getByRole('link', { name: 'Comprar' }).click();
  await p.locator('.compra').first().waitFor();
  const antes = await p.locator('.compra h3').allInnerTexts();
  await p.locator('.compra').first().getByRole('button', { name: 'No me interesa' }).click();
  await p.waitForFunction((t) => ![...document.querySelectorAll('.compra h3')].some((x) => x.innerText === t), antes[0]);

  await boton(p, '¿Me la llevo?').click();
  const [camara] = await Promise.all([p.waitForEvent('filechooser'), boton(p, 'Tomar foto').click()]);
  await camara.setFiles({ name: 'f.jpg', mimeType: 'image/jpeg', buffer: foto });
  await p.getByText('Marca el tipo').waitFor();
  await boton(p, 'Camiseta').click();
  await p.getByText('Ya tienes algo parecido').waitFor();
  await boton(p, 'Polo').click();
  await p.locator('.veredicto', { hasText: 'outfits nuevos' }).waitFor();
  assert.equal(await p.evaluate(() => new Promise((ok) => { indexedDB.open('kloset').onsuccess = (e) => { e.target.result.transaction('prendas').objectStore('prendas').count().onsuccess = (c) => ok(c.target.result); }; })), 6, 'evaluar no guarda nada');
  await boton(p, 'La compré, agregar al clóset').click();
  await p.getByText('Prenda nueva').waitFor();
  await boton(p, 'Guardar').click();
  await p.getByRole('link', { name: 'Clóset' }).click();
  await p.getByText('7 prendas').waitFor();
  assert.deepEqual(p.errores, []);
  await p.context().close();
});

test('categorías: agregar, editar, eliminar pasando la ropa a otra, y llevarlas en la copia', async () => {
  const p = await celular();
  await prenda(p, '#d3c0a0', 'Pantaloneta');
  await prenda(p, '#1b1b1d', 'Polo');
  const abrir = async () => { await p.getByRole('link', { name: 'Ajustes', exact: true }).click(); await p.getByRole('link', { name: 'Editar categorías' }).click(); };
  const hoja = p.locator('#elegir'), fila = (t) => p.locator('.categorias button', { hasText: t });
  await abrir();
  await boton(p, 'Agregar categoría').click();
  await hoja.getByRole('textbox').fill('polo');
  await boton(hoja, 'Guardar categoría').click();
  await hoja.getByText('Ya tienes una categoría').waitFor();
  await hoja.getByRole('textbox').fill('Bermuda');
  await boton(hoja, 'Parte de abajo').click();
  await boton(hoja, 'Guardar categoría').click();
  await fila('Bermuda').waitFor();

  await fila('Polo').click();
  await hoja.getByRole('textbox').fill('Camiseta tipo polo');
  await boton(hoja, 'Guardar categoría').click();
  await fila('Camiseta tipo polo').getByText('1 prenda').waitFor();

  await fila('Pantaloneta').click();
  await boton(hoja, 'Eliminar categoría').click();
  await hoja.getByText('1 prenda usa «Pantaloneta»').waitFor();
  await hoja.locator('select').selectOption({ label: 'Bermuda' });
  await boton(hoja, 'Eliminar').click();
  await fila('Bermuda').getByText('1 prenda').waitFor();
  assert.equal(await fila('Pantaloneta').count(), 0);

  await p.reload();
  await fila('Bermuda').waitFor();
  await boton(p, 'Volver').click();
  await p.getByRole('link', { name: 'Clóset' }).click();
  assert.deepEqual((await p.locator('.prenda .pie').allInnerTexts()).map((t) => t.split('\n')[0]).sort(), ['Bermuda', 'Camiseta tipo polo']);
  await p.getByRole('link', { name: 'Outfits' }).click();
  await p.locator('#pregunta').fill('algo con la bermuda');
  await boton(p, 'Armar').click();
  await p.getByText('Entendí: con bermuda').waitFor();
  await p.getByLabel('Cambiar Bermuda, beige').waitFor();

  await p.getByRole('link', { name: 'Ajustes', exact: true }).click();
  await boton(p, 'Crear copia').click();
  const [d] = await Promise.all([p.waitForEvent('download'), boton(p, 'Descargar al celular').click()]);
  const copia = join(tmpdir(), `kloset-categorias-${process.pid}.txt`);
  await d.saveAs(copia);
  const q = await celular();
  await q.getByRole('link', { name: 'Ajustes', exact: true }).click();
  await q.setInputFiles('#entrada-copia', copia);
  await q.locator('.prenda', { hasText: 'Bermuda' }).waitFor();

  await q.setInputFiles('#entrada-galeria', await dibujar(q, '#ffffff', '#1f2f56', 'n.jpg'));
  await boton(q, 'Agregar otra categoría').click();
  await q.locator('#elegir').getByRole('textbox').fill('Esqueleto');
  await boton(q.locator('#elegir'), 'Guardar categoría').click();
  await q.locator('.ficha[aria-pressed=true]', { hasText: 'Esqueleto' }).waitFor();
  assert.deepEqual([...p.errores, ...q.errores], []);
  await p.context().close(); await q.context().close();
});

test('identifica el color: blanco sobre blanco, foto sin recortar, y vuelve a mirar lo que quedó sin color', async () => {
  const p = await celular();
  const blanca = { name: 'b.png', mimeType: 'image/png', buffer: Buffer.from(await p.evaluate(() => {
    const c = Object.assign(document.createElement('canvas'), { width: 600, height: 600 }), g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 600, 600);
    g.fillStyle = '#fafafa'; g.fillRect(150, 120, 300, 380);
    g.strokeStyle = '#dcdcdc'; g.lineWidth = 3; g.beginPath(); g.moveTo(200, 200); g.lineTo(260, 480); g.moveTo(380, 180); g.lineTo(340, 470); g.stroke();
    return c.toDataURL().split(',')[1];
  }), 'base64') };
  await p.setInputFiles('#entrada-galeria', blanca);
  await p.locator('.muestra[aria-pressed=true]', { hasText: 'Blanco' }).waitFor();
  await p.getByText('Identificado en la foto').waitFor();
  await boton(p, 'Volver').click();
  await subir(p); // fondo de cualquier color, sin recortar
  await p.locator('.muestra[aria-pressed=true]', { hasText: 'Rojo' }).waitFor();
  await boton(p, 'Verde').click();
  await p.getByText('Lo elegiste tú.').waitFor();
  await boton(p, 'Identificar color en la foto').click();
  await p.locator('.muestra[aria-pressed=true]', { hasText: 'Rojo' }).waitFor();

  // Como si vinieran de la versión anterior, sin color.
  await p.evaluate(() => new Promise((ok) => {
    indexedDB.open('kloset').onsuccess = ({ target: { result: b } }) => {
      const t = b.transaction(['prendas', 'ajustes'], 'readwrite'), s = t.objectStore('prendas');
      s.getAll().onsuccess = (e) => e.target.result.forEach((x) => s.put({ ...x, color: null }));
      t.objectStore('ajustes').delete('colores');
      t.oncomplete = ok;
    };
  }));
  await p.goto(s.url);
  await p.locator('.prenda', { hasText: 'Rojo' }).waitFor();
  await p.locator('.prenda', { hasText: 'Blanco' }).waitFor();
  assert.deepEqual(p.errores, []);
  await p.context().close();
});

test('mi lista: agregar con foto y link, editar, copiar, restaurar y pasar al clóset', async () => {
  const p = await celular();
  await p.getByRole('link', { name: 'Comprar' }).click();
  await boton(p, 'Mi lista (0)').click();
  await boton(p, 'Agregar a mi lista').click();
  await boton(p, 'Guardar').click();
  await p.getByText('Escribe qué quieres comprar.').waitFor();
  await p.getByLabel('¿Qué quieres comprar?').fill('Gafas de sol');
  await p.getByLabel('Link de la tienda').fill('javascript:alert(1)');
  await boton(p, 'Guardar').click();
  await p.getByText('Ese link no parece válido').waitFor();
  await p.getByLabel('Link de la tienda').fill('Mira esto https://www.tienda.co/gafas');
  await p.getByLabel('Precio').fill('120.000');
  await p.getByLabel('Nota').fill('Negras, para la piscina');
  await boton(p, 'Agregar foto de ejemplo').click();
  const [f] = await Promise.all([p.waitForEvent('filechooser'), boton(p, 'Elegir de la galería').click()]);
  await f.setFiles(await dibujar(p, '#ffffff', '#1b1b1d', 'g.jpg'));
  await boton(p, 'Cambiar foto').waitFor();
  assert.equal(await p.getByLabel('¿Qué quieres comprar?').inputValue(), 'Gafas de sol');
  await p.getByText('Ver con qué combina').click();
  await boton(p, 'Gafas').click();
  await boton(p, 'Dorado').waitFor();
  await boton(p, 'Guardar').click();
  await boton(p, 'Mi lista (1)').waitFor();
  const deseo = p.locator('.deseo');
  assert.match(await deseo.innerText(), /Gafas de sol[\s\S]*120\.000[\s\S]*piscina[\s\S]*Ver en tienda\.co/);
  assert.equal(await deseo.locator('a.texto').getAttribute('href'), 'https://www.tienda.co/gafas');
  assert.ok((await pixeles(p, '.deseo img'))[2][0] < 90);

  await p.getByRole('link', { name: 'Ajustes', exact: true }).click();
  assert.equal(await boton(p, 'Crear copia').isEnabled(), true, 'se puede copiar con solo la lista');
  await boton(p, 'Crear copia').click();
  const [d] = await Promise.all([p.waitForEvent('download'), boton(p, 'Descargar al celular').click()]);
  const copia = join(tmpdir(), `kloset-lista-${process.pid}.txt`);
  await d.saveAs(copia);
  const q = await celular();
  await q.getByRole('link', { name: 'Ajustes', exact: true }).click();
  await q.setInputFiles('#entrada-copia', copia);
  await q.getByText('Copia restaurada: 1 de tu lista.').waitFor();
  await q.reload();
  await q.getByRole('link', { name: 'Comprar' }).click();
  await boton(q, 'Mi lista (1)').click();
  assert.ok((await pixeles(q, '.deseo img'))[2][0] < 90, 'la foto volvió');

  await boton(q, 'Ya la compré').click();
  await q.getByText('Prenda nueva').waitFor();
  assert.equal(await q.locator('fieldset', { hasText: 'Abrigo' }).count(), 0, 'un accesorio no lleva abrigo');
  await boton(q, 'Guardar').click();
  await boton(q, 'Mi lista (0)').waitFor();
  await q.getByRole('link', { name: 'Clóset' }).click();
  await q.locator('.prenda', { hasText: 'Gafas' }).waitFor();
  assert.deepEqual([...p.errores, ...q.errores], []);
  await p.context().close(); await q.context().close();
});

test('accesorios: se registran sin abrigo, acompañan los outfits y se pueden quitar y agregar', async () => {
  const p = await celular();
  await prenda(p, '#c42b2f', 'Camiseta'); await prenda(p, '#1f2f56', 'Jean', undefined, 'Media'); await prenda(p, '#8b8d90', 'Tenis');
  await p.setInputFiles('#entrada-galeria', await dibujar(p, '#ffffff', '#8b8d90', 'r.jpg'));
  await boton(p, 'Reloj').click();
  await p.locator('.muestra[aria-pressed=true]', { hasText: 'Plateado' }).waitFor();
  await boton(p, 'Guardar').click();
  await p.locator('.prenda', { hasText: 'Reloj' }).waitFor();
  await p.getByRole('link', { name: 'Outfits' }).click();
  await p.getByLabel('Cambiar Reloj, plateado').click();
  await boton(p, 'Quitar del outfit').click();
  await p.waitForFunction(() => !document.querySelector('.extras'));
  await boton(p, 'Agregar accesorio').click();
  await p.locator('#elegir .mini button').click();
  await p.getByLabel('Cambiar Reloj, plateado').waitFor();
  assert.deepEqual(p.errores, []);
  await p.context().close();
});
