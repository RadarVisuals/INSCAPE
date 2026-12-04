import test from 'node:test';
import assert from 'node:assert/strict';
import { createStudioDraftStore } from './studioDraftStore.js';
import { createSpaceSession } from './spaceSession.js';
import { createDefaultCanvasLayout } from '../../publication/domain/canvasLayout.js';
const profile = `0x${'1'.repeat(40)}`;
test('saving a canvas layout preserves history and rejects a stale profile session', () => {
  const values = new Map(), storage = { getItem: k => values.get(k) ?? null, setItem: (k, v) => values.set(k, v) };
  const store = createStudioDraftStore({ profileAddress: profile, storage });
  const draft = store.getDraft();
  store.commitCompletedOperation(draft, { expectedGeneration: store.getGeneration() });
  const history = store.getHistory();
  assert.equal(createSpaceSession({ store }).saveSpace(createDefaultCanvasLayout()), true);
  assert.deepEqual(store.getDraft().displays, draft.displays);
  assert.deepEqual(store.getDraft().identityPresentation, draft.identityPresentation); assert.deepEqual(store.getHistory(), history);
  const oldHost = createSpaceSession({ store });
  store.setProfileAddress(`0x${'2'.repeat(40)}`);
  assert.throws(() => oldHost.saveSpace(createDefaultCanvasLayout()), /no longer active/);
});
