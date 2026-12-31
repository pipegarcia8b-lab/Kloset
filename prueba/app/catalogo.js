// Opciones que se pueden elegir para cada prenda. Las claves se guardan en la
// base de datos y en las copias: se pueden agregar, pero no renombrar.
// nivel: qué tan arreglada se ve, de deportiva (0) a formal (3). corta: no es para el frío.
const TIPOS_BASE = {
  camiseta: { nombre: 'Camiseta', grupo: 'arriba', nivel: 1 },
  camisa: { nombre: 'Camisa', grupo: 'arriba', nivel: 2 },
  polo: { nombre: 'Polo', grupo: 'arriba', nivel: 2 },
  blusa: { nombre: 'Blusa', grupo: 'arriba', nivel: 2 },
  buzo: { nombre: 'Buzo', grupo: 'capa', nivel: 1 },
  sueter: { nombre: 'Suéter', grupo: 'capa', nivel: 2 },
  chaqueta: { nombre: 'Chaqueta', grupo: 'capa', nivel: 1.5 },
  blazer: { nombre: 'Blazer', grupo: 'capa', nivel: 3 },
  jean: { nombre: 'Jean', grupo: 'abajo', nivel: 1.5 },
  pantalon: { nombre: 'Pantalón', grupo: 'abajo', nivel: 2 },
  jogger: { nombre: 'Pantalón deportivo', grupo: 'abajo', nivel: 0.5 },
  pantaloneta: { nombre: 'Pantaloneta', grupo: 'abajo', nivel: 1, corta: true },
  falda: { nombre: 'Falda', grupo: 'abajo', nivel: 2, corta: true },
  vestido: { nombre: 'Vestido', grupo: 'completo', nivel: 2 },
  tenis: { nombre: 'Tenis', grupo: 'zapatos', nivel: 1 },
  zapatos: { nombre: 'Zapatos', grupo: 'zapatos', nivel: 2.5 },
  botas: { nombre: 'Botas', grupo: 'zapatos', nivel: 2 },
  sandalias: { nombre: 'Sandalias', grupo: 'zapatos', nivel: 1, corta: true },
  gorra: { nombre: 'Gorra', grupo: 'accesorio', nivel: 1 },
  reloj: { nombre: 'Reloj', grupo: 'accesorio', nivel: 1.5 },
  collar: { nombre: 'Collar', grupo: 'accesorio', nivel: 1 },
  pulsera: { nombre: 'Pulsera', grupo: 'accesorio', nivel: 1 },
  gafas: { nombre: 'Gafas', grupo: 'accesorio', nivel: 1 },
  accesorio: { nombre: 'Otro accesorio', grupo: 'accesorio', nivel: 1.5 },
};
export const GRUPOS = { arriba: 'Parte de arriba', abajo: 'Parte de abajo', zapatos: 'Zapatos', capa: 'Chaqueta o buzo', completo: 'Vestido', accesorio: 'Accesorio' };
export const ESTILOS = { deportiva: 'Deportiva', casual: 'Casual', arreglada: 'Arreglada' };
const NIVEL = { deportiva: 0.5, casual: 1.5, arreglada: 2.5 };
export const estiloDe = (t) => (t.nivel < 1 ? 'deportiva' : t.nivel < 2 ? 'casual' : 'arreglada');

/** Categorías en uso. La persona puede cambiarlas; ponerTipos las actualiza aquí mismo. */
export const TIPOS = { ...TIPOS_BASE };
const CLAVE = /^[a-z][a-z0-9_]{0,40}$/;
const sencillo = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();

/** Revisa categorías que vienen de la base de datos o de una copia. */
export function tiposLimpios(d) {
  const r = {};
  for (const [k, t] of Object.entries(d && typeof d === 'object' ? d : {})) {
    if (!CLAVE.test(k) || typeof t?.nombre !== 'string' || !t.nombre.trim() || !Object.hasOwn(GRUPOS, t.grupo)) continue;
    r[k] = { nombre: t.nombre.trim().slice(0, 30), grupo: t.grupo, nivel: t.nivel >= 0 && t.nivel <= 3 ? t.nivel : 1.5, ...(t.corta === true && { corta: true }) };
  }
  return r;
}
export function ponerTipos(d) {
  const r = tiposLimpios(d);
  if (!Object.keys(r).length) return;
  for (const k of Object.keys(TIPOS)) delete TIPOS[k];
  Object.assign(TIPOS, r);
}
/** Categorías guardadas antes de que existieran estos accesorios: los suma, sin repetir nombres. */
export function conAccesoriosNuevos(d) {
  const r = tiposLimpios(d), nombres = new Set(Object.values(r).map((t) => sencillo(t.nombre).replace(/(es|s)$/, '')));
  for (const k of ['reloj', 'collar', 'pulsera', 'gafas']) if (!r[k] && !nombres.has(sencillo(TIPOS_BASE[k].nombre).replace(/(es|s)$/, ''))) r[k] = TIPOS_BASE[k];
  return r;
}
/** Categorías con una más, o con una cambiada si se da su clave. */
export function conTipo(clave, { nombre, grupo, estilo }) {
  const antes = TIPOS[clave];
  // Si vuelve a crear una original que había borrado, recupera su clave.
  clave ??= Object.keys(TIPOS_BASE).find((k) => !TIPOS[k] && sencillo(TIPOS_BASE[k].nombre) === sencillo(nombre)) ?? 't_' + crypto.randomUUID().slice(0, 8);
  const base = antes ?? TIPOS_BASE[clave];
  const nivel = base && estiloDe(base) === estilo ? base.nivel : NIVEL[estilo];
  return { clave, tipos: { ...TIPOS, [clave]: { nombre, grupo, nivel, ...(base?.corta && base.grupo === grupo && { corta: true }) } } };
}
export const nombreRepetido = (nombre, menos) => Object.entries(TIPOS).some(([k, t]) => k !== menos && sencillo(t.nombre) === sencillo(nombre));

export const COLORES = {
  negro: { nombre: 'Negro', hex: '#1b1b1d' },
  gris: { nombre: 'Gris', hex: '#8b8d90' },
  blanco: { nombre: 'Blanco', hex: '#f4f4f2' },
  beige: { nombre: 'Beige', hex: '#d3c0a0' },
  cafe: { nombre: 'Café', hex: '#6f4a30' },
  azul_oscuro: { nombre: 'Azul oscuro', hex: '#1f2f56' },
  azul: { nombre: 'Azul', hex: '#2f62b5' },
  azul_claro: { nombre: 'Azul claro', hex: '#9dc0e2' },
  turquesa: { nombre: 'Turquesa', hex: '#2a9d9f' },
  verde: { nombre: 'Verde', hex: '#2f7d4c' },
  oliva: { nombre: 'Verde oliva', hex: '#666b3c' },
  amarillo: { nombre: 'Amarillo', hex: '#eac544' },
  naranja: { nombre: 'Naranja', hex: '#e07a2c' },
  rojo: { nombre: 'Rojo', hex: '#c42b2f' },
  vino: { nombre: 'Vino', hex: '#651f30' },
  rosado: { nombre: 'Rosado', hex: '#e7a4b6' },
  fucsia: { nombre: 'Fucsia', hex: '#c2267f' },
  morado: { nombre: 'Morado', hex: '#6d4596' },
  dorado: { nombre: 'Dorado', hex: '#c9a24b' },
  plateado: { nombre: 'Plateado', hex: '#b9bdc4' },
};

const METALES = ['dorado', 'plateado'];
export const esAccesorio = (p) => TIPOS[p.tipo]?.grupo === 'accesorio';
/** Los metales solo se ofrecen en accesorios, y ahí van primero. */
export function coloresPara(p) {
  const claves = Object.keys(COLORES), orden = esAccesorio(p) ? [...METALES, ...claves.filter((k) => !METALES.includes(k))] : claves.filter((k) => !METALES.includes(k) || k === p.color);
  return Object.fromEntries(orden.map((k) => [k, COLORES[k]]));
}
/** En una foto el metal se ve gris o amarillo: en joyas y relojes se propone como metal. */
export function colorDeJoya(p) {
  if (!['reloj', 'collar', 'pulsera'].includes(p.tipo)) return p.color;
  return { gris: 'plateado', amarillo: 'dorado', beige: 'dorado' }[p.color] ?? p.color;
}

export const PATRONES = { liso: 'Liso', rayas: 'Rayas', cuadros: 'Cuadros', estampado: 'Estampado' };
export const OCASIONES = {
  trabajo: 'Trabajo casual', gimnasio: 'Gimnasio', deporte: 'Deporte', tranquilo: 'Plan tranquilo', formal: 'Evento formal',
};
// Etiquetas de la primera versión, para prendas y copias que ya las tengan.
const OCASIONES_VIEJAS = { diario: 'tranquilo', salida: 'tranquilo', casa: 'tranquilo', estudio: 'trabajo' };
export function ocasionesAlDia(lista) {
  return [...new Set((Array.isArray(lista) ? lista : []).map((o) => (Object.hasOwn(OCASIONES_VIEJAS, o) ? OCASIONES_VIEJAS[o] : o)))]
    .filter((o) => Object.hasOwn(OCASIONES, o));
}
export const ABRIGO = { fresca: 'Fresca', media: 'Media', abrigada: 'Abrigada' };
export const AJUSTE = { ajustada: 'Ajustada', regular: 'Regular', holgada: 'Holgada' };
export const ESTADOS = { disponible: 'Disponible', lavando: 'Lavando', archivada: 'Archivada' };

export const MODELO = { archivo: 'modelos/rapido.onnx', bytes: 4574861, lado: 320 };

function lab(r, g, b) {
  const l = (v) => ((v /= 255) > 0.04045 ? ((v + 0.055) / 1.055) ** 2.4 : v / 12.92);
  const [R, G, B] = [l(r), l(g), l(b)];
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const x = f((0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047);
  const y = f(0.2126 * R + 0.7152 * G + 0.0722 * B);
  const z = f((0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
const LABS = Object.entries(COLORES).filter(([k]) => !METALES.includes(k)).map(([clave, { hex }]) => [
  clave, lab(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))),
]).concat([
  // Tonos que la tela real toma en las fotos: azul casi negro, azul de jean, lila y celeste apagado.
  ['azul_oscuro', [16, -1, -10]], ['azul', [45, -2, -22]], ['morado', [48, 22, -17]], ['azul_claro', [70, -5, -10]],
]);

function colorCercano([L, A, B]) {
  let mejor = 'gris', dist = Infinity;
  for (const [clave, c] of LABS) {
    // El tono pesa más que la luz, porque las arrugas y la sombra cambian la luz.
    const d = 0.6 * (L - c[0]) ** 2 + (A - c[1]) ** 2 + (B - c[2]) ** 2;
    if (d < dist) { dist = d; mejor = clave; }
  }
  return mejor;
}

/** Color principal y secundario de los píxeles RGBA opacos. */
export function coloresDe(rgba) {
  const grupos = new Map(); // clave -> [píxeles, suma L, suma a, suma b]
  let total = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 230) continue;
    const v = lab(rgba[i], rgba[i + 1], rgba[i + 2]), clave = colorCercano(v);
    if (!grupos.has(clave)) grupos.set(clave, [0, 0, 0, 0]);
    const g = grupos.get(clave);
    g[0]++;
    v.forEach((x, k) => { g[k + 1] += x; });
    total++;
  }
  const orden = [...grupos].sort((a, b) => b[1][0] - a[1][0]);
  const media = (g) => g.slice(1).map((x) => x / g[0]);
  // Dos tonos muy cercanos son luz y sombra de la misma tela, no dos colores.
  const otro = orden.slice(1).find(([, g]) => g[0] / total > 0.25 && Math.hypot(...media(g).map((x, k) => x - media(orden[0][1])[k])) > 32);
  return { color: orden[0]?.[0] ?? null, color2: otro?.[0] ?? null };
}
