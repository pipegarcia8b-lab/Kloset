# Kloset

Mi clóset en el celular: fotos de la ropa sobre fondo blanco, filtros y copia de seguridad. Es una app web instalable que funciona sin internet.

La ropa, las fotos y los datos personales se guardan solo en el celular (IndexedDB). **Este repositorio es público: lleva código, nunca fotos ni copias.**

## Publicar

En GitHub: *Settings → Pages → Deploy from a branch → `main` → `/ (root)`*. No hay paso de compilación.

## Cambiar el código

- `npm start` abre la app en `http://localhost:8080/kloset/`.
- `npm test` la prueba en un celular simulado (antes, `npm install` y `npx playwright install chromium`).
- Después de cambiar cualquier archivo de la app, corre `npm run version-sw`: así los celulares reciben la versión nueva.

## Partes

- `app/app.js`: pantallas. `app/base.js`: base de datos. `app/copia.js`: copia y restauración. `app/catalogo.js`: tipos, colores y demás opciones.
- `app/recorte-worker.js`: quita el fondo en el celular con ONNX Runtime Web.
- `sw.js`: uso sin internet, y las cabeceras que permiten usar varios núcleos.

## Código y modelos de terceros

- `vendor/onnxruntime/`: ONNX Runtime Web 1.31.1, licencia MIT, Microsoft.
- `modelos/rapido.onnx`: U²-Net-p, del paquete de npm `@rmbg/model-u2netp`. Proyecto original: U-2-Net, licencia Apache 2.0.
- `modelos/detallado.onnx`: ISNet cuantizado, del paquete de npm `@imgly/background-removal-node` 1.4.5, licencia AGPL 3.0. Proyecto original: DIS, licencia Apache 2.0.
