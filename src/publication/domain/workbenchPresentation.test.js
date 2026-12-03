import { createTextPresentation } from './workbenchPresentation.js';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultWorkbenchPresentation } from './workbenchPresentation.js';
import { buildCompositionDocument } from './profileDocumentBuilder.js';
import { assertValidCompositionDocument } from './profileDocumentValidation.js';
import { createEmptyStudioDraft } from '../../studio/saving/domain/studioDraft.js';
import { createStudioDraftStore } from '../../studio/saving/studioDraftStore.js';
import { createWorkbenchSession } from '../../studio/saving/workbenchSession.js';
import { createArticle } from '../../studio/text/domain/article.js';

const profileAddress = '0x1111111111111111111111111111111111111111';
const build = draft => buildCompositionDocument({ studioDraft: draft, profileAddress, createdAt: 1 });

test('Workbench layout changes invalidate prepared content; private authoring state is rejected', () => {
  const draft = createEmptyStudioDraft(profileAddress);
  draft.canvas = createDefaultWorkbenchPresentation();
  const first = build(draft);
  draft.canvas.identity.window.left += 20;
  assert.notDeepEqual(build(draft).canvas, first.canvas);
  for (const extra of ['library', 'layers', 'activity', 'wallet', 'script']) {
    const bad = structuredClone(first); bad.canvas[extra] = {};
    assert.throws(() => assertValidCompositionDocument(bad));
  }
  const bad = structuredClone(first); bad.canvas.identity.window.width = Infinity;
  assert.throws(() => assertValidCompositionDocument(bad));
});

test('explicit Workbench saving uses draft storage and preserves unrelated private content', () => {
  const records = new Map(); let denied = false;
  const storage = { getItem: key => records.get(key) ?? null, setItem: (key, value) => {
    if (denied) throw Error('denied'); records.set(key, value);
  } };
  const store = createStudioDraftStore({ profileAddress, storage });
  const draft = store.getDraft();
  draft.texts = [{ id: 'text:private', article: createArticle('Private study'), visibility: 'PRIVATE' }];
  draft.canvas.texts = draft.texts.map((text, i) => createTextPresentation(text.id, i));
  assert.equal(store.commitCompletedOperation(draft, { expectedGeneration: store.getGeneration() }), true);
  const session = createWorkbenchSession({ store });
  const workbench = store.getDraft().canvas;
  assert.equal(session.saveWorkbench(workbench), true);
  const saved = [...records.values()][0];
  denied = true;
  workbench.identity.open = true;
  assert.throws(() => session.saveWorkbench(workbench));
  assert.equal([...records.values()][0], saved);
  assert.equal(createStudioDraftStore({ profileAddress, storage }).getDraft().canvas.identity.open, false);
  assert.equal(createStudioDraftStore({ profileAddress, storage }).getDraft().texts[0].article.title, 'Private study');
  assert.deepEqual(build(store.getDraft()).texts, []);
});
