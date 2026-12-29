// Entiende pedidos escritos, como «algo para salir con el jean azul». No es una
// IA: reconoce palabras de ropa, color, ocasión y clima.
import { TIPOS, COLORES, OCASIONES } from './catalogo.js';
import { CLIMAS, parteDe } from './outfits.js';

const TIPO = [
  [['jogger'], /^(pantalon(es)? deportivos?|sudaderas?|joggers?)/],
  [['camiseta'], /^(camisetas?|franelas?)/], [['camisa'], /^camisas?/], [['polo'], /^polos?/], [['blusa'], /^blusas?/],
  [['buzo', 'sueter'], /^(buzos?|sacos?|sueter(es)?|hoodies?)/], [['chaqueta'], /^(chaquetas?|chompas?)/], [['blazer'], /^blazers?/],
  [['jean'], /^(jean(s|es)?|bluyin(es)?)/], [['pantaloneta'], /^(pantalonetas?|bermudas?|shorts?)/], [['pantalon', 'jean'], /^pantalon(es)?/],
  [['falda'], /^faldas?/], [['vestido'], /^vestidos?/], [['tenis'], /^(tenis|zapatillas?|guayos)/], [['zapatos', 'tenis', 'botas'], /^zapatos?/],
  [['botas'], /^botas?/], [['sandalias'], /^(sandalias?|chanclas?)/], [['gorra'], /^(gorras?|cachuchas?)/], [['reloj'], /^reloj(es)?/], [['collar'], /^(collar(es)?|cadenas?)/], [['pulsera'], /^(pulseras?|manillas?)/],
  [['gafas'], /^(gafas|lentes|anteojos)/], [['accesorio'], /^accesorios?/],
];
const COLOR = [
  [['azul_oscuro'], /^azul(es)? (oscur[oa]s?|marino)/], [['azul_claro'], /^(azul(es)? clar[oa]s?|celestes?)/], [['azul', 'azul_oscuro', 'azul_claro'], /^azul(es)?/],
  [['oliva'], /^(verdes? (oliva|militar)|oliva)/], [['verde', 'oliva'], /^verdes?/], [['negro'], /^negr[oa]s?/], [['gris'], /^gris(es)?/],
  [['blanco'], /^blanc[oa]s?/], [['beige'], /^(beige|crema|hueso)/], [['cafe'], /^(cafes?|marron(es)?)/], [['amarillo'], /^amarill[oa]s?/],
  [['naranja'], /^naranjas?/], [['vino'], /^(vinotinto|vino)/], [['rojo'], /^roj[oa]s?/], [['rosado'], /^(rosad[oa]s?|rosas?)/], [['fucsia'], /^fucsias?/], [['turquesa'], /^(turquesas?|aguamarina)/], [['morado'], /^morad[oa]s?/],
  [['dorado'], /^(dorad[oa]s?|oro)/], [['plateado'], /^(platead[oa]s?|plata)/],
];
const OCASION = [
  ['gimnasio', /^(gimnasio|gym|entrenar|entreno|pesas|ejercicio)/], ['deporte', /^(deportes?|futbol|partido|cancha|correr|trotar|jugar|microfutbol)/],
  ['formal', /^(matrimonio|boda|grados?|formal(es)?|elegante|entrevista|ceremonia)/], ['trabajo', /^(trabajo|trabajar|oficina|reunion)/],
  ['tranquilo', /^(salir|salida|plan(es)?|cita|novi[oa]|amig[oa]s|familia|cine|comer|almuerzo|cena|fiesta|rumba|paseo|centro comercial|tranquil[oa])/],
];
const CLIMA = [
  ['frio', /^(frio|lluvia|lloviendo|bogota|tunja|pasto|manizales|zipaquira|chia)/],
  ['calor', /^(calor|caliente|piscina|playa|girardot|melgar|ibague|cali|neiva|cartagena|barranquilla|santa marta)/],
];
const NO = /^(sin|no|nada de|menos|excepto)/, CORTE = /^(con|pero|y|para)/;
const fin = (re) => new RegExp(re.source + '(?![a-z0-9])');
for (const l of [TIPO, COLOR, OCASION, CLIMA]) for (const x of l) x[1] = fin(x[1]);

const limpio = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();

/** Nombres de las categorías de la persona, primero los más largos, y luego los sinónimos. */
function tiposAhora() {
  const propios = Object.entries(TIPOS).map(([k, t]) => [k, limpio(t.nombre)]).filter(([, n]) => n).sort((a, b) => b[1].length - a[1].length).map(([k, n]) => {
    const sinonimos = TIPO.find((x) => x[1].exec(n)?.[0] === n)?.[0].filter((y) => TIPOS[y]) ?? [];
    return [[...new Set([k, ...sinonimos])], fin(new RegExp('^' + n.replace(/(es|s)$/, '') + '(es|s)?'))];
  });
  return [...propios, ...TIPO];
}

export function entender(texto) {
  let t = limpio(texto);
  const tipos = tiposAhora();
  const r = { ocasion: null, clima: null, prendas: [], color: null, sinTipos: [], sinColores: [] };
  let ultima = null, niega = false;
  while (t) {
    const busca = (l) => { const x = l.find((y) => y[1].test(t)); return x && [x[0], t.match(x[1])[0]]; };
    let m, largo = null;
    if ((m = t.match(fin(NO)))) { niega = true; largo = m[0]; } else if ((m = busca(tipos))) {
      if (niega) r.sinTipos.push(...m[0]); else r.prendas.push(ultima = { tipos: m[0], colores: [], texto: m[1] });
      niega = false; largo = m[1];
    } else if ((m = busca(COLOR))) {
      if (niega) r.sinColores.push(...m[0]);
      else if (ultima) { ultima.colores.push(...m[0]); ultima.texto += ' ' + m[1]; } else (r.color ??= []).push(...m[0]);
      niega = false; largo = m[1];
    } else if ((m = busca(OCASION))) { r.ocasion ??= m[0]; largo = m[1]; } else if ((m = busca(CLIMA))) { r.clima ??= m[0]; largo = m[1]; } else if ((m = t.match(fin(CORTE)))) { niega = false; largo = m[0]; }
    t = largo ? t.slice(largo.length).trim() : t.replace(/^\S+\s*/, '');
  }
  r.algo = !!(r.ocasion || r.clima || r.prendas.length || r.color || r.sinTipos.length || r.sinColores.length);
  return r;
}

/** Convierte lo entendido en prendas reales del clóset. */
export function aPedido(r, prendas) {
  const fijas = {}, noHay = [];
  // «Accesorio» a secas vale por todos ellos.
  const esDe = (l, p) => l.includes(p.tipo) || (l.includes('accesorio') && parteDe(p) === 'accesorio');
  for (const q of r.prendas) {
    const van = prendas.filter((p) => esDe(q.tipos, p) && (!q.colores.length || q.colores.includes(p.color) || q.colores.includes(p.color2)));
    if (!van.length) { noHay.push(q.texto); continue; }
    const parte = parteDe(van[0]);
    fijas[parte] = [...new Set([...(fijas[parte] ?? []), ...van])];
  }
  const excluir = r.sinTipos.length || r.sinColores.length ? (p) => esDe(r.sinTipos, p) || r.sinColores.includes(p.color) : null;
  return { fijas, noHay, excluir, color: r.color };
}

export function resumen(r) {
  const nombres = (l, d) => [...new Set(l.filter((k) => d[k]).map((k) => (d[k].nombre ?? d[k]).toLowerCase()))].join(' o ');
  return [
    ...r.prendas.map((q) => 'con ' + q.texto), r.color && 'algo ' + nombres(r.color.slice(0, 1), COLORES),
    r.sinTipos.length && 'sin ' + nombres(r.sinTipos, TIPOS), r.sinColores.length && 'sin ' + nombres(r.sinColores.slice(0, 1), COLORES),
    r.ocasion && OCASIONES[r.ocasion].toLowerCase(), r.clima && CLIMAS[r.clima].toLowerCase(),
  ].filter(Boolean).join(', ');
}
