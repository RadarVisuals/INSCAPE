import test from 'node:test';
import assert from 'node:assert/strict';
import { rememberLinkToConfirm, takeLinkToConfirm } from './profileSwitch.js';

const memory = () => {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
};
const lower = value => value?.toLowerCase() || null;
const A = '0xAAAA000000000000000000000000000000000001';
const B = '0xBBBB000000000000000000000000000000000002';

test('the profile switched to is asked once to confirm the link', () => {
  const storage = memory();
  rememberLinkToConfirm(A, B, storage);
  assert.equal(takeLinkToConfirm(A, lower, storage), null, 'another profile is not asked');
  assert.equal(takeLinkToConfirm(B, lower, storage), lower(A));
  assert.equal(takeLinkToConfirm(B, lower, storage), null, 'only once');
});
