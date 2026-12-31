// Sirve la app en /kloset/, igual que GitHub Pages: sin cabeceras especiales.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('../', import.meta.url));
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.png': 'image/png',
  '.wasm': 'application/wasm', '.webmanifest': 'application/manifest+json', '.onnx': 'application/octet-stream',
};

export async function servir(puerto = 0) {
  const s = createServer(async (req, res) => {
    const ruta = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!ruta.startsWith('/kloset/')) return res.writeHead(404).end();
    const archivo = ruta.slice(8).replace(/(^|\/)$/, '$1index.html');
    try {
      const datos = await readFile(raiz + archivo);
      res.writeHead(200, { 'content-type': TIPOS[extname(archivo)] ?? 'text/plain', 'content-length': datos.length }).end(datos);
    } catch { res.writeHead(404).end(); }
  });
  await new Promise((ok) => s.listen(puerto, '127.0.0.1', ok));
  return { url: `http://localhost:${s.address().port}/kloset/`, cerrar: () => { s.closeAllConnections(); s.close(); } };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log((await servir(8080)).url);
