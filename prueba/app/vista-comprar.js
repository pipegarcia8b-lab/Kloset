// Pantalla de compras: qué falta en el clóset y «¿Me la llevo?».
import { h, boton, icono, avisar, juntar, plural, portada, cabezaVolver } from './ui.js';
import { TIPOS, esAccesorio, coloresPara, COLORES, PATRONES, OCASIONES, ABRIGO } from './catalogo.js';
import { recomendar, evaluar, nombreColor, nombresOcasion } from './compras.js';
import { completa } from './outfits.js';
import { fotos, nombreLargo } from './vista-outfits.js';
import { listaDeseos, empezarDeseo } from './vista-deseos.js';

let enLista = false; // pestaña «Mi lista»
export const abrirLista = () => { enLista = true; };
let nueva = null; // la prenda que se está evaluando; no se guarda hasta comprarla

export function pintarComprar(nodo, ctx) {
  const { prendas, urls, ajustes, ajustar } = ctx;
  const pestana = (si, texto) => boton(texto, 'pestana', () => { enLista = si; pintarComprar(nodo, ctx); scrollTo(0, 0); }, { 'aria-pressed': String(enLista === si) });
  const cabeza = [portada('Comprar'),
    h('div', { className: 'pestanas' }, pestana(false, 'Recomendado'), pestana(true, `Mi lista (${ajustes.deseos.length})`))];
  if (enLista) return nodo.replaceChildren(...cabeza, listaDeseos(ctx, () => pintarComprar(nodo, ctx)));
  const r = recomendar([...prendas.values()], ajustes.descartes);
  const repintar = () => { const y = scrollY; pintarComprar(nodo, ctx); scrollTo(0, y); };
  const porCompletar = [...prendas.values()].filter((p) => !completa(p) && p.estado !== 'archivada').length;

  const porque = (x) => {
    const hueco = nombresOcasion(x.huecos.map((s) => s.ocasion));
    if (hueco.length) return `No tienes algo así para ${juntar(hueco)}.${x.outfits ? ` Te daría ${plural(x.outfits, 'outfit', 'outfits')}.` : ''}`;
    return `Te daría ${plural(x.outfits, 'outfit nuevo', 'outfits nuevos')} para ${juntar(nombresOcasion(x.ocasiones))}.`;
  };
  const tarjeta = (x) => h('article', { className: 'compra' },
    h('span', { className: 'tela', style: `--c:${COLORES[x.color].hex}`, 'aria-hidden': 'true' }),
    h('div', { className: 'compra-datos' },
      h('h3', {}, `${x.nombre}, ${nombreColor(x.color)}`),
      h('p', { className: 'fuerte' }, porque(x)),
      h('p', {}, x.consejo, x.talla && ` Tu talla usual: ${x.talla}.`, x.otros.length > 0 && ` También sirve en ${juntar(x.otros.map(nombreColor))}.`)),
    x.ejemplo && h('details', {}, h('summary', {}, icono('caret-right'), 'Ver un ejemplo con tu ropa'), fotos(x.ejemplo.piezas, urls)),
    h('div', { className: 'acciones' },
      boton('Agregar a mi lista', 'texto', () => empezarDeseo({ nombre: `${x.nombre}, ${nombreColor(x.color)}`, nota: x.consejo, tipo: x.prenda.tipo, color: x.color, ocasiones: [...x.prenda.ocasiones], abrigo: x.prenda.abrigo }), { icono: 'plus' }),
      boton('No me interesa', 'texto quieto', async () => { await ajustar('descartes', [...ajustes.descartes, x.clave]); repintar(); }, { icono: 'x' })));

  nodo.replaceChildren(
    ...cabeza,
    h('section', { className: 'tienda' },
      h('h2', {}, '¿Estás en la tienda?'),
      h('p', {}, 'Tómale foto a la prenda y mira si combina con lo que tienes.'),
      boton('¿Me la llevo?', 'principal', () => ctx.pedirFoto('¿Me la llevo?', (f) => { empezarEvaluar(f); location.hash = '#/evaluar'; }), { icono: 'camera' })),
    r.propias < 5 ? h('p', { className: 'nota' }, 'Con pocas prendas completas, estas recomendaciones son solo un punto de partida.') : '',
    porCompletar ? h('p', { className: 'nota' }, `No cuento ${plural(porCompletar, 'prenda', 'prendas')} por completar.`) : '',
    h('section', { className: 'compras' }, h('h2', {}, 'Lo que más te sirve'),
      r.calor.length ? r.calor.map(tarjeta) : h('p', {}, 'No veo faltantes claros para el clima cálido.')),
    r.frio.length ? h('section', { className: 'compras' }, h('h2', {}, 'Para clima frío'), r.frio.map(tarjeta)) : '',
    ajustes.descartes.length ? h('div', { className: 'compras' }, boton('Mostrar lo que descarté', 'texto', async () => { await ajustar('descartes', []); repintar(); })) : '',
  );
}

export function soltarEvaluada() {
  if (nueva) URL.revokeObjectURL(nueva.url);
  nueva = null;
}

/** foto: { recorte, original, fondoListo, color, color2 } */
export function empezarEvaluar(foto) {
  soltarEvaluada();
  nueva = {
    id: 'nueva', virtual: true, foto, url: URL.createObjectURL(foto.recorte), tipo: null, color: foto.color, color2: null, patron: 'liso',
    ocasiones: ['trabajo', 'tranquilo'], abrigo: 'fresca', ajuste: null, colorTocado: false,
  };
}

const VEREDICTO = {
  si: ['Sí, llévatela', 'si', 'check-circle'], quiza: ['Puede ser', 'quiza', 'warning-circle'], no: ['Mejor no', 'no', 'x-circle'], repetida: ['Ya tienes algo parecido', 'quiza', 'warning-circle'],
};

export function pintarEvaluar(nodo, ctx) {
  if (!nueva) return location.replace('#/comprar');
  const { prendas, urls, grupo } = ctx;
  const zona = h('section', { className: 'veredicto', 'aria-live': 'polite' });
  const opinar = () => {
    if (!nueva.tipo || !nueva.color || !nueva.ocasiones.length) {
      const falta = [!nueva.tipo && 'el tipo', !nueva.color && 'el color', !nueva.ocasiones.length && 'la ocasión'].filter(Boolean);
      return zona.replaceChildren(h('p', {}, `Marca ${juntar(falta)} para darte una opinión.`));
    }
    const e = evaluar([...prendas.values()], nueva);
    const [titulo, clase, dibujo] = VEREDICTO[e.veredicto];
    zona.replaceChildren(
      h('h2', { className: clase }, icono(dibujo), titulo),
      h('p', {}, e.outfits ? `${esAccesorio(nueva) ? `Acompañaría ${plural(e.outfits, 'outfit', 'outfits')}` : `Te daría ${plural(e.outfits, 'outfit nuevo', 'outfits nuevos')}`} para ${juntar(nombresOcasion(e.ocasiones))}.`
        : 'No encontré outfits buenos con la ropa que tienes completa en tu clóset.'),
      e.huecos.length ? h('p', {}, `Además te faltaba algo así para ${juntar(nombresOcasion(e.huecos.map((s) => s.ocasion)))}.`) : '',
      e.iguales.length ? h('div', {}, h('p', {}, 'Se parece a:'), h('div', { className: 'mini' }, e.iguales.slice(0, 3).map((p) =>
        h('a', { href: '#/prenda/' + p.id }, h('img', { src: urls.get(p.id) ?? '', alt: '' }), h('span', {}, nombreLargo(p)))))) : '',
      e.ejemplo ? h('div', {}, h('p', {}, 'Por ejemplo, así:'), fotos(e.ejemplo.piezas, urls)) : '');
  };
  const conf = { alGuardar: opinar };
  nodo.replaceChildren(
    cabezaVolver('¿Me la llevo?', ctx.volver),
    h('div', { className: 'dos' }, h('div', { className: 'lado' }, h('div', { className: 'foto' }, h('div', { className: 'marco bajo' }, h('img', { src: nueva.url, alt: 'La prenda que estás viendo' }))),
    zona),
    h('div', { className: 'formulario' },
      grupo('Tipo', TIPOS, nueva, 'tipo', { ...conf, alCambiar: () => setTimeout(() => { const y = scrollY; pintarEvaluar(nodo, ctx); scrollTo(0, y); }) }).nodo,
      grupo('Color principal', coloresPara(nueva), nueva, 'color', { ...conf, muestra: true, alCambiar: () => { nueva.colorTocado = true; } }).nodo,
      grupo('Ocasión', OCASIONES, nueva, 'ocasiones', { ...conf, varias: true }).nodo,
      grupo('Estampado', PATRONES, nueva, 'patron', conf).nodo,
      !esAccesorio(nueva) && grupo('Abrigo', ABRIGO, nueva, 'abrigo', conf).nodo,
      boton('La compré, agregar al clóset', 'principal', async (e) => {
        e.target.disabled = true;
        try { await ctx.comprada(nueva); } catch (x) { console.warn(x); e.target.disabled = false; avisar('No se pudo agregar. Intenta de nuevo.'); }
      }),
      boton('Guardar en mi lista', 'secundario', () => empezarDeseo({ nombre: nueva.tipo ? [TIPOS[nueva.tipo].nombre, nueva.color && nombreColor(nueva.color)].filter(Boolean).join(', ') : '', tipo: nueva.tipo, ocasiones: [...nueva.ocasiones], abrigo: nueva.abrigo }, { ...nueva.foto, color: nueva.color }), { icono: 'bookmark-simple' }))));
  opinar();
}
