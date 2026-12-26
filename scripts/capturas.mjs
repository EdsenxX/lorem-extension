// Imágenes de la ficha (tienda/*.png), tomadas con la extensión real en Chrome.
import puppeteer from "puppeteer-core";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const raiz = new URL("../", import.meta.url).pathname;
const logo = await readFile(raiz + "iconos/logo.svg", "utf8");
const formulario = `<!doctype html><html lang="es"><meta charset="utf-8"><title>Alta de producto</title><style>
body{margin:0;background:#eceaee;font:15px/1.5 Arial,sans-serif;color:#1d2329}main{width:1000px;margin:24px auto;background:#fff;border-radius:8px;padding:24px 44px 400px;box-sizing:border-box}
h1{font-size:26px;margin:0 0 14px}form{display:grid;grid-template-columns:3fr 1.2fr 2.6fr 1.6fr;gap:18px 20px}label{display:grid;gap:6px;font-weight:700;font-size:14px}.todo{grid-column:1/-1}
input,textarea{font:15px/1.5 Arial,sans-serif;padding:9px 12px;border:1px solid #a3abb4;border-radius:5px;box-sizing:border-box;width:100%;color:inherit}textarea{height:122px;resize:none}
</style><main><h1>Alta de producto</h1><form spellcheck="false"><label>Nombre (máx. 60)<input id="nombre" maxlength="60"></label><label>Precio<input id="precio" type="number" min="1" max="9999" step="0.01"></label>
<label>Correo<input id="correo" type="email"></label><label>Teléfono<input id="tel" type="tel"></label><label class="todo">Descripción (máx. 500)<textarea id="desc" maxlength="500"></textarea></label></form></main></html>`;
const servidor = createServer((_, r) => r.setHeader("content-type", "text/html").end(formulario)).listen(0, "127.0.0.1");
await new Promise((r) => servidor.on("listening", r));
const navegador = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/usr/bin/google-chrome", pipe: true, enableExtensions: [raiz + "dist/chrome"], args: ["--no-sandbox"] });
try {
  const pagina = await navegador.newPage();
  await pagina.setViewport({ width: 1280, height: 800 });
  await pagina.goto(`http://127.0.0.1:${servidor.address().port}/`);
  const pausa = (ms) => new Promise((r) => setTimeout(r, ms));
  const clic = async (id, veces = 1) => {
    await pagina.click("#" + id);
    await pausa(250);
    await pagina.click('>>> .logo[data-rol="activo"]', { count: veces });
    await pausa(250);
  };
  const tomar = (n) => pagina.screenshot({ path: `${raiz}tienda/${n}.png` });
  for (const id of ["nombre", "correo", "tel", "precio"]) await clic(id);
  await pausa(4100);
  await clic("desc");
  await tomar("1-un-clic");
  await pausa(500);
  await clic("desc", 2);
  await tomar("2-opciones");
  await pagina.keyboard.press("Escape");
  await clic("correo", 2);
  await tomar("3-valores");

  await pagina.setViewport({ width: 440, height: 280 });
  await pagina.setContent(`<style>body{margin:0;height:280px;background:#fbe9f2;font:600 25px/1.25 system-ui;color:#221d26;display:grid;align-content:center;gap:22px;padding:0 36px;box-sizing:border-box}
    div{display:flex;align-items:center;background:#fff;border:2px solid #8b8492;border-radius:9px;padding:9px 9px 9px 16px;font:19px Arial;justify-content:space-between}svg{width:42px;height:42px}</style>
    <span>Lorem en un clic</span><div>Lorem ipsum dolor sit amet${logo}</div>`);
  await tomar("mosaico-440x280");
} finally {
  await navegador.close();
  servidor.close();
}
