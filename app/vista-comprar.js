// Pantalla de compras: qué falta en el clóset y «¿Me la llevo?».
import { h, boton, avisar, juntar, plural } from './ui.js';
import { TIPOS, COLORES, PATRONES, OCASIONES, ABRIGO } from './catalogo.js';
import { recomendar, evaluar, nombreColor, nombresOcasion } from './compras.js';
import { completa } from './outfits.js';
import { fotos, nombreLargo } from './vista-outfits.js';

let nueva = null; // la prenda que se está evaluando; no se guarda hasta comprarla

export function pintarComprar(nodo, ctx) {
  const { prendas, urls, ajustes, ajustar } = ctx;
  const r = recomendar([...prendas.values()], ajustes.descartes);
  const repintar = () => { const y = scrollY; pintarComprar(nodo, ctx); scrollTo(0, y); };
  const porCompletar = [...prendas.values()].filter((p) => !completa(p) && p.estado !== 'archivada').length;

  const porque = (x) => {
    const hueco = nombresOcasion(x.huecos.map((s) => s.ocasion));
    if (hueco.length) return `No tienes algo así para ${juntar(hueco)}.${x.outfits ? ` Te daría ${plural(x.outfits, 'outfit', 'outfits')}.` : ''}`;
    return `Te daría ${plural(x.outfits, 'outfit nuevo', 'outfits nuevos')} para ${juntar(nombresOcasion(x.ocasiones))}.`;
  };
  const tarjeta = (x) => h('article', { className: 'compra' },
    h('div', { className: 'compra-titulo' }, h('span', { className: 'punto', style: `--c:${COLORES[x.color].hex}` }), h('h3', {}, `${x.nombre}, ${nombreColor(x.color)}`)),
    h('p', { className: 'fuerte' }, porque(x)),
    h('p', {}, x.consejo, x.talla && ` Tu talla usual: ${x.talla}.`, x.otros.length > 0 && ` También sirve en ${juntar(x.otros.map(nombreColor))}.`),
    x.ejemplo && h('details', {}, h('summary', {}, 'Ver un ejemplo con tu ropa'), fotos(x.ejemplo.piezas, urls)),
    boton('No me interesa', 'texto', async () => { await ajustar('descartes', [...ajustes.descartes, x.clave]); repintar(); }));

  nodo.replaceChildren(
    h('header', {}, h('h1', {}, 'Comprar')),
    h('section', { className: 'pedido' },
      h('p', {}, '¿Estás en la tienda? Tómale foto a la prenda y mira si combina con lo que tienes.'),
      boton('¿Me la llevo?', 'principal', () => ctx.pedirFoto())),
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
  si: ['Sí, llévatela', 'si'], quiza: ['Puede ser', 'quiza'], no: ['Mejor no', 'no'], repetida: ['Ya tienes algo parecido', 'quiza'],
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
    const [titulo, clase] = VEREDICTO[e.veredicto];
    zona.replaceChildren(
      h('h2', { className: clase }, titulo),
      h('p', {}, e.outfits ? `Te daría ${plural(e.outfits, 'outfit nuevo', 'outfits nuevos')} para ${juntar(nombresOcasion(e.ocasiones))}.`
        : 'No encontré outfits buenos con la ropa que tienes completa en tu clóset.'),
      e.huecos.length ? h('p', {}, `Además te faltaba algo así para ${juntar(nombresOcasion(e.huecos.map((s) => s.ocasion)))}.`) : '',
      e.iguales.length ? h('div', {}, h('p', {}, 'Se parece a:'), h('div', { className: 'mini' }, e.iguales.slice(0, 3).map((p) =>
        h('a', { href: '#/prenda/' + p.id }, h('img', { src: urls.get(p.id) ?? '', alt: '' }), h('span', {}, nombreLargo(p)))))) : '',
      e.ejemplo ? h('div', {}, h('p', {}, 'Por ejemplo, así:'), fotos(e.ejemplo.piezas, urls)) : '');
  };
  const conf = { alGuardar: opinar };
  nodo.replaceChildren(
    h('header', { className: 'volver' }, boton('Volver', 'texto', ctx.volver), h('h1', {}, '¿Me la llevo?')),
    h('div', { className: 'foto' }, h('div', { className: 'marco bajo' }, h('img', { src: nueva.url, alt: 'La prenda que estás viendo' }))),
    zona,
    h('div', { className: 'formulario' },
      grupo('Tipo', TIPOS, nueva, 'tipo', conf).nodo,
      grupo('Color principal', COLORES, nueva, 'color', { ...conf, muestra: true, alCambiar: () => { nueva.colorTocado = true; } }).nodo,
      grupo('Ocasión', OCASIONES, nueva, 'ocasiones', { ...conf, varias: true }).nodo,
      grupo('Estampado', PATRONES, nueva, 'patron', conf).nodo,
      grupo('Abrigo', ABRIGO, nueva, 'abrigo', conf).nodo,
      boton('La compré, agregar al clóset', 'principal', async (e) => {
        e.target.disabled = true;
        try { await ctx.comprada(nueva); } catch (x) { console.warn(x); e.target.disabled = false; avisar('No se pudo agregar. Intenta de nuevo.'); }
      })));
  opinar();
}
