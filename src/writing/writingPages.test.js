import assert from 'node:assert/strict';
import test from 'node:test';
import { getSchema } from '@tiptap/core';
import { EditorState, TextSelection } from '@tiptap/pm/state';
import { blocksByPage, pageAt, pageCount, pageSize, spreadStart } from './writingPages.js';
import { removeBreakBefore, startNewPage, writingExtensions } from './writingExtensions.js';
import { changeArticle, addArticle, createEmptyWriting, createWritingArticle } from './domain/writingCollection.js';

const schema = getSchema(writingExtensions);
const text = value => ({ type: 'text', text: value });
const paragraph = value => ({ type: 'paragraph', ...(value && { content: [text(value)] }) });
const open = (content, position) => {
  const doc = schema.nodeFromJSON({ type: 'doc', content });
  return EditorState.create({ doc, selection: TextSelection.create(doc, position) });
};
const run = (command, state) => {
  let next = state;
  const done = command(state, tr => { next = state.apply(tr); });
  return { done, state: next, content: next.doc.toJSON().content };
};
const saves = content => {
  const A = '0x1111111111111111111111111111111111111111';
  const entry = createWritingArticle('2026-12-01T10:00:00.000Z', 'article:one');
  return changeArticle(addArticle(createEmptyWriting(A), entry), entry.id, { article: { ...entry.article, content: { type: 'doc', content } } });
};

test('two pages lie open when there is room, and a page always fits the room', () => {
  assert.equal(pageSize({ width: 1200, height: 720 }).perSpread, 2);
  assert.equal(pageSize({ width: 600, height: 720 }).perSpread, 1);
  for (const width of [340, 760, 900, 1400]) for (const height of [500, 720, 1100]) {
    const size = pageSize({ width, height });
    assert.ok(size.width * size.perSpread <= width && size.height <= height, `${width} x ${height}`);
  }
  assert.equal(spreadStart(3, 2), 2);
  assert.equal(pageAt(799, 400), 2);
  assert.equal(pageCount(312 + 400, { width: 400, padding: 44 }), 2);
});

test('a paragraph that runs over to the next page stands on both small pages', () => {
  const pages = blocksByPage([
    { index: 0, first: 0, last: 0, top: 0, heading: 'The stairs' }, { index: 1, first: 0, last: 1, top: 80 }, { index: 2, first: 1, last: 1, top: 40 },
  ], 2);
  assert.deepEqual(pages[0], { blocks: [0, 1], skip: 0, top: 0, heading: 'The stairs' });
  assert.deepEqual(pages[1], { blocks: [1, 2], skip: 1, top: 80, heading: '' });
});

test('a new page takes the rest of the paragraph along, saves, and Backspace undoes it', () => {
  const { content, state } = run(startNewPage, open([paragraph('Look closer')], 6));
  assert.deepEqual(content.map(node => node.type), ['paragraph', 'pageBreak', 'paragraph']);
  assert.equal(content[2].content[0].text, 'closer');
  assert.ok(saves(content));
  const back = run(removeBreakBefore, state);
  assert.equal(back.done, true);
  assert.deepEqual(back.content.map(node => node.type), ['paragraph', 'paragraph']);
});

test('a new page after a heading starts with plain text, and never splits a list or a quote', () => {
  const heading = run(startNewPage, open([{ type: 'heading', attrs: { level: 2 }, content: [text('Room')] }], 5));
  assert.deepEqual(heading.content.map(node => node.type), ['heading', 'pageBreak', 'paragraph']);
  const quote = run(startNewPage, open([{ type: 'blockquote', content: [paragraph('Quiet')] }], 4));
  assert.deepEqual(quote.content.map(node => node.type), ['blockquote', 'pageBreak', 'paragraph']);
  assert.ok(saves(quote.content));
  assert.throws(() => saves([{ type: 'blockquote', content: [paragraph('a'), { type: 'pageBreak' }] }]), /Unsupported article block/u);
});
