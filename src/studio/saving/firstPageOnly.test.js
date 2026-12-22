import assert from 'node:assert/strict';
import test from 'node:test';
import { createStudioDraftStore } from './studioDraftStore.js';
import { createStudioComposition } from './domain/studioComposition.js';
import { createBlankCompositionDraft } from './domain/studioDraft.js';
import { firstPageOnly } from './domain/firstPageOnly.js';

const PROFILE = '0x1111111111111111111111111111111111111111';
const grid = () => createStudioComposition('grid', { width: 1200, height: 800 });
function memory() {
  const items = new Map();
  return { items, getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value), removeItem: key => items.delete(key) };
}

test('a scape saved with several pages still opens, with its first page', () => {
  const storage = memory(), store = createStudioDraftStore({ profileAddress: PROFILE, storage });
  const { version: _version, ...first } = grid(), { version: _other, ...second } = grid();
  assert.ok(store.commitCompletedOperation({ ...createBlankCompositionDraft(PROFILE), ...first }, { expectedGeneration: store.getGeneration() }));
  const saved = structuredClone(store.getSnapshot());
  const [key, raw] = [...storage.items].find(([, value]) => value.includes(first.cells[0].id));
  const record = JSON.parse(raw), content = record.compositions?.[0].content || record;
  content.pages = [first, second].map((page, index) => ({ id: `page:${index}`, layers: page.cells.map(cell => cell.id) }));
  content.cells.push(...second.cells);
  content.shapes.push(...second.shapes);
  content.canvas.shapes.push(...second.canvas.shapes);
  content.artworkLayers.push(...second.artworkLayers);
  storage.setItem(key, JSON.stringify(record));
  assert.deepEqual(createStudioDraftStore({ profileAddress: PROFILE, storage }).getSnapshot(), saved);
});

test('a scape without pages is left alone', () => {
  const value = grid();
  assert.equal(firstPageOnly(value), value);
});
