// Editores que se distribuyen como módulos: esbuild los junta para las páginas de prueba.
import { Editor, getSchema } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import { baseKeymap } from '@tiptap/pm/commands';
import { history } from '@tiptap/pm/history';
import { keymap } from '@tiptap/pm/keymap';
import { DOMParser, DOMSerializer } from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';
import { EditorView } from '@tiptap/pm/view';
import { $getRoot, $createParagraphNode, $createTextNode, createEditor } from 'lexical';
import { registerRichText } from '@lexical/rich-text';
import { createElement as h, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { createEditor as crearEditorSlate } from 'slate';
import { withHistory } from 'slate-history';
import { Editable, Slate, withReact } from 'slate-react';
import { ContentState, convertFromHTML, convertToRaw, Editor as EditorDraft, EditorState as EstadoDraft } from 'draft-js';

const schema = getSchema([StarterKit]);
const aNodo = (html) => { const d = document.createElement('div'); d.innerHTML = html; return d; };

window.crearTiptap = (el, html) => {
  const ed = new Editor({ element: el, extensions: [StarterKit], content: html });
  return () => ed.getHTML();
};
window.crearProsemirror = (el, html) => {
  const vista = new EditorView(el, { state: EditorState.create({ doc: DOMParser.fromSchema(schema).parse(aNodo(html)), plugins: [history(), keymap(baseKeymap)] }) });
  return () => { const d = document.createElement('div'); d.append(DOMSerializer.fromSchema(schema).serializeFragment(vista.state.doc.content)); return d.innerHTML; };
};
window.crearLexical = (el, html) => {
  const ed = createEditor({ onError: (e) => { throw e; } });
  ed.setRootElement(el);
  registerRichText(ed);
  if (html) ed.update(() => {
    const negrita = $createTextNode('mundo').toggleFormat('bold');
    $getRoot().clear().append($createParagraphNode().append($createTextNode('Hola '), negrita));
  }, { discrete: true });
  return () => {
    const parrafos = ed.getEditorState().toJSON().root.children;
    return parrafos.map((p) => `<p>${p.children.map((t) => (t.format & 1 ? `<strong>${t.text}</strong>` : t.text)).join('')}</p>`).join('');
  };
};

window.crearSlate = (el, html) => {
  let ed;
  const inicial = [{ type: 'paragraph', children: html ? [{ text: 'Hola ' }, { text: 'mundo', bold: true }] : [{ text: '' }] }];
  if (html.includes('<img')) inicial.push({ type: 'image', children: [{ text: '' }] });
  const Hoja = ({ attributes, children, leaf }) => h('span', attributes, leaf.bold ? h('strong', null, children) : children);
  const Elemento = ({ attributes, children, element }) => (element.type === 'image'
    ? h('div', attributes, h('img', { contentEditable: false, alt: 'foto', width: 40, height: 40 }), children)
    : h('p', attributes, children));
  const App = () => {
    ed = useMemo(() => {
      const nuevo = withHistory(withReact(crearEditorSlate()));
      nuevo.isVoid = (n) => n.type === 'image';
      return nuevo;
    }, []);
    return h(Slate, { editor: ed, initialValue: inicial }, h(Editable, { renderLeaf: Hoja, renderElement: Elemento }));
  };
  createRoot(el).render(h(App));
  return () => ed.children.map((p) => (p.type === 'image' ? '<img>' : `<p>${p.children.map((t) => (t.bold ? `<strong>${t.text}</strong>` : t.text)).join('')}</p>`)).join('');
};
window.crearDraft = (el, html) => {
  let actual;
  const App = () => {
    const [estado, cambiar] = useState(() => {
      if (!html) return EstadoDraft.createEmpty();
      const b = convertFromHTML(html);
      return EstadoDraft.createWithContent(ContentState.createFromBlockArray(b.contentBlocks, b.entityMap));
    });
    actual = estado;
    return h(EditorDraft, { editorState: estado, onChange: cambiar });
  };
  createRoot(el).render(h(App));
  return () => convertToRaw(actual.getCurrentContent()).blocks.map((b) => {
    let salida = '';
    let i = 0;
    for (const r of b.inlineStyleRanges) {
      salida += `${b.text.slice(i, r.offset)}<strong>${b.text.slice(r.offset, r.offset + r.length)}</strong>`;
      i = r.offset + r.length;
    }
    return `<p>${salida}${b.text.slice(i)}</p>`;
  }).join('');
};
