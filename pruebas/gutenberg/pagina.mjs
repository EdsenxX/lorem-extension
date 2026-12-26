// Un editor de bloques como el de WordPress: con el lienzo en la página o en un iframe.
import { createElement as h, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BlockCanvas, BlockEditorProvider, BlockList, BlockTools, ObserveTyping, WritingFlow } from '@wordpress/block-editor';
import { registerCoreBlocks } from '@wordpress/block-library';
import * as blocks from '@wordpress/blocks';
import { Popover, SlotFillProvider } from '@wordpress/components';
import '@wordpress/format-library';

registerCoreBlocks();
window.crear = (el, html, iframe) => {
  let actual;
  const App = () => {
    const [bloques, cambiar] = useState(() => blocks.parse(html));
    actual = bloques;
    const lienzo = iframe
      ? h(BlockCanvas, { height: '420px', styles: [{ css: 'body{font:16px/1.6 sans-serif;padding:10px}' }] })
      : h(BlockTools, null, h(WritingFlow, null, h(ObserveTyping, null, h(BlockList))));
    return h(SlotFillProvider, null,
      h(BlockEditorProvider, { value: bloques, onInput: cambiar, onChange: cambiar, settings: { hasFixedToolbar: true } }, lienzo, h(Popover.Slot)));
  };
  createRoot(el).render(h(App));
  window.datos = () => blocks.serialize(actual).replace(/<!--.*?-->/gs, '').replace(/\n+/g, '');
};
