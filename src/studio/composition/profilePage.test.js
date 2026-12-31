import test from 'node:test';
import assert from 'node:assert/strict';
import { profilePageView, readablePage } from './profilePage.js';

const frame = { left: 0, top: 0, width: 400, height: 300 };
const page = ({ fill = { color: '#808080', opacity: .25 }, color = '#ffffff', image = false } = {}) => ({
  backgroundColor: '#2a2a2a', bentoColor: '#242424',
  cells: [{ id: 'shape:cell', members: ['text:a', ...(image ? ['image:a'] : [])] }],
  shapes: [{ id: 'shape:cell', ...fill }],
  imageModules: image ? [{ id: 'image:a', width: 400, height: 300 }] : [],
  texts: [{ id: 'text:a', article: { appearance: { background: null, color } } }],
  artworkLayers: ['shape:cell', ...(image ? ['image:a'] : []), 'text:a'],
  canvas: { shapes: [{ id: 'shape:cell', open: true, frame }], texts: [{ id: 'text:a', open: true, frame }],
    imageModules: image ? [{ id: 'image:a', open: true, position: { left: 0, top: 0 } }] : [] },
});
const ink = (options, mode) => readablePage(profilePageView(page(options), mode), mode).texts[0].article.appearance.color;

test('the Profile page paints no colour of its own', () => {
  const view = profilePageView(page(), 'light');
  assert.equal(view.backgroundColor, null); assert.equal(view.bentoColor, null);
});

test('plain text on a scape follows the theme only where the scape has no colour', () => {
  const scape = { ...page(), backgroundColor: null, bentoColor: null };
  assert.equal(readablePage(scape, 'light').texts[0].article.appearance.color, '#000000');
  assert.equal(readablePage(scape, 'dark').texts[0].article.appearance.color, '#ffffff');
  assert.equal(readablePage(page(), 'light').texts[0].article.appearance.color, '#ffffff', 'a chosen canvas colour');
});

test('plain text on a see-through tile follows the theme; every other text keeps its colour', () => {
  assert.equal(ink({}, 'light'), '#000000');
  assert.equal(ink({}, 'dark'), '#ffffff');
  assert.equal(ink({ color: '#ff6b00' }, 'light'), '#ff6b00', 'a chosen colour');
  for (const mode of ['light', 'dark']) {
    assert.equal(ink({ fill: { color: '#000000', opacity: 1 } }, mode), '#ffffff', 'a tile with its own colour');
    assert.equal(ink({ image: true }, mode), '#ffffff', 'over a work');
  }
});
