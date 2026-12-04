import { closeHistory } from '@tiptap/pm/history';
import { Fragment, Slice } from '@tiptap/pm/model';

// Plain-text paste keeps unknown HTML/styles from silently becoming saved data.
export function pastePlainText(view, event) {
  const text = event.clipboardData?.getData('text/plain'); if (text === undefined) return false;
  event.preventDefault();
  // Image-only/empty clipboard content must never delete selected writing.
  if (!text) return true;
  const { state } = view, { $from } = state.selection;
  const tr = closeHistory(state.tr);
  const lines = text.split(/\r\n?|\n/u);
  const insideBlock = $from.parent.isTextblock;
  if (lines.length === 1 && insideBlock) tr.insertText(text);
  else {
    // Select All starts at the document root. The first selected text block
    // supplies the same formatting that typing at its start would use.
    const block = insideBlock ? $from.parent : $from.nodeAfter;
    const marks = state.storedMarks || (insideBlock ? $from.marks() : block?.firstChild?.marks) || [];
    const paragraphs = lines.map((line, index) => {
      const type = index === 0 && block?.isTextblock ? block.type : state.schema.nodes.paragraph;
      return type.create(block?.attrs, line ? state.schema.text(line, marks) : null);
    });
    const open = insideBlock ? 1 : 0;
    tr.replaceSelection(new Slice(Fragment.fromArray(paragraphs), open, open));
  }
  view.dispatch(tr.scrollIntoView());
  return true;
}
