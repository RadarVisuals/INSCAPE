import assert from 'node:assert/strict';
import test from 'node:test';
import { workbenchPublicationState } from './workbenchPublicationState.js';

const profile = `0x${'1'.repeat(40)}`;
const otherProfile = `0x${'2'.repeat(40)}`;
const work = 'composition:main';
const document = { profile: { address: profile }, compositions: [{ id: work, name: 'Study', content: {} }] };
const resolved = { status: 'RESOLVED', address: profile, document };

test('only a verified matching publication authorizes a Gallery handoff', () => {
  assert.deepEqual(workbenchPublicationState(resolved, profile, work), {
    published: true,
    label: 'Published in Gallery',
  });
  for (const resolution of [
    { ...resolved, status: 'STALE' },
    { ...resolved, status: 'ERROR' },
    { ...resolved, document: { ...document, profile: { address: otherProfile } } },
    { status: 'UNAVAILABLE', address: otherProfile },
    undefined,
  ]) {
    assert.deepEqual(workbenchPublicationState(resolution, profile, work), {
      published: false,
      label: 'Publication unverified',
    });
  }
  assert.deepEqual(workbenchPublicationState({ ...resolved, busy: true }, profile, work), {
    published: false,
    label: 'Checking publication',
  });
});

test('verified absence and a different published work both leave the current draft local', () => {
  for (const resolution of [
    { status: 'UNAVAILABLE', address: profile },
    { ...resolved, document: { ...document, compositions: [] } },
    { ...resolved, document: { ...document, compositions: [{ id: 'composition:other', name: 'Other', content: {} }] } },
  ]) {
    assert.deepEqual(workbenchPublicationState(resolution, profile, work), {
      published: false,
      label: 'Draft on this device',
    });
  }
});
