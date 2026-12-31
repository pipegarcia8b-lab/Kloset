// Arma y califica outfits con reglas, sin internet. No toca la pantalla.
import { TIPOS, COLORES } from './catalogo.js';

export const CLIMAS = { calor: 'Calor', frio: 'Frío' };
export const PARTES = { arriba: 'parte de arriba', abajo: 'parte de abajo', zapatos: 'zapatos', capa: 'chaqueta o buzo', completo: 'vestido', accesorio: 'accesorio' };
/** Desde este puntaje un outfit se considera bueno. */
export const BUENO = 5;

const NEUTROS = new Set(['negro', 'gris', 'blanco', 'beige', 'cafe', 'azul_oscuro', 'dorado', 'plateado']);
const FAMILIA = { azul_claro: 'azul', azul: 'azul', verde: 'verde', oliva: 'verde', rojo: 'rojo', vino: 'rojo', rosado: 'rojo', amarillo: 'naranja', naranja: 'naranja', morado: 'morado', fucsia: 'rojo', turquesa: 'verde' };
const CLAROS = new Set(['blanco', 'beige', 'azul_claro', 'amarillo', 'rosado']);
const nivel = (p) => TIPOS[p.tipo].nivel;
const deportiva = (o) => o === 'gimnasio' || o === 'deporte';

export const parteDe = (p) => TIPOS[p.tipo]?.grupo;
export const completa = (p) => !p.borrador && !!TIPOS[p.tipo] && !!COLORES[p.color];
export const familiaColor = (c) => FAMILIA[c] ?? c;

/** Colores que resaltan, sin repetir familia. El jean azul cuenta como neutro. */
function fuertes(piezas) {
  const vistos = new Map();
  for (const p of piezas) {
    if (p.tipo === 'jean') continue;
    for (const c of [p.color, p.color2]) if (c && !NEUTROS.has(c) && !vistos.has(FAMILIA[c])) vistos.set(FAMILIA[c], c);
  }
  return [...vistos.values()];
}

export function calificar(piezas, { ocasion, clima }) {
  let s = 5;
  const n = fuertes(piezas).length;
  s += n === 0 ? 1 : n === 1 ? 2 : n === 2 ? -1.5 : -5;
  if (piezas.filter((p) => p.patron && p.patron !== 'liso').length > 1) s -= 4;

  const de = (g) => piezas.find((p) => parteDe(p) === g);
  const arriba = de('arriba'), abajo = de('abajo');
  if (arriba && abajo) {
    if (arriba.color === abajo.color) s -= arriba.color === 'negro' ? 0.5 : 2;
    else if (CLAROS.has(arriba.color) !== CLAROS.has(abajo.color)) s += 0.5;
  }

  const niveles = piezas.filter((p) => parteDe(p) !== 'accesorio').map((p) => nivel(p));
  s -= 2 * Math.max(0, Math.max(...niveles) - Math.min(...niveles) - 1);
  if (ocasion === 'formal') s += niveles.reduce((a, b) => a + b, 0) / niveles.length - 1.5;
  for (const p of piezas) {
    if (deportiva(ocasion)) {
      if (nivel(p) > 1) s -= 4;
      if (p.tipo === 'sandalias') s -= 6;
    } else if (p.ajuste === 'ajustada') s -= 0.5;
    if (ocasion === 'trabajo' && p.tipo === 'sandalias') s -= 1;
    if (clima === 'calor') s += p.abrigo === 'fresca' ? 0.5 : p.abrigo === 'abrigada' ? -3 : 0;
    else s += p.abrigo === 'abrigada' ? 0.5 : p.abrigo === 'fresca' ? -0.25 : 0;
  }
  return s;
}

function sirve(p, parte, { ocasion, clima }) {
  if (ocasion && !p.ocasiones.includes(ocasion)) return false;
  if (clima === 'calor') return p.abrigo !== 'abrigada';
  if (!deportiva(ocasion) && (TIPOS[p.tipo].corta || (parte === 'abajo' && p.abrigo === 'fresca'))) return false;
  return true;
}

/**
 * Todas las combinaciones posibles.
 * pedido: { ocasion, clima, fijas: { parte: [prendas] }, excluir: (p) => bool, color: [claves] }
 * Las prendas fijas siempre entran, aunque no sean de esa ocasión o clima.
 */
export function combinar(prendas, pedido) {
  const { ocasion, clima, fijas = {}, excluir, color } = pedido;
  const hay = (parte) => fijas[parte] ?? prendas.filter((p) => parteDe(p) === parte && sirve(p, parte, pedido) && !excluir?.(p));
  const fija = new Set(Object.values(fijas).flat().map((p) => p.id));
  const usaCapa = !!fijas.capa || (clima === 'frio' && !deportiva(ocasion));
  const capas = usaCapa ? hay('capa') : [];
  const [arribas, abajos, zapatos, completos] = ['arriba', 'abajo', 'zapatos', 'completo'].map(hay);

  const cuerpos = [];
  if (!fijas.completo) for (const a of arribas) for (const b of abajos) cuerpos.push([a, b]);
  if (!fijas.arriba && !fijas.abajo) for (const c of completos) cuerpos.push([c]);

  const vaCon = (piezas) => {
    // Sin ocasión elegida, las prendas deben compartir al menos una.
    if (ocasion) return true;
    const libres = piezas.filter((p) => !fija.has(p.id));
    return !libres.length || libres[0].ocasiones.some((o) => libres.every((p) => p.ocasiones.includes(o)));
  };
  const lista = [];
  for (const cuerpo of cuerpos) {
    for (const z of zapatos.length ? zapatos : [null]) {
      const base = z ? [...cuerpo, z] : cuerpo;
      if (!vaCon(base)) continue;
      let mejor = null;
      for (const c of capas) {
        const piezas = [...base, c];
        if (!vaCon(piezas)) continue;
        const puntos = calificar(piezas, pedido);
        if (!mejor || puntos > mejor.puntos) mejor = { piezas, puntos };
      }
      mejor ??= { piezas: base, puntos: calificar(base, pedido) };
      if (color && !mejor.piezas.some((p) => color.includes(p.color) || color.includes(p.color2))) continue;
      lista.push({ piezas: mejor.piezas, puntos: mejor.puntos });
    }
  }
  const faltan = [];
  if (!completos.length || fijas.arriba || fijas.abajo) {
    if (!arribas.length) faltan.push('arriba');
    if (!abajos.length) faltan.push('abajo');
  }
  if (!zapatos.length) faltan.push('zapatos');
  if (usaCapa && !capas.length) faltan.push('capa');
  return { lista, faltan };
}

export const claveDe = (piezas) => piezas.map((p) => p.id ?? p).sort().join('|');

/** Número fijo entre 0 y 1 para un texto: cambia el orden cada día, no en cada toque. */
function azar(texto) {
  let x = 2166136261;
  for (let i = 0; i < texto.length; i++) x = Math.imul(x ^ texto.charCodeAt(i), 16777619);
  x = Math.imul(x ^ (x >>> 15), 2246822507);
  return ((x ^ (x >>> 13)) >>> 0) / 4294967296;
}

// Qué accesorio suma más. Las gafas van con el calor.
const GUSTO = { reloj: 3, gafas: 2.5, pulsera: 2, collar: 1.5 };

/** Hasta tres accesorios que acompañan un outfit, uno de cada tipo. */
export function acompanar(piezas, prendas, { ocasion, clima, fijas = {}, excluir }, veces = new Map()) {
  const pedidos = fijas.accesorio ?? [], ids = new Set(pedidos.map((p) => p.id));
  const caben = pedidos.length ? pedidos : prendas.filter((p) => parteDe(p) === 'accesorio' && !excluir?.(p));
  const comunes = piezas[0].ocasiones.filter((o) => piezas.every((p) => p.ocasiones.includes(o)));
  const antes = fuertes(piezas), formal = Math.max(...piezas.map(nivel)) >= 2.5 || ocasion === 'formal';
  const metal = (l) => l.find((p) => p.color === 'dorado' || p.color === 'plateado')?.color;
  const opciones = caben.map((p) => {
    if (ids.has(p.id)) return { p, v: 10 - (veces.get(p.id) ?? 0) };
    if (ocasion ? !p.ocasiones.includes(ocasion) : !p.ocasiones.some((o) => comunes.includes(o))) return null;
    if ((p.tipo === 'gafas' && clima === 'frio') || (p.tipo === 'gorra' && formal)) return null;
    // Un accesorio no debe meter un color fuerte más si ya hay uno.
    if (antes.length && fuertes([...piezas, p]).length > antes.length) return null;
    return { p, v: (GUSTO[p.tipo] ?? 1) - 0.7 * (veces.get(p.id) ?? 0) };
  }).filter(Boolean).sort((a, b) => b.v - a.v);
  const salen = [], tipos = new Set();
  for (const { p } of opciones) {
    if (salen.length === 3) break;
    if (tipos.has(p.tipo)) continue;
    const m = metal(salen);
    if (!ids.has(p.id) && m && metal([p]) && metal([p]) !== m) continue; // no mezcla dorado con plateado
    tipos.add(p.tipo);
    salen.push(p);
  }
  return salen;
}

/** Los mejores outfits, variados: baja el puntaje de las prendas ya mostradas. */
export function armar(prendas, pedido, { cuantos = 24, semilla = '' } = {}) {
  const { lista, faltan } = combinar(prendas, pedido);
  let quedan = lista.filter((o) => o.puntos >= BUENO);
  if (!quedan.length) quedan = lista.sort((a, b) => b.puntos - a.puntos).slice(0, 4);
  quedan.forEach((o) => { o.orden = o.puntos + azar(semilla + claveDe(o.piezas)); });
  const veces = new Map(), salen = [];
  while (salen.length < cuantos && quedan.length) {
    let mejor = -Infinity, cual = 0;
    quedan.forEach((o, i) => {
      const v = o.orden - 1.2 * o.piezas.reduce((t, p) => t + (veces.get(p.id) ?? 0), 0);
      if (v > mejor) { mejor = v; cual = i; }
    });
    const [o] = quedan.splice(cual, 1);
    o.piezas = [...o.piezas, ...acompanar(o.piezas, prendas, pedido, veces)];
    for (const p of o.piezas) veces.set(p.id, (veces.get(p.id) ?? 0) + 1);
    salen.push(o);
  }
  return { lista: salen, faltan, total: lista.length };
}

/** Otras prendas para cambiar una pieza, de la que mejor queda a la que menos. */
export function alternativas(prendas, piezas, vieja, pedido) {
  const parte = parteDe(vieja), resto = piezas.filter((p) => p !== vieja);
  return prendas
    .filter((p) => parteDe(p) === parte && !piezas.includes(p) && !pedido.excluir?.(p))
    .map((p) => ({ p, v: calificar([...resto, p], pedido) - (sirve(p, parte, pedido) ? 0 : 6) }))
    .sort((a, b) => b.v - a.v).map((x) => x.p);
}

export function razon(piezas) {
  const f = fuertes(piezas).map((c) => COLORES[c].nombre.toLowerCase());
  const patron = piezas.find((p) => p.patron && p.patron !== 'liso');
  if (f.length > 2) return 'Varios colores fuertes: es una mezcla atrevida.';
  if (f.length === 2) return `Junta ${f[0]} con ${f[1]}: llama la atención.`;
  if (patron) return `Un solo estampado, en ${TIPOS[patron.tipo].nombre.toLowerCase()}, y lo demás liso.`;
  if (f.length) return `El ${f[0]} resalta y lo demás es neutro.`;
  return 'Todo en tonos neutros, fácil de combinar.';
}
