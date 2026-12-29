// Prueba las reglas de outfits, preguntas y compras, sin navegador.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armar, combinar, alternativas, calificar } from '../app/outfits.js';
import { entender, aPedido } from '../app/pregunta.js';
import { recomendar, evaluar } from '../app/compras.js';
import { conAccesoriosNuevos } from '../app/catalogo.js';
import { linkLimpio } from '../app/vista-deseos.js';

let n = 0;
const P = (tipo, color, ocasiones = ['trabajo', 'tranquilo'], abrigo = 'fresca', mas = {}) => ({
  id: `${tipo}-${color}-${++n}`, tipo, color, color2: null, patron: 'liso', ocasiones, abrigo, ajuste: null, estado: 'disponible', borrador: false, talla: '', ...mas,
});
const ropa = [
  P('camiseta', 'blanco'), P('camiseta', 'rojo'), P('camisa', 'azul_claro', undefined, 'fresca', { patron: 'cuadros' }), P('camiseta', 'negro', ['gimnasio', 'deporte']),
  P('jean', 'azul_oscuro', undefined, 'media'), P('pantaloneta', 'beige'), P('pantaloneta', 'negro', ['gimnasio', 'deporte']),
  P('tenis', 'blanco'), P('tenis', 'gris', ['gimnasio', 'deporte']), P('sandalias', 'cafe', ['tranquilo']), P('chaqueta', 'negro', undefined, 'abrigada'),
];
const tipos = (o) => o.piezas.map((p) => p.tipo);

test('calor: sin capa ni prendas abrigadas; frío: pantalón largo, zapato cerrado y capa', () => {
  for (const o of armar(ropa, { ocasion: 'tranquilo', clima: 'calor' }).lista) assert.ok(!tipos(o).includes('chaqueta'));
  const frio = armar(ropa, { ocasion: 'tranquilo', clima: 'frio' }).lista;
  assert.ok(frio.length);
  for (const o of frio) { assert.ok(tipos(o).includes('jean') && tipos(o).includes('chaqueta')); assert.ok(!tipos(o).includes('sandalias')); }
});

test('gimnasio usa solo ropa de gimnasio, y sin ocasión no se mezcla con la de salir', () => {
  const g = armar(ropa, { ocasion: 'gimnasio', clima: 'calor' }).lista;
  assert.equal(g.length, 1);
  assert.ok(g[0].piezas.every((p) => p.ocasiones.includes('gimnasio')));
  for (const o of combinar(ropa, { ocasion: null, clima: 'calor' }).lista) assert.equal(new Set(o.piezas.map((p) => p.ocasiones.includes('gimnasio'))).size, 1);
});

test('una prenda fija sale en todos, y lo que falta se informa', () => {
  const r = armar(ropa, { ocasion: null, clima: 'calor', fijas: { arriba: [ropa[1]] } }).lista;
  assert.ok(r.length > 1 && r.every((o) => o.piezas.includes(ropa[1])));
  assert.deepEqual(armar(ropa.slice(0, 6), { ocasion: 'trabajo', clima: 'calor' }).faltan, ['zapatos']);
  assert.deepEqual(armar([], { ocasion: null, clima: 'calor' }), { lista: [], faltan: ['arriba', 'abajo', 'zapatos'], total: 0 });
});

test('las primeras ideas son variadas y dos estampados bajan el puntaje', () => {
  const [a, b] = armar(ropa, { ocasion: 'tranquilo', clima: 'calor' }).lista;
  assert.notEqual(a.piezas[0], b.piezas[0]);
  const c = { ocasion: null, clima: 'calor' }, rayas = P('pantalon', 'gris', undefined, 'media', { patron: 'rayas' });
  assert.ok(calificar([ropa[0], rayas, ropa[7]], c) > calificar([ropa[2], rayas, ropa[7]], c));
  assert.ok(!alternativas(ropa, [ropa[0], ropa[4], ropa[7]], ropa[0], c).includes(ropa[0]));
});

test('entiende pedidos escritos', () => {
  const casos = {
    '¿Qué me pongo para el gym?': { ocasion: 'gimnasio' },
    'algo para salir con mis amigos en Bogotá': { ocasion: 'tranquilo', clima: 'frio' },
    'no sé qué ponerme para trabajar en Cali': { ocasion: 'trabajo', clima: 'calor' },
    'algo negro sin jean': { color: ['negro'], sinTipos: ['jean'] },
    'fútbol, que no sea blanco': { ocasion: 'deporte', sinColores: ['blanco'] },
  };
  for (const [t, v] of Object.entries(casos)) {
    const r = entender(t);
    for (const [k, x] of Object.entries(v)) assert.deepEqual(r[k], x, `${t}: ${k}`);
    if (!v.sinTipos) assert.deepEqual(r.sinTipos, [], t);
  }
  const [jean, camiseta] = entender('con el jean azul oscuro y una camiseta blanca').prendas;
  assert.deepEqual([jean.tipos, jean.colores, camiseta.tipos, camiseta.colores], [['jean'], ['azul_oscuro'], ['camiseta'], ['blanco']]);
  assert.equal(entender('hola, cuéntame un chiste').algo, false);
  const p = aPedido(entender('jean azul con camisa morada'), ropa);
  assert.deepEqual(p.fijas.abajo, [ropa[4]]);
  assert.deepEqual(p.noHay, ['camisa morada']);
});

test('compras: primero lo que falta del todo, sin repetir lo que ya hay ni lo descartado', () => {
  const sinZapatos = ropa.filter((p) => !['tenis', 'sandalias'].includes(p.tipo));
  assert.equal(recomendar(sinZapatos).calor[0].prenda.tipo, 'tenis');
  const r = recomendar(ropa);
  assert.ok(r.calor.length && r.calor.every((x) => x.outfits > 0));
  assert.ok(!r.calor.some((x) => x.clave === 'jean' && x.color === 'azul_oscuro'));
  assert.ok(!recomendar(ropa, [r.calor[0].clave]).calor.some((x) => x.clave === r.calor[0].clave));
  assert.deepEqual(recomendar([]).calor.filter((x) => !x.huecos.length), []);
});

test('¿Me la llevo? distingue repetida, útil y sin combinación', () => {
  const v = (...a) => evaluar(ropa, { ...P(...a), id: 'nueva' }).veredicto;
  assert.equal(v('camiseta', 'blanco'), 'repetida');
  assert.equal(v('polo', 'azul_oscuro'), 'si');
  assert.equal(evaluar([], P('polo', 'negro')).outfits, 0);
});

test('un clóset grande responde rápido', () => {
  const colores = ['negro', 'gris', 'blanco', 'beige', 'azul', 'rojo', 'verde'];
  const grande = [];
  for (let i = 0; i < 70; i++) grande.push(P('camiseta', colores[i % 7]));
  for (let i = 0; i < 25; i++) grande.push(P('jean', colores[i % 7]));
  for (let i = 0; i < 12; i++) grande.push(P('tenis', colores[i % 7]));
  let t = performance.now(); armar(grande, { ocasion: null, clima: 'calor' }); console.log('armar', Math.round(performance.now() - t), 'ms');
  t = performance.now(); recomendar(grande); const ms = performance.now() - t; console.log('recomendar', Math.round(ms), 'ms');
  assert.ok(ms < 1500);
});

test('accesorios: uno de cada tipo, sin mezclar metales, y solo los de la ocasión', () => {
  const joyas = [P('reloj', 'plateado'), P('reloj', 'negro'), P('collar', 'dorado'), P('pulsera', 'plateado'), P('gafas', 'negro', ['tranquilo'])];
  const de = (pedido) => armar([...ropa, ...joyas], pedido).lista.map((o) => o.piezas.filter((p) => joyas.includes(p)));
  for (const l of de({ ocasion: 'tranquilo', clima: 'calor' })) {
    assert.ok(l.length > 0 && l.length <= 3);
    assert.equal(new Set(l.map((p) => p.tipo)).size, l.length);
    assert.ok(new Set(l.map((p) => p.color).filter((c) => c !== 'negro')).size <= 1);
  }
  assert.ok(de({ ocasion: 'trabajo', clima: 'calor' }).flat().every((p) => p.tipo !== 'gafas'));
  assert.deepEqual(de({ ocasion: 'gimnasio', clima: 'calor' }), [[]]);
  const pide = (t) => { const r = entender(t); return de({ ocasion: r.ocasion, clima: 'calor', ...aPedido(r, [...ropa, ...joyas]) }); };
  assert.ok(pide('algo para salir con la cadena dorada').every((l) => l.includes(joyas[2])));
  assert.ok(pide('para salir sin accesorios').every((l) => !l.length));
  assert.ok(pide('para salir sin reloj').flat().every((p) => p.tipo !== 'reloj'));
});

test('los accesorios nuevos se suman a categorías ya editadas, sin repetir', () => {
  const r = conAccesoriosNuevos({ camiseta: { nombre: 'Camiseta', grupo: 'arriba', nivel: 1 }, t_1: { nombre: 'Relojes', grupo: 'accesorio', nivel: 1 } });
  assert.deepEqual(Object.keys(r), ['camiseta', 't_1', 'collar', 'pulsera', 'gafas']);
});

test('links: acepta los de tiendas y rechaza los peligrosos', () => {
  assert.equal(linkLimpio('Mira esto https://www.tienda.co/x?a=1'), 'https://www.tienda.co/x?a=1');
  assert.equal(linkLimpio('tienda.com/gafas'), 'https://tienda.com/gafas');
  for (const x of ['javascript:alert(1)', 'hola', '', null, 'data:text/html,x']) assert.equal(linkLimpio(x), '');
});
