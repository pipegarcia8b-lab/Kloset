import { TIPOS, ponerTipos, conAccesoriosNuevos, coloresPara, colorDeJoya, esAccesorio, COLORES, PATRONES, OCASIONES, ocasionesAlDia, ABRIGO, AJUSTE, ESTADOS } from './catalogo.js';
import * as base from './base.js';
import { quitarFondo, borrarModelosViejos, achicar, acomodar, girar, colorCentro, identificarColor } from './recorte.js';
import { crearCopia, leerCopia } from './copia.js';
import { $, h, boton, avisar } from './ui.js';
import { claveDe, completa } from './outfits.js';
import { pintarOutfits } from './vista-outfits.js';
import { pintarCategorias, editarCategoria } from './vista-categorias.js';
import { pintarDeseo, soltarBorrador } from './vista-deseos.js';
import { pintarComprar, pintarEvaluar, soltarEvaluada, abrirLista } from './vista-comprar.js';

const closet = $('#vista-closet'), otra = $('#vista-otra');
const SEMANA = 7 * 24 * 3600 * 1000;

// ---------- Estado ----------
const prendas = new Map();
const urls = new Map(); // id -> URL de la foto que se muestra
const avances = new Map(); // id -> texto de avance del recorte
const filtro = { tipo: '', color: '', ocasion: '', estado: '' };
const ajustes = { ultimaCopia: null, cambio: null, clima: 'calor', outfits: [], descartes: [], tipos: null, colores: 1, deseos: [], conJoyas: false };
let version = 0; // sube cuando cambia la ropa, para volver a armar los outfits
let instalar = null;
let copiaLista = null;

async function ajustar(k, v) { await base.ponerAjuste(k, v); ajustes[k] = v; }
async function guardarOutfits(lista) {
  await ajustar('outfits', lista);
  copiaLista = null;
  await ajustar('cambio', Date.now());
}

async function guardarTipos(tipos) {
  await ajustar('tipos', tipos);
  ponerTipos(tipos);
  if (filtro.tipo && !TIPOS[filtro.tipo]) filtro.tipo = '';
  version++;
  copiaLista = null;
  await ajustar('cambio', Date.now());
}
/** Guarda un deseo (nuevo o cambiado) o quita el del id dado. */
async function guardarDeseo(d, quitar, foto) {
  if (foto) { await base.guardarFoto(d.id, { recorte: foto.recorte, original: null }); ponerUrl(d.id, foto); }
  const id = d?.id ?? quitar, hay = ajustes.deseos.some((x) => x.id === id);
  await ajustar('deseos', !d ? ajustes.deseos.filter((x) => x.id !== id) : hay ? ajustes.deseos.map((x) => (x.id === id ? d : x)) : [d, ...ajustes.deseos]);
  if (!d) { await base.borrarFoto(id); ponerUrl(id, null); }
  copiaLista = null;
  await ajustar('cambio', Date.now());
}
/** Pasa un deseo comprado al clóset, con su foto de ejemplo. */
async function deseoComprado(d) {
  const { recorte } = await base.leerFoto(d.id);
  await comprada({ foto: { recorte, original: null, fondoListo: d.fondoListo, color2: null }, tipo: TIPOS[d.tipo] ? d.tipo : null, color: d.color, colorTocado: !!d.color, patron: 'liso', ocasiones: d.ocasiones, abrigo: d.abrigo }, d.precio);
  await guardarDeseo(null, d.id);
}
function verLista() { abrirLista(); if (history.state?.interna) history.back(); else location.replace('#/comprar'); }
const ctx = {
  prendas, urls, ajustes, ajustar, guardar, guardarOutfits, guardarTipos, guardarDeseo, deseoComprado, verLista, confirmar, grupo, pedirFoto, comprada, volver, version: () => version,
};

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
  version++;
  await ajustar('cambio', Date.now());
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
let alLlegarFoto = null; // quién espera la próxima foto; si nadie, es una prenda del clóset
function pedirFoto(titulo = 'Agregar prenda', alLlegar = null) {
  alLlegarFoto = alLlegar;
  $('#hoja h2').textContent = titulo;
  $('#hoja').showModal();
}
$('#agregar').onclick = () => pedirFoto();
$('#con-camara').onclick = () => { $('#hoja').close(); $('#entrada-camara').click(); };
$('#con-galeria').onclick = () => { $('#hoja').close(); $('#entrada-galeria').click(); };
for (const entrada of [$('#entrada-camara'), $('#entrada-galeria')]) {
  entrada.onchange = async () => {
    const archivos = [...entrada.files];
    entrada.value = '';
    if (alLlegarFoto) return fotoSuelta(archivos[0], alLlegarFoto);
    await agregar(archivos);
  };
}

/** Prepara una foto que no es, todavía, de una prenda del clóset. */
async function fotoSuelta(archivo, alLlegar) {
  if (!archivo) return;
  let foto;
  try {
    const original = await achicar(archivo);
    foto = { ...await acomodar(original), original };
    foto.color ??= await colorCentro(original);
  } catch (e) { console.warn(e); return avisar('No se pudo abrir esa foto. Prueba con otra.'); }
  alLlegar(foto);
}

/** Pasa al clóset la prenda evaluada, con lo que ya se marcó. */
async function comprada({ foto, tipo, color, colorTocado, patron, ocasiones, abrigo }, precio = null) {
  const p = {
    id: crypto.randomUUID(), creada: Date.now(), actualizada: 0, borrador: true, revisar: false,
    foto: 'entera', fondoListo: foto.fondoListo, intentos: 0,
    tipo, color, color2: foto.fondoListo && !colorTocado ? foto.color2 : null, colorTocado, patron, abrigo, ajuste: null, ocasiones: [...ocasiones],
    estado: 'disponible', marca: '', talla: '', precio, usos: 0, ultimoUso: null,
  };
  await guardar(p, { recorte: foto.recorte, original: foto.original });
  prendas.set(p.id, p);
  soltarEvaluada();
  avisar('Agregada. Revisa los datos y toca «Guardar».');
  if (ruta().vista === 'evaluar') location.replace('#/prenda/' + p.id); else location.hash = '#/prenda/' + p.id;
}

async function agregar(archivos) {
  const nuevas = [];
  let malas = 0;
  for (const [i, archivo] of archivos.entries()) {
    if (archivos.length > 1) avisar(`Agregando ${i + 1} de ${archivos.length}`);
    try { nuevas.push(await agregarUna(archivo)); } catch (e) {
      if (e?.name === 'QuotaExceededError') return pintar(); // guardar() ya avisó
      console.warn(e);
      malas++;
    }
  }
  if (nuevas.length === 1 && !malas) location.hash = '#/prenda/' + nuevas[0].id;
  else if (nuevas.length) {
    location.hash = '#/';
    pintar();
    avisar(`${nuevas.length === 1 ? '1 prenda agregada' : nuevas.length + ' prendas agregadas'}. Toca cada una para completarla.${malas ? ` No se pudieron abrir ${malas}.` : ''}`);
  } else if (malas) avisar(malas === 1 ? 'No se pudo abrir esa foto. Prueba con otra.' : 'No se pudieron abrir esas fotos. Prueba con otras.');
}

async function agregarUna(archivo) {
  const original = await achicar(archivo);
  const { recorte, fondoListo, color: visto, color2 } = await acomodar(original);
  const color = visto ?? await colorCentro(original);
  const ultima = [...prendas.values()].sort((a, b) => b.creada - a.creada)[0];
  const p = {
    id: crypto.randomUUID(), creada: Date.now(), actualizada: 0, borrador: true, revisar: false,
    foto: 'entera', fondoListo, intentos: 0,
    tipo: TIPOS[ultima?.tipo] ? ultima.tipo : null, color, color2, colorTocado: false, patron: 'liso',
    abrigo: ultima?.abrigo ?? null, ajuste: null, ocasiones: [...(ultima?.ocasiones ?? [])],
    estado: 'disponible', marca: '', talla: '', precio: null, usos: 0, ultimoUso: null,
  };
  await guardar(p, { recorte, original });
  prendas.set(p.id, p);
  navigator.storage?.persist?.();
  return p;
}

const ERRORES = {
  descarga: 'No se pudo descargar el quitafondos. Conéctate a internet y toca «Reintentar».',
  vacio: 'No se distinguió la prenda. Prueba con otra foto, sobre un fondo de un solo color.',
  espacio: 'No hay espacio para el quitafondos en el celular. Libera unos 100 MB y toca «Reintentar».',
  motor: 'El recorte no funcionó en este celular. Usa la foto sin recortar.',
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
      h('p', {}, 'Elige de la galería las fotos de tu ropa ya recortadas, una prenda por foto. Puedes escoger varias a la vez.'),
      boton('Agregar la primera prenda', 'principal', () => $('#agregar').click()),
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

function grupo(titulo, opciones, p, clave, { varias = false, quitar = false, muestra = false, alCambiar, alGuardar = guardar } = {}) {
  const caja = h('div', { className: muestra ? 'muestras' : 'opciones' });
  const pintar = () => caja.replaceChildren(...Object.entries(opciones).map(([k, v]) => {
    const puesto = varias ? p[clave].includes(k) : p[clave] === k;
    return boton(v.nombre ?? v, muestra ? 'muestra' : 'ficha', async () => {
      if (varias) p[clave] = puesto ? p[clave].filter((x) => x !== k) : [...p[clave], k];
      else p[clave] = puesto && quitar ? null : k;
      alCambiar?.();
      pintar();
      await alGuardar(p);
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
      const { recorte, fondoListo } = await acomodar(f.original);
      p.fondoListo = fondoListo;
      await guardar(p, { recorte, original: f.original });
    })));
    else acciones.append(
      p.foto === 'entera' && p.fondoListo ? '' : boton(p.foto === 'fallo' ? 'Reintentar' : 'Quitar el fondo', 'texto', () => una(async () => {
        p.foto = 'pendiente'; p.intentos = 0;
        await guardar(p, { recorte: null, original: f.original });
        encolar(p);
      })),
      p.foto === 'fallo' ? boton('Usar la foto sin recortar', 'texto', () => una(async () => {
        p.foto = 'entera';
        const { recorte, fondoListo } = await acomodar(f.original);
      p.fondoListo = fondoListo;
      await guardar(p, { recorte, original: f.original });
      })) : '');
  });
  let ocupado = false;
  async function una(accion) {
    if (ocupado) return;
    ocupado = true;
    try { await accion(); } catch (e) { console.warn(e); } finally { pintarFoto(id); }
  }
}

/** Los accesorios no llevan abrigo y tienen colores de metal: la ficha se vuelve a pintar. */
function alCambiarTipo(p, id) {
  if (esAccesorio(p)) {
    p.abrigo = 'fresca';
    p.ajuste = null;
    if (!p.colorTocado) p.color = colorDeJoya(p);
  }
  setTimeout(() => {
    if (ruta().id !== id) return;
    const y = scrollY;
    pintarPrenda(id);
    scrollTo(0, y);
  });
}

function pintarPrenda(id) {
  const p = prendas.get(id);
  if (!p) return location.replace('#/');
  const nueva = p.borrador;
  const extra = esAccesorio(p);
  const color = grupo('Color principal', coloresPara(p), p, 'color', { muestra: true, alCambiar: () => { p.colorTocado = true; pintarNota(); } });
  const notaColor = h('p', { className: 'ayuda' });
  const pintarNota = () => { notaColor.textContent = !p.color ? '' : p.colorTocado ? 'Lo elegiste tú.' : 'Identificado en la foto. Si no es, toca el correcto.'; };
  const identificar = boton('Identificar color en la foto', 'texto', async () => {
    identificar.disabled = true;
    try {
      const f = await base.leerFoto(id);
      Object.assign(p, await identificarColor(f.recorte ?? f.original), { colorTocado: false });
      p.color = colorDeJoya(p);
      color.pintar(); color2.pintar(); pintarNota();
      await guardar(p);
      avisar(`Color identificado: ${COLORES[p.color].nombre.toLowerCase()}.`);
    } catch (e) { console.warn(e); avisar('No se pudo identificar el color. Elígelo tú.'); }
    identificar.disabled = false;
  });
  const color2 = grupo('Segundo color (opcional)', COLORES, p, 'color2', { muestra: true, quitar: true, alCambiar: () => { p.colorTocado = true; } });
  refrescarOpciones = (cual) => { if (cual === id) { color.pintar(); color2.pintar(); pintarNota(); } };
  pintarNota();
  color.nodo.append(notaColor, identificar);

  otra.replaceChildren(
    h('header', { className: 'volver' }, boton('Volver', 'texto', volver), h('h1', {}, nueva ? 'Prenda nueva' : 'Prenda')),
    h('div', { className: 'foto', 'data-id': id }),
    h('div', { className: 'formulario' },
      completa(p) && p.estado === 'disponible' && h('a', { className: 'secundario', href: '#/outfits/' + id }, 'Ver outfits con esta prenda'),
      h('div', {}, grupo('Tipo', TIPOS, p, 'tipo', { alCambiar: () => alCambiarTipo(p, id) }).nodo, boton('Agregar otra categoría', 'texto', () => editarCategoria(ctx, undefined, async (k) => {
        p.tipo = k;
        alCambiarTipo(p, id);
        await guardar(p);
        const y = scrollY;
        pintarPrenda(id);
        scrollTo(0, y);
      }))),
      color.nodo,
      grupo('Ocasión', OCASIONES, p, 'ocasiones', { varias: true }).nodo,
      !extra && grupo('Abrigo', ABRIGO, p, 'abrigo').nodo,
      h('details', { open: !nueva }, h('summary', {}, 'Más detalles (opcional)'),
        color2.nodo,
        grupo('Estampado', PATRONES, p, 'patron').nodo,
        !extra && grupo('Cómo queda', AJUSTE, p, 'ajuste', { quitar: true }).nodo,
        campo('Marca', p, 'marca'), campo('Talla', p, 'talla'), campo('Precio', p, 'precio', { inputMode: 'numeric' })),
      !nueva && grupo('Estado', ESTADOS, p, 'estado').nodo,
      boton('Eliminar prenda', 'texto rojo', async () => {
        if (!await confirmar('La prenda y su foto se borran del celular. Si ya no la usas pero quieres conservarla, cámbiala a «Archivada».', 'Eliminar')) return;
        await base.borrarPrenda(id);
        prendas.delete(id);
        ponerUrl(id, null);
        copiaLista = null;
        version++;
        if (ajustes.outfits.some((o) => o.piezas.includes(id))) await ajustar('outfits', ajustes.outfits.filter((o) => !o.piezas.includes(id)));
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
        try { copiaLista = await crearCopia([...prendas.values()], base.leerFoto, ajustes.outfits, ajustes.deseos); } catch (x) { console.warn(x); avisar('No se pudo crear la copia. Intenta de nuevo.'); }
        pintarCopia();
      }, { disabled: !prendas.size && !ajustes.deseos.length })]));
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
    h('section', { className: 'bloque' }, h('h2', {}, 'Categorías'),
      h('p', {}, 'Agrega, cambia o elimina los tipos de prenda.'),
      h('a', { className: 'secundario', href: '#/categorias' }, 'Editar categorías')),
    h('section', { className: 'bloque' }, h('h2', {}, 'Copia de seguridad'),
      h('p', {}, 'Tu ropa vive solo en este celular. Si borras los datos de Chrome, se borra; la copia te permite recuperarla.'),
      estadoCopia, zonaCopia),
    h('section', { className: 'bloque' }, h('h2', {}, 'Restaurar'),
      h('p', {}, 'Elige el archivo de una copia. Lo que ya está en tu clóset no se borra.'),
      boton('Elegir archivo', 'secundario', () => entrada.click()), entrada),
    h('section', { className: 'bloque' }, h('h2', {}, 'Este celular'),
      espacio?.usage != null ? h('p', {}, `Kloset ocupa ${Math.max(1, Math.round(espacio.usage / 1e6))} MB, con todo y fotos.`) : '',
      h('p', {}, protegida ? 'Chrome no borrará tu clóset para liberar espacio.' : 'Chrome aún no protege tu clóset si falta espacio. Suele activarse al instalar la app.'),
      instalar ? boton('Instalar Kloset en el celular', 'secundario', pedirInstalar) : ''),
  );
}

async function restaurar(archivo) {
  let copia;
  try { copia = await leerCopia(archivo); } catch (e) { return avisar(e.message); }
  const { outfits, tipos, deseos } = copia;
  copia = copia.prendas;
  let n = 0, conjuntos = 0, quiere = 0;
  try {
    if (Object.keys(tipos).length) await guardarTipos({ ...TIPOS, ...tipos });
    for (const { prenda, foto } of copia) {
      const actual = prendas.get(prenda.id);
      if (actual && actual.actualizada >= prenda.actualizada) continue;
      await base.guardarConFoto(prenda, foto);
      prendas.set(prenda.id, prenda);
      ponerUrl(prenda.id, foto);
      if (prenda.foto === 'pendiente') encolar(prenda);
      n++;
    }
    for (const { deseo, foto } of deseos.reverse()) {
      if (ajustes.deseos.some((x) => x.id === deseo.id)) continue;
      await guardarDeseo(deseo, null, foto);
      quiere++;
    }
    const ya = new Set(ajustes.outfits.map((o) => claveDe(o.piezas)));
    const nuevos = outfits.filter((o) => !ya.has(claveDe(o.piezas)) && o.piezas.every((x) => prendas.has(x)));
    conjuntos = nuevos.length;
    if (conjuntos) await ajustar('outfits', [...ajustes.outfits, ...nuevos]);
  } catch { avisar(`Se restauraron ${n} de ${copia.length} prendas. Libera espacio y repite.`); return; }
  copiaLista = null;
  version++;
  if (n || conjuntos || quiere) await ajustar('cambio', Date.now());
  avisar(n || conjuntos || quiere ? `Copia restaurada: ${[n && (n === 1 ? '1 prenda' : n + ' prendas'), conjuntos && (conjuntos === 1 ? '1 outfit' : conjuntos + ' outfits'), quiere && `${quiere} de tu lista`].filter(Boolean).join(' y ')}.` : 'Tu clóset ya tenía todo lo de esa copia.');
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
  if (listo && ['closet', 'ajustes'].includes(ruta().vista)) pintar();
});
addEventListener('appinstalled', () => { instalar = null; navigator.storage?.persist?.(); });

// ---------- Navegación ----------
let alturaCloset = 0, listo = false;

function ruta() {
  const [, vista, id] = location.hash.split('/');
  return { vista: ['prenda', 'ajustes', 'outfits', 'comprar', 'evaluar', 'categorias', 'deseo'].includes(vista) ? vista : 'closet', id };
}

function pintar() {
  const { vista, id } = ruta();
  if (!closet.hidden) alturaCloset = scrollY;
  closet.hidden = vista !== 'closet';
  otra.hidden = vista === 'closet';
  refrescarOpciones = null;
  $('#barra').hidden = ['prenda', 'evaluar', 'categorias', 'deseo'].includes(vista);
  if (vista !== 'deseo') soltarBorrador();
  if (vista !== 'evaluar' && vista !== 'prenda') soltarEvaluada();
  for (const a of document.querySelectorAll('#barra a')) {
    if (a.dataset.ruta === vista) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  }
  if (vista === 'closet') { otra.replaceChildren(); pintarCloset(); scrollTo(0, alturaCloset); return; }
  scrollTo(0, 0);
  ({
    prenda: () => pintarPrenda(id), ajustes: pintarAjustes, outfits: () => pintarOutfits(otra, ctx, id),
    comprar: () => pintarComprar(otra, ctx), evaluar: () => pintarEvaluar(otra, ctx), categorias: () => pintarCategorias(otra, ctx), deseo: () => pintarDeseo(otra, ctx, id),
  })[vista]();
}
addEventListener('hashchange', () => {
  if (!history.state) history.replaceState({ interna: true }, '');
  pintar();
});

/** Una sola vez: vuelve a identificar el color de lo que está por completar y nadie ha corregido. */
async function mejorarColores() {
  for (const p of [...prendas.values()]) {
    if (p.colorTocado || (p.color && !p.borrador) || p.foto === 'pendiente') continue;
    const f = await base.leerFoto(p.id), c = await identificarColor(f.recorte ?? f.original).catch(() => null);
    if (!c || p.colorTocado || !prendas.has(p.id) || (c.color === p.color && c.color2 === p.color2)) continue;
    await guardar(Object.assign(p, c, { color: colorDeJoya({ ...p, ...c }) }));
    pintarFoto(p.id);
    refrescarOpciones?.(p.id);
  }
  await ajustar('colores', 2);
}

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
  if (!ajustes.conJoyas) {
    if (ajustes.tipos) await ajustar('tipos', conAccesoriosNuevos(ajustes.tipos));
    await ajustar('conJoyas', true);
  }
  if (ajustes.tipos) ponerTipos(ajustes.tipos);
  borrarModelosViejos().catch(() => {});
  for (const p of await base.leerPrendas()) prendas.set(p.id, { ...p, ocasiones: ocasionesAlDia(p.ocasiones) });
  await Promise.all([...prendas.keys()].map(async (id) => ponerUrl(id, await base.leerFoto(id))));
  await Promise.all(ajustes.deseos.filter((d) => d.conFoto).map(async (d) => ponerUrl(d.id, await base.leerFoto(d.id))));
  for (const p of prendas.values()) {
    if (p.foto !== 'pendiente') continue;
    if (p.intentos >= 2) { p.foto = 'fallo'; p.error = 'motor'; await base.guardarPrenda(p); } else encolar(p);
  }
  listo = true;
  pintar();
  if (ajustes.colores < 2) await mejorarColores();
}
iniciar().catch((e) => {
  console.error(e);
  closet.hidden = false;
  closet.replaceChildren(h('section', { className: 'vacio' }, h('p', { className: 'grande' }, 'Kloset no pudo abrir.'),
    h('p', {}, 'Cierra la app y vuelve a abrirla. Si estás en modo incógnito, ábrela en una pestaña normal.')));
});
