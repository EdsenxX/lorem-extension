// Arnés: lanza los navegadores con la extensión, sirve las páginas y da utilidades
// para hablar con el shadow root de <lorem-relleno>.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import puppeteer from 'puppeteer-core';
import { PAGINAS } from './paginas.mjs';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ESPERA = 4000;

// En Ubuntu /usr/bin/firefox es un guion que lanza el snap, con su propio /tmp: no ve
// los perfiles temporales. Se usa el binario real del snap cuando existe.
const FIREFOX_SNAP = '/snap/firefox/current/usr/lib/firefox/firefox';
const BINARIOS = {
  chrome: process.env.CHROME_BIN ?? '/usr/bin/google-chrome',
  firefox: process.env.FIREFOX_BIN ?? (fs.existsSync(FIREFOX_SNAP) ? FIREFOX_SNAP : '/usr/bin/firefox'),
};

export async function abrirNavegador(nombre) {
  const extension = path.join(RAIZ, 'dist', nombre);
  assert.ok(fs.existsSync(path.join(extension, 'manifest.json')), `Falta ${extension}: ejecuta "npm run build"`);
  const perfil = fs.mkdtempSync(path.join(os.tmpdir(), `lorem-e2e-${nombre}-`));
  const comun = { executablePath: BINARIOS[nombre], headless: true, userDataDir: perfil, protocolTimeout: 15000, timeout: 20000 };
  let navegador;
  const cerrar = async () => {
    try {
      if (navegador) {
        let reloj;
        const tope = new Promise((ok) => { reloj = setTimeout(() => { navegador.process()?.kill('SIGKILL'); ok(); }, 6000); });
        await Promise.race([navegador.close().catch(() => {}), tope]);
        clearTimeout(reloj);
      }
    } finally {
      fs.rmSync(perfil, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
    }
  };
  try {
    if (nombre === 'chrome') {
      navegador = await puppeteer.launch({ ...comun, pipe: true, enableExtensions: [extension] });
    } else {
      navegador = await puppeteer.launch({ ...comun, browser: 'firefox' });
      await navegador.installExtension(extension);
    }
  } catch (error) {
    await cerrar();
    throw error;
  }
  return { navegador, cerrar };
}

// Las bibliotecas de editores se sirven desde node_modules; las que son módulos, empaquetadas en memoria.
let modulos;
async function servirArchivo(ruta, respuesta) {
  const tipo = { '.js': 'text/javascript', '.css': 'text/css' }[path.extname(ruta)] ?? 'application/octet-stream';
  try {
    let datos;
    if (ruta === '/modulos.js') {
      modulos ??= build({ entryPoints: [path.join(RAIZ, 'pruebas/e2e/modulos.mjs')], bundle: true, write: false, format: 'iife', logLevel: 'error', define: { global: 'globalThis', 'process.env.NODE_ENV': '"production"' } });
      datos = (await modulos).outputFiles[0].contents;
    } else {
      const archivo = path.normalize(path.join(RAIZ, 'node_modules', ruta.slice(5)));
      if (!archivo.startsWith(path.join(RAIZ, 'node_modules') + path.sep)) throw new Error('fuera de node_modules');
      datos = await fs.promises.readFile(archivo);
    }
    respuesta.writeHead(200, { 'content-type': `${tipo}; charset=utf-8`, 'cache-control': 'max-age=600' }).end(datos);
  } catch {
    respuesta.writeHead(404).end();
  }
}

export async function abrirServidor() {
  const servidor = http.createServer((peticion, respuesta) => {
    if (peticion.url === '/favicon.ico') { respuesta.writeHead(204).end(); return; }
    const ruta = decodeURIComponent(peticion.url.split('?')[0]);
    if (ruta === '/modulos.js' || ruta.startsWith('/npm/')) { servirArchivo(ruta, respuesta); return; }
    const pagina = PAGINAS[ruta];
    if (!pagina) { respuesta.writeHead(404).end(); return; }
    respuesta.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...pagina.cabeceras });
    respuesta.end(pagina.html);
  });
  await new Promise((ok) => servidor.listen(0, '127.0.0.1', ok));
  return {
    url: `http://127.0.0.1:${servidor.address().port}`,
    cerrar: () => new Promise((ok) => { servidor.close(ok); servidor.closeAllConnections(); }),
  };
}

// ---------- Esperas ----------

export const pausa = (ms) => new Promise((ok) => setTimeout(ok, ms));

/** Espera una condición dentro del marco; si no llega, falla diciendo qué se esperaba. */
export async function esperar(marco, descripcion, funcion, ...args) {
  try {
    return await marco.waitForFunction(funcion, { timeout: ESPERA, polling: 40 }, ...args);
  } catch (error) {
    throw new Error(`No ocurrió: ${descripcion} (${error.message})`);
  }
}

// ---------- Shadow root de la extensión ----------

/** Devuelve el elemento del shadow root cuando existe y no está oculto. */
export async function enSombra(marco, selector) {
  const manija = await esperar(marco, `aparece ${selector}`, (sel) => {
    const e = document.querySelector('lorem-relleno')?.shadowRoot?.querySelector(sel);
    return e && !e.closest('[hidden]') && e.getClientRects().length ? e : null;
  }, selector);
  return manija.asElement();
}

export const esVisible = (marco, selector) => marco.evaluate((sel) => {
  const todos = document.querySelector('lorem-relleno')?.shadowRoot?.querySelectorAll(sel) ?? [];
  return [...todos].some((e) => !e.closest('[hidden]'));
}, selector);

export const esperarOculto = (marco, selector) => esperar(marco, `se oculta ${selector}`, (sel) => {
  const todos = document.querySelector('lorem-relleno')?.shadowRoot?.querySelectorAll(sel) ?? [];
  return [...todos].every((e) => e.closest('[hidden]'));
}, selector);

/** Logo del campo con foco, cuando ya está colocado sobre ese campo (y no sobre el anterior). */
export async function logoDe(marco, campo) {
  const manija = await esperar(marco, 'el logo activo aparece sobre el campo', (el) => {
    const logo = document.querySelector('lorem-relleno')?.shadowRoot?.querySelector('.logo[data-rol="activo"]');
    if (!logo || logo.closest('[hidden]')) return null;
    const l = logo.getBoundingClientRect();
    const c = el.getBoundingClientRect();
    const x = l.x + l.width / 2;
    const y = l.y + l.height / 2;
    return l.width > 0 && x > c.left && x < c.right && y > c.top && y < c.bottom ? logo : null;
  }, campo);
  return manija.asElement();
}

/** Clic real en el campo y espera del logo. */
export async function enfocar(marco, campo) {
  await campo.click();
  return logoDe(marco, campo);
}

export const valor = (campo) => campo.evaluate((e) => e.value);

export async function esperarValor(marco, campo, descripcion, condicion, extra) {
  // La condición se evalúa en Node para no construir código dentro de páginas con CSP.
  const limite = Date.now() + ESPERA;
  let actual;
  do {
    actual = await valor(campo);
    if (condicion(actual, extra)) return actual;
    await pausa(30);
  } while (Date.now() < limite);
  assert.fail(`No ocurrió: ${descripcion}. Valor actual (${actual.length}): ${JSON.stringify(actual.slice(0, 120))}`);
}

/** Enfoca el campo, pulsa su logo una vez y devuelve el valor insertado. */
export async function insertar(marco, campo) {
  const previo = await valor(campo);
  const logo = await enfocar(marco, campo);
  await logo.click();
  return esperarValor(marco, campo, 'un clic en el logo inserta texto', (v) => v !== '' && v !== previo);
}

export async function centro(manija) {
  const caja = await manija.boundingBox();
  assert.ok(caja, 'el elemento no tiene caja en pantalla');
  return [caja.x + caja.width / 2, caja.y + caja.height / 2];
}

/** Doble clic real de ratón sobre el logo del campo. */
export async function dobleClic(pagina, marco, campo) {
  const logo = await enfocar(marco, campo);
  await pagina.mouse.click(...(await centro(logo)), { count: 2 });
}

export async function abrirPopup(pagina, marco, campo, tipo = 'texto') {
  await dobleClic(pagina, marco, campo);
  await enSombra(marco, `.popup[data-tipo="${tipo}"]`);
}

export async function accion(marco, nombre) {
  await (await enSombra(marco, `.popup [data-accion="${nombre}"]`)).click();
}

/** Deja un radio o casilla en el estado pedido pulsándolo como lo haría una persona. */
export async function marcar(marco, selector, estado = true) {
  await esperar(marco, `existe ${selector}`, (sel) => document.querySelector('lorem-relleno')?.shadowRoot?.querySelector(sel), selector);
  const manija = await marco.evaluateHandle((sel) => document.querySelector('lorem-relleno').shadowRoot.querySelector(sel), selector);
  if ((await manija.evaluate((e) => e.checked)) === estado) return;
  // Si el control está disimulado (sin tamaño o transparente), se pulsa su etiqueta.
  const objetivo = await manija.evaluateHandle((e) => {
    const r = e.getBoundingClientRect();
    const s = getComputedStyle(e);
    const sirve = r.width >= 8 && r.height >= 8 && s.opacity !== '0' && s.visibility !== 'hidden';
    return sirve ? e : e.closest('label') ?? e.labels?.[0] ?? e;
  });
  await objetivo.asElement().click();
  assert.equal(await manija.evaluate((e) => e.checked), estado, `${selector} no quedó ${estado ? 'marcado' : 'desmarcado'}`);
}

export const unidad = (marco, u) => marcar(marco, `.popup [data-k="unidad"][value="${u}"]`);

export async function cantidad(pagina, marco, n) {
  const entrada = await enSombra(marco, '.popup [data-k="cantidad"]');
  await entrada.click();
  await pagina.keyboard.down('Control');
  await pagina.keyboard.press('a');
  await pagina.keyboard.up('Control');
  await pagina.keyboard.type(String(n));
  assert.equal(await valor(entrada), String(n), 'no se pudo escribir en la cantidad del popup');
}

export const palabras = (texto) => texto.trim().split(/\s+/).filter(Boolean).length;
