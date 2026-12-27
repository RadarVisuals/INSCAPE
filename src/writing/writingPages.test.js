import assert from 'node:assert/strict';
import test from 'node:test';
import { getSchema } from '@tiptap/core';
import { EditorState, NodeSelection, TextSelection } from '@tiptap/pm/state';
import { blocksByPage, pageAt, pageCount, PAGE_GAP, pageSize } from './writingPages.js';
import { buildProfileDocumentAsset } from '../publication/domain/profileDocumentAsset.js';
import { changeArtwork, placeArtwork, releaseArtwork, removeBreakBefore, selectedArtwork, startNewPage, writeBelowArtwork, writingExtensions } from './writingExtensions.js';
import { changeArticle, addArticle, createEmptyWriting, createWritingArticle, firstArtwork } from './domain/writingCollection.js';

const WORK = `42:0x${'1'.repeat(40)}:0x01`;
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

test('a page fits the room, and loose pages are counted and found with their gap', () => {
  for (const width of [340, 760, 900, 1400]) for (const height of [500, 720, 1100]) {
    const size = pageSize({ width, height });
    assert.ok(size.width <= width && size.height <= height, `${width} x ${height}`);
  }
  const size = pageSize({ width: 900, height: 720 });
  assert.equal(size.step, size.width + PAGE_GAP);
  assert.equal(pageAt(2 * size.step, size.step), 2);
  assert.equal(pageCount(size.width - 2 * size.padding, size), 1);
  assert.equal(pageCount(size.width - 2 * size.padding + 2 * size.step, size), 3);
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

test('a work takes the place of an empty line, keeps its choices and saves', () => {
  const asset = buildProfileDocumentAsset({ id: WORK, stableAssetId: WORK, chainId: 42, contractAddress: `0x${'1'.repeat(40)}`, tokenId: '0x01',
    standard: 'LSP8', name: 'Hood', description: '', imageUrl: 'https://example.com/hood.webp', imageWidth: 10, imageHeight: 20 }, WORK);
  const place = (state, dispatch) => placeArtwork(state, dispatch, { asset, alt: 'Hood', caption: '', layout: null });
  const placed = run(place, open([paragraph('Before'), paragraph('')], 9));
  assert.deepEqual(placed.content.map(node => node.type), ['paragraph', 'artwork', 'paragraph']);
  assert.equal(selectedArtwork(placed.state).attrs.alt, 'Hood');
  const changed = run((state, dispatch) => changeArtwork(state, dispatch, { layout: 'page', caption: 'No face' }), placed.state);
  assert.equal(selectedArtwork(changed.state).attrs.layout, 'page', 'the work stays selected');
  const released = run(releaseArtwork, changed.state);
  assert.equal(selectedArtwork(released.state), null, 'turning the page lets go of the work');
  assert.deepEqual(released.content, changed.content);
  const entry = saves(changed.content).articles[0];
  assert.equal(firstArtwork(entry).attrs.caption, 'No face');
  assert.throws(() => saves([{ type: 'artwork', attrs: { ...changed.content[1].attrs, layout: 'huge' } }]), /Invalid artwork/u);
  const between = run(place, open([paragraph('Look closer'), paragraph('After')], 6));
  assert.deepEqual(between.content.map(node => node.type), ['paragraph', 'artwork', 'paragraph'], 'a paragraph is never cut in two');
  const typed = run((state, dispatch) => dispatch(state.tr.insertText('More')), run(writeBelowArtwork, between.state).state);
  assert.deepEqual(typed.content.map(node => node.content?.[0].text ?? node.type), ['Look closer', 'artwork', 'More', 'After'],
    'writing on keeps the work and starts a paragraph below it');
  const pair = run(place, placed.state).content;
  assert.deepEqual(pair.map(node => node.type), ['paragraph', 'artwork', 'artwork', 'paragraph']);
  const doc = schema.nodeFromJSON({ type: 'doc', content: pair });
  const firstOfTwo = EditorState.create({ doc, selection: NodeSelection.create(doc, doc.child(0).nodeSize) });
  assert.deepEqual(run(writeBelowArtwork, firstOfTwo).content.map(node => node.type),
    ['paragraph', 'artwork', 'paragraph', 'artwork', 'paragraph'], 'between two works the text gets its own paragraph');
  const last = run(writeBelowArtwork, placed.state);
  assert.deepEqual(last.content, placed.content, 'an empty paragraph below the work is used as it is');
  assert.equal(run(writeBelowArtwork, last.state).done, false, 'without a selected work nothing changes');
});
