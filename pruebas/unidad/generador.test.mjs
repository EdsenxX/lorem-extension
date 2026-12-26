import test from "node:test";
import assert from "node:assert/strict";
import { generar, largoEnviado, recortar } from "../../src/generador.js";

const UNIDADES = ["parrafos", "oraciones", "palabras", "caracteres"];

test("nunca pasa del máximo, con saltos de línea contados como CRLF", () => {
  for (const unidad of UNIDADES) for (let max = 1; max <= 300; max++) for (const inicio of [true, false]) {
    const { texto } = generar({ unidad, cantidad: unidad === "caracteres" ? 400 : 4, inicio, max, semilla: max });
    assert.ok(texto.length > 0 && largoEnviado(texto) <= max, `${unidad} máx ${max}: ${largoEnviado(texto)}`);
  }
});

test("caracteres da el largo exacto y no termina en espacio", () => {
  for (let n = 1; n <= 600; n++) for (const inicio of [true, false]) {
    const { texto } = generar({ unidad: "caracteres", cantidad: n, inicio, semilla: n });
    assert.equal(texto.length, n);
    assert.doesNotMatch(texto, /\s$/);
  }
});

test("respeta la cantidad pedida", () => {
  assert.equal(generar({ unidad: "parrafos", cantidad: 5, largo: "corto" }).texto.split("\n\n").length, 5);
  assert.equal(generar({ unidad: "oraciones", cantidad: 7 }).texto.match(/\./g).length, 7);
  for (let n = 1; n <= 30; n++) for (const inicio of [true, false]) {
    assert.equal(generar({ unidad: "palabras", cantidad: n, inicio, semilla: n }).texto.split(" ").length, n);
  }
});

test("el largo del párrafo cambia el tamaño", () => {
  const [a, b, c] = ["corto", "medio", "largo"].map((largo) => generar({ unidad: "parrafos", cantidad: 3, largo }).texto.length);
  assert.ok(a < b && b < c);
});

test("«Lorem ipsum» al inicio es opcional y la semilla es estable", () => {
  assert.match(generar({ unidad: "parrafos", cantidad: 1, inicio: true }).texto, /^Lorem ipsum dolor/);
  assert.doesNotMatch(generar({ unidad: "oraciones", cantidad: 1, inicio: false, semilla: 3 }).texto, /^Lorem ipsum dolor sit/);
  const o = { unidad: "oraciones", cantidad: 3, semilla: 9 };
  assert.equal(generar(o).texto, generar(o).texto);
  assert.notEqual(generar(o).texto, generar({ ...o, semilla: 10 }).texto);
});

test("recorta en palabra completa y avisa", () => {
  assert.equal(recortar("Lorem ipsum dolor sit amet", 12), "Lorem ipsum.");
  assert.equal(recortar("Lorem ipsum dolor sit amet", 15), "Lorem ipsum.");
  assert.equal(recortar("Lorem ipsum, dolor sit", 13), "Lorem ipsum.");
  assert.equal(recortar("corto", 10), "corto");
  const r = generar({ unidad: "parrafos", cantidad: 3, max: 100 });
  assert.ok(r.recortado && r.pedido > 100);
  assert.equal(generar({ unidad: "palabras", cantidad: 2, max: 100 }).recortado, false);
});

test("cantidades absurdas no cuelgan ni fallan", () => {
  for (const cantidad of [0, -5, NaN, 1e12, 2.7]) for (const unidad of UNIDADES) assert.ok(generar({ unidad, cantidad }).texto.length > 0);
});

test('en un editor, el máximo cuenta las etiquetas de cada párrafo', () => {
  for (const max of [40, 120, 300, 777]) {
    for (let semilla = 1; semilla < 40; semilla++) {
      const { texto } = generar({ unidad: 'parrafos', cantidad: 3, largo: 'corto', inicio: true, max, porParrafo: 7, semilla });
      const parrafos = texto.split('\n\n');
      const html = parrafos.map((p) => `<p>${p}</p>`).join('');
      assert.ok(html.length <= max, `${html.length} > ${max}`);
      assert.ok(parrafos.every((p) => p.trim()), 'quedó un párrafo vacío');
    }
  }
});

test('recortar respeta el costo que se le indique', () => {
  const doble = (t) => t.length * 2;
  const r = recortar('uno dos tres cuatro cinco', 30, doble);
  assert.ok(doble(r) <= 30 && /^uno dos.*\.$/.test(r), r);
  assert.equal(recortar('uno dos', 14, doble), 'uno dos');
});
