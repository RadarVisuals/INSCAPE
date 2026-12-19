import assert from 'node:assert/strict';
import test from 'node:test';
import { normalizeSpacePreferences } from './spacePreferences.js';


test('existing snapping preferences remain authoritative; removed column mode falls back without resetting other settings', () => {
  const old = normalizeSpacePreferences({ snap: false, gridMode: 'DOTS', surfaceId: 'carbon' });
  assert.equal(old.snap, false); assert.equal(old.gridMode, 'DOTS');
  const trial = normalizeSpacePreferences({ snap: true, gridMode: 'COLUMNS', surfaceId: 'carbon' });
  assert.equal(trial.gridMode, 'NONE'); assert.equal(Object.hasOwn(trial, 'surfaceId'), false);
});
