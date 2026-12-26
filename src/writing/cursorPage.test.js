import test from 'node:test';
import assert from 'node:assert/strict';
import { Schema } from '@tiptap/pm/model';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { cursorPage } from './cursorPage.js';

const schema = new Schema({ nodes: { doc: { content: 'paragraph+' }, paragraph: { content: '(text | hardBreak)*' },
  text: {}, hardBreak: { inline: true } } });
const size = { height: 420, padding: 60, step: 500 };
const flow = { getBoundingClientRect: () => ({ left: 0, top: 0 }) };

// Words stand where `words` says; a break always measures as page one, as in Chrome.
function pageAt(children, head, words) {
  const doc = schema.node('doc', null, [schema.node('paragraph', null, children)]);
  const state = EditorState.create({ doc, selection: TextSelection.create(doc, head) });
  const block = { getClientRects: () => [{ left: 0, top: 0 }] };
  globalThis.getComputedStyle = () => ({ lineHeight: '30px' });
  return cursorPage({ state, nodeDOM: () => block, coordsAtPos: (position, side = 1) => {
    const $position = doc.resolve(position);
    const beside = side < 0 ? $position.nodeBefore : $position.nodeAfter;
    return beside?.isText ? words : { left: 0, top: 0 };
  } }, flow, size);
}
const text = schema.text('words'), hardBreak = schema.node('hardBreak');

test('words before a line break decide the page, not the break', () => {
  assert.equal(pageAt([text, hardBreak, text], 6, { left: 500, top: 0 }), 1);
});

test('an empty line follows the words above it, over the edge of a page', () => {
  const children = [text, hardBreak, hardBreak, text];
  assert.equal(pageAt(children, 7, { left: 0, top: 100 }), 0);
  assert.equal(pageAt(children, 7, { left: 0, top: 270 }), 1);
  assert.equal(pageAt(children, 7, { left: 500, top: 0 }), 1);
});
