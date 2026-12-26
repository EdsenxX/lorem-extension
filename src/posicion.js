// Dónde va cada cosa. Todas las medidas son coordenadas de la ventana.
import { cajaDe, contiene, hijos, padreElemento, subir } from "./arbol.js";
import { esBloque, esEditor, raizDe } from "./editor.js";

const SEPARACION = 8;

export function ventana() {
  const { clientWidth, clientHeight } = document.documentElement;
  // En modo quirks clientHeight mide el documento completo.
  return { ancho: Math.min(clientWidth || innerWidth, innerWidth), alto: Math.min(clientHeight || innerHeight, innerHeight) };
}

const acotar = (v, min, max) => Math.max(min, Math.min(v, max));

/** Popup debajo del campo; si no cabe, arriba; si tampoco, a un lado; al final, donde quepa entero. */
export function lugarDelPopup(campo, popup, { ancho, alto }) {
  const alineado = acotar(campo.right - popup.width, SEPARACION, ancho - popup.width - SEPARACION);
  if (campo.bottom + SEPARACION + popup.height <= alto - SEPARACION && campo.bottom >= 0) return { x: alineado, y: campo.bottom + SEPARACION };
  if (campo.top - SEPARACION - popup.height >= SEPARACION && campo.top <= alto) return { x: alineado, y: campo.top - SEPARACION - popup.height };
  const y = Math.max(SEPARACION, acotar(campo.top, SEPARACION, alto - popup.height - SEPARACION));
  if (campo.right + SEPARACION + popup.width <= ancho - SEPARACION) return { x: campo.right + SEPARACION, y };
  if (campo.left - SEPARACION - popup.width >= SEPARACION) return { x: campo.left - SEPARACION - popup.width, y };
  return { x: Math.max(SEPARACION, alineado), y: Math.max(SEPARACION, alto - popup.height - SEPARACION) };
}

/** Ayuda y aviso: pegados al borde inferior derecho del campo, o arriba si no caben. */
export function lugarDelAviso(campo, aviso, { ancho, alto }) {
  const x = acotar(campo.right - aviso.width, SEPARACION, Math.max(SEPARACION, ancho - aviso.width - SEPARACION));
  const abajo = campo.bottom + 6;
  if (abajo + aviso.height <= alto) return { x, y: abajo };
  const arriba = campo.top - 6 - aviso.height;
  return { x, y: arriba >= 0 ? arriba : alto - aviso.height - SEPARACION };
}

// Contenedores que recortan un campo alto. Se recalculan de vez en cuando; sus cajas, en cada cuadro.
const recortes = new WeakMap();
function recortesDe(el, ahora) {
  const guardado = recortes.get(el);
  if (guardado && ahora - guardado.hora < 500) return guardado.lista;
  const lista = [];
  for (let n = subir(el); n && n !== document.body && n !== document.documentElement; n = subir(n)) {
    if (getComputedStyle(n).overflowY !== "visible") lista.push(n);
  }
  recortes.set(el, { lista, hora: ahora });
  return lista;
}

/** Caja del campo. De uno alto, solo la parte a la vista: así el logo no se queda arriba al bajar por un texto largo. */
export function cajaVisible(el, ahora) {
  const r = cajaDe(el);
  if (r.height <= 120) return r;
  let { left, right } = r;
  let top = Math.max(r.top, 0);
  let bottom = Math.min(r.bottom, ventana().alto);
  for (const n of recortesDe(el, ahora)) {
    const c = cajaDe(n);
    left = Math.max(left, c.left);
    right = Math.min(right, c.right);
    top = Math.max(top, c.top);
    bottom = Math.min(bottom, c.bottom);
  }
  return bottom - top < 40 || right - left < 48 ? r : new DOMRect(left, top, right - left, bottom - top);
}

const TIPOS_CON_CONTROL = new Set(["number", "date", "time", "datetime-local", "month", "week", "search"]);

/**
 * Caja de lo que se ve de `n` en ese punto. Los gestores de contraseñas ponen su botón fijo dentro de un
 * contenedor de 0×0 con shadow root cerrado: su caja no dice nada y hay que tantear hasta dónde llega.
 */
function cajaVista(n, x, y) {
  const r = cajaDe(n);
  if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return r;
  const hasta = (dx, dy) => {
    let d = 0;
    while (d < 90 && document.elementsFromPoint(x + dx * (d + 2), y + dy * (d + 2)).includes(n)) d += 2;
    return d + 1;
  };
  const izquierda = hasta(-1, 0);
  const arriba = hasta(0, -1);
  return new DOMRect(x - izquierda, y - arriba, izquierda + hasta(1, 0), arriba + hasta(0, 1));
}

/** Todo lo que ya ocupa el extremo del campo: iconos de la página y los de otras extensiones. */
function ocupantes(el, caja, propio) {
  const lista = [];
  const vale = (n, r = cajaDe(n)) => {
    if (n === el || contiene(n, el) || contiene(el, n)) return;
    const dentro = r.width > 0 && r.height > 0 && r.width < Math.min(90, caja.width * 0.6) && r.height <= caja.height + 12;
    if (dentro && r.right > caja.left && r.left < caja.right && r.bottom > caja.top && r.top < caja.bottom) lista.push(r);
  };
  // Los iconos decorativos suelen tener pointer-events:none y no salen en elementsFromPoint.
  const padre = padreElemento(el);
  for (const p of [padre, padre && padreElemento(padre)]) {
    if (!p || hijos(p).length > 12) continue;
    for (const hijo of hijos(p)) if (hijo.localName !== "label" && getComputedStyle(hijo).position === "absolute") vale(hijo);
  }
  const ancestros = new Set();
  for (let n = el; n; n = subir(n)) ancestros.add(n);
  // Un campo dentro de un shadow root puede tener encima cosas del documento.
  const raices = new Set([el.getRootNode(), document]);
  const y = caja.top + Math.min(caja.height / 2, 20);
  for (const x of [12, 30, 48, 66]) for (const lado of [caja.right - x, caja.left + x]) for (const raiz of raices) {
    for (const n of raiz.elementsFromPoint?.(lado, y) ?? []) {
      if (ancestros.has(n)) break;
      if (n !== propio) vale(n, cajaVista(n, lado, y));
    }
  }
  return lista;
}

/** Lugar del logo dentro del campo, o null si el campo es demasiado chico. */
export function lugarDelLogo(el, caja, propio) {
  const chico = caja.height < 30 || caja.width < 90;
  const lado = chico ? 20 : 28;
  if (caja.width < 48 || caja.height < 14) return null;
  const css = getComputedStyle(el);
  const rtl = css.direction === "rtl";
  const variosRenglones = el.localName !== "input" && caja.height >= 46;
  const margen = chico ? 4 : 6;
  const y = variosRenglones ? 6 : (caja.height - lado) / 2;

  let desde = margen + (parseFloat(rtl ? css.borderLeftWidth : css.borderRightWidth) || 0);
  if (el.localName !== "input") desde += Math.max(0, el.offsetWidth - el.clientWidth - 2 * (parseFloat(css.borderRightWidth) || 0));
  if (el.localName === "iframe") {
    const doc = raizDe(el)?.ownerDocument;
    if (doc) desde += Math.max(0, doc.defaultView.innerWidth - doc.documentElement.clientWidth);
  }
  if (TIPOS_CON_CONTROL.has(el.type) || el.hasAttribute("list")) desde += 20;
  // Gutenberg pone ahí su «+» en los párrafos vacíos, a veces desde fuera del iframe, donde no se ve.
  if (el.localName === "p" && esBloque(el)) desde += 30;
  const relleno = parseFloat(rtl ? css.paddingLeft : css.paddingRight) || 0;
  // Un icono puesto como fondo se anuncia con un relleno amplio de ese lado.
  if (css.backgroundImage !== "none" && relleno >= 24) desde = Math.max(desde, relleno);

  const choques = ocupantes(el, caja, propio)
    .map((r) => (rtl ? { a: r.left - caja.left, b: r.right - caja.left } : { a: caja.right - r.right, b: caja.right - r.left }))
    .sort((m, n) => m.a - n.a);
  for (const c of choques) if (c.a < desde + lado && c.b > desde) desde = c.b + 2;
  if (desde + lado > caja.width * 0.75 && !chico && !esEditor(el)) return null;
  if (desde + lado > caja.width) return null;
  return { x: rtl ? desde : caja.width - desde - lado, y, chico };
}

/** ¿El punto del campo está a la vista, o lo tapa otra cosa (encabezado fijo, contenedor con scroll)? */
export function seVe(el, x, y, propio) {
  const pila = (el.getRootNode().elementsFromPoint?.(x, y) ?? []).filter((n) => n !== propio);
  if (!pila.includes(el)) return false;
  const arriba = pila[0];
  if (arriba === el || contiene(arriba, el) || contiene(el, arriba)) return true;
  const padre = padreElemento(el);
  const familia = (padre && padreElemento(padre)) ?? padre;
  const r = cajaDe(arriba);
  return (!!familia && contiene(familia, arriba)) || r.width * r.height < 4000;
}

function luminosidad(color) {
  const n = color.match(/-?[\d.]+(?:e-?\d+)?%?/g)?.map((v) => (v.endsWith("%") ? parseFloat(v) / 100 : parseFloat(v)));
  if (!n || n.length < 3) return null;
  const alfa = n.length > 3 ? n[3] : 1;
  if (alfa < 0.5) return null;
  if (color.startsWith("rgb")) return (0.2126 * n[0] + 0.7152 * n[1] + 0.0722 * n[2]) / 255;
  if (color.startsWith("okl")) return n[0];
  if (color.startsWith("lab") || color.startsWith("lch")) return n[0] / 100;
  if (color.startsWith("color(")) {
    const [r, g, b] = color.replace(/^color\(\S+/, "").match(/-?[\d.]+/g).map(Number);
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  return null;
}

/** Tema según el fondo real del campo, no según la preferencia del sistema. */
export function temaDe(el) {
  if (el.localName === "iframe") {
    const cuerpo = raizDe(el);
    for (const n of [cuerpo, cuerpo?.parentElement]) {
      const l = n && luminosidad(getComputedStyle(n).backgroundColor);
      if (l != null) return l < 0.45 ? "oscuro" : "claro";
    }
  }
  for (let n = el; n; n = subir(n)) {
    const l = luminosidad(getComputedStyle(n).backgroundColor);
    if (l != null) return l < 0.45 ? "oscuro" : "claro";
  }
  return getComputedStyle(document.documentElement).colorScheme === "dark" ? "oscuro" : "claro";
}
