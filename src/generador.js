// Genera lorem ipsum. No toca el DOM: con la misma semilla da siempre el mismo texto.

const PALABRAS =
  "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum".split(" ");
const INICIO = "Lorem ipsum dolor sit amet, consectetur adipiscing elit";
const ORACIONES_POR_PARRAFO = { corto: 2, medio: 4, largo: 7 };

export const CANTIDAD_INICIAL = { parrafos: 2, oraciones: 3, palabras: 8, caracteres: 50 };
export const TOPE = { parrafos: 100, oraciones: 500, palabras: 5000, caracteres: 100000 };

const mayuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// mulberry32
function azar(semilla) {
  let a = semilla | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function palabras(r, n) {
  const lista = [];
  while (lista.length < n) {
    const p = PALABRAS[Math.floor(r() * PALABRAS.length)];
    if (p !== lista.at(-1)) lista.push(p);
  }
  return lista;
}

function oracion(r) {
  const p = palabras(r, 6 + Math.floor(r() * 7));
  if (p.length > 8) p[3] += ",";
  return mayuscula(p.join(" ")) + ".";
}

const oraciones = (r, n, inicio) =>
  Array.from({ length: n }, (_, i) => (i === 0 && inicio ? INICIO + "." : oracion(r)));

/**
 * Largo que cuenta contra el máximo. El navegador envía cada salto de línea de un textarea
 * como CRLF, así que un salto ocupa dos lugares en la columna de la base de datos.
 */
export const largoEnviado = (t) => t.length + (t.match(/\n/g)?.length ?? 0);

/** Recorta en un espacio y cierra con punto, sin pasar de `max`. `costo` dice cuánto ocupa un texto. */
export function recortar(texto, max, costo = largoEnviado) {
  if (costo(texto) <= max) return texto;
  if (max < 4) return texto.slice(0, max).trim();
  // Se reserva un lugar para el punto final.
  let corte = texto.slice(0, max - 1);
  while (corte.length > 1 && costo(corte) > max - 1) corte = corte.slice(0, -1);
  // Si el corte cayó justo al final de una palabra, esa palabra se conserva.
  if (/[^\s.,]/.test(texto.charAt(corte.length))) {
    const espacio = corte.search(/\s\S*$/);
    if (espacio > corte.length / 2) corte = corte.slice(0, espacio);
  }
  return corte.replace(/[\s.,]+$/, "") + ".";
}

/**
 * @param {{unidad:"parrafos"|"oraciones"|"palabras"|"caracteres", cantidad:number,
 *   largo?:"corto"|"medio"|"largo", inicio?:boolean, max?:number, porParrafo?:number, semilla?:number}} o
 *   `max` en 0 significa sin máximo. `porParrafo` es lo que añaden las etiquetas de cada párrafo en un editor.
 * @returns {{texto:string, pedido:number, recortado:boolean}}
 */
export function generar(o) {
  const r = azar(o.semilla ?? 7);
  const max = o.max || 0;
  const extra = o.porParrafo || 0;
  const n = Math.min(TOPE[o.unidad], Math.max(1, Math.floor(o.cantidad) || 1));

  if (o.unidad === "caracteres") {
    const pedidos = max ? Math.min(n, Math.max(1, max - extra)) : n;
    let t = o.inicio ? INICIO + "." : oracion(r);
    while (t.length < pedidos) t += " " + oracion(r);
    t = t.slice(0, pedidos);
    if (t.endsWith(" ")) t = t.slice(0, -1) + ".";
    return { texto: t, pedido: n, recortado: pedidos < n };
  }

  let t;
  if (o.unidad === "parrafos") {
    const porParrafo = ORACIONES_POR_PARRAFO[o.largo] ?? ORACIONES_POR_PARRAFO.medio;
    t = Array.from({ length: n }, (_, i) => oraciones(r, porParrafo, o.inicio && i === 0).join(" ")).join("\n\n");
  } else if (o.unidad === "oraciones") {
    t = oraciones(r, n, o.inicio).join(" ");
  } else {
    const base = o.inicio ? INICIO.split(" ").slice(0, n) : [];
    t = mayuscula([...base, ...palabras(r, n - base.length)].join(" ").replace(/,$/, ""));
  }
  const texto = max ? recortar(t, max, (c) => largoEnviado(c) + extra * c.split("\n\n").length) : t;
  return { texto, pedido: t.length, recortado: texto !== t };
}
