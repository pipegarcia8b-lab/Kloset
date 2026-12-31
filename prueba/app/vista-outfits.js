// Pantalla de outfits: pedir por ocasión, clima, prenda o con palabras.
import { h, boton, enlace, icono, avisar, juntar, plural, portada, cerrarHoja, $ } from './ui.js';
import { OCASIONES, COLORES, TIPOS } from './catalogo.js';
import { armar, alternativas, calificar, claveDe, completa, parteDe, razon, CLIMAS, PARTES } from './outfits.js';
import { entender, aPedido, resumen } from './pregunta.js';
import { nombrePrenda, nombreColor } from './compras.js';

const DE_A = 4;
const pide = { ocasion: '', elegida: null, texto: '', entendido: null, guardados: false };
let armado = null; // { firma, lista, faltan, total, ver }

export const nombreLargo = (p) => `${nombrePrenda(p)}, ${nombreColor(p.color)}`;

/** Las fotos de un outfit. Una prenda que aún no se tiene sale como un color. */
export function fotos(piezas, urls, alTocar) {
  const orden = ['arriba', 'completo', 'abajo', 'capa', 'zapatos', 'accesorio'];
  const lista = [...piezas].sort((a, b) => orden.indexOf(parteDe(a)) - orden.indexOf(parteDe(b)));
  const pieza = (p) => {
    const dentro = p.virtual && !p.url
      ? h('span', { className: 'virtual', style: `--c:${COLORES[p.color].hex}` }, nombrePrenda(p))
      : h('img', { src: p.url ?? urls.get(p.id) ?? '', alt: alTocar ? '' : nombreLargo(p), decoding: 'async' });
    return alTocar
      ? h('button', { type: 'button', className: 'pieza ' + parteDe(p), 'aria-label': `Cambiar ${nombreLargo(p)}`, onclick: () => alTocar(p) }, dentro)
      : h('div', { className: 'pieza ' + parteDe(p) }, dentro);
  };
  const ropa = lista.filter((p) => parteDe(p) !== 'accesorio'), extras = lista.filter((p) => parteDe(p) === 'accesorio');
  return h('div', { className: 'fotos' }, h('div', { className: 'conjunto c' + ropa.length }, ropa.map(pieza)),
    extras.length > 0 && h('div', { className: 'extras' }, extras.map(pieza)));
}

/** Hoja para escoger una prenda. */
export function elegir(titulo, prendas, urls, alElegir, alQuitar) {
  const d = $('#elegir');
  d.replaceChildren(
    h('div', { className: 'titulo-hoja' }, h('h2', {}, titulo), cerrarHoja(d)),
    alQuitar ? boton('Quitar del outfit', 'secundario', () => { d.close(); alQuitar(); }) : '',
    h('div', { className: 'mini' }, prendas.map((p) => h('button', { type: 'button', onclick: () => { d.close(); alElegir(p); } },
      h('img', { src: urls.get(p.id) ?? '', alt: '', loading: 'lazy', decoding: 'async' }), h('span', {}, nombreLargo(p))))),
  );
  d.showModal();
  d.scrollTop = 0;
}

export function pintarOutfits(nodo, ctx, id) {
  const { prendas, urls, ajustes, ajustar } = ctx;
  if (id && prendas.has(id)) {
    Object.assign(pide, { elegida: id, ocasion: '', texto: '', entendido: null, guardados: false });
    history.replaceState(history.state, '', '#/outfits');
  }
  if (pide.elegida && !prendas.has(pide.elegida)) pide.elegida = null;
  const todas = [...prendas.values()], listas = todas.filter((p) => completa(p) && p.estado === 'disponible');
  const clima = ajustes.clima;
  const repintar = () => { const y = scrollY; pintarOutfits(nodo, ctx); scrollTo(0, y); };

  // ---------- Pedido ----------
  let noHay = [], pedido = { ocasion: pide.ocasion || null, clima, fijas: {} };
  if (pide.entendido) {
    const p = aPedido(pide.entendido, listas);
    noHay = p.noHay;
    pedido = { ...pedido, fijas: p.fijas, excluir: p.excluir, color: p.color };
  }
  if (pide.elegida) { const p = prendas.get(pide.elegida); pedido.fijas = { ...pedido.fijas, [parteDe(p)]: [p] }; }

  const firma = JSON.stringify([pide.ocasion, clima, pide.elegida, pide.texto, ctx.version()]);
  if (armado?.firma !== firma) {
    armado = { firma, ver: DE_A, ...armar(listas, pedido, { semilla: new Date().toDateString() }) };
  }

  // ---------- Guardados ----------
  const guardados = ajustes.outfits.map((o) => ({ ...o, piezas: o.piezas.map((x) => prendas.get(x)).filter(Boolean) })).filter((o) => o.piezas.length > 1);
  const estaGuardado = (piezas) => ajustes.outfits.some((o) => claveDe(o.piezas) === claveDe(piezas));
  async function alternar(piezas) {
    const clave = claveDe(piezas), estaba = estaGuardado(piezas);
    const nueva = estaba ? ajustes.outfits.filter((o) => claveDe(o.piezas) !== clave)
      : [{ piezas: piezas.map((p) => p.id), ocasion: pedido.ocasion, clima, creado: Date.now() }, ...ajustes.outfits];
    try { await ctx.guardarOutfits(nueva); } catch { return avisar('No se pudo guardar. Intenta de nuevo.'); }
    avisar(estaba ? 'Outfit quitado de guardados' : 'Outfit guardado');
    repintar();
  }

  function cambiar(o, vieja) {
    const otras = alternativas(listas, o.piezas, vieja, pedido), extra = parteDe(vieja) === 'accesorio';
    if (!otras.length && !extra) return avisar(`No tienes otra prenda de ${PARTES[parteDe(vieja)]} para cambiarla.`);
    elegir('Cambiar ' + nombreLargo(vieja).toLowerCase(), otras, urls, (p) => {
      o.piezas = o.piezas.map((x) => (x === vieja ? p : x));
      o.puntos = calificar(o.piezas, pedido);
      repintar();
    }, extra && (() => { o.piezas = o.piezas.filter((x) => x !== vieja); repintar(); }));
  }
  const libres = (o) => listas.filter((p) => parteDe(p) === 'accesorio' && !o.piezas.includes(p));
  const tarjeta = (o, conCambio) => {
    const puesto = estaGuardado(o.piezas);
    return h('article', { className: 'outfit' },
      fotos(o.piezas, urls, conCambio && ((p) => cambiar(o, p))),
      h('p', {}, razon(o.piezas), o.piezas.some((p) => p.estado === 'lavando') && ' Tiene una prenda lavando.'),
      h('div', { className: 'acciones' },
        boton(puesto ? (conCambio ? 'Guardado' : 'Quitar') : 'Guardar', 'texto guardar', () => alternar(o.piezas), { icono: puesto ? 'bookmark-lleno' : 'bookmark-simple', 'aria-pressed': conCambio ? String(puesto) : null }),
        conCambio && libres(o).length > 0 && boton('Agregar accesorio', 'texto quieto', () => elegir('Agregar accesorio', libres(o), urls, (p) => { o.piezas = [...o.piezas, p]; repintar(); }), { icono: 'plus' })));
  };

  // ---------- Pantalla ----------
  const pestana = (si, texto) => boton(texto, 'pestana', () => { pide.guardados = si; repintar(); }, { 'aria-pressed': String(pide.guardados === si) });
  const cabeza = [portada('Outfits'),
    h('div', { className: 'pestanas' }, pestana(false, 'Ideas'), pestana(true, `Guardados (${guardados.length})`))];
  if (pide.guardados) {
    nodo.replaceChildren(...cabeza, guardados.length ? h('div', { className: 'outfits' }, guardados.map((o) => tarjeta(o, false)))
      : h('section', { className: 'vacio' }, icono('bookmark-simple'), h('h2', {}, 'Aún no guardas outfits'), h('p', {}, 'Toca «Guardar» en una idea que te guste.'), boton('Ver ideas', 'secundario', () => { pide.guardados = false; repintar(); })));
    return;
  }

  const entrada = h('input', { type: 'text', id: 'pregunta', maxLength: 140, autocomplete: 'off', enterkeyhint: 'search', placeholder: 'Algo para salir con el jean azul', value: pide.texto });
  const preguntar = () => {
    entrada.blur();
    const texto = entrada.value.trim();
    if (!texto) { Object.assign(pide, { texto: '', entendido: null }); return repintar(); }
    const r = entender(texto);
    if (!r.algo) return avisar('No entendí el pedido. Nombra una prenda, un color, una ocasión o el clima.');
    Object.assign(pide, { texto, entendido: r, elegida: null, ocasion: r.ocasion ?? '' });
    if (r.clima && r.clima !== clima) ajustar('clima', r.clima).catch(() => {});
    repintar();
  };
  entrada.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); preguntar(); } });

  const ficha = (texto, puesta, alTocar) => boton(texto, 'ficha', alTocar, { 'aria-pressed': String(puesta) });
  const elegida = pide.elegida && prendas.get(pide.elegida);
  const borradores = todas.filter((p) => !completa(p) && p.estado !== 'archivada').length;
  const avisos = [
    noHay.length && `No encontré en tu clóset: ${juntar(noHay)}. Estas ideas van sin eso.`,
    borradores && `${plural(borradores, 'prenda está', 'prendas están')} por completar y no ${borradores === 1 ? 'entra' : 'entran'} en los outfits.`,
  ].filter(Boolean);

  const faltan = armado.faltan.map((f) => PARTES[f]);
  const vacio = () => {
    const corto = armado.faltan.some((f) => f === 'arriba' || f === 'abajo');
    return h('section', { className: 'vacio' },
      icono('t-shirt'), h('h2', {}, 'No hay outfits para este pedido'),
      h('p', {}, corto ? `No hay ${juntar(faltan)} que sirva para esta ocasión y este clima. Prueba otra ocasión, o revisa qué ocasiones marcaste en tu ropa.`
        : 'Prueba con otra ocasión, otro color u otra prenda.'),
      enlace('Ver qué me falta comprar', 'secundario', '#/comprar', { icono: 'tote' }));
  };

  nodo.replaceChildren(...cabeza,
    h('section', { className: 'pedido' },
      h('label', { htmlFor: 'pregunta' }, '¿Qué te quieres poner?'),
      h('div', { className: 'buscar' }, icono('magnifying-glass'), entrada, boton('Armar', 'principal', preguntar)),
      pide.entendido && h('p', { className: 'entendido' }, `Entendí: ${resumen(pide.entendido)}.`,
        boton('Borrar', 'texto', () => { Object.assign(pide, { texto: '', entendido: null, ocasion: '' }); repintar(); }))),
    h('section', { className: 'opciones-outfit' },
      h('div', { className: 'ocasiones', role: 'group', 'aria-label': 'Ocasión' }, ficha('Cualquiera', !pide.ocasion, () => { pide.ocasion = ''; repintar(); }),
        Object.entries(OCASIONES).map(([k, v]) => ficha(v, pide.ocasion === k, () => { pide.ocasion = k; repintar(); }))),
      h('div', { className: 'con-que' },
        h('div', { className: 'segmentos', role: 'group', 'aria-label': 'Clima' }, Object.entries(CLIMAS).map(([k, v]) => boton(v, 'segmento', async () => { await ajustar('clima', k); repintar(); }, { icono: k === 'frio' ? 'snowflake' : 'sun', 'aria-pressed': String(clima === k) }))),
        elegida ? h('button', { type: 'button', className: 'ficha elegida', 'aria-label': `Quitar ${nombreLargo(elegida)}`, onclick: () => { pide.elegida = null; repintar(); } },
          h('img', { src: urls.get(elegida.id) ?? '', alt: '' }), h('span', {}, TIPOS[elegida.tipo].nombre), icono('x'))
          : listas.length ? boton('Elegir prenda', 'ficha', () => elegir('¿Con cuál prenda?', listas, urls, (p) => { Object.assign(pide, { elegida: p.id, texto: '', entendido: null }); repintar(); }), { icono: 'plus' }) : '')),
    ...avisos.map((t) => h('p', { className: 'nota' }, t)),
    armado.lista.length ? h('div', { className: 'outfits' },
      h('p', { className: 'nota ancho' }, faltan.length ? `Falta en tu clóset para esto: ${juntar(faltan)}.` : 'Toca una prenda para cambiarla.'),
      armado.lista.slice(0, armado.ver).map((o) => tarjeta(o, true)),
      armado.ver < armado.lista.length ? boton('Ver más outfits', 'secundario ancho', () => { armado.ver += DE_A; repintar(); }) : '')
      : todas.length ? vacio() : h('section', { className: 'vacio' }, icono('t-shirt'), h('h2', {}, 'Aún no hay ropa para combinar'), h('p', {}, 'Agrega tu ropa para empezar a armar outfits.'), enlace('Ir al clóset', 'secundario', '#/', { icono: 'coat-hanger' })));
}
