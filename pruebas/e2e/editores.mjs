// Páginas con editores enriquecidos reales. Cada una define window.datos(): el HTML según la API del editor,
// que es lo que la aplicación guardaría, no lo que se ve en pantalla.
const INICIAL = '<p>Hola <strong>mundo</strong></p>';

const FABRICAS = {
  tinymce: {
    campo: '#campo_ifr',
    cuerpo: (v) => `<label for="campo">Descripción</label><textarea id="campo">${v}</textarea><script src="/npm/tinymce/tinymce.min.js"></script>
      <script>tinymce.init({ selector: '#campo', license_key: 'gpl', height: 260, width: 620, promotion: false, setup: (ed) => { ed.on('init', () => { window.datos = () => ed.getContent(); }); } });</script>`,
  },
  'tinymce-en-linea': {
    campo: '#campo',
    cuerpo: (v) => `<div style="height:60px"></div><div id="campo" style="width:600px;min-height:90px;border:1px solid #999">${v}</div><script src="/npm/tinymce/tinymce.min.js"></script>
      <script>tinymce.init({ selector: '#campo', inline: true, license_key: 'gpl', promotion: false, setup: (ed) => { ed.on('init', () => { window.datos = () => ed.getContent(); }); } });</script>`,
  },
  ckeditor5: {
    campo: '.ck-editor__editable',
    cuerpo: (v) => `<label for="campo">Descripción</label><textarea id="campo">${v}</textarea><script src="/npm/@ckeditor/ckeditor5-build-classic/build/ckeditor.js"></script>
      <style>.ck-editor{width:620px!important}.ck-editor__editable{min-height:120px}</style><script>ClassicEditor.create(campo).then((ed) => { window.datos = () => ed.getData(); });</script>`,
  },
  ckeditor4: {
    campo: '.cke_wysiwyg_frame',
    cuerpo: (v) => `<label for="campo">Descripción</label><textarea id="campo">${v}</textarea><script src="/npm/ckeditor4/ckeditor.js"></script>
      <script>const ed = CKEDITOR.replace('campo', { versionCheck: false, width: 620, height: 150 }); ed.on('instanceReady', () => { window.datos = () => ed.getData().trim(); });</script>`,
  },
  quill: {
    campo: '.ql-editor',
    cuerpo: (v) => `<link rel="stylesheet" href="/npm/quill/dist/quill.snow.css"><div style="width:620px"><div id="caja">${v}</div></div><style>.ql-editor{min-height:120px}</style><script src="/npm/quill/dist/quill.js"></script>
      <script>const q = new Quill('#caja', { theme: 'snow' }); window.datos = () => q.root.innerHTML === q.getSemanticHTML() ? q.root.innerHTML : q.getSemanticHTML().replaceAll('&nbsp;', ' ');</script>`,
  },
  // Quill 2 empaquetado no deja rastro global: se le habla como a cualquier editor que atiende el pegado.
  'quill-sin-global': {
    campo: '.ql-editor',
    cuerpo: (v) => `<link rel="stylesheet" href="/npm/quill/dist/quill.snow.css"><div style="width:620px"><div id="caja">${v}</div></div><style>.ql-editor{min-height:120px}</style><script src="/npm/quill/dist/quill.js"></script>
      <script>{ const q = new Quill('#caja', { theme: 'snow' }); window.datos = () => q.getSemanticHTML().replaceAll('&nbsp;', ' '); delete window.Quill; window.Quill = undefined; }</script>`,
  },
  ...Object.fromEntries(['tiptap', 'prosemirror', 'lexical'].map((n) => [n, {
    campo: n === 'lexical' ? '#campo' : '#campo > .ProseMirror',
    cuerpo: (v) => `<style>#campo{width:600px}.ProseMirror,#campo[contenteditable]{min-height:110px;border:1px solid #999;white-space:pre-wrap}</style><div id="campo" ${n === 'lexical' ? 'contenteditable="true"' : ''}></div><script src="/modulos.js"></script>
      <script>window.datos = crear${n[0].toUpperCase() + n.slice(1)}(campo, ${JSON.stringify(v).replaceAll('</', '<\\/')});</script>`,
  }])),
  ...Object.fromEntries(Object.entries({ slate: '[data-slate-editor]', draft: '.public-DraftEditor-content' }).map(([n, campo]) => [n, {
    campo,
    cuerpo: (v) => `<style>#campo{width:600px;border:1px solid #999}${campo}{min-height:110px}</style><div id="campo"></div><script src="/modulos.js"></script>
      <script>{ const leer = crear${n[0].toUpperCase() + n.slice(1)}(campo, ${JSON.stringify(v).replaceAll('</', '<\\/')}); const listo = setInterval(() => { if (!document.querySelector('${campo}')) return; clearInterval(listo); window.datos = leer; }, 10); }</script>`,
  }])),
  simple: {
    campo: '#campo',
    cuerpo: (v) => `<div id="campo" contenteditable="true" style="width:600px;min-height:110px;border:1px solid #999">${v}</div>
      <script>window.eventos = 0; campo.addEventListener('input', () => window.eventos++); window.datos = () => campo.innerHTML;</script>`,
  },
  // Muchos sitios limpian el pegado a mano: cancelan el evento e insertan solo el texto.
  'pegado-limpio': {
    campo: '#campo',
    cuerpo: (v) => `<div id="campo" contenteditable="true" style="width:600px;min-height:110px;border:1px solid #999">${v}</div>
      <script>campo.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); }); window.datos = () => campo.innerHTML;</script>`,
  },
};

export const LISTA_EDITORES = Object.entries(FABRICAS).map(([nombre, { campo }]) => ({ nombre, campo, vacia: `/editor/${nombre}`, llena: `/editor/${nombre}/lleno` }));

export const EDITORES = (pagina) => ({
  ...Object.fromEntries(Object.entries(FABRICAS).flatMap(([nombre, { cuerpo }]) => [
    [`/editor/${nombre}`, pagina(cuerpo(''))],
    [`/editor/${nombre}/lleno`, pagina(cuerpo(INICIAL))],
  ])),
  '/editor-maximo': pagina(`<label for="campo">Resumen</label><textarea id="campo" name="resumen" maxlength="300"></textarea><script src="/npm/ckeditor4/ckeditor.js"></script>
    <script>const ed = CKEDITOR.replace('campo', { versionCheck: false, width: 620, height: 120 }); ed.on('instanceReady', () => { window.datos = () => ed.getData().trim(); });</script>`),
  '/editor-contador': pagina('<div><div id="campo" contenteditable="true" style="width:600px;min-height:110px;border:1px solid #999"></div></div><div>0 / 280 caracteres</div>'),
  '/editor-titulo': pagina('<h1 id="titulo" contenteditable="true" style="width:600px;font-size:22px;line-height:30px;margin:0">Título</h1><div style="height:90px"></div><div id="plano" contenteditable="plaintext-only" style="width:600px;height:120px;white-space:pre-wrap"></div>'),
  '/editor-excluidos': pagina(`<div id="solo" contenteditable="false" style="height:80px">fijo</div><div id="lectura" contenteditable="true" aria-readonly="true" style="height:80px">lectura</div>
    <div class="cm-editor"><div id="codigo" class="cm-content" contenteditable="true" style="height:80px">let a = 1;</div></div>`),
  '/editor-slate-imagen': pagina(FABRICAS.slate.cuerpo('<p>Hola</p><img>')),
  '/editor-y-campo': pagina(`<input id="otro" style="display:block;margin-bottom:10px"><div id="campo" contenteditable="true" style="width:600px;min-height:110px;border:1px solid #999"><p>Hola</p></div>
    <script>window.datos = () => campo.innerHTML; if (location.search) campo.addEventListener('paste', (e) => { e.preventDefault(); document.execCommand('insertText', false, e.clipboardData.getData('text/plain')); });</script>`),
  '/editor-tarde': pagina(`<div id="campo" contenteditable="true" style="width:600px;min-height:110px;border:1px solid #999"><p>Hola</p></div>
    <script>window.datos = () => campo.innerHTML; campo.addEventListener('paste', (e) => { e.preventDefault(); const t = e.clipboardData.getData('text/plain'); setTimeout(() => document.execCommand('insertText', false, t), 200); });</script>`),
  '/editor-sordo': pagina(`<div id="campo" contenteditable="true" style="width:600px;min-height:110px;border:1px solid #999"><p>Hola <b>tú</b></p></div>
    <script>window.datos = () => campo.innerHTML; campo.addEventListener('paste', (e) => e.preventDefault());</script>`),
  '/editor-audio': pagina(`<div id="campo" contenteditable="true" style="width:600px;min-height:110px;border:1px solid #999"><audio controls></audio></div><script>window.datos = () => campo.innerHTML;</script>`),
  '/editor-titular': pagina(`<div style="height:70px"></div><h1 id="campo" style="width:600px;font-size:22px;line-height:30px;margin:0">Título</h1><script src="/npm/tinymce/tinymce.min.js"></script>
    <script>tinymce.init({ selector: '#campo', inline: true, license_key: 'gpl', promotion: false, toolbar: 'undo', menubar: false, setup: (ed) => { ed.on('init', () => { window.datos = () => campo.innerHTML; }); } });</script>`),
  '/editor-doble': pagina(`<textarea id="uno"><p>Uno</p></textarea><textarea id="dos"><p>Dos</p></textarea><script src="/npm/tinymce/tinymce.min.js"></script>
    <script>tinymce.init({ selector: 'textarea', license_key: 'gpl', height: 200, width: 620, menubar: false, promotion: false }).then((eds) => { window.datos = () => eds.map((ed) => ed.getContent()).join('|'); });</script>`),
  '/editor-largo': pagina('<div id="caja" style="height:260px;width:640px;overflow:auto;border:1px solid #999"><div id="campo" contenteditable="true" style="padding:8px"></div></div>'),
});
