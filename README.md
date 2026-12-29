# Kloset

Mi clóset en el celular: fotos de la ropa sobre fondo blanco, outfits, recomendaciones de compra y copia de seguridad. Es una app web instalable que funciona sin internet.

La ropa, las fotos, la lista de compras y los datos personales se guardan solo en el celular (IndexedDB). **Este repositorio es público: lleva código, nunca fotos ni copias.**

## Publicar

En GitHub: *Settings → Pages → Deploy from a branch → `main` → `/ (root)`*. No hay paso de compilación.

## Cambiar el código

- `npm start` abre la app en `http://localhost:8080/kloset/`.
- `npm test` la prueba en un celular simulado (antes, `npm install` y `npx playwright install chromium`).
- Después de cambiar cualquier archivo de la app, corre `npm run version-sw`: así los celulares reciben la versión nueva.

## Partes

- `app/app.js`: pantallas. `app/base.js`: base de datos. `app/copia.js`: copia y restauración. `app/catalogo.js`: tipos, colores y demás opciones.
- `app/outfits.js`: reglas que arman y califican outfits. `app/pregunta.js`: entiende pedidos escritos por palabras, sin IA. `app/compras.js`: qué comprar y «¿Me la llevo?». Las pantallas están en `app/vista-*.js`.
- `app/recorte-worker.js`: quita el fondo en el celular con ONNX Runtime Web. Es opcional: las fotos entran tal cual y el quitafondos (unos 20 MB) solo se descarga al tocar «Quitar el fondo».
- `sw.js`: uso sin internet, y las cabeceras que permiten usar varios núcleos.

## Código y modelos de terceros

- `vendor/onnxruntime/`: ONNX Runtime Web 1.31.1, licencia MIT, Microsoft.
- `modelos/rapido.onnx`: U²-Net-p, del paquete de npm `@rmbg/model-u2netp`. Proyecto original: U-2-Net, licencia Apache 2.0.
