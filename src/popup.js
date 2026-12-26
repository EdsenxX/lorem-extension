// El popup de opciones. Solo pinta y avisa: quién escribe en el campo es contenido.js.
import { h, marca, equis } from "./dom.js";
import { CANTIDAD_INICIAL, TOPE } from "./generador.js";

const UNIDADES = [["parrafos", "Párrafos"], ["oraciones", "Oraciones"], ["palabras", "Palabras"], ["caracteres", "Caracteres"]];
const LARGOS = [["corto", "Corto"], ["medio", "Medio"], ["largo", "Largo"]];

const boton = (accion, texto, clase = "boton") => h("button", { type: "button", class: clase, "data-accion": accion }, texto);

function marco(tipo, titulo, detalle, ...cuerpo) {
  return h("section", { class: "popup", "data-tipo": tipo, role: "dialog", "aria-label": titulo },
    h("div", { class: "cabeza" }, marca(),
      h("div", null, h("strong", null, titulo), h("span", { title: detalle }, detalle)),
      h("button", { type: "button", class: "cerrar", "data-accion": "cerrar", "aria-label": "Cerrar" }, equis())),
    ...cuerpo);
}

function grupo(k, etiqueta, opciones, elegida, ocultas = []) {
  return h("div", { class: "grupo", role: "radiogroup", "aria-label": etiqueta },
    opciones.map(([valor, texto]) =>
      h("label", { hidden: ocultas.includes(valor) },
        h("input", { type: "radio", name: k, "data-k": k, value: valor, checked: valor === elegida }), h("span", null, texto))));
}

const casilla = (k, texto, marcada, oculta) =>
  h("label", { class: "casilla", hidden: oculta }, h("input", { type: "checkbox", "data-k": k, checked: marcada }), h("span", null, texto));

/**
 * @param {{nombre:string, max:number, unRenglon:boolean, ajustes:object, recordar:boolean,
 *   alCambiar:(motivo:"ajustes"|"teclado"|"otro"|"recordar")=>void, alCerrar:(modo:"conservar"|"deshacer")=>void}} o
 */
export function popupDeTexto(o) {
  const unidad = o.unRenglon && o.ajustes.unidad === "parrafos" ? "palabras" : o.ajustes.unidad;
  const cantidad = h("input", { type: "number", min: 1, step: 1, "data-k": "cantidad", "aria-label": "Cantidad", value: String(o.ajustes.cantidad) });
  const filaLargo = h("div", { class: "fila" }, h("span", null, "Largo del párrafo"), grupo("largo", "Largo del párrafo", LARGOS, o.ajustes.largo));
  const relleno = h("i");
  const barra = h("span", { class: "barra", hidden: !o.max }, relleno);
  const conteo = h("span", { class: "conteo" });
  const recorte = h("span", { class: "recorte" });
  const medidor = h("div", { class: "medidor" }, barra,
    h("div", null, conteo, o.max ? boton("llenar", "Llenar al máximo", "enlace") : null), recorte);

  const raiz = marco("texto", "Generar texto", `${o.nombre}, ${o.max ? `máximo ${o.max}` : "sin máximo"}`,
    grupo("unidad", "Unidad", UNIDADES, unidad, o.unRenglon ? ["parrafos"] : []),
    h("div", { class: "fila" }, h("span", null, "Cantidad"),
      h("div", { class: "pasos" },
        h("button", { type: "button", "data-accion": "menos", "aria-label": "Menos" }, "−"), cantidad,
        h("button", { type: "button", "data-accion": "mas", "aria-label": "Más" }, "+"))),
    filaLargo,
    h("div", { class: "casillas" },
      casilla("inicio", "Empezar con «Lorem ipsum»", o.ajustes.inicio),
      casilla("respetar", "Respetar el máximo del campo", o.ajustes.respetar, !o.max),
      casilla("recordar", "Usar estos ajustes al dar un clic", o.recordar)),
    medidor,
    h("div", { class: "pie" }, boton("otro", "Otro texto"), h("span", { class: "hueco" }), boton("deshacer", "Deshacer"), boton("listo", "Listo", "boton principal")));

  const uno = (sel) => raiz.querySelector(sel);
  const leerCantidad = () => Math.min(TOPE[leer("unidad")], Math.max(1, Math.floor(Number(cantidad.value)) || 1));
  const leer = (k) => uno(`[data-k="${k}"]:checked`).value;
  const poner = (k, valor) => { uno(`[data-k="${k}"][value="${valor}"]`).checked = true; };
  const cambio = (motivo = "ajustes") => { filaLargo.hidden = leer("unidad") !== "parrafos"; o.alCambiar(motivo); };
  filaLargo.hidden = unidad !== "parrafos";
  if (unidad !== o.ajustes.unidad) cantidad.value = String(CANTIDAD_INICIAL[unidad]);

  raiz.addEventListener("click", (e) => {
    const accion = e.target.closest("[data-accion]")?.dataset.accion;
    if (accion === "menos" || accion === "mas") {
      const paso = leer("unidad") === "caracteres" ? 10 : 1;
      const actual = leerCantidad();
      cantidad.value = String(accion === "mas" ? Math.min(TOPE[leer("unidad")], actual + paso) : Math.max(1, actual - paso));
      cambio();
    } else if (accion === "otro") cambio("otro");
    else if (accion === "llenar") {
      poner("unidad", "caracteres");
      cantidad.value = String(o.max);
      cambio();
    } else if (accion === "deshacer") o.alCerrar("deshacer");
    else if (accion === "listo" || accion === "cerrar") o.alCerrar("conservar");
  });
  raiz.addEventListener("input", (e) => {
    const k = e.target.dataset.k;
    if (k === "cantidad" && !(Number(cantidad.value) >= 1)) return; // a medio escribir
    if (k === "unidad") cantidad.value = String(CANTIDAD_INICIAL[leer("unidad")]);
    cambio(k === "recordar" ? "recordar" : k === "cantidad" ? "teclado" : "ajustes");
  });
  cantidad.addEventListener("change", () => { cantidad.value = String(leerCantidad()); });
  cantidad.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    e.preventDefault(); // el foco vuelve al campo, y ahí Enter enviaría el formulario o partiría el texto
    o.alCerrar("conservar");
  });

  return {
    raiz,
    cantidad,
    ajustes: () => ({
      unidad: leer("unidad"), cantidad: leerCantidad(), largo: leer("largo"),
      inicio: uno("[data-k=inicio]").checked, respetar: uno("[data-k=respetar]").checked,
    }),
    sinInicio: () => { uno("[data-k=inicio]").checked = false; },
    recordar: () => uno("[data-k=recordar]").checked,
    medir(largo, { pedido, recortado }) {
      const excede = o.max > 0 && largo > o.max;
      conteo.textContent = o.max ? `${largo} de ${o.max} caracteres` : `${largo} caracteres`;
      recorte.textContent = excede ? "Pasa el máximo del campo" : recortado ? `Recortado: completo mide ${pedido}` : "";
      medidor.classList.toggle("ajustado", excede || recortado);
      relleno.style.width = o.max ? `${Math.min(100, (largo / o.max) * 100)}%` : "0";
    },
  };
}

const TITULOS = { email: "Correo de prueba", tel: "Teléfono de prueba", url: "Dirección web de prueba", fecha: "Fecha de prueba" };

export function popupDeValores({ clase, nombre, valores, alElegir, alCerrar }) {
  const raiz = marco("valores", TITULOS[clase] ?? "Número de prueba", nombre,
    h("div", { class: "valores" }, valores.map(([valor, nota]) =>
      h("button", { type: "button", "data-accion": "valor", "data-valor": valor }, valor, h("small", null, nota)))));
  raiz.addEventListener("click", (e) => {
    const b = e.target.closest("[data-accion]");
    if (b?.dataset.accion === "valor") alElegir(b.dataset.valor);
    else if (b) alCerrar("conservar");
  });
  return { raiz };
}
