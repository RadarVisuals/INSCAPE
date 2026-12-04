import { createTextPresentation } from './canvasLayout.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultCanvasLayout } from './canvasLayout.js';
import { buildCompositionDocument } from './profileDocumentBuilder.js';
import { assertValidCompositionDocument } from './profileDocumentValidation.js';
import { createEmptyStudioDraft } from '../../studio/saving/domain/studioDraft.js';
import { createStudioDraftStore } from '../../studio/saving/studioDraftStore.js';
import { createSpaceSession } from '../../studio/saving/spaceSession.js';
import { createArticle } from '../../studio/text/domain/article.js';

const profileAddress = '0x1111111111111111111111111111111111111111';
const build = draft => buildCompositionDocument({ studioDraft: draft, profileAddress, createdAt: 1 });

test('space layout changes invalidate prepared content; private authoring state is rejected', () => {
  const draft = createEmptyStudioDraft(profileAddress);
  draft.canvas = createDefaultCanvasLayout();
  const first = build(draft);
  draft.canvas.area = { left: 211, top: 0, width: 2000, height: 4000 };
  assert.notDeepEqual(build(draft).canvas, first.canvas);
  for (const extra of ['library', 'layers', 'activity', 'wallet', 'script']) {
    const bad = structuredClone(first); bad.canvas[extra] = {};
    assert.throws(() => assertValidCompositionDocument(bad));
  }
  const bad = structuredClone(first); bad.canvas.area = { left: 0, top: 0, width: Infinity, height: 10 };
  assert.throws(() => assertValidCompositionDocument(bad));
});

test('explicit space saving uses draft storage and preserves unrelated private content', () => {
  const records = new Map(); let denied = false;
  const storage = { getItem: key => records.get(key) ?? null, setItem: (key, value) => {
    if (denied) throw Error('denied'); records.set(key, value);
  } };
  const store = createStudioDraftStore({ profileAddress, storage });
  const draft = store.getDraft();
  draft.texts = [{ id: 'text:private', article: createArticle('Private study'), visibility: 'PRIVATE' }];
  draft.canvas.texts = draft.texts.map((text, i) => createTextPresentation(text.id, i));
  assert.equal(store.commitCompletedOperation(draft, { expectedGeneration: store.getGeneration() }), true);
  const session = createSpaceSession({ store });
  const canvas = store.getDraft().canvas;
  assert.equal(session.saveSpace(canvas), true);
  const saved = [...records.values()][0];
  denied = true;
  canvas.area = { left: 211, top: 0, width: 2000, height: 4000 };
  assert.throws(() => session.saveSpace(canvas));
  assert.equal([...records.values()][0], saved);
  assert.equal(createStudioDraftStore({ profileAddress, storage }).getDraft().canvas.area?.left ?? 0, 0);
  assert.equal(createStudioDraftStore({ profileAddress, storage }).getDraft().texts[0].article.title, 'Private study');
  assert.deepEqual(build(store.getDraft()).texts, []);
});
