import assert from 'node:assert/strict';
import test from 'node:test';
import {
  defaultStudioRoom, lastVisitedRoom, rememberStudioRoom, studioOverviewRoom, subscribeStudioRoom,
} from './studioRoom.js';

const memoryStorage = () => {
  const values = new Map();
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)) };
};

test('Studio opens on Start until the Profile page is published', () => {
  assert.equal(defaultStudioRoom(null, false, 'scapes'), 'start');
  assert.equal(defaultStudioRoom(null, true, null), 'start');
});

test('once the Profile page is published, Studio opens on the room of the last visit', () => {
  assert.equal(defaultStudioRoom(null, true, 'scapes'), 'scapes');
  assert.equal(defaultStudioRoom(null, undefined, 'profile'), 'profile');
});

test('a room chosen in this visit always wins', () => {
  assert.equal(defaultStudioRoom('scapes', false, 'start'), 'scapes');
  assert.equal(defaultStudioRoom('start', true, 'scapes'), 'start');
});

test('the last room is kept for the next visit, and an unknown one is ignored', () => {
  const storage = memoryStorage();
  assert.equal(lastVisitedRoom(storage), null);
  rememberStudioRoom('scapes', storage);
  assert.equal(lastVisitedRoom(storage), 'scapes');
  storage.setItem('inscape.studioRoom', 'attic');
  assert.equal(lastVisitedRoom(storage), null);
});

test('Studio still opens when the browser blocks its storage', () => {
  const blocked = {
    getItem() { throw new Error('blocked'); },
    setItem() { throw new Error('blocked'); },
  };
  rememberStudioRoom('profile', blocked);
  assert.equal(studioOverviewRoom(), 'profile');
  assert.equal(lastVisitedRoom(blocked), null);
});

test('an open Studio page follows a room chosen from the menu', () => {
  const seen = [];
  const stop = subscribeStudioRoom(() => seen.push(studioOverviewRoom()));
  rememberStudioRoom('profile', memoryStorage());
  rememberStudioRoom('scapes', memoryStorage());
  stop();
  rememberStudioRoom('start', memoryStorage());
  assert.deepEqual(seen, ['profile', 'scapes']);
});
