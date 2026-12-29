// Qué comprar: prueba prendas que no están en el clóset y cuenta cuántos
// outfits nuevos daría cada una. No toca la pantalla.
import { TIPOS, COLORES, OCASIONES } from './catalogo.js';
import { combinar, completa, familiaColor, parteDe, BUENO } from './outfits.js';

const CASUAL = ['trabajo', 'tranquilo'], ACTIVA = ['gimnasio', 'deporte'];
/** Prendas básicas. La clave se guarda cuando la persona dice «No me interesa». */
export const BASICOS = {
  camiseta: { nombre: 'Camiseta lisa', tipo: 'camiseta', colores: ['blanco', 'negro', 'azul_oscuro', 'gris', 'beige', 'oliva', 'vino'], ocasiones: CASUAL, abrigo: 'fresca', consejo: 'Algodón liviano, corte recto. Revisa que el largo pase la pretina.' },
  polo: { nombre: 'Polo', tipo: 'polo', colores: ['azul_oscuro', 'blanco', 'negro', 'oliva'], ocasiones: CASUAL, abrigo: 'fresca', consejo: 'Algodón piqué, corte recto.' },
  camisa: { nombre: 'Camisa fresca de manga corta', tipo: 'camisa', colores: ['blanco', 'azul_claro', 'beige', 'oliva'], ocasiones: CASUAL, abrigo: 'fresca', consejo: 'Lino o algodón liviano. Abierta sobre camiseta también funciona.' },
  bermuda: { nombre: 'Bermuda', tipo: 'pantaloneta', colores: ['beige', 'azul_oscuro', 'negro', 'gris', 'oliva'], ocasiones: CASUAL, abrigo: 'fresca', consejo: 'De dril o lino, corte recto y largo justo arriba de la rodilla.' },
  jean: { nombre: 'Jean recto', tipo: 'jean', colores: ['azul_oscuro', 'azul', 'negro'], ocasiones: CASUAL, abrigo: 'media', consejo: 'Denim liviano. Revisa el largo de la pierna antes de comprar.' },
  pantalon: { nombre: 'Pantalón de dril', tipo: 'pantalon', colores: ['beige', 'azul_oscuro', 'gris', 'oliva', 'negro'], ocasiones: CASUAL, abrigo: 'media', consejo: 'Algodón liviano, corte recto. Revisa el largo de la pierna.' },
  tenis: { nombre: 'Tenis casuales', tipo: 'tenis', colores: ['blanco', 'negro', 'gris', 'cafe'], ocasiones: CASUAL, abrigo: 'fresca', consejo: 'Lisos y sin colores fuertes, para que vayan con todo.' },
  sandalias: { nombre: 'Sandalias', tipo: 'sandalias', colores: ['cafe', 'negro'], ocasiones: ['tranquilo'], abrigo: 'fresca', consejo: 'Para planes con calor.' },
  camiseta_dep: { nombre: 'Camiseta deportiva', tipo: 'camiseta', colores: ['negro', 'gris', 'azul', 'blanco'], ocasiones: ACTIVA, abrigo: 'fresca', consejo: 'Tela que seque rápido. Puede ir más ceñida, sin apretar.' },
  pantaloneta_dep: { nombre: 'Pantaloneta deportiva', tipo: 'pantaloneta', colores: ['negro', 'gris', 'azul_oscuro'], ocasiones: ACTIVA, abrigo: 'fresca', consejo: 'Liviana y con bolsillo de cremallera.' },
  tenis_dep: { nombre: 'Tenis deportivos', tipo: 'tenis', colores: ['negro', 'blanco', 'gris'], ocasiones: ACTIVA, abrigo: 'fresca', consejo: 'Con buen agarre y amortiguación.' },
  chaqueta: { nombre: 'Chaqueta liviana', tipo: 'chaqueta', colores: ['negro', 'azul_oscuro', 'oliva', 'beige'], ocasiones: CASUAL, abrigo: 'abrigada', consejo: 'Que resista llovizna y deje poner un buzo debajo.' },
  buzo: { nombre: 'Buzo liso', tipo: 'buzo', colores: ['gris', 'negro', 'azul_oscuro', 'beige'], ocasiones: CASUAL, abrigo: 'media', consejo: 'Algodón, corte recto.' },
};
// Si la persona creó una categoría para esto, se usa esa.
const TAMBIEN = { bermuda: /^bermudas?$/i, pantalon: /^(pantal[oó]n de )?dril$/i, camiseta_dep: /^camisetas? deportivas?$/i, pantaloneta_dep: /^pantalonetas? deportivas?$/i, tenis_dep: /^tenis deportivos$/i };
const tipoDe = (clave) => Object.keys(TIPOS).find((k) => TAMBIEN[clave]?.test(TIPOS[k].nombre)) ?? (TIPOS[BASICOS[clave].tipo] ? BASICOS[clave].tipo : null);
const DE_FRIO = new Set(['chaqueta', 'buzo']);

const SITUACIONES = [
  { ocasion: 'trabajo', clima: 'calor', peso: 3 }, { ocasion: 'tranquilo', clima: 'calor', peso: 3 },
  { ocasion: 'gimnasio', clima: 'calor', peso: 2 }, { ocasion: 'deporte', clima: 'calor', peso: 1 },
];
const FRIAS = [{ ocasion: 'tranquilo', clima: 'frio', peso: 1 }, { ocasion: 'trabajo', clima: 'frio', peso: 1 }];

/** Ropa que se tiene de verdad: también la que se está lavando. */
export const propias = (prendas) => prendas.filter((p) => completa(p) && p.estado !== 'archivada');

/** Le pone a cada situación las partes que hoy no tienen ninguna prenda. */
const conFaltas = (mias, situaciones) => situaciones.map((s) => ({ ...s, faltan: combinar(mias, s).faltan }));

/** Cuántos outfits buenos daría una prenda, y el mejor de ejemplo. */
function ganancia(mias, nueva, situaciones) {
  const parte = parteDe(nueva), vistos = new Set(), ocasiones = [], huecos = [];
  let ejemplo = null, puntos = 0;
  for (const s of situaciones) {
    if (!nueva.ocasiones.includes(s.ocasion)) continue;
    const pedido = { ocasion: s.ocasion, clima: s.clima, fijas: { [parte]: [nueva] } };
    const buenos = combinar(mias, pedido).lista.filter((o) => o.puntos >= BUENO);
    if (s.faltan.includes(parte)) { huecos.push(s); puntos += 100 * s.peso; }
    if (buenos.length) ocasiones.push(s.ocasion);
    puntos += s.peso * buenos.length;
    for (const o of buenos) {
      vistos.add(o.piezas.map((p) => p.id).sort().join('|'));
      if (!ejemplo || o.puntos > ejemplo.puntos) ejemplo = o;
    }
  }
  // Un accesorio no cambia el outfit: solo lo acompaña.
  if (ejemplo && parte === 'accesorio') ejemplo = { ...ejemplo, piezas: [...ejemplo.piezas, nueva] };
  return { outfits: vistos.size, ocasiones, huecos, ejemplo, puntos };
}

/** Prendas del mismo tipo y del mismo color, o de un color de la misma familia. */
export const parecidas = (mias, p) => mias.filter((m) => m.tipo === p.tipo && familiaColor(m.color) === familiaColor(p.color)
  && m.ocasiones.some((o) => p.ocasiones.includes(o)));

export const virtual = (clave, color) => {
  const { nombre, ocasiones, abrigo } = BASICOS[clave];
  return { id: 'nueva', virtual: true, nombre, tipo: tipoDe(clave), color, color2: null, patron: 'liso', ocasiones, abrigo, ajuste: null };
};

/** Talla que más se repite en la ropa de ese tipo. */
function tallaUsual(mias, tipo) {
  const cuenta = {};
  for (const p of mias) if (p.tipo === tipo && p.talla) cuenta[p.talla] = (cuenta[p.talla] ?? 0) + 1;
  return Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

export function recomendar(prendas, descartes = []) {
  const mias = propias(prendas);
  const probar = (clave, situaciones) => {
    const colores = BASICOS[clave].colores
      .map((color) => ({ color, prenda: virtual(clave, color) }))
      .filter((x) => !parecidas(mias, x.prenda).length)
      .map((x) => ({ ...x, ...ganancia(mias, x.prenda, situaciones) }))
      .sort((a, b) => b.puntos - a.puntos);
    const mejor = colores[0];
    if (!mejor || (!mejor.outfits && !mejor.huecos.length)) return null;
    return {
      clave, ...mejor, nombre: BASICOS[clave].nombre, consejo: BASICOS[clave].consejo, talla: tallaUsual(mias, tipoDe(clave)),
      otros: colores.slice(1, 3).filter((c) => c.puntos >= mejor.puntos * 0.7).map((c) => c.color),
    };
  };
  const lista = (claves, situaciones, n) => claves.filter((c) => !descartes.includes(c) && tipoDe(c)).map((c) => probar(c, situaciones))
    .filter(Boolean).sort((a, b) => b.puntos - a.puntos).slice(0, n);
  const claves = Object.keys(BASICOS), capas = mias.filter((p) => parteDe(p) === 'capa').length;
  return {
    calor: lista(claves.filter((c) => !DE_FRIO.has(c)), conFaltas(mias, SITUACIONES), 5),
    frio: capas < 3 ? lista([...DE_FRIO], conFaltas(mias, FRIAS), 2) : [],
    propias: mias.length,
  };
}

/** Opinión sobre una prenda vista en la tienda. */
export function evaluar(prendas, nueva) {
  const mias = propias(prendas);
  const g = ganancia(mias, nueva, conFaltas(mias, [...SITUACIONES, ...FRIAS, { ocasion: 'formal', clima: 'calor', peso: 1 }]));
  const iguales = parecidas(mias, nueva);
  const veredicto = iguales.length ? 'repetida' : g.outfits >= 3 || g.huecos.length ? 'si' : g.outfits ? 'quiza' : 'no';
  return { ...g, iguales, veredicto };
}

export const nombreColor = (c) => COLORES[c].nombre.toLowerCase();
export const nombresOcasion = (l) => [...new Set(l)].map((o) => OCASIONES[o].toLowerCase());
export const nombrePrenda = (p) => p.nombre ?? TIPOS[p.tipo]?.nombre ?? 'Prenda';
