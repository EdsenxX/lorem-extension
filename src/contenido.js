// Content script: pone el logo en el campo, atiende los clics y coordina popup, aviso y ayuda.
import css from "./estilos.css";
import { cajaDe, coincide, subir } from "./arbol.js";
import { h, s, marca } from "./dom.js";
import {
  AJUSTES_CLIC, anotarContrasena, claseDe, confirmar, escribir, esDeUnRenglon, esRellenable, maximoDe, nombreDe, textoPara, valoresDe,
} from "./campo.js";
import { lugarDelAviso, lugarDelLogo, lugarDelPopup, seVe, temaDe, ventana } from "./posicion.js";
import { popupDeTexto, popupDeValores } from "./popup.js";
import { alCambiarPreferencias, guardar, leerPreferencias, POR_OMISION, sitioDe } from "./almacen.js";

const ESPERA_MANTENER = 500;
const ESPERA_DOBLE = 350;
const DURACION_AVISO = 4000;
const AYUDAS = 3;

let prefs = { ...POR_OMISION };
let apagada = false;
let semilla = Math.floor(Math.random() * 1e6);

// ---------- Contenedor ----------

// Al actualizarse la extensión en Firefox queda el contenedor de la versión anterior, ya sin vida.
for (const viejo of document.querySelectorAll("lorem-relleno")) viejo.remove();
const host = document.createElement("lorem-relleno");
for (const [k, v] of Object.entries({
  all: "initial", display: "block", position: "fixed", left: "0", top: "0", width: "0", height: "0",
  overflow: "visible", "z-index": "2147483647", "pointer-events": "auto",
})) host.style.setProperty(k, v, "important");
const sombra = host.attachShadow({ mode: "open" });
const capa = h("div", { class: "capa" });
try {
  const hoja = new CSSStyleSheet();
  hoja.replaceSync(css);
  sombra.adoptedStyleSheets = [hoja];
} catch {
  const estilo = document.createElement("style");
  estilo.textContent = css;
  sombra.append(estilo);
}
sombra.append(capa);

// Lo que pasa dentro no es asunto de la página: sin esto, un modal lo toma como clic afuera o roba el foco.
for (const tipo of [
  "pointerdown", "pointerup", "mousedown", "mouseup", "click", "dblclick", "auxclick", "contextmenu", "touchstart", "touchend",
  "focusin", "focusout", "keydown", "keyup", "keypress", "beforeinput", "input", "change", "wheel",
]) host.addEventListener(tipo, (e) => e.stopPropagation(), { passive: tipo === "wheel" || tipo.startsWith("touch") });

/**
 * Un <dialog> modal o un popover viven en la capa superior, y las bibliotecas de modales ignoran o cierran
 * ante lo que pasa fuera de su contenedor: en ambos casos hay que entrar ahí.
 */
const AISLADO = ':modal, :popover-open, :fullscreen, [role="dialog"], [role="alertdialog"], [aria-modal="true"]';
function contenedorDe(el) {
  for (let n = el; n; n = subir(n)) if (n !== document.documentElement && coincide(n, AISLADO)) return n;
  return document.documentElement;
}

function montar() {
  // Mover el contenedor a medio clic haría que el navegador no lo emita.
  if (capa.querySelector(".presionado")) return;
  const campos = [popup?.campo, conFoco.campo, conMouse.campo, avisado?.campo].filter(Boolean);
  const destino = campos.map(contenedorDe).find((c) => c !== document.documentElement) ?? document.documentElement;
  // El zoom de CSS escala las coordenadas: se anula para trabajar siempre en píxeles de la ventana.
  const zoom = String(1 / (destino.currentCSSZoom || 1));
  if (host.style.zoom !== zoom) host.style.setProperty("zoom", zoom, "important");
  if (host.parentNode === destino && host.isConnected) return;
  Element.prototype.append.call(destino, host);
  if (destino === document.documentElement) host.removeAttribute("popover");
  else {
    // En la capa superior tampoco lo recorta el overflow del diálogo.
    host.setAttribute("popover", "manual");
    try { host.showPopover(); } catch { /* sin popover, sigue dentro del diálogo */ }
  }
}

const mover = (n, x, y) => {
  const t = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  if (n.style.transform !== t) n.style.transform = t;
};

// ---------- Logos: uno para el campo con foco y otro para el que tiene el mouse encima ----------

class Logo {
  campo = null;
  revisado = 0;
  lugar = null;
  visible = false;

  constructor() {
    this.nodo = h("button", { type: "button", class: "logo", tabindex: "-1", hidden: true, "aria-label": "Insertar texto de relleno" }, marca(),
      s("svg", { viewBox: "0 0 28 28", class: "aro", "aria-hidden": "true" }, s("rect", { x: 1, y: 1, width: 26, height: 26, rx: 7, pathLength: 100 })));
    capa.append(this.nodo);
    this.escuchar();
  }

  poner(campo) {
    if (this.campo === campo) return;
    this.campo = campo;
    this.revisado = 0;
    this.lugar = null;
    if (!campo) return this.ocultar();
    montar();
    capa.dataset.tema = temaDe(campo);
    animar();
  }

  ocultar() {
    this.visible = false;
    this.nodo.hidden = true;
    this.soltar();
  }

  ubicar(origen, ahora) {
    if (!this.campo) return;
    if (!this.campo.isConnected) return this.poner(null);
    const caja = this.campo.getBoundingClientRect();
    if (ahora - this.revisado > 200) {
      this.revisado = ahora;
      if (!esRellenable(this.campo)) return this.poner(null);
      this.lugar = lugarDelLogo(this.campo, caja, host);
      const l = this.lugar;
      const lado = l?.chico ? 10 : 14;
      this.visible = !!l && seVe(this.campo, caja.left + l.x + lado, caja.top + l.y + lado, host);
      this.nodo.classList.toggle("chico", !!l?.chico);
    }
    this.nodo.hidden = !this.visible;
    if (this.visible) mover(this.nodo, caja.left + this.lugar.x - origen.left, caja.top + this.lugar.y - origen.top);
  }

  soltar() {
    clearTimeout(this.mantener);
    this.nodo.classList.remove("presionado");
  }

  escuchar() {
    const n = this.nodo;
    let mantenido = false;
    let ultimo = 0;
    n.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      mantenido = false;
      const campo = this.campo;
      if (profundo(document.activeElement) !== campo) campo.focus({ preventScroll: true });
      n.classList.add("presionado");
      this.mantener = setTimeout(() => {
        mantenido = true;
        this.soltar();
        if (this.campo === campo) abrirPopup(campo);
      }, ESPERA_MANTENER);
    });
    for (const t of ["pointerup", "pointerleave", "pointercancel"]) n.addEventListener(t, () => this.soltar());
    n.addEventListener("contextmenu", (e) => e.preventDefault());
    n.addEventListener("click", (e) => {
      if (mantenido) { mantenido = false; return; }
      const campo = this.campo;
      if (!campo) return;
      const ahora = performance.now();
      // Un tercer clic apresurado no debe cerrar el popup que abrió el segundo.
      if (popup?.campo === campo && (e.detail > 2 || ahora - popup.abierto < ESPERA_MANTENER)) return;
      // `detail` respeta la velocidad de doble clic del sistema; el tiempo cubre pantallas táctiles.
      if ((e.detail === 2 || ahora - ultimo < ESPERA_DOBLE) && ultimoClic === campo) {
        ultimo = 0;
        ultimoClic = null;
        abrirPopup(campo, { trasClic: true });
        return;
      }
      ultimo = ahora;
      insertar(campo);
    });
    n.addEventListener("pointerenter", () => { if (!popup && prefs.ayudasVistas < AYUDAS) mostrarAyuda(this.campo); });
    n.addEventListener("pointerleave", ocultarAyuda);
  }
}

let conFoco = new Logo();
let conMouse = new Logo();
const roles = () => { conFoco.nodo.dataset.rol = "activo"; conMouse.nodo.dataset.rol = "encima"; };
roles();

function enfocar(campo) {
  // El logo que se está presionando debe seguir siendo el mismo botón, o el navegador no emite el clic.
  if (campo && conMouse.campo === campo) {
    [conFoco, conMouse] = [conMouse, conFoco];
    roles();
    conMouse.poner(null);
  } else conFoco.poner(campo);
}

// ---------- Lo que había antes ----------

// Varias inserciones seguidas se deshacen de una vez: siempre se vuelve a lo que escribió la persona.
const historia = new WeakMap();
const originalDe = (campo) => {
  const h = historia.get(campo);
  return h && campo.value === h.escrito ? h.original : campo.value;
};

function poner(campo, valor, original, opciones) {
  escribir(campo, valor, opciones);
  historia.set(campo, { original, escrito: campo.value });
}

function restaurar(campo, original) {
  escribir(campo, original);
  historia.delete(campo);
}

// ---------- Insertar con un clic ----------

let ultimoClic = null;

const ajustesDelClic = (campo) => {
  const corto = esDeUnRenglon(campo);
  return (corto ? prefs.clicCorto : prefs.clicLargo) ?? AJUSTES_CLIC[corto ? "corto" : "largo"];
};

function insertar(campo) {
  cerrarPopup("conservar", { avisar: false });
  const antes = originalDe(campo);
  const valor = claseDe(campo) === "texto" ? textoPara(campo, ajustesDelClic(campo), ++semilla).texto : valoresDe(campo)[0]?.[0];
  if (!valor) return;
  ultimoClic = campo;
  poner(campo, valor, antes);
  mostrarAviso(campo, antes);
}

// ---------- Aviso y ayuda ----------

const avisoConteo = h("span", { class: "aviso-conteo" });
const aviso = h("div", { class: "aviso", role: "status", hidden: true }, avisoConteo,
  h("button", { type: "button", class: "enlace", "data-accion": "deshacer-aviso" }, "Deshacer"));
const ayuda = h("div", { class: "ayuda", hidden: true, role: "tooltip" },
  h("b", null, "Clic"), ": insertar texto", h("br"), h("b", null, "Doble clic o mantener"), ": opciones");
capa.append(aviso, ayuda);
let avisado = null;
let relojAviso;
let campoAyuda = null;

function contarEnAviso() {
  const { campo } = avisado;
  const max = maximoDe(campo);
  const n = campo.value.length;
  avisoConteo.textContent = claseDe(campo) !== "texto" ? "Valor de prueba" : max ? `${n} de ${max} caracteres` : `${n} caracteres`;
}

function mostrarAviso(campo, antes) {
  ocultarAyuda();
  avisado = { campo, antes };
  contarEnAviso();
  // Algunas páginas recortan o dan formato al valor un instante después.
  setTimeout(() => {
    if (avisado?.campo !== campo) return;
    contarEnAviso();
    if (historia.has(campo)) historia.get(campo).escrito = campo.value;
  }, 60);
  aviso.hidden = false;
  clearTimeout(relojAviso);
  // Si se reemplazó algo que ya estaba escrito, Deshacer espera a que la persona siga con otra cosa.
  if (!antes || campo !== conFoco.campo) despedirAviso();
  animar();
}

function despedirAviso() {
  clearTimeout(relojAviso);
  relojAviso = setTimeout(ocultarAviso, DURACION_AVISO);
}

function ocultarAviso() {
  avisado = null;
  aviso.hidden = true;
}

aviso.querySelector("button").addEventListener("click", () => {
  const { campo, antes } = avisado;
  ultimoClic = null;
  ocultarAviso();
  restaurar(campo, antes);
});

function mostrarAyuda(campo) {
  if (!campo || avisado) return;
  campoAyuda = campo;
  ayuda.hidden = false;
  prefs.ayudasVistas += 1;
  guardar({ ayudasVistas: prefs.ayudasVistas });
  animar();
}

function ocultarAyuda() {
  campoAyuda = null;
  ayuda.hidden = true;
}

// ---------- Popup ----------

let popup = null;

function abrirPopup(campo, { trasClic = false } = {}) {
  const antes = originalDe(campo);
  cerrarPopup("conservar", { avisar: false });
  ocultarAviso();
  ocultarAyuda();
  const clase = claseDe(campo);
  const nombre = nombreDe(campo);
  let alAbrir;
  if (clase !== "texto") {
    // El primer clic del doble clic ya insertó un valor: se retira mientras se elige otro.
    if (trasClic) restaurar(campo, antes);
    popup = {
      campo, antes,
      ...popupDeValores({
        clase, nombre, valores: valoresDe(campo),
        alElegir: (v) => {
          popup.escrito = true;
          poner(campo, v, antes);
          cerrarPopup("conservar");
        },
        alCerrar: cerrarPopup,
      }),
    };
  } else {
    const unRenglon = esDeUnRenglon(campo);
    const clave = unRenglon ? "clicCorto" : "clicLargo";
    const max = maximoDe(campo);
    const aplicar = (motivo) => {
      const p = popup;
      if (motivo === "otro") semilla += 1;
      if (motivo !== "recordar") {
        let r = textoPara(campo, p.ajustes(), semilla);
        if (motivo === "otro" && r.texto === campo.value && p.ajustes().inicio) {
          // Un texto corto es todo «Lorem ipsum…»: la única forma de variarlo es soltar el inicio.
          p.sinInicio();
          r = textoPara(campo, p.ajustes(), semilla);
        }
        p.escrito = true;
        poner(campo, r.texto, antes, { definitivo: false });
        // Hay campos que al llenarse pasan el foco al siguiente, y eso ya cerró el popup.
        if (popup !== p) return;
        p.medir(campo.value.length, r);
      }
      if (p.recordar()) guardar({ [clave]: (prefs[clave] = p.ajustes()) });
      else if (prefs[clave] && motivo === "recordar") guardar({ [clave]: (prefs[clave] = null) });
    };
    popup = { campo, antes, ...popupDeTexto({ nombre, max, unRenglon, ajustes: ajustesDelClic(campo), recordar: !!prefs[clave], alCambiar: aplicar, alCerrar: cerrarPopup }) };
    alAbrir = () => aplicar("abrir");
  }
  popup.abierto = performance.now();
  capa.append(popup.raiz);
  animar();
  alAbrir?.();
}

function cerrarPopup(modo = "conservar", { avisar = true } = {}) {
  if (!popup) return;
  const { campo, antes, raiz, escrito } = popup;
  const teniaFoco = sombra.activeElement && raiz.contains(sombra.activeElement);
  popup = null;
  raiz.remove();
  if (!campo.isConnected) return;
  if (modo === "deshacer") restaurar(campo, antes);
  else if (escrito) {
    confirmar(campo);
    if (avisar) mostrarAviso(campo, antes);
  }
  if (teniaFoco) campo.focus({ preventScroll: true });
}

// El mousedown no debe quitarle el foco al campo, salvo al escribir la cantidad.
// `relatedTarget` no siempre dice que el foco va al popup: dentro de un web component señala a su contenedor.
let entrando = false;
capa.addEventListener("mousedown", (e) => {
  if (!e.target.closest('[data-k="cantidad"]')) return e.preventDefault();
  entrando = true;
  setTimeout(() => { entrando = false; });
});
capa.addEventListener("focusin", () => { entrando = false; });

// ---------- Ciclo de dibujo: solo corre mientras hay algo a la vista ----------

let cuadro = 0;
function animar() {
  cuadro ||= requestAnimationFrame(dibujar);
}

let montado = 0;
function dibujar(ahora) {
  cuadro = 0;
  if (popup && (!popup.campo.isConnected || popup.campo.readOnly || popup.campo.disabled)) cerrarPopup();
  if (avisado && !avisado.campo.isConnected) ocultarAviso();
  const referencia = popup?.campo ?? conFoco.campo ?? conMouse.campo ?? avisado?.campo;
  if (!referencia) return;
  if (!host.isConnected || ahora - montado > 200) {
    montado = ahora;
    montar();
  }
  // Un transform en <html> desplaza lo fijo: se compensa midiendo dónde quedó el contenedor.
  const origen = host.getBoundingClientRect();
  for (const logo of [conFoco, conMouse]) {
    try {
      logo.ubicar(origen, ahora);
    } catch {
      logo.poner(null); // una página extraña no debe detener el dibujo de lo demás
    }
  }
  const v = ventana();
  for (const [nodo, campo, lugar] of [
    [popup?.raiz, popup?.campo, lugarDelPopup], [aviso, avisado?.campo, lugarDelAviso], [ayuda, campoAyuda, lugarDelAviso],
  ]) {
    if (!nodo || !campo) continue;
    const { x, y } = lugar(cajaDe(campo), cajaDe(nodo), v);
    mover(nodo, x - origen.left, y - origen.top);
  }
  if (popup || avisado || conFoco.campo || conMouse.campo) animar();
}

// ---------- Eventos de la página ----------

function profundo(el) {
  while (el?.shadowRoot?.activeElement) el = el.shadowRoot.activeElement;
  return el;
}

// Al pasar de un campo a otro dentro del mismo shadow root el evento no llega al documento.
const raicesVistas = new WeakSet();
function vigilarRaices(e) {
  for (const n of e.composedPath()) {
    if (n instanceof ShadowRoot && n !== sombra && !raicesVistas.has(n)) {
      raicesVistas.add(n);
      n.addEventListener("focusin", alEnfocar, true);
      n.addEventListener("pointerover", alPasar, true);
    }
  }
}

const deLaExtension = (e) => e.composedPath().includes(host);

function alEnfocar(e) {
  if (apagada || deLaExtension(e)) return;
  vigilarRaices(e);
  const el = e.composedPath()[0];
  anotarContrasena(el);
  if (popup && el !== popup.campo) cerrarPopup();
  enfocar(esRellenable(el) ? el : null);
}

function alDesenfocar(e) {
  if (entrando || e.relatedTarget === host) {
    // El foco pasó a la cantidad del popup: para la página, el campo no se ha dejado.
    e.stopImmediatePropagation();
    return;
  }
  setTimeout(() => {
    const activo = profundo(document.activeElement);
    if (sombra.activeElement || activo === conFoco.campo) return;
    cerrarPopup(); // por ejemplo, un clic dentro de un iframe
    conFoco.poner(null);
    if (avisado) despedirAviso();
  });
}

// Lo que la persona escribe manda: ya no hay nada que deshacer ni opciones que aplicar encima.
function alEscribir(e) {
  const el = e.composedPath()[0];
  if (!e.isTrusted || deLaExtension(e)) return;
  if (popup?.campo === el) cerrarPopup("conservar", { avisar: false });
  if (avisado?.campo === el) ocultarAviso();
  historia.delete(el);
}

let relojMouse;
function alPasar(e) {
  if (apagada || e.pointerType === "touch") return;
  clearTimeout(relojMouse);
  if (deLaExtension(e)) return;
  vigilarRaices(e);
  const el = e.composedPath()[0];
  if (el === conMouse.campo) return;
  if (el !== conFoco.campo && !popup && esRellenable(el)) conMouse.poner(el);
  else if (conMouse.campo) relojMouse = setTimeout(() => conMouse.poner(null), 150);
}

window.addEventListener("focusin", alEnfocar, true);
window.addEventListener("focusout", alDesenfocar, true);
window.addEventListener("blur", (e) => { if (entrando || e.relatedTarget === host) e.stopImmediatePropagation(); }, true);
window.addEventListener("input", alEscribir, true);
window.addEventListener("pointerover", alPasar, true);
document.addEventListener("pointerleave", () => conMouse.poner(null));
window.addEventListener("pointerdown", (e) => { if (popup && !deLaExtension(e)) cerrarPopup(); }, true);

let tragarEscape = false;
window.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || !popup) return;
  // Solo cierra el popup, no el modal de la página que haya debajo.
  e.preventDefault();
  e.stopImmediatePropagation();
  tragarEscape = true;
  cerrarPopup();
}, true);
window.addEventListener("keyup", (e) => {
  if (e.key === "Escape" && tragarEscape) {
    tragarEscape = false;
    e.stopImmediatePropagation();
  }
}, true);

// ---------- Arranque ----------

function revisarSitio() {
  // En un iframe manda el sitio de la pestaña, si el navegador lo dice.
  const arriba = location.ancestorOrigins?.length ? location.ancestorOrigins[location.ancestorOrigins.length - 1] : location.href;
  apagada = [sitioDe(arriba), sitioDe(location.href)].some((x) => x && prefs.sitiosApagados.includes(x));
  if (apagada) {
    cerrarPopup("conservar", { avisar: false });
    ocultarAviso();
    ocultarAyuda();
    conFoco.poner(null);
    conMouse.poner(null);
    return;
  }
  const el = profundo(document.activeElement);
  if (esRellenable(el)) enfocar(el);
}

alCambiarPreferencias((cambios) => {
  Object.assign(prefs, cambios);
  if ("sitiosApagados" in cambios) revisarSitio();
});
leerPreferencias().then((p) => { prefs = p; revisarSitio(); });
