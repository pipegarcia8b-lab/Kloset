// Actualiza VERSION en sw.js según el contenido de los archivos de la app.
// Uso: node scripts/version.mjs            (escribe)
//      node scripts/version.mjs --revisar  (falla si está desactualizada)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const raiz = new URL('../', import.meta.url);
const sw = readFileSync(new URL('sw.js', raiz), 'utf8');
const lista = [...sw.match(/ARCHIVOS = \[([\s\S]*?)\]/)[1].matchAll(/'([^']+)'/g)].map((m) => (m[1] === './' ? 'index.html' : m[1]));
const suma = createHash('sha256');
for (const a of lista) suma.update(a).update(readFileSync(new URL(a, raiz)));
suma.update(sw.replace(/VERSION = '[^']*'/, ''));
const nuevo = sw.replace(/VERSION = '[^']*'/, `VERSION = '${suma.digest('hex').slice(0, 10)}'`);
if (process.argv.includes('--revisar')) {
  if (nuevo !== sw) { console.error('sw.js está desactualizado: corre node scripts/version.mjs'); process.exit(1); }
} else writeFileSync(new URL('sw.js', raiz), nuevo);
