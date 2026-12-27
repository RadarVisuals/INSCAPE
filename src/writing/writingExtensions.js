import { Node } from '@tiptap/core';
import { Document } from '@tiptap/extension-document';
import { NodeSelection, Plugin, Selection, TextSelection } from '@tiptap/pm/state';
import { DOMSerializer } from '@tiptap/pm/model';
import { assetPictureUrl, livePictures } from '../artwork/livePictures.js';
import { isLivePictureUrl } from '../publication/domain/livePicture.js';
import { articleExtensions } from '../studio/text/articleExtensions.js';
import { validArticleArtwork } from '../studio/text/domain/article.js';

// Starts a new page where the writer is: in the middle of a paragraph the rest
// of it moves along, in a list or a quote the page starts after it.
export function startNewPage(state, dispatch) {
  const { pageBreak, paragraph } = state.schema.nodes;
  const tr = state.tr.deleteSelection();
  const { $from } = tr.selection;
  if (!$from.depth) return false;
  let position;
  if ($from.depth === 1 && $from.parent.isTextblock) {
    const inside = $from.parentOffset > 0;
    if (inside) tr.split($from.pos, 1, $from.parentOffset === $from.parent.content.size ? [{ type: paragraph }] : undefined);
    position = inside ? $from.pos + 1 : $from.before(1);
  } else {
    position = $from.after(1);
    if (!tr.doc.resolve(position).nodeAfter) tr.insert(position, paragraph.create());
  }
  tr.insert(position, pageBreak.create());
  tr.setSelection(TextSelection.near(tr.doc.resolve(position + 1)));
  dispatch?.(tr.scrollIntoView());
  return true;
}

// Backspace at the top of a page takes the break away in one press.
export function removeBreakBefore(state, dispatch) {
  const { $from, empty } = state.selection;
  if (!empty || $from.depth !== 1 || $from.parentOffset > 0) return false;
  const position = $from.before(1);
  const before = state.doc.resolve(position).nodeBefore;
  if (before?.type.name !== 'pageBreak') return false;
  dispatch?.(state.tr.delete(position - before.nodeSize, position).scrollIntoView());
  return true;
}

const PageBreak = Node.create({
  name: 'pageBreak',
  priority: 1100,
  atom: true,
  selectable: false,
  parseHTML: () => [{ tag: 'hr[data-page-break]', priority: 100 }],
  renderHTML: () => ['hr', { 'data-page-break': '' }],
  addKeyboardShortcuts() {
    const run = command => () => command(this.editor.state, this.editor.view.dispatch);
    return { 'Mod-Enter': run(startNewPage), Backspace: run(removeBreakBefore) };
  },
});

// Sets a work after the paragraph with the cursor, or in the place of an empty
// one, and selects it so its choices show at once.
export function placeArtwork(state, dispatch, attrs) {
  const { selection, schema } = state;
  const { $to } = selection;
  const block = $to.depth ? $to.node(1) : null;
  const empty = block?.type.name === 'paragraph' && !block.content.size;
  const position = !block ? selection.to : empty ? $to.before(1) : $to.after(1);
  const tr = state.tr.insert(position, schema.nodes.artwork.create(attrs));
  dispatch?.(tr.setSelection(NodeSelection.create(tr.doc, position)).scrollIntoView());
  return true;
}

export const selectedArtwork = state => state.selection.node?.type.name === 'artwork' ? state.selection.node : null;

// Puts the cursor in the text beside a selected work, so nothing can change or
// remove the work once it is out of sight.
export function releaseArtwork(state, dispatch) {
  if (!selectedArtwork(state)) return false;
  const { $from, $to } = state.selection;
  const beside = Selection.findFrom($to, 1, true) || Selection.findFrom($from, -1, true);
  if (!beside) return false;
  dispatch?.(state.tr.setSelection(beside));
  return true;
}

// Writing with a work selected goes on in an empty paragraph below it, so new
// text never takes the place of the work.
export function writeBelowArtwork(state, dispatch) {
  if (!selectedArtwork(state)) return false;
  const { to, $to } = state.selection;
  const next = $to.nodeAfter;
  const tr = state.tr;
  if (next?.type.name !== 'paragraph' || next.content.size) tr.insert(to, state.schema.nodes.paragraph.create());
  dispatch?.(tr.setSelection(TextSelection.create(tr.doc, to + 1)).scrollIntoView());
  return true;
}

const leaveArtwork = view => {
  writeBelowArtwork(view.state, view.dispatch);
  return false;
};

const artworkTyping = new Plugin({
  props: {
    handleTextInput(view, from, to, text) {
      if (!writeBelowArtwork(view.state, view.dispatch)) return false;
      view.dispatch(view.state.tr.insertText(text));
      return true;
    },
    // Pasting and composing go on by themselves, now in that paragraph.
    handleDOMEvents: {
      paste: leaveArtwork,
      compositionstart: leaveArtwork,
    },
  },
});

export function changeArtwork(state, dispatch, change) {
  if (!selectedArtwork(state)) return false;
  const tr = state.tr;
  for (const [name, value] of Object.entries(change)) tr.setNodeAttribute(state.selection.from, name, value);
  dispatch?.(tr);
  return true;
}

function readArtwork(element) {
  try {
    const attrs = JSON.parse(element.getAttribute('data-artwork'));
    return validArticleArtwork(attrs) ? attrs : false;
  } catch { return false; }
}

const NO_PICTURE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';
function artworkFigure(attrs, src) {
  const { asset: { media: { width, height } }, alt, caption, layout } = attrs;
  return ['figure', { 'data-artwork': JSON.stringify(attrs), ...(layout && { 'data-layout': layout }) },
    ['img', { src, alt, draggable: 'false', ...(width && height && { width, height }) }],
    ...(caption ? [['figcaption', {}, caption]] : [])];
}

const Artwork = Node.create({
  name: 'artwork',
  atom: true,
  draggable: true,
  addProseMirrorPlugins: () => [artworkTyping],
  addAttributes: () => ({ asset: { default: null, rendered: false }, alt: { default: '', rendered: false },
    caption: { default: '', rendered: false }, layout: { default: null, rendered: false } }),
  parseHTML: () => [{ tag: 'figure[data-artwork]', getAttrs: readArtwork }],
  renderHTML: ({ node }) => artworkFigure(node.attrs, assetPictureUrl(node.attrs.asset)),
  // On the desk a work that lives on the blockchain shows its newest picture.
  addNodeView: () => ({ node }) => {
    const address = assetPictureUrl(node.attrs.asset);
    const live = isLivePictureUrl(address);
    const { dom } = DOMSerializer.renderSpec(document, artworkFigure(node.attrs, live ? NO_PICTURE : address));
    if (!live) return { dom };
    const show = () => {
      const { src } = livePictures.snapshot(address);
      if (src) dom.querySelector('img').src = src;
    };
    const stop = livePictures.subscribe(address, show);
    show();
    return { dom, destroy: stop, ignoreMutation: () => true };
  },
});

// Page breaks and works stand between blocks, never inside a list or a quote.
const PagedDocument = Document.extend({ content: '(block | pageBreak | artwork)+' });

const forPages = extension => {
  if (extension.name === 'doc') return PagedDocument;
  // After a heading Enter already gives the next line; an extra one would lie
  // at the end of the article for good, and could make an empty last page.
  if (extension.name === 'trailingNode') return extension.configure({ notAfter: ['heading'] });
  return extension;
};

export const writingExtensions = [...articleExtensions.map(forPages), PageBreak, Artwork];
