// Ayudas de pantalla que usan todas las vistas.
import { ICONOS } from './iconos.js';
export const $ = (s) => document.querySelector(s);

/** Crea un elemento. Todo texto entra como texto, nunca como HTML. */
export function h(etiqueta, props = {}, ...hijos) {
  const e = document.createElement(etiqueta);
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== 'list') e[k] = v;
    else e.setAttribute(k, v === true ? '' : v);
  }
  e.append(...hijos.flat().filter((x) => x != null && x !== false));
  return e;
}

const SVG = 'http://www.w3.org/2000/svg';
/** Ícono decorativo: el nombre accesible lo da siempre el texto o el botón que lo lleva. */
export function icono(nombre) {
  const s = document.createElementNS(SVG, 'svg'), p = document.createElementNS(SVG, 'path');
  s.setAttribute('viewBox', '0 0 256 256');
  s.setAttribute('aria-hidden', 'true');
  s.setAttribute('class', 'icono');
  p.setAttribute('d', ICONOS[nombre]);
  s.append(p);
  return s;
}

/** Con `icono`, lo pone antes del texto; con `solo`, el texto queda como nombre accesible. */
export const boton = (texto, clase, onclick, { icono: i, solo, ...props } = {}) => h('button', {
  type: 'button', className: clase + (solo ? ' solo' : ''), onclick, 'aria-label': solo ? texto : null, ...props,
}, i && icono(i), !solo && texto);
export const enlace = (texto, clase, href, { icono: i, ...props } = {}) => h('a', { className: clase, href, ...props }, i && icono(i), texto);

/** Cabecera de las pantallas principales y de las que tienen «Volver». */
export const portada = (titulo, cuenta) => h('header', { className: 'portada' }, h('h1', {}, titulo), cuenta != null && h('p', { className: 'cuenta' }, cuenta));
export const cabezaVolver = (titulo, volver) => h('header', { className: 'volver' }, boton('Volver', 'redondo', volver, { icono: 'arrow-left', solo: true }), h('h1', {}, titulo));
export const cerrarHoja = (d) => boton('Cerrar', 'redondo', () => d.close(), { icono: 'x', solo: true });

let relojAviso;
export function avisar(texto) {
  const a = $('#aviso');
  a.textContent = texto;
  a.classList.add('ver');
  clearTimeout(relojAviso);
  relojAviso = setTimeout(() => a.classList.remove('ver'), 4500);
}

let folio = 0;
/** Pone (o quita, sin texto) el error al pie de un campo o grupo, unido a él para el lector de pantalla. */
export function marcarError(nodo, texto) {
  if (!nodo) return;
  const control = nodo.matches('fieldset') ? nodo : nodo.querySelector('input, textarea');
  nodo.querySelector(':scope > .falta')?.remove();
  nodo.classList.toggle('con-falta', !!texto);
  if (!texto) { control.removeAttribute('aria-describedby'); control.removeAttribute('aria-invalid'); return; }
  const id = 'falta-' + ++folio;
  const aviso = h('span', { className: 'falta', id }, icono('warning-circle'), texto);
  // En un grupo largo de opciones, el error va arriba, junto al título.
  if (control === nodo) nodo.querySelector('legend').after(aviso); else nodo.append(aviso);
  control.setAttribute('aria-describedby', id);
  if (control !== nodo) control.setAttribute('aria-invalid', 'true');
}
/** Lleva a la persona al primer error. */
export function irAlError(raiz) {
  const n = raiz.querySelector('.con-falta');
  if (!n) return;
  const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches;
  n.scrollIntoView({ block: 'center', behavior: quieto ? 'auto' : 'smooth' });
  n.querySelector('button, input, textarea')?.focus({ preventScroll: true });
}

/** Une una lista: «a, b y c». */
export const juntar = (l) => l.join(', ').replace(/, ([^,]*)$/, ' y $1');
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
