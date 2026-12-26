// Ayudas de pantalla que usan todas las vistas.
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
export const boton = (texto, clase, onclick, props = {}) => h('button', { type: 'button', className: clase, onclick, ...props }, texto);

let relojAviso;
export function avisar(texto) {
  const a = $('#aviso');
  a.textContent = texto;
  a.classList.add('ver');
  clearTimeout(relojAviso);
  relojAviso = setTimeout(() => a.classList.remove('ver'), 4000);
}

/** Une una lista: «a, b y c». */
export const juntar = (l) => l.join(', ').replace(/, ([^,]*)$/, ' y $1');
export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;
