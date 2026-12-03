import test from 'node:test';
import assert from 'node:assert/strict';
import { loadSpaceLayout, saveSpaceLayout } from './spaceLayoutStorage.js';
import { canvasLayoutKey } from '../saving/canvasLayoutKey.js';
import { createEmptyStudioDraft } from '../saving/domain/studioDraft.js';
import { createDefaultCanvasLayout, createTextPresentation } from '../../publication/domain/canvasLayout.js';
import { createArticle } from '../text/domain/article.js';
const profile = `0x${'1'.repeat(40)}`;
const storage = () => { const map = new Map(); return { getItem: k => map.get(k) ?? null, setItem: (k, v) => map.set(k, v) }; };

test('local layout survives reload without mutating authored content or publication layout', () => {
  const store = storage(), draft = createEmptyStudioDraft(profile);
  draft.texts = [{ id: 'text:one', article: createArticle(), visibility: 'PRIVATE' }];
  const before = structuredClone(draft);
  const layout = createDefaultCanvasLayout(); layout.area = { left: 211, top: 0, width: 2000, height: 4000 };
  const views = { 'text:one': { mode: 'write' } };
  assert.deepEqual(loadSpaceLayout(profile, draft, store), { layout: null, views: {} });
  assert.equal(saveSpaceLayout(profile, draft, layout, { ...views, 'display:primary': { gridId: 'grid:second', locked: true } }, store), true);
  assert.deepEqual(loadSpaceLayout(profile, draft, store), { layout, views });
  assert.deepEqual(draft, before);
  assert.equal(loadSpaceLayout(`0x${'2'.repeat(40)}`, draft, store).layout, null);
});
test('removed modules never return from cached geometry; restored authored layouts invalidate the local view', () => {
  const store = storage(), draft = createEmptyStudioDraft(profile);
  draft.texts = [{ id: 'text:one', article: createArticle(), visibility: 'PRIVATE' }];
  const layout = createDefaultCanvasLayout(); layout.texts = [createTextPresentation('text:one')];
  const views = { 'text:one': { mode: 'read' } };
  saveSpaceLayout(profile, draft, layout, views, store);
  assert.deepEqual(loadSpaceLayout(profile, draft, store).views, views);
  const removed = { ...draft, texts: [] };
  assert.deepEqual(loadSpaceLayout(profile, removed, store).layout.texts, []);
  assert.deepEqual(loadSpaceLayout(profile, removed, store).views, {});
  assert.equal(loadSpaceLayout(profile, { ...draft, canvas: createDefaultCanvasLayout() }, store).layout, null);
});
test('invalid and unreadable layouts remain intact, and failed writes are reported', () => {
  const store = storage(), draft = createEmptyStudioDraft(profile);
  store.setItem(canvasLayoutKey(profile), 'broken');
  assert.equal(loadSpaceLayout(profile, draft, store).blocked, true);
  assert.equal(store.getItem(canvasLayoutKey(profile)), 'broken');
  assert.equal(loadSpaceLayout(profile, draft, { getItem() { throw Error('denied'); } }).blocked, true);
  assert.equal(saveSpaceLayout(profile, draft, createDefaultCanvasLayout(), {}, { setItem() { throw Error('full'); } }), false);
});
