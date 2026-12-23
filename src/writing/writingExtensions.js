import { Node } from '@tiptap/core';
import { Document } from '@tiptap/extension-document';
import { TextSelection } from '@tiptap/pm/state';
import { articleExtensions } from '../studio/text/articleExtensions.js';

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

// Page breaks stand between blocks, never inside a list or a quote.
const PagedDocument = Document.extend({ content: '(block | pageBreak)+' });

const forPages = extension => {
  if (extension.name === 'doc') return PagedDocument;
  // After a heading Enter already gives the next line; an extra one would lie
  // at the end of the article for good, and could make an empty last page.
  if (extension.name === 'trailingNode') return extension.configure({ notAfter: ['heading'] });
  return extension;
};

export const writingExtensions = [...articleExtensions.map(forPages), PageBreak];
