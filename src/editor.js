// Editores enriquecidos vistos desde la extensión. Un "editor" es el elemento contenteditable de más afuera o,
// si vive en un iframe de la misma página (TinyMCE, CKEditor 4), el propio <iframe>.
import { INCRUSTADOS, padreElemento } from "./arbol.js";

const DE_CODIGO = ".cm-editor, .CodeMirror, .monaco-editor, .ace_editor";
const CONOCIDOS = ".ck-editor__editable, .mce-content-body, .cke_editable, .ql-editor";
const MARCOS = ".ck-editor, .tox-tinymce, .mce-tinymce, .cke, .ql-container";

// En Gutenberg cada texto de un bloque es un campo aparte, aunque a ratos todo el lienzo sea editable.
const BLOQUE = "[data-wp-block-attribute-key]";
const LIENZO = ".block-editor-writing-flow, .block-editor-iframe__body";
export const esBloque = (el) => el.matches(BLOQUE);

/** El lienzo de Gutenberg si es él quien tiene el foco: entonces solo la selección dice en qué bloque se está. */
export const esLienzo = (n) => n?.nodeType === 1 && n.matches(LIENZO);

function bloqueDe(nodo) {
  let n = nodo;
  if (esLienzo(nodo)) {
    const s = nodo.ownerDocument.getSelection();
    const de = (x) => (x?.nodeType === 1 ? x : x?.parentElement)?.closest(BLOQUE);
    n = de(s?.anchorNode);
    if (!n || n !== de(s.focusNode)) return null; // nada, o varios bloques a la vez
  }
  const bloque = n.closest(BLOQUE);
  return bloque?.getAttribute("contenteditable") !== "false" && bloque?.isContentEditable && bloque.getAttribute("aria-readonly") !== "true" ? bloque : null;
}

export function raizDe(el) {
  if (el.localName !== "iframe") return el;
  try {
    return el.contentDocument?.body ?? null;
  } catch {
    return null;
  }
}

function esMarcoEditor(iframe) {
  const cuerpo = raizDe(iframe);
  return !!cuerpo && !esLienzo(cuerpo) && (cuerpo.isContentEditable || cuerpo.ownerDocument.designMode === "on");
}

function loAtiendeElPadre(n) {
  if (n.localName !== "body" && n.localName !== "html") return false;
  try {
    return !!window.frameElement;
  } catch {
    return false;
  }
}

/** Editor al que pertenece un nodo cualquiera, o null. */
export function editorDe(nodo) {
  if (nodo?.nodeType !== 1) return null;
  if (nodo.localName === "iframe") return esMarcoEditor(nodo) ? nodo : null;
  if (nodo.closest(LIENZO)) {
    const bloque = bloqueDe(nodo);
    // El título de la entrada vive en el lienzo, pero no es un bloque.
    return bloque ?? (esLienzo(nodo) ? null : nodo.closest('.rich-text[contenteditable="true"]'));
  }
  if (!nodo.isContentEditable) return null;
  let raiz = nodo;
  // Las tablas e imágenes de un editor traen zonas editables anidadas: cuenta la de más afuera.
  for (let n = nodo; n; n = padreElemento(n)) if (n.isContentEditable) raiz = n;
  if (raiz.ownerDocument.designMode === "on" || loAtiendeElPadre(raiz) || raiz.closest(DE_CODIGO)) return null;
  return raiz.getAttribute("aria-readonly") === "true" || raiz.getAttribute("aria-disabled") === "true" ? null : raiz;
}

export const esEditor = (el) => el.localName !== "input" && el.localName !== "textarea";

export function textoDe(el) {
  return (raizDe(el)?.innerText ?? "").replace(/[\u200b\u2060\ufeff]/g, "").replace(/\u00a0/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}

export function esEditorCorto(el) {
  if (/^h[1-6]$/.test(el.localName)) return true;
  if (el.localName !== "iframe" && esBloque(el)) return el.localName !== "p"; // elementos de lista, botones, pies de foto
  if (el.localName === "iframe" || el.matches(CONOCIDOS) || el.getAttribute("aria-multiline") === "true") return false;
  return el.clientHeight < 46;
}

/** El <textarea> original que el editor esconde: trae el nombre, la etiqueta y el máximo. */
export function fuenteDe(el) {
  const doc = el.ownerDocument;
  const candidato =
    (el.id.endsWith("_ifr") && doc.getElementById(el.id.slice(0, -4))) ||
    doc.getElementById(el.closest(".cke")?.id.replace(/^cke_/, "") ?? "") ||
    el.closest(".ck-editor")?.previousElementSibling;
  return candidato?.localName === "textarea" ? candidato : null;
}

/** La caja completa del editor, con sus barras: los contadores y ayudas de la página van junto a ella. */
export const marcoDe = (el) => el.closest(MARCOS) ?? el;

export function enfocarEditor(el) {
  if (el.localName === "iframe") el.contentWindow.focus();
  const lienzo = el.closest(LIENZO);
  if (lienzo?.isContentEditable) {
    // Lo que está dentro de algo editable no recibe el foco por su cuenta.
    lienzo.focus({ preventScroll: true });
    const s = el.ownerDocument.getSelection();
    s.selectAllChildren(el);
    s.collapseToEnd();
  } else raizDe(el)?.focus({ preventScroll: true });
}

// ---------- Conversación con puente.js ----------

function pedir(el, pedido) {
  let respuesta = null;
  const oir = (e) => { respuesta = JSON.parse(e.detail); };
  el.addEventListener("lorem-relleno:respuesta", oir, { once: true });
  // El detalle va como texto: es lo único que cruza igual entre los dos mundos en Chrome y en Firefox.
  el.dispatchEvent(new CustomEvent("lorem-relleno:pedir", { bubbles: true, composed: true, detail: JSON.stringify(pedido) }));
  el.removeEventListener("lorem-relleno:respuesta", oir);
  return respuesta;
}

/** Copia del contenido con todo y formato. La guarda el puente; aquí solo queda su número. */
export function fotografiar(el) {
  const foto = pedir(el, { op: "foto" });
  return foto && { id: foto.id, vacio: !textoDe(el) && !raizDe(el).querySelector(INCRUSTADOS) };
}

export const escribirEnEditor = (el, texto) => pedir(el, { op: "poner", parrafos: texto.split("\n\n") });
/** Devuelve el foco con el cursor al final, para que lo siguiente que se teclee continúe el texto. */
export function volverAlEditor(el) {
  enfocarEditor(el);
  pedir(el, { op: "final" });
}

/** ¿Ctrl+Z del navegador no sabe deshacer aquí lo que escribió la extensión? */
export const sinDeshacerPropio = (el) => !!pedir(el, { op: "consultar" })?.simple;

/** Resumen del formato: sirve para notar que alguien agregó negritas, listas o imágenes sin cambiar el texto. */
export function huellaDe(el) {
  return [...(raizDe(el)?.querySelectorAll("*") ?? [])]
    .filter((n) => !n.closest("[data-mce-bogus]") && (!/^(p|div|br|span)$/.test(n.localName) || n.getAttribute("style")))
    .map((n) => `${n.localName} ${n.getAttribute("src") ?? ""} ${n.getAttribute("style") ?? ""}`).join("|");
}

export const restaurarEditor = (el, foto) => pedir(el, { op: "restaurar", id: foto.id });
