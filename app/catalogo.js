// Opciones que se pueden elegir para cada prenda. Las claves se guardan en la
// base de datos y en las copias: se pueden agregar, pero no renombrar.
export const TIPOS = {
  camiseta: { nombre: 'Camiseta', grupo: 'arriba' },
  camisa: { nombre: 'Camisa', grupo: 'arriba' },
  polo: { nombre: 'Polo', grupo: 'arriba' },
  blusa: { nombre: 'Blusa', grupo: 'arriba' },
  buzo: { nombre: 'Buzo', grupo: 'capa' },
  sueter: { nombre: 'Suéter', grupo: 'capa' },
  chaqueta: { nombre: 'Chaqueta', grupo: 'capa' },
  blazer: { nombre: 'Blazer', grupo: 'capa' },
  jean: { nombre: 'Jean', grupo: 'abajo' },
  pantalon: { nombre: 'Pantalón', grupo: 'abajo' },
  jogger: { nombre: 'Pantalón deportivo', grupo: 'abajo' },
  pantaloneta: { nombre: 'Pantaloneta', grupo: 'abajo' },
  falda: { nombre: 'Falda', grupo: 'abajo' },
  vestido: { nombre: 'Vestido', grupo: 'completo' },
  tenis: { nombre: 'Tenis', grupo: 'zapatos' },
  zapatos: { nombre: 'Zapatos', grupo: 'zapatos' },
  botas: { nombre: 'Botas', grupo: 'zapatos' },
  sandalias: { nombre: 'Sandalias', grupo: 'zapatos' },
  gorra: { nombre: 'Gorra', grupo: 'accesorio' },
  accesorio: { nombre: 'Accesorio', grupo: 'accesorio' },
};

export const COLORES = {
  negro: { nombre: 'Negro', hex: '#1b1b1d' },
  gris: { nombre: 'Gris', hex: '#8b8d90' },
  blanco: { nombre: 'Blanco', hex: '#f4f4f2' },
  beige: { nombre: 'Beige', hex: '#d3c0a0' },
  cafe: { nombre: 'Café', hex: '#6f4a30' },
  azul_oscuro: { nombre: 'Azul oscuro', hex: '#1f2f56' },
  azul: { nombre: 'Azul', hex: '#2f62b5' },
  azul_claro: { nombre: 'Azul claro', hex: '#9dc0e2' },
  verde: { nombre: 'Verde', hex: '#2f7d4c' },
  oliva: { nombre: 'Verde oliva', hex: '#666b3c' },
  amarillo: { nombre: 'Amarillo', hex: '#eac544' },
  naranja: { nombre: 'Naranja', hex: '#e07a2c' },
  rojo: { nombre: 'Rojo', hex: '#c42b2f' },
  vino: { nombre: 'Vino', hex: '#651f30' },
  rosado: { nombre: 'Rosado', hex: '#e7a4b6' },
  morado: { nombre: 'Morado', hex: '#6d4596' },
};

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
const LABS = Object.entries(COLORES).map(([clave, { hex }]) => [
  clave, lab(...[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16))),
]);

export function colorCercano(r, g, b) {
  const [L, A, B] = lab(r, g, b);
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
  const cuenta = {};
  let total = 0;
  for (let i = 0; i < rgba.length; i += 4) {
    if (rgba[i + 3] < 230) continue;
    const c = colorCercano(rgba[i], rgba[i + 1], rgba[i + 2]);
    cuenta[c] = (cuenta[c] || 0) + 1;
    total++;
  }
  const orden = Object.entries(cuenta).sort((a, b) => b[1] - a[1]);
  return {
    color: orden[0]?.[0] ?? null,
    color2: orden[1] && orden[1][1] / total > 0.25 ? orden[1][0] : null,
  };
}
