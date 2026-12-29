import test from 'node:test';
import assert from 'node:assert/strict';
import { workName } from './workName.js';

const token = { name: 'Human Underneath', collectionName: 'Human Underneath', attributes: [],
  tokenId: `0x${'0'.repeat(63)}6` };

test('a work goes by its caption, then by a name of its own', () => {
  assert.equal(workName(token, ' Nomad '), 'Nomad');
  assert.equal(workName({ ...token, name: 'Dread Captain' }, ''), 'Dread Captain');
});

test('a work that only has the name of its collection stays apart from the others', () => {
  const named = { ...token, attributes: [{ key: 'Form', value: 'Humanoid' }, { key: 'Name', value: 'Resident Zero' }] };
  assert.equal(workName(named), 'Resident Zero');
  assert.equal(workName(token), 'Human Underneath · #6');
});

test('a work without any name is still called something', () => {
  assert.equal(workName({ attributes: [{ key: 'Name', value: 7 }] }), 'Artwork');
  assert.equal(workName(undefined), 'Artwork');
});
