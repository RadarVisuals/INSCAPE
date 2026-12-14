import { Plugin } from '@tiptap/pm/state';
import { HardBreak } from '@tiptap/extension-hard-break';

// A line break carries no formatting of its own in an article, but the
// editor gives it the marks around it (a break typed inside bold text, or
// bold or a colour applied across one). Such a break would fail to save, so
// its marks are taken off as soon as it gets them.
export const breakWithoutMarks = (transactions, state) => {
  if (!transactions.some(transaction => transaction.docChanged)) return null;
  let cleanup = null;
  state.doc.descendants((node, position) => {
    if (node.type.name !== 'hardBreak' || !node.marks.length) return;
    cleanup ||= state.tr;
    cleanup.removeMark(position, position + node.nodeSize, null);
  });
  return cleanup;
};

export const ArticleHardBreak = HardBreak.extend({
  addProseMirrorPlugins() {
    const appendTransaction = (transactions, _before, state) => breakWithoutMarks(transactions, state);
    return [new Plugin({ appendTransaction })];
  },
});
