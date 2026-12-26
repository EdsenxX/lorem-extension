import test from "node:test";
import assert from "node:assert/strict";
import { maximoEnTexto, mesISO, nombreSensible, semanaISO, valoresNumero } from "../../src/campo.js";
import { sitioDe } from "../../src/almacen.js";
import { lugarDelPopup } from "../../src/posicion.js";

test("encuentra el máximo escrito cerca del campo", () => {
  for (const [texto, largo, esperado] of [
    ["Nombre (máx. 60)", 0, 60], ["Máximo 500 caracteres", 0, 500], ["Máximo de 80 caracteres", 0, 80], ["Max 200 characters", 0, 200],
    ["hasta 40 letras", 0, 40], ["250 caracteres máximo", 0, 250], ["0/250", 0, 250], ["12 / 300 caracteres", 12, 300],
    ["180 caracteres restantes", 20, 200], ["0 de 150", 0, 150],
    ["Máximo 1,000 caracteres", 0, 1000], ["0/2,000 caracteres", 0, 2000], ["Máximo 1.500 caracteres", 0, 1500],
    ["2,500 caracteres máximo", 0, 2500], ["Te quedan 190 caracteres", 10, 200],
    ["Paso 1 de 3", 0, 0], ["Paso 2 / 12", 0, 0], ["Máximo 3 archivos de 5 MB", 0, 0], ["Nombre", 0, 0], ["", 0, 0], ["Hasta 10 piezas", 0, 0],
  ]) assert.equal(maximoEnTexto(texto, largo), esperado, texto);
});

test("los números respetan mínimo, máximo y paso", () => {
  for (const [min, max, step] of [[1, 9999, "0.01"], [10, 20, "5"], [0, 1, "0.1"], [-5, 5, ""], [null, null, ""], [null, 10, ""], [3, null, "4"], [7, 7, ""], [0.5, 2.5, "0.25"], [1, 10, "any"], [null, -3, ""]]) {
    const lista = valoresNumero({ min, max, step, base: null });
    assert.ok(lista.length > 0);
    for (const [v] of lista) {
      const n = Number(v);
      const pasos = (n - (min ?? 0)) / (step === "any" ? 0.01 : Number(step) || 1);
      assert.ok(n >= (min ?? -Infinity) && n <= (max ?? Infinity), `${v} fuera de ${min}..${max}`);
      assert.ok(Math.abs(pasos - Math.round(pasos)) < 1e-6, `${v} no cae en el paso ${step}`);
    }
  }
});

test("reconoce el sitio de una dirección", () => {
  assert.equal(sitioDe("https://sub.example.com:8080/a?b"), "sub.example.com");
  assert.equal(sitioDe("file:///tmp/a.html"), "archivos locales");
  assert.equal(sitioDe("chrome://extensions"), "");
  assert.equal(sitioDe(""), "");
});

test("el popup queda entero en la ventana", () => {
  const popup = { width: 328, height: 400 };
  for (const [ancho, alto] of [[1280, 720], [500, 500], [344, 420]]) for (let x = 0; x < ancho; x += 60) for (let y = 0; y < alto; y += 40) {
    const campo = { left: x, right: Math.min(ancho, x + 200), top: y, bottom: y + 40 };
    const l = lugarDelPopup(campo, popup, { ancho, alto });
    assert.ok(l.x >= 8 && l.y >= 8 && l.x + 328 <= ancho - 8 && l.y + 400 <= alto - 8, JSON.stringify({ ancho, alto, campo, l }));
  }
});

test("reconoce campos sensibles por su nombre", () => {
  for (const n of ["numeroTarjeta", "numero_tarjeta", "numero_de_tarjeta", "Número de tarjeta", "tarjeta", "cardCvc", "cardNumber", "cardnumber", "creditcardnumber", "ccnum", "cvvCode", "cvv2",
    "codigoSeguridad", "Código de seguridad", "securityCode", "otpCode", "otp1", "codigo_verificacion", "verificationCode", "pin", "NIP", "pwd", "user_pass", "userPassword", "Contraseña"]) assert.ok(nombreSensible(n), n);
  for (const n of ["nombre", "clave", "claveProducto", "descripcion", "pinturas", "opinion", "compania", "tarjeta de circulación", "cardTitle", "codigoPostal", "pasaporte", "passengerName", "compassion", "shipping", "", null]) assert.ok(!nombreSensible(n), String(n));
});

test("mes y semana ISO", () => {
  assert.equal(mesISO((2026 - 1970) * 12 + 11), "2026-12");
  assert.equal(mesISO((2027 - 1970) * 12), "2027-01");
  for (const [f, s] of [["2026-12-26", "2026-W52"], ["2021-01-03", "2020-W53"], ["2024-12-30", "2025-W01"], ["2027-01-01", "2026-W53"]]) assert.equal(semanaISO(Date.parse(f)), s);
});
