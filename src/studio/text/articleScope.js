import { AllSelection, Selection } from '@tiptap/pm/state';

// What the character tools work on: the selected words, or the whole text when
// only the caret stands in it. An empty text keeps the choice for what is typed next.
export function articleScope(doc, selection) {
  const whole = selection.empty && doc.textContent.length > 0;
  const range = whole ? new AllSelection(doc) : selection;
  return { from: range.from, to: range.to, empty: range.empty, whole, range };
}

export const editorScope = editor => articleScope(editor.state.doc, editor.state.selection);

// Runs `apply` on the scope inside one chain, so it is one step to undo, and
// leaves the caret where it was.
export function chainInScope(chain, { doc, selection }, apply) {
  const { whole, range } = articleScope(doc, selection);
  if (!whole) return apply(chain);
  const select = target => ({ tr }) => {
    tr.setSelection(Selection.fromJSON(tr.doc, target.toJSON()));
    return true;
  };
  return apply(chain.command(select(range))).command(select(selection));
}

export function formatScope(editor, apply, { focus = true } = {}) {
  const chain = focus ? editor.chain().focus() : editor.chain();
  return chainInScope(chain, editor.state, apply).run();
}

// Visits the marks of every piece of text in the scope, or the marks the next
// typed letter gets when there is no text yet.
export function eachScopeMarks(editor, visit) {
  const { from, to, empty, range } = editorScope(editor);
  if (empty) {
    visit(editor.state.storedMarks || range.$from.marks(), range.$from.parent);
    return;
  }
  editor.state.doc.nodesBetween(from, to, (node, _position, parent) => {
    if (node.isText) visit(node.marks, parent);
  });
}

export function scopeHasMark(editor, name) {
  let every = true;
  eachScopeMarks(editor, marks => { every &&= marks.some(mark => mark.type.name === name); });
  return every;
}
