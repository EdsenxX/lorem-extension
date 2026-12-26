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
