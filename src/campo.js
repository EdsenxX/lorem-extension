// Todo lo que se sabe de un campo: si se puede llenar, qué admite y cómo escribir en él.
import { generar } from "./generador.js";
import { editorDe, esBloque, esEditor, esEditorCorto, escribirEnEditor, fotografiar, fuenteDe, marcoDe, restaurarEditor, textoDe } from "./editor.js";

const TIPOS_TEXTO = new Set(["text", "search", "email", "tel", "url"]);
const TIPOS_FECHA = new Set(["date", "time", "datetime-local", "month", "week"]);
// Se aplica a cada nombre ya normalizado: "numeroTarjeta", "numero_de_tarjeta" y "Número de tarjeta" dan lo mismo.
const SENSIBLE = new RegExp([
  "\\b(?:user ?)?pass\\b", "passw", "passphrase", "\\bpwd\\b", "contrasena", "\\b(?:nip|pin|otp|cvv|cvc|csc)\\b",
  "card ?(?:number|num\\b|no\\b)", "\\bcc ?num", "\\b(?:numero|num|no|nro)(?: de)?(?: la| tu| su)? ?tarjeta\\b", "^tarjeta$",
  "\\btarjeta(?: de)? (?:credito|debito|numero|num)\\b", "\\b(?:security|verification) ?code\\b", "\\bcodigo(?: de)? ?(?:seguridad|verificacion)\\b",
].join("|"));
const AUTOCOMPLETE_SENSIBLE = /(^|\s)(cc-\S+|one-time-code|current-password|new-password)(\s|$)/i;

// Un campo que alguna vez fue contraseña lo sigue siendo aunque "ver contraseña" lo pase a texto.
const fueronContrasena = new WeakSet();
const maximoAprendido = new WeakMap();

export const normalizar = (t) =>
  t.replace(/([a-z\d])([A-Z])/g, "$1 $2").replace(/([A-Za-z])(\d)/g, "$1 $2").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z\d]+/g, " ").trim();

/** Tarjetas, códigos y contraseñas que no usan type="password" ni autocomplete. */
export const nombreSensible = (...nombres) => nombres.some((n) => n && n.length <= 80 && SENSIBLE.test(normalizar(n)));

/** Firefox trata month y week como texto; el atributo dice lo que la página espera. */
const tipoDe = (el) => {
  const pedido = el.getAttribute("type")?.toLowerCase();
  return el.type === "text" && (pedido === "month" || pedido === "week") ? pedido : el.type;
};

const numero = (v) => (v === "" || v == null || Number.isNaN(Number(v)) ? null : Number(v));

export function anotarContrasena(el) {
  if (el?.localName === "input" && el.type === "password") fueronContrasena.add(el);
}

/** El campo que corresponde a un nodo de la página (el propio input o el editor que lo contiene), o null. */
export function campoDe(nodo) {
  if (nodo?.localName === "input" || nodo?.localName === "textarea") return esRellenable(nodo) ? nodo : null;
  const editor = editorDe(nodo);
  return editor && esRellenable(editor) ? editor : null;
}

export function esRellenable(el) {
  if (esEditor(el)) return editorDe(el) === el && !nombreSensible(el.id, el.getAttribute("aria-label"), fuenteDe(el)?.name);
  if (el.localName === "input" && !TIPOS_TEXTO.has(el.type) && !TIPOS_FECHA.has(el.type) && el.type !== "number") {
    anotarContrasena(el);
    return false;
  }
  if (el.readOnly || el.matches(":disabled") || fueronContrasena.has(el)) return false;
  if (AUTOCOMPLETE_SENSIBLE.test(el.getAttribute("autocomplete") ?? "")) return false;
  return !nombreSensible(el.name, el.id, el.getAttribute("aria-label"), el.placeholder, el.labels?.[0]?.textContent.replace(/\s+/g, " ").trim());
}

/** Un textarea de un solo renglón se trata como input. */
export const esDeUnRenglon = (el) => esEditor(el) ? esEditorCorto(el) : el.localName === "input" || el.rows === 1 || el.clientHeight < 46;

/** "texto" abre el popup de opciones; las demás clases, una lista de valores válidos. */
export function claseDe(el) {
  if (el.localName === "textarea" || esEditor(el)) return "texto";
  if (TIPOS_FECHA.has(tipoDe(el))) return "fecha";
  if (["email", "tel", "url", "number"].includes(el.type)) return el.type;
  const pista = `${el.name} ${el.id} ${el.getAttribute("autocomplete") ?? ""}`;
  if (/e-?mail|correo/i.test(pista)) return "email";
  if (/tel[eé]fono|celular|\btel\b|\bphone\b/i.test(pista) || el.inputMode === "tel") return "tel";
  if (el.inputMode === "numeric" || soloDigitos(el.pattern)) return "digitos";
  if (el.inputMode === "decimal") return "decimal";
  return "texto";
}

function soloDigitos(patron) {
  return /^\^?(?:\\d|\[0-9\]|\[\\d\])(?:\{(\d+)(?:,(\d*))?\}|[+*])?\$?$/.exec(patron || "");
}

// ---------- Máximo permitido ----------

const ATRIBUTOS_MAXIMO = [
  "data-maxlength", "data-max-length", "data-val-length-max", "data-val-maxlength-max", "data-rule-maxlength",
  "data-parsley-maxlength", "ng-maxlength", "data-ng-maxlength",
];
const UNIDAD = "(?:caracteres|car[aá]cter|characters?|chars?|letras)";
const RE_MAXIMO = new RegExp(`(?:m[aá]x(?:imo|imum|\\.)?|hasta|up to|l[ií]mite)[\\s.:]*(?:de\\s+|of\\s+)?(\\d{1,6})\\s*(?:${UNIDAD}|\\)|$)`, "i");
const RE_AL_REVES = new RegExp(`(\\d{1,6})\\s*${UNIDAD}\\s*(?:m[aá]x|como m[aá]ximo)`, "i");
const RE_RESTANTES = new RegExp(`(?:quedan?|restan?)\\s*(\\d{1,6})\\s*${UNIDAD}|(\\d{1,6})\\s*${UNIDAD}\\s*(?:restantes|disponibles|remaining|left)`, "i");
const RE_CONTADOR = new RegExp(`(?:^|\\s)(\\d{1,6})\\s*(?:/|de|of)\\s*(\\d{1,6})\\s*(${UNIDAD})?\\s*$`, "i");

export function maximoEnTexto(texto, largoActual) {
  const t = texto.replace(/\s+/g, " ").replace(/(\d)[.,](?=\d{3}(?!\d))/g, "$1").trim();
  if (!t || t.length > 160) return 0;
  const directo = RE_MAXIMO.exec(t) ?? RE_AL_REVES.exec(t);
  if (directo) return Number(directo[1]);
  const quedan = RE_RESTANTES.exec(t);
  if (quedan) return largoActual + Number(quedan[1] ?? quedan[2]);
  const contador = RE_CONTADOR.exec(t);
  // "1 de 3" puede ser un paso o una página: sin la palabra "caracteres" debe coincidir con lo escrito.
  if (contador && (contador[3] || (Number(contador[1]) === largoActual && Number(contador[2]) >= 10))) return Number(contador[2]);
  return 0;
}

const OTRO_CAMPO = "input, textarea, select, label, [contenteditable]";
function textosCercanos(el) {
  if (esEditor(el) && el.localName !== "iframe" && esBloque(el)) return []; // sus vecinos son contenido, no ayudas
  const raiz = el.getRootNode();
  const caja = esEditor(el) ? marcoDe(el) : el;
  const descritos = `${el.getAttribute("aria-describedby") ?? ""} ${el.getAttribute("aria-labelledby") ?? ""}`.split(/\s+/).filter(Boolean).map((id) => raiz.getElementById?.(id));
  const vecinos = [caja.nextElementSibling, caja.nextElementSibling?.nextElementSibling, caja.parentElement?.nextElementSibling]
    // Un vecino con campos propios habla de otro campo.
    .filter((v) => v && !v.matches(OTRO_CAMPO) && !v.querySelector(OTRO_CAMPO));
  return [...(el.labels ?? fuenteDe(el)?.labels ?? []), ...descritos, ...vecinos].filter(Boolean).map((n) => n.textContent).concat(el.placeholder ?? "");
}

/** Máximo de caracteres del campo, o 0 si no se detecta ninguno. */
export function maximoDe(el, { deTextos = true } = {}) {
  if (el.maxLength > 0) return el.maxLength;
  if (esEditor(el) && maximoDeFuente(el)) return maximoDeFuente(el);
  for (const a of ATRIBUTOS_MAXIMO) {
    const n = numero(el.getAttribute(a));
    if (n > 0) return n;
  }
  const patron = /^\^?(?:\.|\[[^\]]+\]|\\[wds])\{\d*,(\d+)\}\$?$/.exec(el.pattern || "");
  if (patron) return Number(patron[1]);
  for (const t of deTextos ? textosCercanos(el) : []) {
    const n = maximoEnTexto(t, leer(el).length);
    if (n > 0) return n;
  }
  return maximoAprendido.get(el) ?? 0;
}

// En un editor, el máximo del <textarea> original cuenta también las etiquetas: es HTML lo que se guarda.
const maximoDeFuente = (el) => {
  const fuente = fuenteDe(el);
  return fuente ? maximoDe(fuente, { deTextos: false }) : 0;
};
const ETIQUETAS_POR_PARRAFO = "<p></p>".length;

export function nombreDe(el) {
  if (esEditor(el)) {
    const rotulo = fuenteDe(el)?.labels?.[0] ?? el.ownerDocument.getElementById(el.getAttribute("aria-labelledby")?.split(/\s+/)[0] ?? "");
    const bloque = el.closest("[data-title]")?.dataset.title;
    if (bloque) return limpiarNombre(bloque);
    const propio = marcoDe(el) === el ? el.getAttribute("aria-label") : ""; // los editores conocidos ponen ahí ayuda, no un nombre
    return limpiarNombre(rotulo?.textContent || propio || el.dataset.placeholder || "Editor de texto");
  }
  return limpiarNombre(el.labels?.[0]?.textContent || el.getAttribute("aria-label") || el.placeholder || el.name || "");
}

function limpiarNombre(etiqueta) {
  return etiqueta.replace(/\s+/g, " ").replace(/\s*\(m[aá]x[^)]*\)/i, "").replace(/[\s:*]+$/, "").trim() || "Campo sin nombre";
}

// ---------- Lectura y escritura ----------

export const leer = (el) => (esEditor(el) ? textoDe(el) : el.value);

/** Lo necesario para dejar el campo como estaba: el valor, o una foto del contenido con formato. */
export const respaldar = (el) => (esEditor(el) ? fotografiar(el) : el.value);
export const estabaVacio = (respaldo) => (typeof respaldo === "string" ? !respaldo : !respaldo || respaldo.vacio);

export function reponer(el, respaldo) {
  if (esEditor(el)) restaurarEditor(el, respaldo);
  else escribir(el, respaldo);
}

/**
 * Escribe como si lo hubiera hecho la persona. El content script ve el campo sin los añadidos de la
 * página, así que asignar `value` llega al valor nativo y React, Vue y Angular notan el cambio.
 */
export function escribir(el, valor, { definitivo = true } = {}) {
  if (esEditor(el)) return void escribirEnEditor(el, valor);
  const anterior = el.value;
  el.value = valor;
  el.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertReplacementText", data: valor }));
  if (definitivo) confirmar(el);
  const quedo = el.value;
  if (claseDe(el) === "texto" && quedo && quedo !== anterior && quedo.length < valor.length && valor.startsWith(quedo)) {
    maximoAprendido.set(el, quedo.length);
  }
}

/** Avisa que el valor ya es definitivo: `keyup` lo usan los contadores hechos con jQuery. */
export function confirmar(el) {
  if (esEditor(el)) return; // cada editor avisa de sus cambios a su manera
  el.dispatchEvent(new KeyboardEvent("keyup", { bubbles: true, composed: true }));
  el.dispatchEvent(new Event("change", { bubbles: true }));
}

// ---------- Valores para campos con formato ----------

function cumplePatron(el, valor) {
  if (!el.pattern) return true;
  try {
    return new RegExp(`^(?:${el.pattern})$`, "u").test(valor);
  } catch {
    return true;
  }
}

function queCaben(el, opciones) {
  const max = el.maxLength > 0 ? el.maxLength : Infinity;
  const caben = opciones.filter(([v]) => v.length <= max);
  const validas = caben.filter(([v]) => cumplePatron(el, v));
  return (validas.length ? validas : caben).slice(0, 3);
}

const decimales = (n) => (String(n).split(".")[1] ?? "").length;

export function valoresNumero({ min, max, step, base }) {
  const paso = step === "any" ? 0.01 : numero(step) > 0 ? Number(step) : 1;
  const origen = min ?? base ?? 0;
  const bajo = min ?? Math.min(1, max ?? 1);
  const alto = max ?? Math.max(9999, bajo + paso * 100);
  const cifras = Math.max(decimales(paso), decimales(origen));
  const alinear = (v, redondeo) => {
    const n = origen + redondeo((v - origen) / paso + (redondeo === Math.ceil ? -1e-9 : 1e-9)) * paso;
    return Number(n.toFixed(cifras));
  };
  const lista = [
    [alinear(bajo + (alto - bajo) * 0.42, Math.floor), "Dentro del rango"],
    [alinear(bajo, Math.ceil), min == null ? "Pequeño" : "Mínimo permitido"],
    [alinear(alto, Math.floor), max == null ? "Grande" : "Máximo permitido"],
  ];
  if (lista[0][0] < lista[1][0]) lista.shift();
  return sinRepetir(lista.map(([v, nota]) => [v.toFixed(cifras), nota]));
}

const sinRepetir = (lista) => lista.filter(([v], i) => lista.findIndex(([w]) => w === v) === i);

const DIA = 86400000;
const dos = (n) => String(n).padStart(2, "0");
export const mesISO = (meses) => `${1970 + Math.floor(meses / 12)}-${dos((((meses % 12) + 12) % 12) + 1)}`;
export function semanaISO(ms) {
  // La semana ISO pertenece al año de su jueves.
  const dia = (new Date(ms).getUTCDay() + 6) % 7;
  const jueves = new Date(ms + (3 - dia) * DIA);
  const año = jueves.getUTCFullYear();
  return `${año}-W${dos(1 + Math.floor((jueves.getTime() - Date.UTC(año, 0, 1)) / (7 * DIA)))}`;
}
function valoresFecha(el) {
  const sonda = el.ownerDocument.createElement("input");
  const tipo = tipoDe(el);
  sonda.type = tipo;
  const nativo = sonda.type === tipo;
  const aNumero = (texto) => {
    sonda.value = texto;
    const n = nativo && sonda.value ? sonda.valueAsNumber : NaN;
    return Number.isNaN(n) ? null : n;
  };
  const d = new Date();
  const hoy = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const reloj = d.getHours() * 3600000 + d.getMinutes() * 60000;
  const propuestas = {
    date: [[hoy, "Hoy"], [hoy - 30 * DIA, "Hace 30 días"], [hoy + 30 * DIA, "En 30 días"]],
    "datetime-local": [[hoy + reloj, "Ahora"], [hoy + reloj - 30 * DIA, "Hace 30 días"], [hoy + reloj + 30 * DIA, "En 30 días"]],
    time: [[reloj, "Ahora"], [9 * 3600000, "Por la mañana"], [18 * 3600000, "Por la tarde"]],
    week: [[hoy, "Esta semana"], [hoy - 28 * DIA, "Hace 4 semanas"], [hoy + 28 * DIA, "En 4 semanas"]],
    month: [0, -1, 1].map((m) => [(d.getFullYear() - 1970) * 12 + d.getMonth() + m, ["Mes anterior", "Este mes", "Mes siguiente"][m + 1]]),
  }[tipo];
  const min = aNumero(el.min);
  const max = aNumero(el.max);
  const escala = { date: DIA, week: 7 * DIA, month: 1 }[tipo] ?? 1000;
  const paso = numero(el.step) > 0 ? Number(el.step) * escala : 0;
  const base = min ?? aNumero(el.defaultValue) ?? (tipo === "week" ? -259200000 : 0);
  return sinRepetir(
    propuestas.map(([n, nota]) => {
      let v = n;
      if (min != null && v < min) [v, nota] = [min, "Mínimo permitido"];
      if (max != null && v > max) [v, nota] = [max, "Máximo permitido"];
      if (paso) v = base + Math.floor((v - base) / paso) * paso;
      if (!nativo) return [tipo === "month" ? mesISO(v) : semanaISO(v), nota];
      sonda.valueAsNumber = v;
      return [sonda.value, nota];
    }),
  ).filter(([v]) => v);
}

function valoresDigitos(el) {
  const patron = soloDigitos(el.pattern);
  // En un campo numérico, "máximo: 5000" es un monto y no un largo.
  const max = maximoDe(el, { deTextos: false }) || numero(patron?.[2]) || (patron?.[1] && patron[2] === undefined ? Number(patron[1]) : 0);
  const min = Math.max(el.minLength, numero(patron?.[1]) ?? 0, 1);
  const cifras = (n) => "1234567890".repeat(Math.ceil(n / 10)).slice(0, n);
  const lista = [[cifras(max || Math.max(6, min)), max ? "Largo máximo" : "Normal"]];
  if (!max || min < max) lista.push([cifras(min), "Largo mínimo"]);
  return sinRepetir(lista);
}

/** Lista de [valor, nota]; el primero es el que inserta el clic sencillo. */
export function valoresDe(el) {
  switch (claseDe(el)) {
    case "email":
      return queCaben(el, [
        ["lorem.ipsum@example.com", "Normal"],
        ["lorem+ipsum@mail.example.com", "Con alias y subdominio"],
        ["consectetur.adipiscing.elit@example.com", "Largo"],
        ["lorem@example.com", "Corto"],
        ["l@example.com", "Corto"],
        ["a@b.mx", "Mínimo"],
      ]);
    case "tel":
      return queCaben(el, [
        ["5555550134", "10 dígitos"],
        ["55 5555 0134", "Con espacios"],
        ["+52 55 5555 0134", "Con código de país"],
        ["555-555-0134", "Con guiones"],
        ["55-5555-0134", "Con guiones"],
        ["(555) 555-0134", "Con paréntesis"],
        ["+525555550134", "Internacional"],
        ["55550134", "8 dígitos"],
      ]);
    case "url":
      return queCaben(el, [
        ["https://example.com/lorem-ipsum", "Normal"],
        ["https://www.example.com/dolor/sit?amet=1#elit", "Con parámetros"],
        ["https://example.com", "Solo dominio"],
        ["http://a.mx", "Mínima"],
      ]);
    case "number":
      return valoresNumero({ min: numero(el.min), max: numero(el.max), step: el.step, base: numero(el.defaultValue) });
    case "decimal":
      return queCaben(el, [["1234.50", "Con decimales"], ["1234", "Entero"], ["1", "Mínimo"]]);
    case "digitos":
      return valoresDigitos(el);
    case "fecha":
      return valoresFecha(el);
    default:
      return [];
  }
}

export const AJUSTES_CLIC = {
  corto: { unidad: "palabras", cantidad: 6, largo: "medio", inicio: true, respetar: true },
  largo: { unidad: "parrafos", cantidad: 2, largo: "medio", inicio: true, respetar: true },
};

/** Texto para un campo de clase "texto", dentro de su máximo y llegando a su mínimo. */
export function textoPara(el, ajustes, semilla) {
  const max = ajustes.respetar ? maximoDe(el) : 0;
  const porParrafo = max && esEditor(el) && maximoDeFuente(el) ? ETIQUETAS_POR_PARRAFO : 0;
  const resultado = generar({ ...ajustes, max, porParrafo, semilla });
  const min = max ? Math.min(el.minLength, max) : el.minLength;
  if (ajustes.respetar && resultado.texto.length < min) {
    return generar({ unidad: "caracteres", cantidad: min, inicio: ajustes.inicio, max, semilla });
  }
  return resultado;
}
