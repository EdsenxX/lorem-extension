// Construye nodos sin innerHTML: funciona en páginas con Trusted Types y CSP estricta.
const SVG = "http://www.w3.org/2000/svg";

function crear(nodo, atributos, hijos) {
  for (const [k, v] of Object.entries(atributos ?? {})) {
    if (k === "checked" || k === "value") nodo[k] = v;
    else if (v === true) nodo.setAttribute(k, "");
    else if (v !== false && v != null) nodo.setAttribute(k, v);
  }
  nodo.append(...hijos.flat().filter((h) => h != null));
  return nodo;
}

export const h = (etiqueta, atributos, ...hijos) => crear(document.createElement(etiqueta), atributos, hijos);
export const s = (etiqueta, atributos, ...hijos) => crear(document.createElementNS(SVG, etiqueta), atributos, hijos);

export const marca = () =>
  s("svg", { viewBox: "0 0 20 20", "aria-hidden": "true", class: "marca" },
    s("rect", { width: 20, height: 20, rx: 5, class: "fondo" }),
    s("path", { d: "M10.4 4.2H8.3a3.5 3.5 0 0 0 0 7h2.1z", class: "tinta" }),
    s("path", { d: "M9 4.2h6v1.7h-1v9.9h-1.7V5.9h-1.6v9.9H9z", class: "tinta" }));

export const equis = () =>
  s("svg", { viewBox: "0 0 14 14", "aria-hidden": "true", class: "equis" }, s("path", { d: "M2.5 2.5l9 9M11.5 2.5l-9 9" }));
