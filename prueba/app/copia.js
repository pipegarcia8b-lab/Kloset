// Copia de seguridad: un solo archivo de texto, una línea JSON por prenda con
// su foto adentro. Es .txt porque Android deja compartir .txt a Drive, y .zip no.
import { TIPOS, tiposLimpios, COLORES, PATRONES, OCASIONES, ocasionesAlDia, ABRIGO, AJUSTE, ESTADOS } from './catalogo.js';
import { CLIMAS } from './outfits.js';
import { linkLimpio } from './vista-deseos.js';

const aDataUrl = (b) => new Promise((ok, mal) => {
  const l = new FileReader();
  l.onload = () => ok(l.result);
  l.onerror = () => mal(l.error);
  l.readAsDataURL(b);
});

export async function crearCopia(prendas, leerFoto, outfits = [], deseos = []) {
  const fecha = new Date().toISOString();
  // Los deseos van en la primera línea: así las versiones anteriores aún leen la copia.
  const conFotos = [];
  for (const d of deseos) {
    const f = d.conFoto ? await leerFoto(d.id) : null;
    conFotos.push({ ...d, conFoto: !!f?.recorte, imagen: f?.recorte ? await aDataUrl(f.recorte) : null });
  }
  const partes = [JSON.stringify({ app: 'kloset', formato: 1, fecha, prendas: prendas.length, outfits, tipos: TIPOS, deseos: conFotos }) + '\n'];
  for (const p of prendas) {
    const f = await leerFoto(p.id);
    const foto = f?.recorte ?? f?.original;
    if (!foto) throw new Error('sin foto');
    partes.push(new Blob([JSON.stringify({ ...p, imagen: await aDataUrl(foto) }) + '\n']));
  }
  const d = new Date();
  const dia = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  return new File(partes, `kloset-prueba-copia-${dia}.txt`, { type: 'text/plain' });
}

const una = (v, opciones, siNo = null) => (typeof v === 'string' && Object.hasOwn(opciones, v) ? v : siNo);
const texto = (v) => (typeof v === 'string' ? v.slice(0, 60) : '');
const numero = (v) => (Number.isFinite(v) && v >= 0 ? v : null);

function aFoto(imagen) {
  const m = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(imagen ?? '');
  return m && new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] });
}

function deseoLimpio(d, tipos) {
  if (typeof d?.id !== 'string' || !/^deseo-[\w-]{8,64}$/.test(d.id) || typeof d.nombre !== 'string' || !d.nombre.trim()) return null;
  const imagen = aFoto(d.imagen);
  return {
    deseo: {
      id: d.id, creado: numero(d.creado) ?? Date.now(), nombre: d.nombre.slice(0, 80), link: linkLimpio(d.link), precio: numero(d.precio),
      nota: typeof d.nota === 'string' ? d.nota.slice(0, 500) : '', tipo: una(d.tipo, tipos), color: una(d.color, COLORES),
      ocasiones: ocasionesAlDia(d.ocasiones), abrigo: una(d.abrigo, ABRIGO, 'fresca'), conFoto: !!imagen, fondoListo: !!d.fondoListo,
    },
    foto: imagen && { recorte: imagen, original: null },
  };
}

function limpiar(d, tipos) {
  if (typeof d.id !== 'string' || !/^[\w-]{8,64}$/.test(d.id)) return null;
  const imagen = aFoto(d.imagen);
  if (!imagen) return null;
  const pendiente = d.foto === 'pendiente' || d.foto === 'fallo';
  return {
    prenda: {
      id: d.id, creada: numero(d.creada) ?? Date.now(), actualizada: numero(d.actualizada) ?? 0,
      borrador: !!d.borrador, revisar: !!d.revisar, foto: pendiente ? 'pendiente' : 'lista', fondoListo: !!d.fondoListo, intentos: 0,
      tipo: una(d.tipo, tipos), color: una(d.color, COLORES), color2: una(d.color2, COLORES), colorTocado: !!d.colorTocado,
      patron: una(d.patron, PATRONES, 'liso'), abrigo: una(d.abrigo, ABRIGO), ajuste: una(d.ajuste, AJUSTE),
      ocasiones: ocasionesAlDia(d.ocasiones),
      estado: una(d.estado, ESTADOS, 'disponible'), marca: texto(d.marca), talla: texto(d.talla), precio: numero(d.precio),
      usos: numero(d.usos) ?? 0, ultimoUso: numero(d.ultimoUso),
    },
    foto: pendiente ? { recorte: null, original: imagen } : { recorte: imagen, original: null },
  };
}

const outfitLimpio = (o) => (Array.isArray(o?.piezas) && o.piezas.length > 1 && o.piezas.length < 8 && o.piezas.every((x) => typeof x === 'string' && x.length <= 64)
  ? { piezas: o.piezas, ocasion: una(o.ocasion, OCASIONES), clima: una(o.clima, CLIMAS, 'calor'), creado: numero(o.creado) ?? Date.now() } : null);

/** Lee y revisa todo el archivo antes de devolver algo, para no restaurar a medias. */
export async function leerCopia(archivo) {
  const lineas = (await archivo.text()).split('\n').filter((l) => l.trim());
  let cabeza, resto;
  try {
    cabeza = JSON.parse(lineas[0]);
    if (cabeza.app !== 'kloset') throw 0;
  } catch { throw new Error('Ese archivo no es una copia de Kloset.'); }
  if (cabeza.formato !== 1) throw new Error('Esa copia es de una versión más nueva de Kloset. Actualiza la app e intenta otra vez.');
  const tipos = { ...tiposLimpios(cabeza.tipos), ...TIPOS };
  try { resto = lineas.slice(1).map((l) => limpiar(JSON.parse(l), tipos)); } catch { resto = []; }
  if (resto.length !== cabeza.prendas || resto.includes(null)) throw new Error('La copia está incompleta o dañada. No se cambió nada en tu clóset.');
  // Las categorías que aquí no existen, solo si alguna prenda de la copia las usa.
  const faltan = Object.fromEntries(Object.entries(tipos).filter(([k]) => !TIPOS[k] && resto.some((x) => x.prenda.tipo === k)));
  const deseos = (Array.isArray(cabeza.deseos) ? cabeza.deseos : []).map((d) => deseoLimpio(d, { ...TIPOS, ...faltan })).filter(Boolean);
  return { prendas: resto, tipos: faltan, deseos, outfits: (Array.isArray(cabeza.outfits) ? cabeza.outfits : []).map(outfitLimpio).filter(Boolean) };
}
