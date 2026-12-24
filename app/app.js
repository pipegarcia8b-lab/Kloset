import { TIPOS, COLORES, PATRONES, OCASIONES, ABRIGO, AJUSTE, ESTADOS, MODELOS } from './catalogo.js';
import * as base from './base.js';
import { quitarFondo, borrarModelo, apagarMotor, achicar, cuadrar, girar } from './recorte.js';
import { crearCopia, leerCopia } from './copia.js';

const $ = (s) => document.querySelector(s);
const closet = $('#vista-closet'), otra = $('#vista-otra');
const SEMANA = 7 * 24 * 3600 * 1000;

/** Crea un elemento. Todo texto entra como texto, nunca como HTML. */
function h(etiqueta, props = {}, ...hijos) {
  const e = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat().filter((x) => x != null && x !== false));
  return e;
}
const boton = (texto, clase, onclick, props = {}) => h('button', { type: 'button', className: clase, onclick, ...props }, texto);

// ---------- Estado ----------
const prendas = new Map();
const urls = new Map(); // id -> URL de la foto que se muestra
const avances = new Map(); // id -> texto de avance del recorte
const filtro = { tipo: '', color: '', ocasion: '', estado: '' };
const ajustes = { modelo: 'detallado', ultimaCopia: null, cambio: null };
let instalar = null;
let copiaLista = null;

async function ajustar(k, v) { ajustes[k] = v; await base.ponerAjuste(k, v); }

function ponerUrl(id, foto) {
  if (urls.has(id)) URL.revokeObjectURL(urls.get(id));
  const b = foto?.recorte ?? foto?.original;
  if (b) urls.set(id, URL.createObjectURL(b)); else urls.delete(id);
}

async function guardar(p, foto) {
  p.actualizada = Date.now();
  try {
    if (foto) { await base.guardarConFoto(p, foto); ponerUrl(p.id, foto); } else await base.guardarPrenda(p);
  } catch (e) {
    avisar(e?.name === 'QuotaExceededError' ? 'El celular no tiene espacio. Libera un poco e intenta de nuevo.' : 'No se pudo guardar el cambio. Intenta de nuevo.');
    throw e;
  }
  copiaLista = null;
  await ajustar('cambio', Date.now());
}

let relojAviso;
function avisar(texto) {
  const a = $('#aviso');
  a.textContent = texto;
  a.classList.add('ver');
  clearTimeout(relojAviso);
  relojAviso = setTimeout(() => a.classList.remove('ver'), 4000);
}

function confirmar(texto, accion) {
  const d = $('#confirmar');
  d.querySelector('p').textContent = texto;
  d.querySelector('[value=si]').textContent = accion;
  d.returnValue = 'no';
  d.showModal();
  return new Promise((ok) => d.addEventListener('close', () => ok(d.returnValue === 'si'), { once: true }));
}
for (const b of document.querySelectorAll('#confirmar button')) b.onclick = () => $('#confirmar').close(b.value);
for (const d of document.querySelectorAll('dialog')) d.addEventListener('click', (e) => { if (e.target === d) d.close('no'); });

// ---------- Agregar ----------
$('#agregar').onclick = () => $('#hoja').showModal();
$('#con-camara').onclick = () => { $('#hoja').close(); $('#entrada-camara').click(); };
$('#con-galeria').onclick = () => { $('#hoja').close(); $('#entrada-galeria').click(); };
for (const entrada of [$('#entrada-camara'), $('#entrada-galeria')]) {
  entrada.onchange = async () => {
    const archivo = entrada.files[0];
    entrada.value = '';
    if (archivo) await agregar(archivo);
  };
}

async function agregar(archivo) {
  let original;
  try { original = await achicar(archivo); } catch { return avisar('No se pudo abrir esa foto. Prueba con otra.'); }
  const ultima = [...prendas.values()].sort((a, b) => b.creada - a.creada)[0];
  const p = {
    id: crypto.randomUUID(), creada: Date.now(), actualizada: 0, borrador: true, revisar: false,
    foto: 'pendiente', intentos: 0,
    tipo: ultima?.tipo ?? null, color: null, color2: null, colorTocado: false, patron: 'liso',
    abrigo: ultima?.abrigo ?? null, ajuste: null, ocasiones: [...(ultima?.ocasiones ?? [])],
    estado: 'disponible', marca: '', talla: '', precio: null, usos: 0, ultimoUso: null,
  };
  await guardar(p, { recorte: null, original });
  prendas.set(p.id, p);
  navigator.storage?.persist?.();
  encolar(p);
  location.hash = '#/prenda/' + p.id;
}

const ERRORES = {
  descarga: 'No se pudo descargar el quitafondos. Conéctate a internet y toca «Reintentar».',
  vacio: 'No se distinguió la prenda. Prueba con otra foto, sobre un fondo de un solo color.',
  espacio: 'No hay espacio para el quitafondos en el celular. Libera unos 100 MB y toca «Reintentar».',
  motor: 'El recorte no funcionó en este celular. Prueba el modelo rápido en Ajustes.',
};

function encolar(p) {
  avances.set(p.id, 'En fila para quitar el fondo');
  const sigue = () => prendas.get(p.id) === p && p.foto === 'pendiente';
  quitarFondo(
    async () => {
      if (!sigue()) return null;
      // Si Chrome se cierra a mitad del recorte, este contador evita repetirlo sin fin.
      p.intentos++;
      await base.guardarPrenda(p);
      return (await base.leerFoto(p.id)).original;
    },
    () => ajustes.modelo,
    (a) => { avances.set(p.id, textoAvance(a)); pintarFoto(p.id); },
  ).then(async (r) => {
    if (!r || !sigue()) return;
    // Se vuelve a leer la original: la pudieron girar mientras se recortaba.
    const { original } = await base.leerFoto(p.id);
    if (!sigue()) return;
    p.foto = 'lista';
    p.intentos = 0;
    p.error = null;
    if (!p.borrador) p.revisar = true;
    if (!p.colorTocado) { p.color = r.color; p.color2 = r.color2; }
    await guardar(p, { recorte: r.recorte, original });
  }).catch(async (e) => {
    if (!sigue()) return;
    p.foto = 'fallo';
    p.error = ERRORES[e.message] ? e.message : 'motor';
    await guardar(p).catch(() => {});
  }).finally(() => { avances.delete(p.id); pintarFoto(p.id); refrescarOpciones?.(p.id); });
}

function textoAvance(a) {
  if (a.fase === 'descarga') return `Descargando el quitafondos, solo esta vez: ${Math.round(a.parte * 100)} % de ${a.mb} MB`;
  return a.fase === 'preparar' ? 'Preparando el quitafondos' : 'Quitando el fondo';
}

// ---------- Vista: clóset ----------
function visibles() {
  return [...prendas.values()].filter((p) =>
    (filtro.estado ? p.estado === filtro.estado : p.estado !== 'archivada')
    && (!filtro.tipo || p.tipo === filtro.tipo)
    && (!filtro.color || p.color === filtro.color || p.color2 === filtro.color)
    && (!filtro.ocasion || p.ocasiones.includes(filtro.ocasion)),
  ).sort((a, b) => (b.borrador || b.revisar) - (a.borrador || a.revisar) || b.creada - a.creada);
}

function etiqueta(p) {
  if (avances.has(p.id)) return 'Recortando';
  if (p.foto === 'fallo') return 'Revisa la foto';
  if (p.borrador) return 'Por completar';
  if (p.revisar) return 'Revisa el recorte';
  return p.estado === 'lavando' ? 'Lavando' : null;
}

function nombre(p) {
  return [TIPOS[p.tipo]?.nombre ?? 'Prenda', p.color && COLORES[p.color].nombre.toLowerCase()].filter(Boolean).join(', ');
}

function selector(titulo, clave, opciones) {
  return h('select', {
    'aria-label': titulo, className: filtro[clave] ? 'activo' : '',
    onchange: (e) => { filtro[clave] = e.target.value; pintarCloset(); },
  }, h('option', { value: '' }, titulo),
  Object.entries(opciones).map(([k, v]) => h('option', { value: k, selected: filtro[clave] === k }, v.nombre ?? v)));
}

function recordatorio() {
  if (!prendas.size || !ajustes.cambio || ajustes.cambio <= (ajustes.ultimaCopia ?? 0)) return null;
  const desde = ajustes.ultimaCopia ?? Math.min(...[...prendas.values()].map((p) => p.creada));
  if (Date.now() - desde < SEMANA) return null;
  return h('a', { className: 'recordatorio', href: '#/ajustes' },
    ajustes.ultimaCopia ? 'Tu última copia tiene más de una semana. Guardar una nueva' : 'Aún no tienes copia de tu clóset. Guardar la primera');
}

function pintarCloset() {
  const lista = visibles();
  const todas = [...prendas.values()];
  const activas = todas.filter((p) => p.estado !== 'archivada').length;
  const hay = Object.fromEntries(Object.entries(TIPOS).filter(([k]) => k === filtro.tipo || todas.some((p) => p.tipo === k)));
  const colores = Object.fromEntries(Object.entries(COLORES).filter(([k]) => k === filtro.color || todas.some((p) => p.color === k || p.color2 === k)));
  const corrido = closet.querySelector('.tipos')?.scrollLeft ?? 0;

  if (!todas.length) {
    closet.replaceChildren(h('header', {}, h('h1', {}, 'Clóset')), h('section', { className: 'vacio' },
      h('p', { className: 'grande' }, 'Tu clóset está vacío.'),
      h('p', {}, 'Extiende una prenda sobre un fondo liso, con buena luz, y tómale una foto desde arriba. Kloset le quita el fondo.'),
      boton('Agregar la primera prenda', 'principal', () => $('#hoja').showModal()),
      h('a', { className: 'secundario', href: '#/prueba' }, 'Probar la velocidad del recorte'),
      instalar && boton('Instalar Kloset en el celular', 'secundario', pedirInstalar)));
    return;
  }
  const ficha = (k, texto) => boton(texto, 'ficha', () => { filtro.tipo = k; pintarCloset(); }, { 'aria-pressed': String(filtro.tipo === k) });
  closet.replaceChildren(
    h('header', {}, h('h1', {}, 'Clóset'), h('span', { className: 'cuenta' }, activas === 1 ? '1 prenda' : `${activas} prendas`)),
    recordatorio() ?? '',
    instalar ? boton('Instalar Kloset en el celular', 'recordatorio', pedirInstalar) : '',
    h('div', { className: 'tipos' }, ficha('', 'Todo'), Object.entries(hay).map(([k, t]) => ficha(k, t.nombre))),
    h('div', { className: 'filtros' },
      selector('Color', 'color', colores), selector('Ocasión', 'ocasion', OCASIONES), selector('Estado', 'estado', ESTADOS)),
    lista.length
      ? h('div', { className: 'rejilla' }, lista.map(tarjeta))
      : h('section', { className: 'vacio' }, h('p', {}, 'Ninguna prenda coincide con estos filtros.'),
        boton('Quitar filtros', 'secundario', () => { for (const k in filtro) filtro[k] = ''; pintarCloset(); })),
  );
  closet.querySelector('.tipos').scrollLeft = corrido;
}

function tarjeta(p) {
  const marca = etiqueta(p);
  return h('a', { className: 'prenda', href: '#/prenda/' + p.id, 'data-id': p.id },
    h('img', { src: urls.get(p.id) ?? '', alt: '', loading: 'lazy', decoding: 'async', width: 400, height: 400 }),
    marca && h('span', { className: 'marca' }, marca),
    h('span', { className: 'pie' }, TIPOS[p.tipo]?.nombre ?? 'Prenda', p.color && h('small', {}, COLORES[p.color].nombre)));
}

// ---------- Vista: prenda ----------
let refrescarOpciones = null;

function grupo(titulo, opciones, p, clave, { varias = false, quitar = false, muestra = false, alCambiar } = {}) {
  const caja = h('div', { className: muestra ? 'muestras' : 'opciones' });
  const pintar = () => caja.replaceChildren(...Object.entries(opciones).map(([k, v]) => {
    const puesto = varias ? p[clave].includes(k) : p[clave] === k;
    return boton(v.nombre ?? v, muestra ? 'muestra' : 'ficha', async () => {
      if (varias) p[clave] = puesto ? p[clave].filter((x) => x !== k) : [...p[clave], k];
      else p[clave] = puesto && quitar ? null : k;
      alCambiar?.();
      pintar();
      await guardar(p);
    }, { 'aria-pressed': String(puesto), style: muestra ? `--c:${v.hex}` : null });
  }));
  pintar();
  return { nodo: h('fieldset', {}, h('legend', {}, titulo), caja), pintar };
}

function campo(titulo, p, clave, props = {}) {
  return h('label', {}, titulo, h('input', {
    type: 'text', maxLength: 60, autocomplete: 'off', value: p[clave] ?? '', ...props,
    onchange: (e) => {
      const v = e.target.value.trim();
      p[clave] = clave === 'precio' ? (v.replace(/\D/g, '') ? Number(v.replace(/\D/g, '')) : null) : v;
      guardar(p);
    },
  }));
}

function pintarFoto(id) {
  const zona = otra.querySelector(`.foto[data-id="${id}"]`);
  if (!zona) {
    if (!closet.hidden) {
      const vieja = closet.querySelector(`.prenda[data-id="${id}"]`), p = prendas.get(id);
      if (vieja && p) vieja.replaceWith(tarjeta(p));
    }
    return;
  }
  const p = prendas.get(id);
  if (!p) return;
  const avance = avances.get(id);
  const imagen = zona.querySelector('img') ?? h('img', { alt: nombre(p) });
  if (imagen.src !== urls.get(id)) imagen.src = urls.get(id) ?? '';
  zona.replaceChildren(
    h('div', { className: 'marco' + (avance ? ' ocupado' : '') }, imagen),
    avance ? h('p', { className: 'avance', role: 'status' }, avance + '. Puedes ir llenando lo demás.') : '',
    p.foto === 'fallo' ? h('p', { className: 'error' }, ERRORES[p.error] ?? ERRORES.motor) : '',
  );
  const acciones = h('div', { className: 'acciones' });
  zona.append(acciones);
  if (!avance) acciones.append(boton('Girar', 'texto', () => una(async () => {
    const f = await base.leerFoto(id);
    await guardar(p, { recorte: await girar(f.recorte), original: await girar(f.original) });
  })));
  base.leerFoto(id).then((f) => {
    if (!f?.original || !acciones.isConnected || avances.has(id)) return;
    if (p.foto === 'lista') acciones.append(boton('Usar la foto sin recortar', 'texto', () => una(async () => {
      p.foto = 'entera';
      await guardar(p, { recorte: await cuadrar(f.original), original: f.original });
    })));
    else acciones.append(
      boton(p.foto === 'fallo' ? 'Reintentar' : 'Quitar el fondo', 'texto', () => una(async () => {
        p.foto = 'pendiente'; p.intentos = 0;
        await guardar(p, { recorte: null, original: f.original });
        encolar(p);
      })),
      p.foto === 'fallo' ? boton('Usar la foto sin recortar', 'texto', () => una(async () => {
        p.foto = 'entera';
        await guardar(p, { recorte: await cuadrar(f.original), original: f.original });
      })) : '');
  });
  let ocupado = false;
  async function una(accion) {
    if (ocupado) return;
    ocupado = true;
    try { await accion(); } catch (e) { console.warn(e); } finally { pintarFoto(id); }
  }
}

function pintarPrenda(id) {
  const p = prendas.get(id);
  if (!p) return location.replace('#/');
  const nueva = p.borrador;
  const color = grupo('Color principal', COLORES, p, 'color', { muestra: true, alCambiar: () => { p.colorTocado = true; } });
  const color2 = grupo('Segundo color (opcional)', COLORES, p, 'color2', { muestra: true, quitar: true, alCambiar: () => { p.colorTocado = true; } });
  refrescarOpciones = (cual) => { if (cual === id) { color.pintar(); color2.pintar(); } };

  otra.replaceChildren(
    h('header', { className: 'volver' }, boton('Volver', 'texto', volver), h('h1', {}, nueva ? 'Prenda nueva' : 'Prenda')),
    h('div', { className: 'foto', 'data-id': id }),
    h('div', { className: 'formulario' },
      grupo('Tipo', TIPOS, p, 'tipo').nodo,
      color.nodo,
      grupo('Ocasión', OCASIONES, p, 'ocasiones', { varias: true }).nodo,
      grupo('Abrigo', ABRIGO, p, 'abrigo').nodo,
      h('details', { open: !nueva }, h('summary', {}, 'Más detalles (opcional)'),
        color2.nodo,
        grupo('Estampado', PATRONES, p, 'patron').nodo,
        grupo('Cómo queda', AJUSTE, p, 'ajuste', { quitar: true }).nodo,
        campo('Marca', p, 'marca'), campo('Talla', p, 'talla'), campo('Precio', p, 'precio', { inputMode: 'numeric' })),
      !nueva && grupo('Estado', ESTADOS, p, 'estado').nodo,
      boton('Eliminar prenda', 'texto rojo', async () => {
        if (!await confirmar('La prenda y su foto se borran del celular. Si ya no la usas pero quieres conservarla, cámbiala a «Archivada».', 'Eliminar')) return;
        await base.borrarPrenda(id);
        prendas.delete(id);
        ponerUrl(id, null);
        copiaLista = null;
        await ajustar('cambio', Date.now());
        volver();
      })),
    h('div', { className: 'pie-fijo' }, boton('Guardar', 'principal', async () => {
      const falta = [!p.tipo && 'el tipo', !p.color && !avances.has(id) && 'el color', !p.ocasiones.length && 'la ocasión', !p.abrigo && 'el abrigo'].filter(Boolean);
      if (falta.length) return avisar('Falta marcar ' + falta.join(', ').replace(/, ([^,]*)$/, ' y $1') + '.');
      p.borrador = p.revisar = false;
      // Ya revisada, la foto original sobra y se borra para ahorrar espacio.
      const f = await base.leerFoto(id);
      if (p.foto === 'lista' || p.foto === 'entera') await guardar(p, { recorte: f.recorte, original: null });
      else await guardar(p);
      avisar(nueva ? 'Prenda guardada' : 'Cambios guardados');
      volver();
    })),
  );
  pintarFoto(id);
}

function volver() { if (history.state?.interna) history.back(); else location.replace('#/'); }

// ---------- Vista: ajustes ----------
const fechaCorta = (t) => new Date(t).toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' });

async function pintarAjustes() {
  const [espacio, protegida] = await Promise.all([
    navigator.storage?.estimate?.().catch(() => null), navigator.storage?.persisted?.().catch(() => false)]);
  if (ruta().vista !== 'ajustes') return;
  const zonaCopia = h('div', { className: 'pila' });
  const pintarCopia = () => {
    zonaCopia.replaceChildren(...(copiaLista ? [
      h('p', {}, `Copia lista: ${(copiaLista.size / 1e6).toFixed(1).replace('.', ',')} MB.`),
      navigator.canShare?.({ files: [copiaLista] }) ? boton('Guardar en Drive', 'principal', async () => {
        try { await navigator.share({ files: [copiaLista], title: 'Copia de Kloset' }); } catch (e) {
          if (e.name !== 'AbortError') avisar('No se pudo compartir. Usa «Descargar al celular».');
          return;
        }
        await copiaHecha();
      }) : '',
      boton('Descargar al celular', 'secundario', async () => {
        const u = URL.createObjectURL(copiaLista);
        h('a', { href: u, download: copiaLista.name }).click();
        setTimeout(() => URL.revokeObjectURL(u), 60000);
        avisar('La copia queda en Descargas. Súbela a Drive para tenerla segura.');
        await copiaHecha();
      })] : [
      boton('Crear copia', 'principal', async (e) => {
        e.target.disabled = true;
        e.target.textContent = 'Creando la copia';
        try { copiaLista = await crearCopia([...prendas.values()], base.leerFoto); } catch (x) { console.warn(x); avisar('No se pudo crear la copia. Intenta de nuevo.'); }
        pintarCopia();
      }, { disabled: !prendas.size })]));
  };
  async function copiaHecha() {
    await ajustar('ultimaCopia', Date.now());
    estadoCopia.textContent = textoCopia();
  }
  const textoCopia = () => (ajustes.ultimaCopia ? `Última copia: ${fechaCorta(ajustes.ultimaCopia)}.` : 'Todavía no has guardado ninguna copia.');
  const estadoCopia = h('p', {}, textoCopia());
  pintarCopia();

  const entrada = h('input', { type: 'file', accept: '.txt,text/plain', hidden: true, id: 'entrada-copia', onchange: async () => {
    const archivo = entrada.files[0];
    entrada.value = '';
    if (archivo) await restaurar(archivo);
  } });

  otra.replaceChildren(
    h('header', {}, h('h1', {}, 'Copia y ajustes')),
    h('section', { className: 'bloque' }, h('h2', {}, 'Copia de seguridad'),
      h('p', {}, 'Tu ropa vive solo en este celular. Si borras los datos de Chrome, se borra; la copia te permite recuperarla.'),
      estadoCopia, zonaCopia),
    h('section', { className: 'bloque' }, h('h2', {}, 'Restaurar'),
      h('p', {}, 'Elige el archivo de una copia. Lo que ya está en tu clóset no se borra.'),
      boton('Elegir archivo', 'secundario', () => entrada.click()), entrada),
    h('section', { className: 'bloque' }, h('h2', {}, 'Quitafondos'),
      h('p', {}, `Estás usando el modelo ${MODELOS[ajustes.modelo].nombre.toLowerCase()}.`),
      h('a', { className: 'secundario', href: '#/prueba' }, 'Probar la velocidad')),
    h('section', { className: 'bloque' }, h('h2', {}, 'Este celular'),
      espacio?.usage != null ? h('p', {}, `Kloset ocupa ${Math.max(1, Math.round(espacio.usage / 1e6))} MB, con quitafondos y fotos.`) : '',
      h('p', {}, protegida ? 'Chrome no borrará tu clóset para liberar espacio.' : 'Chrome aún no protege tu clóset si falta espacio. Suele activarse al instalar la app.'),
      instalar ? boton('Instalar Kloset en el celular', 'secundario', pedirInstalar) : ''),
  );
}

async function restaurar(archivo) {
  let copia;
  try { copia = await leerCopia(archivo); } catch (e) { return avisar(e.message); }
  let n = 0;
  try {
    for (const { prenda, foto } of copia) {
      const actual = prendas.get(prenda.id);
      if (actual && actual.actualizada >= prenda.actualizada) continue;
      await base.guardarConFoto(prenda, foto);
      prendas.set(prenda.id, prenda);
      ponerUrl(prenda.id, foto);
      if (prenda.foto === 'pendiente') encolar(prenda);
      n++;
    }
  } catch { avisar(`Se restauraron ${n} de ${copia.length} prendas. Libera espacio y repite.`); return; }
  copiaLista = null;
  if (n) await ajustar('cambio', Date.now());
  avisar(n ? `Copia restaurada: ${n === 1 ? '1 prenda recuperada' : n + ' prendas recuperadas'}.` : 'Tu clóset ya tenía todo lo de esa copia.');
  if (n) location.hash = '#/';
}

async function pedirInstalar() {
  const i = instalar;
  instalar = null;
  await i?.prompt();
  pintar();
}
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  instalar = e;
  if (listo && ruta().vista !== 'prenda' && ruta().vista !== 'prueba') pintar();
});
addEventListener('appinstalled', () => { instalar = null; navigator.storage?.persist?.(); });

// ---------- Vista: prueba de velocidad ----------
const seg = (ms) => (ms / 1000).toFixed(1).replace('.', ',') + ' s';
let probando = false;

function pintarPrueba() {
  const resultados = h('div', { className: 'comparacion' });
  const estado = h('p', { className: 'avance', role: 'status' });
  const final = h('div', { className: 'pila' });
  const entrada = h('input', { type: 'file', accept: 'image/*', hidden: true, id: 'entrada-prueba', onchange: async () => {
    const archivo = entrada.files[0];
    entrada.value = '';
    if (!archivo || probando) return;
    probando = elegir.disabled = true;
    resultados.replaceChildren(); final.replaceChildren();
    const lineas = [];
    try {
      const foto = await achicar(archivo);
      apagarMotor();
      for (const [clave, m] of Object.entries(MODELOS)) {
        await base.ponerAjuste('probando', clave);
        const caja = h('figure', {}, h('figcaption', {}, h('strong', {}, m.nombre)));
        resultados.append(caja);
        try {
          const r = await quitarFondo(async () => foto, () => clave, (a) => { estado.textContent = `${m.nombre}: ${textoAvance(a).toLowerCase()}`; });
          const u = URL.createObjectURL(r.recorte);
          caja.prepend(h('img', { src: u, alt: `Recorte del modelo ${m.nombre.toLowerCase()}`, onload: () => URL.revokeObjectURL(u) }));
          caja.lastChild.append(h('span', {}, `${seg(r.tiempos.recortar)} por foto`), h('span', { className: 'suave' }, `${seg(r.tiempos.preparar)} al arrancar`),
            boton(`Usar el ${m.nombre.toLowerCase()}`, 'secundario', () => usar(clave)));
          lineas.push(`${m.nombre}: ${seg(r.tiempos.recortar)} por foto, ${seg(r.tiempos.preparar)} al arrancar, ${r.hilos} hilos`);
        } catch (e) {
          caja.lastChild.append(h('span', {}, ERRORES[e.message] ?? ERRORES.motor));
          lineas.push(`${m.nombre}: falló (${e.message})`);
        }
      }
      estado.textContent = 'Listo. Compara los dos recortes y elige uno. El recorte sigue solo mientras llenas los datos, así que unos segundos de más no te frenan.';
      const texto = ['Prueba de velocidad de Kloset', ...lineas, `Núcleos: ${navigator.hardwareConcurrency}, memoria: ${navigator.deviceMemory ?? '?'} GB`].join('\n');
      final.append(h('pre', {}, texto), boton('Copiar el resultado', 'secundario', async () => {
        try { await navigator.clipboard.writeText(texto); avisar('Copiado. Pégalo en el chat del proyecto.'); } catch { avisar('No se pudo copiar. Toma una captura de pantalla.'); }
      }));
    } catch { estado.textContent = 'No se pudo abrir esa foto. Prueba con otra.'; }
    finally { await base.ponerAjuste('probando', null); probando = elegir.disabled = false; }
  } });
  async function usar(clave) {
    await ajustar('modelo', clave);
    apagarMotor();
    for (const k of Object.keys(MODELOS)) if (k !== clave) await borrarModelo(k);
    avisar(`Listo: Kloset usará el modelo ${MODELOS[clave].nombre.toLowerCase()}.`);
    location.replace('#/');
  }
  const elegir = boton('Elegir una foto', 'principal', () => entrada.click());
  otra.replaceChildren(
    h('header', { className: 'volver' }, boton('Volver', 'texto', volver), h('h1', {}, 'Prueba de velocidad')),
    h('section', { className: 'bloque' },
      h('p', {}, 'Elige la foto de una prenda. Kloset le quita el fondo con dos modelos y mide cuánto tarda cada uno en tu celular.'),
      h('p', {}, 'La primera vez descarga unos 65 MB: mejor con wifi. Al elegir un modelo se borra el otro.'),
      elegir, entrada, estado, resultados, final));
}

// ---------- Navegación ----------
let alturaCloset = 0, listo = false;

function ruta() {
  const [, vista, id] = location.hash.split('/');
  return { vista: ['prenda', 'ajustes', 'prueba'].includes(vista) ? vista : 'closet', id };
}

function pintar() {
  const { vista, id } = ruta();
  if (!closet.hidden) alturaCloset = scrollY;
  closet.hidden = vista !== 'closet';
  otra.hidden = vista === 'closet';
  refrescarOpciones = null;
  $('#barra').hidden = vista === 'prenda' || vista === 'prueba';
  for (const a of document.querySelectorAll('#barra a')) {
    if (a.dataset.ruta === vista) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  if (vista === 'closet') { otra.replaceChildren(); pintarCloset(); scrollTo(0, alturaCloset); return; }
  ({ prenda: () => pintarPrenda(id), ajustes: pintarAjustes, prueba: pintarPrueba })[vista]();
  scrollTo(0, 0);
}
addEventListener('hashchange', () => {
  if (!history.state) history.replaceState({ interna: true }, '');
  pintar();
});

// ---------- Arranque ----------
async function iniciar() {
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('sw.js');
      // El service worker activa el uso de varios núcleos; la primera vez hay que recargar.
      if (!crossOriginIsolated && !sessionStorage.recargada) {
        await Promise.race([navigator.serviceWorker.ready, new Promise((_, mal) => setTimeout(mal, 8000))]);
        sessionStorage.recargada = '1';
        return location.reload();
      }
    } catch (e) { console.warn('Sin modo sin conexión:', e); }
  }
  for (const k of Object.keys(ajustes)) ajustes[k] = (await base.leerAjuste(k)) ?? ajustes[k];
  // Si Chrome se cerró en plena prueba, ese modelo no cabe en la memoria del celular.
  const quedo = await base.leerAjuste('probando');
  if (quedo) {
    await base.ponerAjuste('probando', null);
    if (quedo === 'detallado') { await ajustar('modelo', 'rapido'); avisar('La prueba quedó a medias. Kloset usará el modelo rápido; puedes repetirla en Ajustes.'); }
  }
  for (const p of await base.leerPrendas()) prendas.set(p.id, p);
  await Promise.all([...prendas.keys()].map(async (id) => ponerUrl(id, await base.leerFoto(id))));
  for (const p of prendas.values()) {
    if (p.foto !== 'pendiente') continue;
    if (p.intentos >= 2) { p.foto = 'fallo'; p.error = 'motor'; await base.guardarPrenda(p); } else encolar(p);
  }
  listo = true;
  pintar();
}
iniciar().catch((e) => {
  console.error(e);
  closet.hidden = false;
  closet.replaceChildren(h('section', { className: 'vacio' }, h('p', { className: 'grande' }, 'Kloset no pudo abrir.'),
    h('p', {}, 'Cierra la app y vuelve a abrirla. Si estás en modo incógnito, ábrela en una pestaña normal.')));
});
