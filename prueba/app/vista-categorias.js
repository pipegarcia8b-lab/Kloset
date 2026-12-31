// Categorías: agregar, editar y eliminar los tipos de prenda.
import { h, boton, icono, avisar, plural, cabezaVolver, cerrarHoja, marcarError, irAlError, $ } from './ui.js';
import { TIPOS, GRUPOS, ESTILOS, estiloDe, conTipo, nombreRepetido } from './catalogo.js';

const cuantas = (ctx, clave) => [...ctx.prendas.values()].filter((p) => p.tipo === clave);

/** Abre la ficha de una categoría; sin clave, crea una nueva. alTerminar recibe la clave guardada. */
export function editarCategoria(ctx, clave, alTerminar) {
  const d = $('#elegir'), antes = TIPOS[clave];
  const datos = { nombre: antes?.nombre ?? '', grupo: antes?.grupo ?? 'arriba', estilo: antes ? estiloDe(antes) : 'casual' };
  const nombre = h('input', { type: 'text', maxLength: 30, autocomplete: 'off', value: datos.nombre, placeholder: 'Por ejemplo, Bermuda' });
  const nada = async () => {};
  const usan = antes ? cuantas(ctx, clave) : [];
  const otras = Object.entries(TIPOS).filter(([k]) => k !== clave);
  // Primero, las de la misma parte del cuerpo.
  otras.sort((a, b) => (b[1].grupo === antes?.grupo) - (a[1].grupo === antes?.grupo));
  const destino = h('select', { className: 'lista' }, otras.map(([k, t]) => h('option', { value: k }, t.nombre)));

  const campoNombre = h('label', {}, 'Nombre', nombre);
  nombre.addEventListener('input', () => marcarError(campoNombre, ''));
  const faltaNombre = (t) => { marcarError(campoNombre, t); irAlError(d); };

  const guardar = async () => {
    const n = nombre.value.trim().replace(/\s+/g, ' ');
    if (!n) return faltaNombre('Escribe el nombre de la categoría.');
    if (nombreRepetido(n, clave)) return faltaNombre(`Ya tienes una categoría «${n}».`);
    const r = conTipo(clave, { ...datos, nombre: n });
    try { await ctx.guardarTipos(r.tipos); } catch { return avisarAqui('No se pudo guardar. Intenta de nuevo.'); }
    d.close();
    avisar(antes ? 'Categoría cambiada' : `Categoría «${n}» agregada`);
    alTerminar(r.clave);
  };
  const eliminar = async () => {
    const quedan = { ...TIPOS };
    delete quedan[clave];
    try {
      for (const p of usan) { await ctx.guardar(Object.assign(p, { tipo: destino.value })); }
      await ctx.guardarTipos(quedan);
    } catch { return avisarAqui('No se pudo eliminar. Intenta de nuevo.'); }
    d.close();
    avisar(`Categoría «${antes.nombre}» eliminada`);
    alTerminar(null);
  };
  const error = h('p', { className: 'error', role: 'alert' });
  const avisarAqui = (t) => { error.textContent = t; error.scrollIntoView({ block: 'nearest' }); };

  const zonaEliminar = h('div', { className: 'pila' });
  if (antes && otras.length) zonaEliminar.append(boton('Eliminar categoría', 'texto rojo', () => { zonaEliminar.replaceChildren(
    usan.length ? h('label', {}, `${plural(usan.length, 'prenda usa', 'prendas usan')} «${antes.nombre}». ${usan.length === 1 ? 'Pasa' : 'Pasan'} a:`, destino)
      : h('p', {}, `Ninguna prenda usa «${antes.nombre}».`),
    h('div', { className: 'fila' }, boton('Cancelar', 'secundario', () => d.close()), boton('Eliminar', 'peligro', eliminar)));
    zonaEliminar.scrollIntoView({ block: 'end' });
  }, { icono: 'trash' }));

  d.replaceChildren(
    h('div', { className: 'titulo-hoja' }, h('h2', {}, antes ? 'Editar categoría' : 'Nueva categoría'), cerrarHoja(d)),
    campoNombre,
    ctx.grupo('¿Qué parte del outfit es?', GRUPOS, datos, 'grupo', { alGuardar: nada }).nodo,
    ctx.grupo('¿Cómo se ve?', ESTILOS, datos, 'estilo', { alGuardar: nada }).nodo,
    error, boton('Guardar categoría', 'principal', guardar), zonaEliminar);
  d.showModal();
  d.scrollTop = 0;
}

export function pintarCategorias(nodo, ctx) {
  const repintar = () => { const y = scrollY; pintarCategorias(nodo, ctx); scrollTo(0, y); };
  nodo.replaceChildren(
    cabezaVolver('Categorías', ctx.volver),
    h('section', { className: 'pedido' }, h('p', {}, 'Toca una categoría para cambiarla o eliminarla.'),
      boton('Agregar categoría', 'principal', () => editarCategoria(ctx, undefined, repintar), { icono: 'plus' })),
    Object.entries(GRUPOS).map(([g, titulo]) => {
      const van = Object.entries(TIPOS).filter(([, t]) => t.grupo === g);
      return van.length ? h('section', { className: 'categorias' }, h('h2', {}, titulo), van.map(([k, t]) => {
        const n = cuantas(ctx, k).length;
        return h('button', { type: 'button', onclick: () => editarCategoria(ctx, k, repintar) }, h('span', {}, t.nombre), h('small', {}, n ? plural(n, 'prenda', 'prendas') : 'Sin prendas'), icono('caret-right'));
      })) : '';
    }).filter(Boolean).reduce((f, x) => (f.append(x), f), document.createDocumentFragment()));
}
