// Páginas de prueba servidas por el arnés. Los campos van separados para que el
// aviso o el popup de uno no tape al siguiente.
const ESTILO = `<style>
  body { font: 16px sans-serif; margin: 20px; }
  input, textarea { box-sizing: border-box; width: 320px; padding: 6px; font: inherit; display: block; }
  input { height: 36px; }
  textarea { height: 90px; }
  .fila { min-height: 110px; }
</style>`;

const pagina = (cuerpo, cabeceras = {}) => ({
  html: `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Prueba</title>${ESTILO}</head><body>${cuerpo}</body></html>`,
  cabeceras,
});

const filas = (...campos) => campos.map((c) => `<div class="fila">${c}</div>`).join('');

import { EDITORES } from './editores.mjs';

export const PAGINAS = {
  ...EDITORES(pagina),

  '/longitudes': pagina(filas(
    '<input id="corto" maxlength="60">',
    '<input id="doce" maxlength="12">',
    '<textarea id="area" maxlength="500"></textarea>',
    '<textarea id="libre"></textarea>',
  )),

  '/formatos': pagina(filas(
    '<input id="correo" type="email">',
    '<input id="telefono" type="tel">',
    '<input id="sitio" type="url">',
    '<input id="importe" type="number" min="1" max="9999" step="0.01">',
    '<input id="multiplo" type="number" min="10" max="20" step="5">',
    '<input id="fecha" type="date" min="2027-03-01" max="2027-03-31">',
  )),

  '/excluidos': pagina(filas(
    '<input id="normal">',
    '<input id="secreto" type="password">',
    '<input id="lectura" readonly value="fijo">',
    '<input id="apagado" disabled>',
    '<input id="tarjeta" autocomplete="cc-number">',
    '<input id="codigo" autocomplete="one-time-code">',
  ) + `<div class="fila"><input id="visible" type="password"><button id="ver" type="button">Ver contraseña</button></div>
    <script>ver.onclick = () => { document.getElementById('visible').type = 'text'; };</script>`),

  '/basica': pagina(filas('<input id="a">', '<input id="b">', '<input id="c">')),

  '/popup': pagina(filas('<textarea id="area" maxlength="200">texto previo</textarea>')),

  '/eventos': pagina(filas('<input id="contado">', '<input id="react">') + `<script>
    window.entradas = 0;
    window.estado = '';
    document.getElementById('contado').addEventListener('input', () => { window.entradas++; });
    // Como React: rastrea el último valor asignado desde la página y solo reacciona si el real difiere.
    const el = document.getElementById('react');
    const nativo = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
    let rastreado = el.value;
    Object.defineProperty(el, 'value', {
      configurable: true,
      get() { return nativo.get.call(this); },
      set(v) { rastreado = String(v); nativo.set.call(this, v); },
    });
    el.addEventListener('input', () => {
      const real = nativo.get.call(el);
      if (real !== rastreado) { rastreado = real; window.estado = real; }
    });
  </script>`),

  '/recorta': pagina(filas('<textarea id="area"></textarea>') + `<script>
    document.getElementById('area').addEventListener('input', (e) => {
      if (e.target.value.length > 20) e.target.value = e.target.value.slice(0, 20);
    });
  </script>`),

  // La CSP bloquea los estilos propios: se usa un textarea para que el campo sea de tamaño normal
  // (en un campo de menos de 30px de alto el logo se reduce a propósito).
  '/csp': {
    html: '<!doctype html><html lang="es"><head><meta charset="utf-8"><title>CSP</title></head><body><p><textarea id="a" rows="4" cols="40"></textarea></p></body></html>',
    cabeceras: { 'content-security-policy': "default-src 'none'; script-src 'nonce-x'; require-trusted-types-for 'script'" },
  },

  '/dialogo': pagina(`<dialog id="d"><div class="fila"><input id="dentro"></div></dialog>
    <script>document.getElementById('d').showModal();</script>`),

  '/marcos': pagina(`
    <iframe id="mismo" src="/marco" width="500" height="160"></iframe>
    <iframe id="incrustado" width="500" height="160" srcdoc="<input id='campo' style='width:320px;height:36px'>"></iframe>`),
  '/marco': pagina('<input id="campo">'),

  '/sombra': pagina(`<div id="anfitrion"></div><script>
    const raiz = document.getElementById('anfitrion').attachShadow({ mode: 'open' });
    raiz.innerHTML = '<style>input{display:block;width:320px;height:36px;margin-bottom:90px}</style><input id="uno"><input id="dos">';
  </script>`),

  // Trampa de foco al estilo de los modales de Bootstrap 4.
  '/bootstrap': pagina(`
    <div style="position:fixed;inset:0;background:#0008;z-index:1040"></div>
    <div id="modal" tabindex="-1" style="position:fixed;left:40px;top:40px;width:420px;height:200px;background:#fff;z-index:1050;padding:20px">
      <input id="campo">
    </div>
    <script>
      const modal = document.getElementById('modal');
      modal.focus();
      window.robos = 0;
      document.addEventListener('focusin', (e) => { if (!modal.contains(e.target)) { window.robos++; modal.focus(); } });
    </script>`),

  '/colocacion': pagina(`
    <div style="height:150px"></div>
    <div id="envoltura" style="position:relative;width:320px">
      <input id="conboton" style="padding-right:80px">
      <button type="button" id="boton" style="position:absolute;right:2px;top:3px;height:30px;width:70px">Buscar</button>
    </div>
    <div style="height:100px"></div>
    <div id="caja" style="height:160px;overflow:auto;width:380px">
      <div style="height:60px"></div><input id="interno"><div style="height:300px"></div>
    </div>
    <div style="height:1200px"></div>`),

  // Como el botón de Bitwarden: contenedor de 0×0 en la capa superior, shadow root cerrado e iframe fijo.
  '/gestor': pagina(`
    <input id="alto" type="email" style="width:400px;height:52px;padding:0 16px"><br><br>
    <input id="medio" type="email" style="width:300px;height:36px"><br><br>
    <input id="bajo" type="email" style="width:300px;height:24px"><br><br>
    <x-campo></x-campo>
    <script>
      customElements.define('x-campo', class extends HTMLElement {
        constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<input type="email" style="width:300px;height:44px">'; }
      });
      let host;
      addEventListener('focusin', (e) => { const campo = e.composedPath()[0]; setTimeout(() => {
        host?.remove();
        host = document.createElement('gestor-x');
        host.setAttribute('popover', 'manual');
        host.style.cssText = 'all:initial!important;position:fixed!important;display:block!important;z-index:2147483647!important';
        const r = campo.getBoundingClientRect();
        const u = Math.min(r.height, 40);
        const h = (u >= 40 ? 0.42 : u >= 35 ? 0.42 : 0.37) * u;
        const icono = document.createElement('iframe');
        window.botonAjeno = { x: Math.round(r.right - u + h / 2), y: Math.round(r.top + h / 2), lado: Math.round(u - h) };
        icono.style.cssText = 'all:initial;position:fixed;display:block;background:#175ddc;left:' + botonAjeno.x + 'px;top:' + botonAjeno.y + 'px;width:' + botonAjeno.lado + 'px;height:' + botonAjeno.lado + 'px';
        host.attachShadow({ mode: 'closed' }).append(icono);
        document.body.append(host);
        host.showPopover();
      }, 250); });
    </script>`),

  '/formulario': pagina(`
    <form id="f"><input id="uno" style="width:400px;height:36px;display:block"><textarea id="varios" style="width:400px;height:110px"></textarea><button>Guardar</button></form>
    <script>window.envios = 0; f.addEventListener('submit', (e) => { e.preventDefault(); window.envios++; });</script>`),

  '/bordes': pagina(`
    <input id="abajo" style="position:fixed;left:20px;bottom:4px">
    <input id="derecha" style="position:fixed;right:4px;top:200px;width:200px">
    <textarea id="esquina" style="position:fixed;right:4px;bottom:50px;width:200px;height:60px"></textarea>`),

  // ---------- Defectos encontrados en la revisión ----------
  '/previo': pagina(filas('<input id="a" value="TEXTO REAL">', '<input id="b">', '<iframe id="marco" srcdoc="<p>otro</p>" width="200" height="80" style="position:absolute;left:540px;top:20px"></iframe>')),

  // Modal que se cierra con cualquier pointerdown ajeno, escuchado en captura (Headless UI), y trampa que bloquea clics (focus-trap).
  '/modal-captura': pagina(`<div role="dialog" aria-modal="true" id="modal" style="overflow:hidden;transform:translate(30px,20px);width:380px;padding:10px;background:#fff"><textarea id="campo"></textarea></div>
    <script>window.cierres = 0;
      document.addEventListener('pointerdown', (e) => { if (!modal.contains(e.target)) window.cierres++; }, true);
      document.addEventListener('click', (e) => { if (!modal.contains(e.target)) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    </script>`),

  '/salto': pagina(`${filas('<input id="uno" maxlength="5" value="VIEJO">', '<input id="dos" maxlength="5">')}
    <script>uno.addEventListener('input', () => { if (uno.value.length >= 5) dos.focus(); }); uno.addEventListener('change', () => { window.cambios = (window.cambios ?? 0) + 1; });</script>`),

  '/secuestro': pagina('<form><input name="children" id="campo"><input name="parentElement"><input name="contains"><input name="matches"><input name="getBoundingClientRect"></form>'),

  '/ranura': pagina(`<x-d><textarea id="campo"></textarea></x-d><script>
    customElements.define('x-d', class extends HTMLElement { constructor() { super(); this.attachShadow({ mode: 'open' }).innerHTML = '<dialog><slot></slot></dialog>'; } connectedCallback() { this.shadowRoot.querySelector('dialog').showModal(); } });
  </script>`),

  '/flotante': pagina(`<div id="fuera" style="margin-top:300px"><input id="otro"></div><div id="flota" popover="manual" style="inset:20px auto auto 20px;margin:0;width:360px;height:120px"><input id="campo"></div><script>flota.showPopover();</script>`),

  '/desenfoque': pagina('<textarea id="campo"></textarea><script>window.salidas = 0; campo.addEventListener("blur", () => window.salidas++); campo.addEventListener("focusout", () => window.salidas++);</script>'),

  '/zoom': { html: `<!doctype html><html style="zoom:1.5"><meta charset="utf-8"><body style="margin:20px"><input id="campo" style="width:300px;height:36px;box-sizing:border-box"></body></html>`, cabeceras: {} },

  '/mes': pagina(filas('<input id="mes" type="month">', '<input id="semana" type="week">')),
};
