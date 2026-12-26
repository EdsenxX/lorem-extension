// Los casos E2E, iguales para los dos navegadores.
import assert from 'node:assert/strict';
import { after, afterEach, before, describe, it } from 'node:test';
import {
  abrirNavegador, abrirPopup, abrirServidor, accion, cantidad, centro, dobleClic, enfocar, enSombra,
  esperar, esperarOculto, esperarValor, esVisible, insertar, logoDe, marcar, palabras, pausa, unidad, valor,
} from './arnes.mjs';

const LIMITE = { timeout: 15000 };

export function casos(nombre) {
  // Dentro de un navegador las pruebas van en serie; los dos navegadores, a la vez.
  describe(nombre, { concurrency: false }, () => {
    let servidor;
    let sesion;
    let abiertas = [];
    let errores = [];

    before(async () => {
      servidor = await abrirServidor();
      sesion = await abrirNavegador(nombre);
    }, { timeout: 40000 });

    after(async () => {
      await sesion?.cerrar();
      await servidor?.cerrar();
    }, { timeout: 15000 });

    // Una sola pestaña viva a la vez: las de fondo no pintan ni reciben foco.
    async function abrir(ruta, navegador = sesion.navegador) {
      const pagina = await navegador.newPage();
      abiertas.push(pagina);
      pagina.setDefaultTimeout(5000);
      pagina.on('console', (m) => { if (['error', 'warn'].includes(m.type())) errores.push(m.text()); });
      pagina.on('pageerror', (e) => errores.push(String(e.message ?? e)));
      await pagina.goto(servidor.url + ruta, { waitUntil: 'load' });
      return pagina;
    }

    afterEach(async (t) => {
      if (errores.length) t.diagnostic(`consola (${t.name}): ${[...new Set(errores)].join(' | ').slice(0, 600)}`);
      errores = [];
      await Promise.all(abiertas.map((p) => p.close().catch(() => {})));
      abiertas = [];
    });

    it('1. un clic inserta texto a la medida en input y textarea', LIMITE, async () => {
      const p = await abrir('/longitudes');
      const largos = {};
      for (const [id, maximo] of [['corto', 60], ['doce', 12], ['area', 500], ['libre', Infinity]]) {
        const texto = await insertar(p, await p.$(`#${id}`));
        assert.ok(texto.trim().length > 0, `#${id} quedó vacío`);
        assert.ok(texto.length <= maximo, `#${id}: ${texto.length} caracteres pasan del máximo ${maximo}`);
        largos[id] = texto.length;
        const conteo = await (await enSombra(p, '.aviso .aviso-conteo')).evaluate((e) => e.textContent.trim());
        const esperado = maximo === Infinity ? `${texto.length} caracteres` : `${texto.length} de ${maximo} caracteres`;
        await esperar(p, `el aviso de #${id} dice "${esperado}" (decía "${conteo}")`, (t) =>
          document.querySelector('lorem-relleno').shadowRoot.querySelector('.aviso-conteo').textContent.trim() === t, esperado);
      }
      assert.ok(largos.area > largos.corto * 2, `textarea(500)=${largos.area} no es bastante más largo que input=${largos.corto}`);
      assert.ok(largos.libre > largos.corto * 2, `textarea libre=${largos.libre} no es bastante más largo que input=${largos.corto}`);
    });

    it('2. los campos con formato reciben valores válidos', LIMITE, async () => {
      const p = await abrir('/formatos');
      const fallos = [];
      for (const id of ['correo', 'telefono', 'sitio', 'importe', 'multiplo', 'fecha']) {
        const campo = await p.$(`#${id}`);
        try {
          await insertar(p, campo);
          const r = await campo.evaluate((e) => ({ valor: e.value, valido: e.checkValidity(), motivo: e.validationMessage }));
          if (!r.valido || !r.valor) fallos.push(`#${id}="${r.valor}": ${r.motivo}`);
        } catch (error) {
          fallos.push(`#${id}: ${error.message}`);
        }
      }
      assert.deepEqual(fallos, []);
    });

    it('2b. el popup de valores inserta el valor elegido y se cierra', LIMITE, async () => {
      const p = await abrir('/formatos');
      const campo = await p.$('#correo');
      await abrirPopup(p, p, campo, 'valores');
      await campo.evaluate((e) => { e.value = ''; });
      await (await enSombra(p, '.popup[data-tipo="valores"] [data-accion="valor"]')).click();
      await esperarOculto(p, '.popup');
      await esperarValor(p, campo, 'el valor elegido queda en el campo', (v) => v !== '');
      assert.ok(await campo.evaluate((e) => e.checkValidity()));
    });

    it('3. los campos excluidos no muestran logo', LIMITE, async () => {
      const p = await abrir('/excluidos');
      // Control positivo: sin él la prueba pasaría con la extensión sin cargar.
      await enfocar(p, await p.$('#normal'));
      await (await p.$('#visible')).click();
      await p.keyboard.type('secreta1');
      await (await p.$('#ver')).click();
      assert.equal(await p.$eval('#visible', (e) => e.type), 'text');

      const conLogo = [];
      const revisar = async (id, como) => {
        // La ausencia solo se comprueba dando tiempo a que el logo llegara a aparecer.
        await pausa(150);
        const encima = await p.$eval(`#${id}`, (el) => {
          const c = el.getBoundingClientRect();
          return [...(document.querySelector('lorem-relleno')?.shadowRoot?.querySelectorAll('.logo') ?? [])]
            .filter((l) => !l.closest('[hidden]'))
            .some((l) => {
              const r = l.getBoundingClientRect();
              const y = r.y + r.height / 2;
              return r.width > 0 && y > c.top && y < c.bottom;
            });
        });
        if (encima) conLogo.push(`#${id} (${como})`);
      };
      for (const id of ['secreto', 'lectura', 'apagado', 'tarjeta', 'codigo', 'visible']) {
        const campo = await p.$(`#${id}`);
        await campo.hover();
        await revisar(id, 'ratón encima');
        if (id !== 'apagado') {
          await campo.click();
          await revisar(id, 'con foco');
        }
      }
      assert.deepEqual(conLogo, []);
    });

    it('4. doble clic o mantener abren el popup; un clic no', LIMITE, async () => {
      const p = await abrir('/basica');
      const a = await p.$('#a');
      await insertar(p, a);
      await pausa(700); // Más que el umbral de mantener pulsado.
      assert.equal(await esVisible(p, '.popup'), false, 'un solo clic abrió el popup');

      await abrirPopup(p, p, await p.$('#b'));
      await p.keyboard.press('Escape');
      await esperarOculto(p, '.popup');

      const logo = await enfocar(p, await p.$('#c'));
      await p.mouse.move(...(await centro(logo)));
      await p.mouse.down();
      await pausa(650);
      await p.mouse.up();
      await enSombra(p, '.popup[data-tipo="texto"]');
      await pausa(100);
      assert.equal(await esVisible(p, '.popup'), true, 'el popup se cerró al soltar el botón');
    });

    it('5. el popup escribe en vivo, llena, deshace y se cierra con Escape', { timeout: 20000 }, async () => {
      const p = await abrir('/popup');
      const campo = await p.$('#area');
      await abrirPopup(p, p, campo);
      assert.equal(await esVisible(p, '.popup label:has([data-k="unidad"][value="parrafos"])'), true, 'en textarea debe ofrecerse "párrafos"');

      await unidad(p, 'palabras');
      await cantidad(p, p, 3);
      const tres = await esperarValor(p, campo, '3 palabras cambian el campo', (v) => v !== 'texto previo');
      await cantidad(p, p, 8);
      const ocho = await esperarValor(p, campo, 'subir a 8 palabras alarga el texto', (v) => v.length > tres.length);
      await unidad(p, 'caracteres');
      await esperarValor(p, campo, 'cambiar a caracteres cambia el texto', (v) => v !== ocho && v.length < ocho.length);

      await accion(p, 'llenar');
      await esperarValor(p, campo, '"llenar" deja exactamente 200 caracteres', (v) => v.length === 200);

      await accion(p, 'deshacer');
      await esperarOculto(p, '.popup');
      await esperarValor(p, campo, '"deshacer" restaura el texto previo', (v) => v === 'texto previo');

      await abrirPopup(p, p, campo);
      await unidad(p, 'caracteres');
      await marcar(p, '.popup [data-k="respetar"]', true);
      await cantidad(p, p, 350);
      await pausa(100);
      assert.ok((await valor(campo)).length <= 200, 'con "respetar" activado se pasó del máximo');
      await marcar(p, '.popup [data-k="respetar"]', false);
      await cantidad(p, p, 360);
      const largo = await esperarValor(p, campo, 'sin "respetar" se pasa del máximo', (v) => v.length > 200);

      await p.keyboard.press('Escape');
      await esperarOculto(p, '.popup');
      assert.equal(await valor(campo), largo, 'Escape debe conservar el texto');
    });

    it('6. "recordar" aplica los ajustes al siguiente campo y tras recargar', { timeout: 30000 }, async () => {
      // Navegador aparte: lo recordado no debe contaminar las demás pruebas.
      const propio = await abrirNavegador(nombre);
      try {
        const p = await abrir('/basica', propio.navegador);
        await abrirPopup(p, p, await p.$('#a'));
        await unidad(p, 'palabras');
        await cantidad(p, p, 2);
        await marcar(p, '.popup [data-k="recordar"]', true);
        await accion(p, 'listo');
        await esperarOculto(p, '.popup');

        const b = await insertar(p, await p.$('#b'));
        assert.equal(palabras(b), 2, `el siguiente campo recibió ${JSON.stringify(b)}`);
        await p.reload({ waitUntil: 'load' });
        const c = await insertar(p, await p.$('#c'));
        assert.equal(palabras(c), 2, `tras recargar se recibió ${JSON.stringify(c)}`);
      } finally {
        await propio.cerrar();
        abiertas = [];
      }
    });

    it('7. la página se entera del cambio (listener y campo controlado tipo React)', LIMITE, async () => {
      const p = await abrir('/eventos');
      await insertar(p, await p.$('#contado'));
      assert.ok(await p.evaluate(() => window.entradas > 0), 'no llegó el evento input');
      const texto = await insertar(p, await p.$('#react'));
      assert.equal(await p.evaluate(() => window.estado), texto, 'el campo controlado no se enteró del valor');
    });

    it('8. si la página recorta, el conteo del aviso muestra lo guardado', LIMITE, async () => {
      const p = await abrir('/recorta');
      const texto = await insertar(p, await p.$('#area'));
      assert.equal(texto.length, 20);
      const conteo = await (await enSombra(p, '.aviso .aviso-conteo')).evaluate((e) => e.textContent.trim());
      assert.match(conteo, /^20( de \d+)? caracteres/, `el aviso dice "${conteo}"`);
    });

    it('9. con CSP estricta y Trusted Types el logo tiene estilos e inserta', LIMITE, async () => {
      const p = await abrir('/csp');
      const campo = await p.$('#a');
      const logo = await enfocar(p, campo);
      const ancho = await logo.evaluate((e) => parseFloat(getComputedStyle(e).width));
      assert.ok(ancho >= 24 && ancho <= 32, `ancho calculado del logo: ${ancho}px`);
      await logo.click();
      await esperarValor(p, campo, 'inserta bajo CSP', (v) => v !== '');
    });

    it('10a. campo dentro de un <dialog> modal', LIMITE, async () => {
      const p = await abrir('/dialogo');
      await insertar(p, await p.$('#dentro'));
      assert.equal(await p.evaluate(() => document.querySelector('lorem-relleno').parentElement.id), 'd');
    });

    it('10b. campo en iframe del mismo origen y en iframe srcdoc', LIMITE, async () => {
      const p = await abrir('/marcos');
      for (const id of ['mismo', 'incrustado']) {
        const marco = await (await p.$(`#${id}`)).contentFrame();
        const campo = await marco.waitForSelector('#campo');
        await insertar(marco, campo).catch((e) => { throw new Error(`iframe #${id}: ${e.message}`); });
      }
    });

    it('10c. campos en shadow DOM abierto, pasando el foco de uno a otro', LIMITE, async () => {
      const p = await abrir('/sombra');
      for (const id of ['uno', 'dos']) {
        const campo = await p.evaluateHandle((i) => document.getElementById('anfitrion').shadowRoot.getElementById(i), id);
        await insertar(p, campo.asElement()).catch((e) => { throw new Error(`#${id}: ${e.message}`); });
      }
    });

    it('11. campo creado tras la carga; al eliminarlo se cierra el popup', LIMITE, async () => {
      const p = await abrir('/basica');
      await p.evaluate(() => {
        const nuevo = document.createElement('input');
        nuevo.id = 'nuevo';
        document.body.append(nuevo);
      });
      const campo = await p.$('#nuevo');
      await insertar(p, campo);
      // Fuera de la ventana de doble clic: si no, el siguiente gesto sería un triple clic.
      await pausa(500);
      await abrirPopup(p, p, campo);
      await campo.evaluate((e) => e.remove());
      await esperarOculto(p, '.popup');
    });

    it('12. modal con trampa de foco: se puede escribir en el popup', LIMITE, async () => {
      const p = await abrir('/bootstrap');
      const campo = await p.$('#campo');
      await abrirPopup(p, p, campo);
      await unidad(p, 'palabras');
      await cantidad(p, p, 3);
      await esperarValor(p, campo, 'quedan 3 palabras', (v) => palabras(v) === 3);
      const foco = await p.evaluate(() => document.querySelector('lorem-relleno').shadowRoot.activeElement?.dataset.k);
      assert.equal(foco, 'cantidad', `la página robó el foco (${await p.evaluate(() => window.robos)} veces)`);
    });

    it('13. el logo queda dentro del campo, con scroll, sin tapar su botón', LIMITE, async () => {
      const p = await abrir('/colocacion');
      const dentro = async (campo, momento) => {
        await esperar(p, `el logo queda entero dentro del campo ${momento}`, (el) => {
          const logo = document.querySelector('lorem-relleno')?.shadowRoot?.querySelector('.logo[data-rol="activo"]');
          if (!logo || logo.closest('[hidden]')) return false;
          const l = logo.getBoundingClientRect();
          const c = el.getBoundingClientRect();
          return l.width > 0 && l.left >= c.left - 1 && l.right <= c.right + 1 && l.top >= c.top - 1 && l.bottom <= c.bottom + 1;
        }, campo);
      };
      const conboton = await p.$('#conboton');
      const logo = await enfocar(p, conboton);
      await dentro(conboton, 'al enfocar');
      const solape = async () => {
        const l = await logo.boundingBox();
        const b = await (await p.$('#boton')).boundingBox();
        return l.x < b.x + b.width && b.x < l.x + l.width && l.y < b.y + b.height && b.y < l.y + l.height;
      };
      assert.equal(await solape(), false, 'el logo tapa el botón del campo');
      await p.evaluate(() => window.scrollBy(0, 90));
      await dentro(conboton, 'tras desplazar la página');
      assert.equal(await solape(), false, 'tras el scroll el logo tapa el botón');

      await p.evaluate(() => window.scrollTo(0, 0));
      const interno = await p.$('#interno');
      await enfocar(p, interno);
      await p.$eval('#caja', (c) => { c.scrollTop += 40; });
      await dentro(interno, 'tras desplazar su contenedor');
    });

    it('14. el popup cabe entero en la ventana junto a los bordes', { timeout: 20000 }, async () => {
      const p = await abrir('/bordes');
      const fuera = [];
      for (const id of ['abajo', 'derecha', 'esquina']) {
        const campo = await p.$(`#${id}`);
        try {
          await abrirPopup(p, p, campo);
          await esperar(p, 'el popup está completo dentro de la ventana', () => {
            const r = document.querySelector('lorem-relleno').shadowRoot.querySelector('.popup:not([hidden])').getBoundingClientRect();
            return r.width > 0 && r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight;
          });
        } catch (error) {
          const r = await p.evaluate(() => {
            const e = document.querySelector('lorem-relleno')?.shadowRoot?.querySelector('.popup:not([hidden])');
            const c = e?.getBoundingClientRect();
            return c && { x: c.x, y: c.y, ancho: c.width, alto: c.height, ventana: [innerWidth, innerHeight] };
          });
          fuera.push(`#${id}: ${error.message} ${JSON.stringify(r)}`);
        }
        await p.keyboard.press('Escape');
        await esperarOculto(p, '.popup');
      }
      assert.deepEqual(fuera, []);
    });

    // ---------- Defectos encontrados en la revisión ----------
    const deshacerAviso = async (p) => (await enSombra(p, '.aviso [data-accion="deshacer-aviso"]')).click();

    it('R1. deshacer siempre vuelve a lo que escribió la persona', { timeout: 25000 }, async () => {
      const p = await abrir('/previo');
      const a = await p.$('#a');
      await insertar(p, a);
      await pausa(700);
      await (await logoDe(p, a)).click();
      await pausa(100);
      await deshacerAviso(p);
      await esperarValor(p, a, 'vuelve el texto original tras dos clics', (v) => v === 'TEXTO REAL');

      await pausa(600);
      await insertar(p, a);
      await pausa(4600);
      assert.ok(await esVisible(p, '.aviso'), 'con texto reemplazado, Deshacer sigue disponible después de 4 s');
      const logo = await logoDe(p, a);
      await p.mouse.move(...(await centro(logo)));
      await p.mouse.down();
      await enSombra(p, '.popup[data-tipo="texto"]');
      await p.mouse.up();
      await accion(p, 'deshacer');
      await esperarValor(p, a, 'el Deshacer del popup también vuelve al original', (v) => v === 'TEXTO REAL');

      await pausa(600);
      await insertar(p, a);
      await a.focus();
      await p.keyboard.type('x');
      await esperarOculto(p, '.aviso');
    });

    it('R2. los modales de bibliotecas no se cierran ni bloquean los clics', LIMITE, async () => {
      const p = await abrir('/modal-captura');
      const campo = await p.$('#campo');
      await insertar(p, campo);
      await pausa(600);
      await abrirPopup(p, p, campo);
      await accion(p, 'listo');
      await esperarOculto(p, '.popup');
      assert.equal(await p.evaluate(() => window.cierres), 0);
    });

    it('R3. un campo que salta al siguiente conserva Deshacer', LIMITE, async () => {
      const p = await abrir('/salto');
      const uno = await p.$('#uno');
      const logo = await enfocar(p, uno);
      await p.mouse.move(...(await centro(logo)));
      await p.mouse.down();
      await esperarValor(p, uno, 'se escribe en vivo', (v) => v !== 'VIEJO');
      await p.mouse.up();
      assert.ok(await p.evaluate(() => window.cambios) >= 1, 'la página recibe change');
      await deshacerAviso(p);
      await esperarValor(p, uno, 'vuelve el valor previo', (v) => v === 'VIEJO');
    });

    it('R5. campos que tapan propiedades del formulario', LIMITE, async () => {
      const p = await abrir('/secuestro');
      await insertar(p, await p.$('#campo'));
    });

    it('R6. diálogo de un web component con <slot>', LIMITE, async () => {
      const p = await abrir('/ranura');
      const campo = await p.$('#campo');
      await campo.click();
      // Aquí la extensión vive dentro del shadow root del componente.
      const interior = (sel) => esperar(p, `aparece ${sel}`, (s) => {
        const e = document.querySelector('x-d').shadowRoot.querySelector('lorem-relleno')?.shadowRoot.querySelector(s);
        return e && !e.closest('[hidden]') && e.getClientRects().length ? e : null;
      }, sel);
      const punto = await centro((await interior('.logo[data-rol="activo"]')).asElement());
      await p.mouse.click(...punto, { count: 2 });
      await (await interior('.popup [data-k="cantidad"]')).asElement().click();
      await pausa(150);
      await interior('.popup');
      assert.ok((await valor(campo)).length > 100);
    });

    it('R7. el logo vuelve a la capa superior tras pasar por un campo de fuera', LIMITE, async () => {
      const p = await abrir('/flotante');
      const campo = await p.$('#campo');
      await enfocar(p, campo);
      await (await p.$('#otro')).hover();
      await enSombra(p, '.logo[data-rol="encima"]');
      await p.mouse.move(700, 500);
      await pausa(500);
      await (await logoDe(p, campo)).click();
      await esperarValor(p, campo, 'inserta', (v) => v !== '');
    });

    it('R8. escribir la cantidad no saca a la persona del campo', LIMITE, async () => {
      const p = await abrir('/desenfoque');
      const campo = await p.$('#campo');
      await abrirPopup(p, p, campo);
      await cantidad(p, p, 3);
      assert.equal(await p.evaluate(() => window.salidas), 0);
      await p.keyboard.press('Enter');
      await esperarOculto(p, '.popup');
      await p.mouse.click(700, 500);
      await esperar(p, 'al salir de verdad la página sí se entera', () => window.salidas === 2);
    });

    it('R10. con zoom en la página el logo sigue dentro del campo', LIMITE, async () => {
      const p = await abrir('/zoom');
      const campo = await p.$('#campo');
      const logo = await enfocar(p, campo);
      const [l, c] = await Promise.all([logo.boundingBox(), campo.boundingBox()]);
      assert.ok(l.x >= c.x && l.x + l.width <= c.x + c.width && l.y >= c.y - 1 && l.y + l.height <= c.y + c.height + 1, JSON.stringify({ l, c }));
      await insertar(p, campo);
    });

    it('R12. un clic en un iframe cierra el popup', LIMITE, async () => {
      const p = await abrir('/previo');
      await abrirPopup(p, p, await p.$('#b'));
      const caja = await (await p.$('#marco')).boundingBox();
      await p.mouse.click(caja.x + 100, caja.y + 60);
      await esperarOculto(p, '.popup');
    });

    it('R15. «Otro texto» siempre cambia el texto, aunque sea corto', LIMITE, async () => {
      const p = await abrir('/previo');
      const b = await p.$('#b');
      await abrirPopup(p, p, b);
      const primero = await valor(b);
      await accion(p, 'otro');
      await esperarValor(p, b, 'cambia', (v) => v !== primero);
    });

    it('R16. el logo se aparta del botón de un gestor de contraseñas', LIMITE, async () => {
      const p = await abrir('/gestor');
      const campos = [await p.$('#alto'), await p.$('#medio'), await p.$('#bajo'), await p.evaluateHandle(() => document.querySelector('x-campo').shadowRoot.querySelector('input'))];
      for (const [i, campo] of campos.entries()) {
        await p.evaluate(() => { window.botonAjeno = null; });
        const logo = await enfocar(p, campo);
        await esperar(p, 'aparece el botón ajeno', () => window.botonAjeno);
        await pausa(350);
        const l = await logo.boundingBox();
        const c = await campo.boundingBox();
        const b = await p.evaluate(() => window.botonAjeno);
        assert.ok(l && l.x + l.width <= b.x && l.x >= c.x, `campo ${i}: ${JSON.stringify({ l, b })}`);
        assert.ok(b.x - (l.x + l.width) < 14, `campo ${i}: el logo quedó lejos: ${JSON.stringify({ l, b })}`);
        await p.mouse.click(...(await centro(logo)));
        await esperarValor(p, campo, 'inserta un correo', (v) => v.includes('@'));
      }
    });

    it('R17. Enter en la cantidad no envía el formulario ni parte el texto', LIMITE, async () => {
      const p = await abrir('/formulario');
      for (const id of ['#uno', '#varios']) {
        const campo = await p.$(id);
        await abrirPopup(p, p, campo);
        await unidad(p, 'palabras');
        await cantidad(p, p, 3);
        await p.keyboard.press('Enter');
        await esperarOculto(p, '.popup');
        await pausa(150);
        assert.equal(await valor(campo), 'Lorem ipsum dolor');
      }
      assert.equal(await p.evaluate(() => window.envios), 0);
    });

    it('R18. Ctrl+Z tras insertar devuelve lo que había', LIMITE, async () => {
      const p = await abrir('/formulario');
      for (const id of ['#uno', '#varios']) {
        const campo = await p.$(id);
        await campo.click();
        await p.keyboard.type('mi texto');
        await (await enfocar(p, campo)).click();
        await esperarValor(p, campo, 'inserta', (v) => v.startsWith('Lorem'));
        await pausa(200);
        await p.keyboard.down('Control');
        await p.keyboard.press('z');
        await p.keyboard.up('Control');
        await esperarValor(p, campo, 'recupera', (v) => v === 'mi texto');
        await esperarOculto(p, '.aviso');
      }
    });

    it('R13. un triple clic deja abierto el popup', LIMITE, async () => {
      const p = await abrir('/previo');
      const logo = await enfocar(p, await p.$('#b'));
      await p.mouse.click(...(await centro(logo)), { count: 3 });
      await enSombra(p, '.popup');
      await pausa(200);
      assert.ok(await esVisible(p, '.popup'));
    });

    it('R14. mes y semana reciben un valor con su formato', LIMITE, async () => {
      const p = await abrir('/mes');
      assert.match(await insertar(p, await p.$('#mes')), /^\d{4}-\d{2}$/);
      assert.match(await insertar(p, await p.$('#semana')), /^\d{4}-W\d{2}$/);
    });
  });
}
