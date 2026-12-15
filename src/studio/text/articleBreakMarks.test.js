import test from 'node:test';
import assert from 'node:assert/strict';
import { getSchema } from '@tiptap/core';
import { EditorState } from '@tiptap/pm/state';
import { articleExtensions } from './articleExtensions.js';
import { breakWithoutMarks } from './articleBreakMarks.js';
import { withoutStrayMarks } from './domain/article.js';

const schema = getSchema(articleExtensions);
const lines = { type: 'doc', content: [{ type: 'paragraph', content: [
  { type: 'text', text: 'one' }, { type: 'hardBreak' }, { type: 'text', text: 'two' }] }] };

test('bold across a line break leaves the break itself unformatted', () => {
  const state = EditorState.create({ schema, doc: schema.nodeFromJSON(lines) });
  const bolded = state.tr.addMark(1, state.doc.content.size - 1, schema.marks.bold.create());
  const after = state.apply(bolded);
  assert.equal(after.doc.child(0).child(1).marks.length, 1);
  const cleanup = breakWithoutMarks([bolded], after);
  const clean = after.apply(cleanup).doc.child(0);
  assert.equal(clean.child(1).type.name, 'hardBreak');
  assert.equal(clean.child(1).marks.length, 0);
  assert.equal(clean.child(0).marks.length, 1);
});

test('a saved article loses formatting stuck on a line break, and keeps the rest', () => {
  const marked = { content: { ...lines, content: [{ type: 'paragraph', content: [
    { type: 'text', text: 'one', marks: [{ type: 'bold' }] }, { type: 'hardBreak', marks: [{ type: 'bold' }] }] }] } };
  const clean = withoutStrayMarks(marked).content.content[0].content;
  assert.deepEqual(clean[1], { type: 'hardBreak' });
  assert.deepEqual(clean[0].marks, [{ type: 'bold' }]);
  const untouched = { content: lines };
  assert.equal(withoutStrayMarks(untouched), untouched);
});
