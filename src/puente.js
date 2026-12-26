// Corre en el mundo de la página, no en el de la extensión: solo desde aquí se alcanza la API de cada editor.
// Los editores enriquecidos guardan el contenido en un modelo propio; cambiar su HTML por fuera lo corrompe.
// Atiende eventos síncronos del content script (ver editor.js) y no hace nada más.

import { INCRUSTADOS } from "./arbol.js";

const PEDIDO = "lorem-relleno:pedir";
const RESPUESTA = "lorem-relleno:respuesta";
// Escribir le da el foco al editor: la extensión lo sabe por estos avisos y se lo devuelve a su popup.
const TOMA = "lorem-relleno:toma";
const SUELTA = "lorem-relleno:suelta";
const FIN = "lorem-relleno:fin"; // el contenido ya no va a cambiar por este pedido
const avisar = (el, tipo) => el.dispatchEvent(new CustomEvent(tipo, { composed: true }));
const TOPE_FOTOS = 20;

const fotos = new WeakMap(); // campo -> Map de id a { nombre, dato }; se va junto con el campo
let ultimaFoto = 0;

const raizDe = (el) => (el.localName === "iframe" ? el.contentDocument?.body : el);
const escapar = (t) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const aHtml = (parrafos) => parrafos.map((p) => `<p>${escapar(p)}</p>`).join("");
const esTitulo = (raiz) => /^h[1-6]$/.test(raiz.localName);
// Dentro de un título no caben párrafos.
const htmlPara = (raiz, parrafos) => (esTitulo(raiz) ? escapar(parrafos.join(" ")) : aHtml(parrafos));

// ---------- Editores con API ----------

function tinymceDe(raiz) {
  // Un editor en línea puede vivir en un iframe cuya página padre cargó la biblioteca.
  for (const w of [window, window.parent]) {
    try {
      const ed = (w.tinymce?.get?.() ?? w.tinymce?.editors ?? []).find((e) => e.getBody?.() === raiz);
      if (ed) return ed;
    } catch { /* ventana de otro origen */ }
  }
}

function conTinymce(raiz) {
  const ed = tinymceDe(raiz);
  if (!ed) return;
  const final = () => {
    ed.selection.select(ed.getBody(), true);
    ed.selection.collapse(false);
    ed.nodeChanged();
  };
  const poner = (html) => {
    ed.undoManager.transact(() => ed.setContent(html));
    final();
  };
  return { foto: () => ed.getContent(), poner: (p) => poner(htmlPara(raiz, p)), restaurar: poner, final };
}

function conCkeditor5(raiz) {
  const ed = raiz.ckeditorInstance;
  if (!ed?.model || !ed.data) return;
  const nombre = [...ed.editing.view.domRoots.keys()].find((n) => ed.editing.view.domRoots.get(n) === raiz) ?? "main";
  const poner = (html) => {
    const raizModelo = ed.model.document.getRoot(nombre);
    const contenido = ed.data.toModel(ed.data.processor.toView(html), raizModelo);
    ed.model.change((w) => {
      ed.model.insertContent(contenido, w.createRangeIn(raizModelo));
      w.setSelection(raizModelo, "end");
    });
  };
  const final = () => {
    ed.model.change((w) => w.setSelection(ed.model.document.getRoot(nombre), "end"));
    ed.editing.view.focus();
  };
  return { foto: () => ed.data.get({ rootName: nombre }), poner: (p) => poner(aHtml(p)), restaurar: poner, final };
}

function conCkeditor4(raiz) {
  const ed = Object.values(window.CKEDITOR?.instances ?? {}).find((e) => e.editable?.()?.$ === raiz);
  if (!ed) return;
  // setData() volvería a crear el iframe; loadSnapshot() cambia el contenido en su lugar.
  const final = () => {
    const rango = ed.createRange();
    rango.moveToElementEditEnd(ed.editable());
    rango.select();
  };
  const poner = (html) => {
    ed.fire("saveSnapshot");
    ed.loadSnapshot(html);
    final();
    ed.fire("saveSnapshot");
    ed.fire("change");
  };
  return { foto: () => ed.getSnapshot(), poner: (p) => poner(htmlPara(raiz, p)), restaurar: poner, final };
}

function conQuill(raiz) {
  const caja = raiz.parentElement;
  const q = caja?.__quill ?? (caja?.matches(".ql-container") ? window.Quill?.find?.(caja) : null);
  if (!q?.setContents) return;
  const final = () => q.setSelection(q.getLength(), 0);
  const poner = (delta) => {
    q.setContents(delta, "user");
    final();
  };
  return { foto: () => q.getContents(), poner: (p) => poner([{ insert: p.join("\n") + "\n" }]), restaurar: poner, final };
}

function conTiptap(raiz) {
  const ed = raiz.editor;
  if (!ed?.commands?.insertContentAt || !ed.state?.doc) return;
  const poner = (contenido) => ed.commands.insertContentAt({ from: 0, to: ed.state.doc.content.size }, contenido);
  return {
    foto: () => ed.getJSON().content ?? [],
    poner: (p) => poner(p.map((text) => ({ type: "paragraph", content: [{ type: "text", text }] }))),
    restaurar: (contenido) => poner(contenido.length ? contenido : [{ type: "paragraph" }]),
    final: () => ed.commands.focus("end"),
  };
}

function conLexical(raiz) {
  const ed = raiz.__lexicalEditor;
  if (!ed?.parseEditorState) return;
  const base = { direction: null, format: "", indent: 0, version: 1 };
  const parrafo = (text) => ({ ...base, type: "paragraph", textFormat: 0, textStyle: "", children: [{ type: "text", text, detail: 0, format: 0, mode: "normal", style: "", version: 1 }] });
  const final = () => {
    ed.focus(undefined, { defaultSelection: "rootEnd" });
    // focus() respeta el cursor que el navegador haya puesto al inicio: se mueve en el modelo.
    ed.update(() => ed._pendingEditorState?._nodeMap.get("root")?.selectEnd());
  };
  const poner = (estado) => {
    ed.setEditorState(ed.parseEditorState(estado));
    // El estado nuevo llega sin cursor. Si el foco está en el popup, no se le quita.
    if (tieneFoco(raiz)) final();
  };
  return {
    foto: () => JSON.stringify(ed.getEditorState()),
    poner: (p) => poner(JSON.stringify({ root: { ...base, type: "root", children: p.map(parrafo) } })),
    restaurar: poner,
    final,
  };
}

// ---------- Editores hechos con React ----------

/** Propiedades de los componentes que envuelven a un nodo, del más cercano al más lejano. */
function* propsDeReact(nodo) {
  const clave = Object.keys(nodo).find((k) => k.startsWith("__reactFiber$") || k.startsWith("__reactInternalInstance$"));
  for (let f = clave && nodo[clave]; f; f = f.return) if (f.memoizedProps) yield f.memoizedProps;
}

function conSlate(raiz) {
  if (!raiz.matches("[data-slate-editor]")) return;
  let ed;
  for (const p of propsDeReact(raiz)) if (Array.isArray(p.editor?.children) && p.editor.apply && p.editor.insertBreak) { ed = p.editor; break; }
  if (!ed) return;
  const orilla = (alFinal) => {
    const path = [];
    let n = ed;
    while (n.children) {
      path.push(alFinal ? n.children.length - 1 : 0);
      n = n.children[path.at(-1)];
    }
    return { path, offset: alFinal ? n.text.length : 0 };
  };
  const seleccionar = (anchor, focus) => ed.apply({ type: "set_selection", properties: ed.selection, newProperties: { anchor, focus } });
  const final = () => seleccionar(orilla(true), orilla(true));
  const enBloque = (tarea) => (ed.withoutNormalizing ? ed.withoutNormalizing(tarea) : tarea());
  return {
    // React pinta un momento después, y al hacerlo recupera el foco.
    tarda: 60,
    foto: () => structuredClone(ed.children),
    poner: (parrafos) => {
      seleccionar(orilla(false), orilla(true));
      ed.deleteFragment();
      parrafos.forEach((p, i) => {
        if (i) ed.insertBreak();
        ed.insertText(p);
      });
    },
    restaurar: (nodos) => {
      enBloque(() => {
        nodos.forEach((node, i) => ed.apply({ type: "insert_node", path: [i], node: structuredClone(node) }));
        while (ed.children.length > nodos.length) ed.apply({ type: "remove_node", path: [ed.children.length - 1], node: ed.children.at(-1) });
      });
    },
    final,
  };
}

const agregados = new WeakMap(); // bloque -> los que se crearon para sus demás párrafos

function conGutenberg(raiz) {
  const clave = raiz.getAttribute("data-wp-block-attribute-key");
  const id = raiz.closest("[data-block]")?.dataset.block;
  if (!clave || !id) return;
  // Hay páginas con varios almacenes: el bueno es el que envuelve al bloque.
  let datos;
  for (const p of propsDeReact(raiz)) {
    datos = [p.registry, p.value].find((r) => r?.dispatch && r.select && r.batch);
    if (datos) break;
  }
  datos ??= window.wp?.data ?? window.parent.wp?.data;
  const ver = datos?.select("core/block-editor");
  const hacer = datos?.dispatch("core/block-editor");
  if (!ver?.getBlock(id)) return;
  const quitarAgregados = () => {
    // Si alguien ya escribió en uno, deja de ser nuestro.
    const nuestros = (agregados.get(raiz) ?? []).filter((b) => String(ver.getBlock(b.clientId)?.attributes.content ?? "") === b.attributes.content);
    agregados.delete(raiz);
    if (nuestros.length) hacer.removeBlocks(nuestros.map((b) => b.clientId), false);
  };
  const crear = (texto) => ({
    clientId: "10000000-1000-4000-8000-100000000000".replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)),
    name: "core/paragraph", isValid: true, attributes: { content: escapar(texto) }, innerBlocks: [],
  });
  const poner = (valor, resto = []) => datos.batch(() => {
    quitarAgregados();
    hacer.updateBlockAttributes(id, { [clave]: valor });
    if (!resto.length) return;
    const bloques = resto.map(crear);
    hacer.insertBlocks(bloques, ver.getBlockIndex(id) + 1, ver.getBlockRootClientId(id) || undefined, false);
    agregados.set(raiz, bloques);
  });
  return {
    tarda: 60,
    foto: () => ver.getBlock(id).attributes[clave],
    poner: (parrafos) => {
      const caben = ver.getBlockName(id) === "core/paragraph" && ver.canInsertBlockType("core/paragraph", ver.getBlockRootClientId(id) || undefined);
      if (caben) poner(escapar(parrafos[0]), parrafos.slice(1));
      else poner(parrafos.map(escapar).join("<br><br>"));
    },
    restaurar: (valor) => poner(valor ?? ""),
    final: () => hacer.selectionChange(id, clave, raiz.textContent.length, raiz.textContent.length),
  };
}

// ---------- Cualquier otro contenteditable ----------

const turnos = new WeakMap();
const atiendenPegado = new WeakSet();
const ignoranPegado = new WeakSet(); // lo cancelan y no insertan nada
const ESPERA_PEGADO = 800;
const pausa = (ms) => new Promise((r) => setTimeout(r, ms));

const tieneFoco = (raiz) => {
  const a = raiz.getRootNode().activeElement;
  return raiz.contains(a) || !!(a?.isContentEditable && a.contains(raiz));
};

/** El foco se puede tomar del popup o de la nada, nunca de otro campo al que ya pasó la persona. */
function puedeTomarFoco(raiz) {
  const a = raiz.ownerDocument.activeElement;
  return tieneFoco(raiz) || !a || a === raiz.ownerDocument.body || a.localName === "lorem-relleno";
}

/** Cursor al final del último renglón, dentro de su párrafo. */
function cursorAlFinal(raiz) {
  let n = raiz;
  while (n.lastChild && (n.lastChild.nodeType === 3 || (n.lastChild.nodeType === 1 && n.lastChild.localName !== "br" && n.lastChild.isContentEditable && !n.lastChild.matches(INCRUSTADOS)))) n = n.lastChild;
  const fin = n.nodeType === 3 ? n.length : n.childNodes.length - (n.lastChild?.localName === "br" ? 1 : 0);
  raiz.ownerDocument.defaultView.getSelection().collapse(n, fin);
}

async function esperarHasta(condicion, ms) {
  for (const tope = performance.now() + ms; !condicion() && performance.now() < tope;) await pausa(20);
}

function seleccionarTodo(raiz) {
  const s = raiz.ownerDocument.defaultView.getSelection();
  if (!tieneFoco(raiz)) raiz.focus({ preventScroll: true }); // execCommand actúa sobre lo que tenga el foco
  s.selectAllChildren(raiz);
  return s;
}

function pegar(raiz, html, texto) {
  const w = raiz.ownerDocument.defaultView;
  const datos = new w.DataTransfer();
  datos.setData("text/plain", texto);
  datos.setData("text/html", html);
  const e = new w.ClipboardEvent("paste", { bubbles: true, cancelable: true, composed: true, clipboardData: datos });
  // Firefox entrega vacío el portapapeles de un evento creado por código.
  if (e.clipboardData?.getData("text/html") !== html) Object.defineProperty(e, "clipboardData", { value: datos });
  raiz.dispatchEvent(e);
  return e.defaultPrevented;
}

const avisarCambio = (raiz) =>
  raiz.dispatchEvent(new (raiz.ownerDocument.defaultView.InputEvent)("input", { bubbles: true, composed: true, inputType: "insertReplacementText" }));

function nodosPara(raiz, parrafos) {
  const doc = raiz.ownerDocument;
  if (parrafos.length === 1) return [doc.createTextNode(parrafos[0])];
  if (raiz.contentEditable === "plaintext-only") return [doc.createTextNode(parrafos.join("\n\n"))];
  // Un <h1> o un <span> editable no puede contener párrafos.
  if (/^(p|h[1-6]|span|label|a|pre)$/.test(raiz.localName)) {
    return parrafos.flatMap((p, i) => (i ? [doc.createElement("br"), doc.createElement("br"), doc.createTextNode(p)] : [doc.createTextNode(p)]));
  }
  return parrafos.map((p) => {
    const nodo = doc.createElement("p");
    nodo.textContent = p;
    return nodo;
  });
}

function generico(raiz, el) {
  const enTurno = async (tarea, sinFoco) => {
    const turno = {};
    const vigente = () => turnos.get(raiz) === turno && raiz.isConnected;
    turnos.set(raiz, turno);
    avisar(el, TOMA);
    seleccionarTodo(raiz);
    try {
      // Los editores con modelo se enteran de la selección un instante después.
      await pausa(30);
      if (vigente() && !tieneFoco(raiz) && puedeTomarFoco(raiz)) {
        seleccionarTodo(raiz); // en ese instante la persona entró al popup
        await pausa(30);
      }
      if (!vigente()) return;
      if (puedeTomarFoco(raiz)) await tarea(vigente);
      else sinFoco?.();
    } finally {
      if (turnos.get(raiz) === turno) {
        turnos.delete(raiz);
        avisar(el, SUELTA);
        avisar(el, FIN);
      }
    }
  };
  const reemplazar = (nodos) => {
    raiz.replaceChildren(...nodos);
    if (nodos.length && puedeTomarFoco(raiz)) {
      seleccionarTodo(raiz);
      cursorAlFinal(raiz);
    }
    avisarCambio(raiz);
  };
  const teclear = (texto) => {
    seleccionarTodo(raiz);
    raiz.ownerDocument.execCommand("insertText", false, texto);
  };
  return {
    simple: !atiendenPegado.has(raiz),
    foto: () => ({ html: raiz.innerHTML, texto: raiz.innerText, nodos: [...raiz.childNodes], copia: raiz.cloneNode(true) }),
    poner: (parrafos) => enTurno(async (vigente) => {
      const texto = parrafos.join("\n\n");
      if (ignoranPegado.has(raiz)) return teclear(texto);
      const antes = raiz.innerHTML;
      if (!pegar(raiz, aHtml(parrafos), texto)) return reemplazar(nodosPara(raiz, parrafos));
      atiendenPegado.add(raiz);
      // Hay páginas que procesan el pegado un rato después; mientras, el popup recupera el foco.
      avisar(el, SUELTA);
      await esperarHasta(() => !vigente() || raiz.innerHTML !== antes, ESPERA_PEGADO);
      if (!vigente() || raiz.innerHTML !== antes || !puedeTomarFoco(raiz)) return;
      ignoranPegado.add(raiz);
      avisar(el, TOMA);
      teclear(texto);
    }, () => {
      // La persona ya está en otro campo: solo se termina si se puede sin quitarle el foco.
      if (!atiendenPegado.has(raiz)) reemplazar(nodosPara(raiz, parrafos));
    }),
    restaurar: ({ html, texto, nodos, copia }) => enTurno(async (vigente) => {
      if (atiendenPegado.has(raiz)) {
        const antes = raiz.innerHTML;
        if (ignoranPegado.has(raiz)) { /* se devuelve la copia */ }
        else if (texto.trim() || copia.querySelector(INCRUSTADOS)) {
          pegar(raiz, html, texto);
          await esperarHasta(() => !vigente() || raiz.innerHTML !== antes, ESPERA_PEGADO);
          await pausa(60);
        } else {
          raiz.ownerDocument.execCommand("delete");
          await pausa(60);
        }
        // Hay páginas que al pegar quitan el formato: entonces se devuelve una copia, porque
        // los nodos originales pudieron cambiar en su lugar.
        // Slate y Draft pintan con React y no toleran que alguien más toque sus nodos.
        if (!vigente() || raiz.innerHTML === html || raiz.matches("[data-slate-editor], .public-DraftEditor-content")) return;
        nodos = [...copia.cloneNode(true).childNodes];
      }
      reemplazar(nodos);
    }),
    // A media escritura todo está seleccionado: mover el cursor haría que el texto se agregara en vez de reemplazar.
    final: () => { if (!turnos.has(raiz)) cursorAlFinal(raiz); },
  };
}

const ADAPTADORES = { tinymce: conTinymce, ckeditor5: conCkeditor5, ckeditor4: conCkeditor4, quill: conQuill, tiptap: conTiptap, lexical: conLexical, slate: conSlate, gutenberg: conGutenberg, generico };

function elegir(raiz, el) {
  for (const [nombre, crear] of Object.entries(ADAPTADORES)) {
    try {
      const a = crear(raiz, el);
      if (a) return { nombre, ...a };
    } catch { /* API distinta de la esperada: se prueba el siguiente */ }
  }
}

function conAvisos(el, { tarda, final }, tarea) {
  avisar(el, TOMA);
  let promesa;
  try {
    promesa = tarea();
  } finally {
    // La ruta genérica termina después y avisa por su cuenta.
    const terminar = () => { for (const tipo of [SUELTA, FIN]) avisar(el, tipo); };
    if (tarda) setTimeout(() => {
      if (el.isConnected && puedeTomarFoco(el)) final();
      setTimeout(terminar, tarda);
    }, tarda);
    else if (!promesa?.finally) terminar();
  }
}

function atender(el, pedido) {
  const raiz = raizDe(el);
  if (!raiz) return null;
  const adaptador = elegir(raiz, el);
  if (pedido.op === "foto") {
    const id = ++ultimaFoto;
    if (!fotos.has(el)) fotos.set(el, new Map());
    const suyas = fotos.get(el);
    suyas.set(id, { nombre: adaptador.nombre, dato: adaptador.foto() });
    if (suyas.size > TOPE_FOTOS) suyas.delete(suyas.keys().next().value);
    return { id };
  }
  if (pedido.op === "consultar") return { simple: !!adaptador.simple };
  if (pedido.op === "final") adaptador.final();
  if (pedido.op === "poner") conAvisos(el, adaptador, () => adaptador.poner(pedido.parrafos));
  if (pedido.op === "restaurar") {
    const foto = fotos.get(el)?.get(pedido.id);
    if (!foto || foto.nombre !== adaptador.nombre) return null;
    conAvisos(el, adaptador, () => adaptador.restaurar(foto.dato));
  }
  return {};
}

window.addEventListener(PEDIDO, (e) => {
  e.stopImmediatePropagation(); // tras actualizar la extensión puede quedar un puente viejo: responde solo uno
  const el = e.composedPath()[0];
  let respuesta = null;
  try {
    respuesta = atender(el, JSON.parse(e.detail));
  } catch { /* el content script lo toma como "no se pudo" */ }
  el.dispatchEvent(new CustomEvent(RESPUESTA, { detail: JSON.stringify(respuesta) }));
}, true);
