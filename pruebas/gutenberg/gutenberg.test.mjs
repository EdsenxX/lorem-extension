// Requiere instalar antes Gutenberg: ver "npm run test:gutenberg".
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { abrirNavegador, abrirPopup, accion, cantidad, enfocar, enSombra, esperarOculto, logoDe, palabras, pausa, unidad } from '../e2e/arnes.mjs';

const AQUI = fileURLToPath(new URL('.', import.meta.url));
const ESTILOS = ['style', 'content'].map((n) => fs.readFileSync(`${AQUI}node_modules/@wordpress/block-editor/build-style/${n}.css`, 'utf8')).join('\n');
const parrafo = (t) => `<!-- wp:paragraph --><p>${t}</p><!-- /wp:paragraph -->`;
const ENTRADA = `<!-- wp:heading --><h2 class="wp-block-heading">Título</h2><!-- /wp:heading -->${parrafo('Hola <strong>mundo</strong>')}${parrafo('Otro')}
<!-- wp:list --><ul class="wp-block-list"><!-- wp:list-item --><li>Punto</li><!-- /wp:list-item --></ul><!-- /wp:list -->`;
const LIMITE = { timeout: 25000 };

let servidor;
let url;
before(async () => {
  const guion = (await build({
    entryPoints: [`${AQUI}pagina.mjs`], bundle: true, write: false, format: 'iife', logLevel: 'error', loader: { '.svg': 'dataurl' },
    define: { global: 'globalThis', 'process.env.NODE_ENV': '"production"', 'process.env.IS_GUTENBERG_PLUGIN': 'false', 'process.env.IS_WORDPRESS_CORE': 'true' },
  })).outputFiles[0].contents;
  servidor = http.createServer((q, r) => {
    if (q.url === '/guion.js') return r.writeHead(200, { 'content-type': 'text/javascript', 'cache-control': 'max-age=600' }).end(guion);
    const { searchParams: s } = new URL(q.url, 'http://x');
    return r.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(`<!doctype html><style>${ESTILOS} #campo{width:640px;font:16px/1.6 sans-serif}</style>
      <body style="padding:20px"><div id="campo"></div><script src="/guion.js"></script><script>crear(campo, ${JSON.stringify(s.has('vacia') ? parrafo('') : ENTRADA).replaceAll('</', '<\\/').replaceAll('<!--', '<\\!--')}, ${s.has('iframe')});</script>`);
  }).listen(0, '127.0.0.1');
  await new Promise((ok) => { servidor.on('listening', ok); });
  url = `http://127.0.0.1:${servidor.address().port}/`;
}, { timeout: 30000 });
after(() => { servidor.close(); servidor.closeAllConnections(); });

describe('Gutenberg', { concurrency: true }, () => {
  for (const navegador of ['chrome', 'firefox']) for (const modo of ['pagina', 'iframe']) {
    describe(`${navegador}, lienzo en ${modo}`, { concurrency: false }, () => {
      let sesion;
      before(async () => { sesion = await abrirNavegador(navegador); }, { timeout: 40000 });
      after(async () => { await sesion?.cerrar(); }, { timeout: 15000 });

      async function abrir(extra = '') {
        const p = await sesion.navegador.newPage();
        p.setDefaultTimeout(6000);
        await p.goto(`${url}?${modo}&${extra}`);
        const m = modo === 'iframe' ? await (await p.waitForSelector('iframe[name="editor-canvas"]')).contentFrame() : p;
        await m.waitForSelector('[data-wp-block-attribute-key]');
        await pausa(500);
        const datos = () => p.evaluate(() => window.datos());
        const esperarDatos = async (que, condicion) => {
          let d;
          for (const tope = Date.now() + 3000; Date.now() < tope; await pausa(40)) if (condicion(d = await datos())) return d;
          return assert.fail(`No ocurrió: ${que}. Datos: ${d.slice(0, 600)}`);
        };
        const deshacer = async () => (await enSombra(m, '.aviso [data-accion="deshacer-aviso"]')).click();
        return { p, m, datos, esperarDatos, deshacer };
      }
      const contar = (d, etiqueta) => d.split(`<${etiqueta}`).length - 1;

      it('llena un bloque vacío y se sigue escribiendo al final', LIMITE, async () => {
        const { p, m, esperarDatos } = await abrir('vacia');
        await (await enfocar(m, await m.$('p[data-block]'))).click();
        await esperarDatos('un párrafo de lorem', (d) => /^<p>Lorem ipsum[^<]{80,}<\/p>$/.test(d));
        await pausa(500);
        await p.keyboard.type('zz');
        await esperarDatos('sigue al final', (d) => d.endsWith('zz</p>'));
        await p.close();
      });

      it('solo cambia el bloque del cursor y Deshacer devuelve el formato', LIMITE, async () => {
        const { p, m, datos, esperarDatos, deshacer } = await abrir();
        const antes = await datos();
        await (await enfocar(m, await m.$('p[data-block]'))).click();
        const d = await esperarDatos('reemplaza', (x) => x.includes('Lorem') && !x.includes('mundo'));
        assert.ok(d.includes('>Título<') && d.includes('<p>Otro</p>') && d.includes('Punto') && contar(d, 'p>') === 2, d);
        await pausa(500);
        await deshacer();
        await esperarDatos('todo igual', (x) => x === antes);
        await p.close();
      });

      it('el popup agrega un bloque por párrafo, los ajusta en vivo y los quita al deshacer', LIMITE, async () => {
        const { p, m, datos, esperarDatos } = await abrir();
        const antes = await datos();
        const campo = await m.$('p[data-block]');
        await abrirPopup(p, m, campo);
        await cantidad(p, m, 4);
        let d = await esperarDatos('cuatro párrafos', (x) => contar(x, 'p>') === 5);
        assert.ok(d.indexOf('<p>Otro') > d.lastIndexOf('Lorem'), d);
        await cantidad(p, m, 2);
        await esperarDatos('dos párrafos', (x) => contar(x, 'p>') === 3);
        await unidad(m, 'palabras');
        await pausa(200);
        await cantidad(p, m, 3);
        d = await esperarDatos('tres palabras', (x) => x.includes('<p>Lorem ipsum dolor</p>') && contar(x, 'p>') === 2);
        assert.equal(palabras('Lorem ipsum dolor'), 3);
        await accion(m, 'deshacer');
        await esperarDatos('todo igual', (x) => x === antes);
        await p.close();
      });

      it('el logo sigue al cursor de un bloque a otro, y el encabezado y la lista reciben texto corto', LIMITE, async () => {
        const { p, m, esperarDatos } = await abrir();
        const [h2, primero, segundo, punto] = await m.$$('[data-wp-block-attribute-key]');
        await enfocar(m, primero);
        for (let i = 0; i < 4 && !(await m.evaluate((e) => e.contains(getSelection().anchorNode), segundo)); i++) {
          await p.keyboard.press('ArrowDown');
          await pausa(120);
        }
        await logoDe(m, segundo);
        for (const [campo, re] of [[h2, /<h2[^>]*>Lorem ipsum[^<]{0,50}<\/h2>/], [punto, /<li>Lorem ipsum[^<]{0,50}<\/li>/]]) {
          await (await enfocar(m, campo)).click();
          await esperarDatos('texto corto', (d) => re.test(d));
          await pausa(400);
        }
        await esperarDatos('los párrafos no cambiaron', (d) => d.includes('<strong>mundo</strong>') && d.includes('<p>Otro</p>'));
        await p.close();
      });

      it('escribir a mano retira Deshacer', LIMITE, async () => {
        const { p, m, esperarDatos } = await abrir();
        await (await enfocar(m, await m.$('p[data-block]'))).click();
        await esperarDatos('inserta', (d) => d.includes('Lorem'));
        await pausa(500);
        await p.keyboard.type('zz');
        await esperarDatos('entra al modelo', (d) => d.includes('zz</p>'));
        await esperarOculto(m, '.aviso');
        await p.close();
      });
    });
  }
});
