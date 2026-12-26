// Los mismos casos para cada editor enriquecido, en los dos navegadores.
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';
import {
  abrirNavegador, abrirPopup, abrirServidor, accion, cantidad, centro, enfocar, enSombra, esperar, esperarOculto, esVisible, logoDe, palabras, pausa, unidad,
} from './arnes.mjs';
import { LISTA_EDITORES } from './editores.mjs';

const LIMITE = { timeout: 25000 };
const HOLA = '<p>Hola <strong>mundo</strong></p>';
const sinEspacios = (html) => html.replace(/>\s+</g, '><').trim();
const texto = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

export function casosEditores(navegador) {
  describe(`${navegador}: editores`, { concurrency: false }, () => {
    let servidor;
    let sesion;
    let pagina;
    before(async () => { servidor = await abrirServidor(); sesion = await abrirNavegador(navegador); }, { timeout: 40000 });
    after(async () => { await sesion?.cerrar(); await servidor?.cerrar(); }, { timeout: 15000 });
    afterEach(async () => { await pagina?.close().catch(() => {}); pagina = null; });

    async function abrir(ruta, conDatos = true) {
      pagina = await sesion.navegador.newPage();
      pagina.setDefaultTimeout(6000);
      await pagina.goto(servidor.url + ruta, { waitUntil: 'load' });
      if (conDatos) await esperar(pagina, 'el editor termina de cargar', () => typeof window.datos === 'function');
      return pagina;
    }
    const datos = () => pagina.evaluate(() => window.datos());
    async function esperarDatos(descripcion, condicion) {
      const limite = Date.now() + 3000;
      let d;
      do {
        d = await datos();
        if (condicion(d)) return d;
        await pausa(40);
      } while (Date.now() < limite);
      assert.fail(`No ocurrió: ${descripcion}. Datos: ${d.slice(0, 400)}`);
    }

    for (const { nombre, campo: selector, vacia, llena } of LISTA_EDITORES) {
      it(`${nombre}: inserta párrafos, deshace con formato y escribe en vivo`, LIMITE, async () => {
        let p = await abrir(vacia);
        const logo = await enfocar(p, await p.$(selector));
        await logo.click();
        const primero = await esperarDatos('entra el lorem', (d) => /Lorem ipsum dolor sit amet, consectetur adipiscing elit\./.test(d) && texto(d).length > 200);
        if (nombre !== 'pegado-limpio') assert.equal((primero.match(/<p[ >]/g) ?? []).length, 2, primero);
        await esperar(p, 'el aviso cuenta el texto', () => /^[2-9]\d\d caracteres$/.test(document.querySelector('lorem-relleno').shadowRoot.querySelector('.aviso-conteo').textContent));
        await p.close();

        p = await abrir(llena);
        const campo = await p.$(selector);
        const original = sinEspacios(await datos());
        assert.equal(original, HOLA);
        await (await enfocar(p, campo)).click();
        await esperarDatos('reemplaza lo que había', (d) => d.includes('Lorem ipsum') && !d.includes('mundo'));
        await pausa(700);
        await (await logoDe(p, campo)).click();
        await pausa(350);
        await (await enSombra(p, '.aviso [data-accion="deshacer-aviso"]')).click();
        await esperarDatos('Deshacer devuelve el contenido con su formato', (d) => sinEspacios(d) === HOLA);

        await pausa(700);
        await abrirPopup(p, p, campo);
        const caja = await (await enSombra(p, '.popup')).boundingBox();
        assert.ok(caja.y >= 0 && caja.y + caja.height <= 600, `el popup se sale: ${JSON.stringify(caja)}`);
        await unidad(p, 'palabras');
        await pausa(150); // nadie llega a la cantidad y teclea antes de esto
        await cantidad(p, p, 12);
        await esperarDatos('el popup escribe en vivo sin perder el foco', (d) => palabras(texto(d)) === 12);
        // Los editores hechos con React repintan un momento después; el foco debe volver y quedarse.
        const enCantidad = () => document.querySelector('lorem-relleno').shadowRoot.activeElement?.dataset.k === 'cantidad';
        await pausa(250);
        assert.ok(await p.evaluate(enCantidad), 'el foco no volvió a la cantidad');
        await p.keyboard.press('Backspace');
        await pausa(330); // justo cuando el editor se está actualizando
        await p.keyboard.type('5');
        await esperarDatos('no se pierde ninguna tecla', (d) => palabras(texto(d)) === 15);
        await accion(p, 'deshacer');
        await esperarDatos('el Deshacer del popup también', (d) => sinEspacios(d) === HOLA);

        // Tras insertar, el editor sigue sano: lo que se teclea entra a su modelo y retira Deshacer.
        await pausa(400);
        await (await logoDe(p, campo)).click();
        await esperarDatos('vuelve a insertar', (d) => d.includes('Lorem ipsum'));
        await pausa(400);
        await p.keyboard.type('zzz');
        await esperarDatos('se puede seguir escribiendo', (d) => d.includes('zzz'));
        await esperarOculto(p, '.aviso');

        // Enter en la cantidad cierra sin partir el texto, y lo que se teclea sigue al final.
        await abrirPopup(p, p, campo);
        await unidad(p, 'palabras');
        await pausa(150);
        await cantidad(p, p, 3);
        await pausa(60);
        await p.keyboard.press('Enter');
        await esperarOculto(p, '.popup');
        await esperarDatos('queda lo elegido', (d) => texto(d) === 'Lorem ipsum dolor' && !/<p>(<br>)?<\/p>/.test(d));
        await pausa(200);
        await p.keyboard.type('zz');
        await esperarDatos('se sigue escribiendo al final', (d) => texto(d) === 'Lorem ipsum dolorzz');
      });
    }

    it('escape y clic dentro del editor en iframe cierran el popup', LIMITE, async () => {
      const p = await abrir('/editor/tinymce');
      const campo = await p.$('#campo_ifr');
      await abrirPopup(p, p, campo);
      await p.keyboard.press('Escape');
      await esperarOculto(p, '.popup');
      await pausa(500);
      await abrirPopup(p, p, campo);
      const c = await campo.boundingBox();
      await p.mouse.click(c.x + 60, c.y + 20);
      await esperarOculto(p, '.popup');
      assert.ok(await esVisible(p, '.logo[data-rol="activo"]'));
      await p.mouse.click(780, 20);
      await esperarOculto(p, '.logo');
    });

    it('con el mouse encima de un editor sin foco, un clic en el logo inserta', LIMITE, async () => {
      for (const [ruta, selector] of [['/editor/tinymce', '#campo_ifr'], ['/editor/ckeditor5', '.ck-editor__editable'], ['/editor/simple', '#campo']]) {
        const p = await abrir(ruta);
        await (await p.$(selector)).hover();
        const logo = await enSombra(p, '.logo[data-rol="encima"]');
        await p.mouse.click(...(await centro(logo)));
        await esperarDatos(`inserta en ${ruta}`, (d) => d.includes('Lorem ipsum'));
        await p.close();
      }
    });

    it('el máximo del textarea original cuenta las etiquetas HTML', LIMITE, async () => {
      const p = await abrir('/editor-maximo');
      const campo = await p.$('.cke_wysiwyg_frame');
      await (await enfocar(p, campo)).click();
      const d = await esperarDatos('inserta', (x) => x.includes('Lorem ipsum'));
      assert.ok(d.length <= 300 && d.length > 150, `${d.length} caracteres de HTML`);
      await pausa(600);
      await abrirPopup(p, p, campo);
      assert.match(await (await enSombra(p, '.popup .cabeza')).evaluate((e) => e.textContent), /Resumen, máximo 300/);
      await accion(p, 'llenar');
      await esperarDatos('llena justo hasta el máximo', (x) => x.length === 300);
    });

    it('lee el contador que acompaña al editor', LIMITE, async () => {
      const p = await abrir('/editor-contador', false);
      const campo = await p.$('#campo');
      await abrirPopup(p, p, campo);
      await accion(p, 'llenar');
      await esperar(p, 'quedan 280', () => document.querySelector('#campo').innerText.length === 280);
    });

    it('un título editable recibe texto corto sin párrafos; plaintext-only, texto plano', LIMITE, async () => {
      const p = await abrir('/editor-titulo', false);
      await (await enfocar(p, await p.$('#titulo'))).click();
      await esperar(p, 'título corto', () => /^Lorem ipsum/.test(titulo.innerHTML) && titulo.innerHTML.length < 60 && !titulo.querySelector('p'));
      await pausa(600);
      await (await enfocar(p, await p.$('#plano'))).click();
      await esperar(p, 'texto plano', () => plano.textContent.length > 200 && plano.textContent.includes('\n\n') && !plano.children.length);
    });

    it('sin logo en editores de solo lectura ni de código', LIMITE, async () => {
      const p = await abrir('/editor-excluidos', false);
      for (const id of ['solo', 'lectura', 'codigo']) {
        await p.click(`#${id}`);
        await pausa(300);
        assert.equal(await esVisible(p, '.logo'), false, id);
      }
    });

    const deshacerDelAviso = async (p) => (await enSombra(p, '.aviso [data-accion="deshacer-aviso"]')).click();

    it('no le quita el foco al campo al que pasó la persona', LIMITE, async () => {
      for (const ruta of ['/editor-y-campo', '/editor-y-campo?limpio']) {
        const p = await abrir(ruta);
        await abrirPopup(p, p, await p.$('#campo'));
        await unidad(p, 'palabras');
        await pausa(150);
        await cantidad(p, p, 12);
        await p.click('#otro');
        await p.keyboard.type('Juan', { delay: 30 });
        await pausa(200);
        assert.equal(await p.$eval('#otro', (e) => e.value), 'Juan', ruta);
        assert.ok(!(await datos()).includes('Hola'));
        await p.close();
      }
    });

    it('Ctrl+Z en un contenteditable simple devuelve lo que había', LIMITE, async () => {
      const p = await abrir('/editor-y-campo');
      await (await enfocar(p, await p.$('#campo'))).click();
      await esperarDatos('inserta', (d) => d.includes('Lorem'));
      await pausa(500);
      await p.keyboard.down('Control');
      await p.keyboard.press('z');
      await p.keyboard.up('Control');
      await esperarDatos('recupera', (d) => d === '<p>Hola</p>');
      await esperarOculto(p, '.aviso');
    });

    it('otro clic respeta el formato y las imágenes que se agregaron al lorem', LIMITE, async () => {
      const p = await abrir('/editor/tinymce');
      const campo = await p.$('#campo_ifr');
      await (await enfocar(p, campo)).click();
      await esperarDatos('inserta', (d) => d.includes('Lorem'));
      await pausa(600);
      await p.evaluate(() => window.tinymce.activeEditor.insertContent('<img src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" alt="foto">'));
      const conFoto = await datos();
      await (await logoDe(p, campo)).click();
      await esperarDatos('reemplaza', (d) => !d.includes('<img'));
      await pausa(500);
      await deshacerDelAviso(p);
      await esperarDatos('vuelve la imagen', (d) => d === conFoto);
    });

    it('un editor que solo tiene un audio no está vacío: Deshacer espera', LIMITE, async () => {
      const p = await abrir('/editor-audio');
      const antes = await datos();
      const c = await (await p.$('#campo')).boundingBox();
      await p.mouse.click(c.x + 450, c.y + 90);
      await (await logoDe(p, await p.$('#campo'))).click();
      await pausa(4400);
      await deshacerDelAviso(p);
      await esperarDatos('vuelve el audio', (d) => d === antes);
    });

    it('páginas que procesan tarde el pegado o lo ignoran: ni duplica ni se queda sin insertar', LIMITE, async () => {
      for (const ruta of ['/editor-tarde', '/editor-sordo']) {
        const p = await abrir(ruta);
        const antes = await datos();
        await (await enfocar(p, await p.$('#campo'))).click();
        await pausa(1300);
        assert.equal((await datos()).match(/Lorem ipsum dolor sit amet, consectetur adipiscing elit\./g)?.length, 1, ruta);
        await deshacerDelAviso(p);
        await pausa(500);
        assert.equal(await datos(), antes, ruta);
        await p.close();
      }
    });

    it('en Slate reemplaza y devuelve también las imágenes', LIMITE, async () => {
      const p = await abrir('/editor-slate-imagen');
      const antes = await datos();
      const c = await (await p.$('[data-slate-editor]')).boundingBox();
      await p.mouse.click(c.x + 200, c.y + 25);
      await (await logoDe(p, await p.$('[data-slate-editor]'))).click();
      await esperarDatos('reemplaza todo', (d) => d.includes('Lorem') && !d.includes('mundo') && !d.includes('<img'));
      await pausa(500);
      await deshacerDelAviso(p);
      await esperarDatos('vuelve todo', (d) => d === antes);
    });

    it('un título con editor en línea recibe texto corto, sin párrafos', LIMITE, async () => {
      const p = await abrir('/editor-titular');
      await (await enfocar(p, await p.$('#campo'))).click();
      const d = await esperarDatos('inserta', (x) => x.includes('Lorem'));
      assert.ok(d.length < 80 && !d.includes('<p'), d);
    });

    it('con dos editores en la página, cada uno recibe y deshace lo suyo', LIMITE, async () => {
      const p = await abrir('/editor-doble');
      await (await enfocar(p, await p.$('#uno_ifr'))).click();
      await esperarDatos('solo el primero', (d) => d.split('|')[0].includes('Lorem') && d.endsWith('|<p>Dos</p>'));
      await pausa(500);
      await (await enfocar(p, await p.$('#dos_ifr'))).click();
      await esperarDatos('también el segundo', (d) => d.split('|')[1].includes('Lorem'));
      await pausa(500);
      await deshacerDelAviso(p);
      await esperarDatos('deshace solo el segundo', (d) => d.split('|')[0].includes('Lorem') && d.endsWith('|<p>Dos</p>'));
    });

    it('en un editor largo el logo sigue a la vista al desplazarse', LIMITE, async () => {
      const p = await abrir('/editor-largo', false);
      await p.evaluate(() => { for (let i = 0; i < 60; i++) { const e = document.createElement('p'); e.textContent = `renglón ${i}`; campo.append(e); } });
      const campo = await p.$('#campo');
      await p.mouse.click(100, 100);
      await enSombra(p, '.logo[data-rol="activo"]');
      await p.evaluate(() => { caja.scrollTop = 900; });
      await pausa(400);
      const l = await (await enSombra(p, '.logo[data-rol="activo"]')).boundingBox();
      const c = await (await p.$('#caja')).boundingBox();
      assert.ok(l.y >= c.y && l.y + l.height <= c.y + 60 && l.x + l.width <= c.x + c.width, JSON.stringify({ l, c }));
      assert.ok(campo);
    });
  });
}
