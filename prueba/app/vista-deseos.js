// «Mi lista»: lo que la persona quiere comprar, con foto, link, precio y nota.
import { h, boton, enlace, icono, avisar, plural, cabezaVolver, marcarError, irAlError } from './ui.js';
import { TIPOS, OCASIONES, coloresPara, esAccesorio } from './catalogo.js';
import { evaluar } from './compras.js';

/** Solo deja links web: nunca javascript: ni otros esquemas. */
export function linkLimpio(texto) {
  // Las tiendas suelen compartir «Mira esto https://...»: se toma el link.
  const t = (typeof texto === 'string' ? texto : '').trim(), m = t.match(/https?:\/\/\S+/i)?.[0] ?? (/^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(t) ? 'https://' + t : '');
  try { const u = new URL(m); return ['http:', 'https:'].includes(u.protocol) && u.href.length <= 2000 ? u.href : ''; } catch { return ''; }
}
const tienda = (link) => new URL(link).hostname.replace(/^(www|m|articulo)\./, '');
const pesos = (n) => '$ ' + n.toLocaleString('es-CO');

export const deseoNuevo = (d = {}) => ({
  id: 'deseo-' + crypto.randomUUID(), creado: Date.now(), nombre: '', link: '', precio: null, nota: '', tipo: null, color: null, ocasiones: ['trabajo', 'tranquilo'], abrigo: 'fresca', conFoto: false, fondoListo: false, ...d,
});

let borrador = null; // { id, d, foto, url } mientras se edita
export function soltarBorrador() {
  if (borrador?.url) URL.revokeObjectURL(borrador.url);
  borrador = null;
}
function ponerFoto(foto) {
  if (borrador.url) URL.revokeObjectURL(borrador.url);
  Object.assign(borrador, { foto, url: URL.createObjectURL(foto.recorte) });
  Object.assign(borrador.d, { conFoto: true, fondoListo: foto.fondoListo, color: foto.color ?? borrador.d.color });
}
/** Abre la ficha de un deseo nuevo, ya con lo que se sepa de él. */
export function empezarDeseo(datos, foto) {
  soltarBorrador();
  borrador = { id: 'nuevo', d: deseoNuevo(datos), foto: null, url: null };
  if (foto) ponerFoto(foto);
  location.hash = '#/deseo/nuevo';
}

export function listaDeseos(ctx, repintar) {
  const { ajustes, urls } = ctx;
  const total = ajustes.deseos.reduce((t, d) => t + (d.precio ?? 0), 0);
  const quitar = (d) => ctx.guardarDeseo(null, d.id);
  const compre = async (d) => {
    try {
      if (d.conFoto) return await ctx.deseoComprado(d);
      if (!await ctx.confirmar('No tiene foto, así que no puede pasar al clóset. Agrégala luego con la cámara. ¿La quito de tu lista?', 'Quitar')) return;
      await quitar(d);
      repintar();
    } catch (e) { console.warn(e); avisar('No se pudo hacer el cambio. Intenta de nuevo.'); }
  };
  return h('section', { className: 'compras' },
    boton('Agregar a mi lista', 'principal', () => empezarDeseo(), { icono: 'plus' }),
    !ajustes.deseos.length && h('p', { className: 'suave' }, 'Guarda aquí lo que quieres comprar. Puedes ponerle una foto de ejemplo, el link de la tienda, el precio y una nota.'),
    total > 0 && h('p', { className: 'total' }, h('span', {}, 'Total de tu lista'), h('strong', {}, pesos(total))),
    ajustes.deseos.map((d) => h('article', { className: 'deseo' },
      h('a', { className: 'deseo-ficha', href: '#/deseo/' + d.id },
        d.conFoto ? h('img', { src: urls.get(d.id) ?? '', alt: '', loading: 'lazy', decoding: 'async' }) : h('span', { className: 'sin-foto' }, icono('handbag'), 'Sin foto'),
        h('span', {}, h('strong', {}, d.nombre), d.precio != null && h('span', {}, pesos(d.precio)), d.nota && h('small', {}, d.nota))),
      h('div', { className: 'acciones' },
        d.link && enlace(`Ver en ${tienda(d.link)}`, 'texto', d.link, { icono: 'link-simple', target: '_blank', rel: 'noopener noreferrer' }),
        boton('Ya la compré', 'texto', () => compre(d), { icono: 'check' })))));
}

export function pintarDeseo(nodo, ctx, id) {
  if (borrador?.id !== id) {
    const d = ctx.ajustes.deseos.find((x) => x.id === id);
    if (!d && id !== 'nuevo') return location.replace('#/comprar');
    soltarBorrador();
    borrador = { id, d: d ? structuredClone(d) : deseoNuevo(), foto: null, url: null };
  }
  const { d } = borrador, repintar = () => { const y = scrollY; pintarDeseo(nodo, ctx, id); scrollTo(0, y); };
  const campo = (titulo, clave, props = {}) => h('label', {}, titulo, h(props.rows ? 'textarea' : 'input', {
    ...(props.rows ? {} : { type: 'text' }), autocomplete: 'off', value: d[clave] ?? '', ...props, oninput: (e) => { d[clave] = e.target.value; marcarError(e.target.parentElement, ''); },
  }));
  const foto = borrador.url ?? (d.conFoto ? ctx.urls.get(d.id) : null);

  const opinion = h('p', { className: 'ayuda', role: 'status' });
  const opinar = () => {
    if (!TIPOS[d.tipo] || !d.color || !d.ocasiones.length) { opinion.textContent = 'Marca tipo, color y ocasión para saber con cuánta de tu ropa combina.'; return; }
    const e = evaluar([...ctx.prendas.values()], { ...d, id: 'nueva', color2: null, patron: 'liso', ajuste: null });
    opinion.textContent = (e.outfits ? `${esAccesorio(d) ? 'Acompañaría' : 'Te daría'} ${plural(e.outfits, 'outfit', 'outfits')} con lo que tienes.` : 'No encontré outfits buenos con lo que tienes.')
      + (e.iguales.length ? ' Ojo: ya tienes algo parecido.' : '');
  };
  const grupo = (titulo, opciones, clave, mas) => ctx.grupo(titulo, opciones, d, clave, { alGuardar: async () => opinar(), ...mas }).nodo;
  opinar();

  const campoNombre = campo('¿Qué quieres comprar?', 'nombre', { maxLength: 80, placeholder: 'Por ejemplo, gafas de sol negras' });
  const campoLink = campo('Link de la tienda (opcional)', 'link', { maxLength: 2100, inputMode: 'url', placeholder: 'https://' });
  nodo.replaceChildren(
    cabezaVolver(id === 'nuevo' ? 'Agregar a mi lista' : 'Editar', ctx.volver),
    h('div', { className: 'dos' }, h('div', { className: 'lado' }, h('div', { className: 'foto' }, foto && h('div', { className: 'marco bajo' }, h('img', { src: foto, alt: 'Foto de ejemplo' })),
      h('div', { className: 'acciones' }, boton(foto ? 'Cambiar foto' : 'Agregar foto de ejemplo', 'texto', () => ctx.pedirFoto('Foto de ejemplo', (f) => { if (borrador?.d === d) { ponerFoto(f); repintar(); } }), { icono: 'images' })))),
    h('div', { className: 'formulario' },
      campoNombre,
      campoLink,
      campo('Precio (opcional)', 'precio', { maxLength: 15, inputMode: 'numeric' }),
      campo('Nota (opcional)', 'nota', { maxLength: 500, rows: 3, placeholder: 'Talla, tienda, para qué la quieres' }),
      h('details', { open: !!d.tipo }, h('summary', {}, icono('caret-right'), 'Ver con qué combina (opcional)'),
        grupo('Tipo', TIPOS, 'tipo', { quitar: true, alCambiar: () => setTimeout(repintar) }),
        grupo('Color', coloresPara(d), 'color', { muestra: true, quitar: true }),
        grupo('Ocasión', OCASIONES, 'ocasiones', { varias: true }), opinion),
      id !== 'nuevo' && boton('Quitar de mi lista', 'texto rojo', async () => {
        if (!await ctx.confirmar('Se borra de tu lista con su foto.', 'Quitar')) return;
        try { await ctx.guardarDeseo(null, id); } catch { return avisar('No se pudo quitar. Intenta de nuevo.'); }
        ctx.volver();
      }, { icono: 'trash' }))),
    h('div', { className: 'pie-fijo' }, boton('Guardar', 'principal', async (e) => {
      const nombre = String(d.nombre).trim(), link = linkLimpio(d.link), cifras = String(d.precio ?? '').replace(/\D/g, '');
      const malLink = String(d.link).trim() && !link;
      marcarError(campoNombre, nombre ? '' : 'Escribe qué quieres comprar.');
      marcarError(campoLink, malLink ? 'Ese link no parece válido. Cópialo de nuevo desde la tienda.' : '');
      if (!nombre || malLink) return irAlError(nodo);
      e.target.disabled = true;
      try { await ctx.guardarDeseo({ ...d, nombre, link, precio: cifras ? Number(cifras) : null, nota: String(d.nota).trim() }, null, borrador.foto); } catch (x) {
        console.warn(x);
        e.target.disabled = false;
        return avisar(x?.name === 'QuotaExceededError' ? 'El celular no tiene espacio. Libera un poco e intenta de nuevo.' : 'No se pudo guardar. Intenta de nuevo.');
      }
      avisar('Guardado en tu lista');
      ctx.verLista();
    }, { icono: 'check' })));
}
