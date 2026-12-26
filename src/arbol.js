// Recorrido del DOM a prueba de páginas ajenas. En un <form>, un campo llamado "children" o "parentElement"
// tapa la propiedad del mismo nombre, así que se usan los métodos originales del prototipo.
const leer = (Clase, propiedad, n) => Object.getOwnPropertyDescriptor(Clase.prototype, propiedad).get.call(n);

export const padreElemento = (n) => leer(Node, "parentElement", n);
export const hijos = (n) => leer(Element, "children", n);
export const cajaDe = (n) => Element.prototype.getBoundingClientRect.call(n);
export const contiene = (n, otro) => Node.prototype.contains.call(n, otro);
export const coincide = (n, selector) => Element.prototype.matches.call(n, selector);

/** El siguiente hacia arriba tal como se dibuja: pasa por los <slot> y sale de los shadow roots. */
export const subir = (n) => leer(Element, "assignedSlot", n) ?? padreElemento(n) ?? Node.prototype.getRootNode.call(n).host ?? null;

/** Contenido que no es texto: un editor que solo tiene esto no está vacío. */
export const INCRUSTADOS = "img, picture, table, video, audio, figure, hr, iframe, svg, canvas, object, embed, math";
