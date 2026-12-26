import assert from 'node:assert/strict';
import test from 'node:test';
import {
  askedOfStudio, askStudio, defaultStudioRoom, followStudioRoomHistory, lastVisitedRoom, markStudioRoom, openStudioRoom, rememberStudioRoom,
  overviewRoomOpeners, shownStudioRoom, studioOverviewRoom, subscribeStudioRoom,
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

// A browser that came to Studio from the Library.
function browser() {
  const entries = [{ inscapeIndex: 1 }, { inscapeIndex: 2 }];
  let at = 1, listener;
  const history = {
    get state() { return entries[at]; },
    pushState(state) { entries.length = ++at; entries.push(state); },
    replaceState(state) { entries[at] = state; },
  };
  const storage = memoryStorage();
  followStudioRoomHistory({ history, addEventListener: (type, action) => { listener = action; } }, storage);
  markStudioRoom('start', history);
  return { history, open: room => openStudioRoom(room, history, storage), go(offset) { at += offset; listener(); } };
}

test('back goes through the rooms before it leaves Studio', () => {
  const { history, open, go } = browser();
  open('profile'); open('scapes');
  go(-1);
  assert.equal(studioOverviewRoom(), 'profile');
  go(-1);
  assert.equal(studioOverviewRoom(), 'start');
  go(1);
  assert.equal(studioOverviewRoom(), 'profile');
  go(-2);
  assert.deepEqual(history.state, { inscapeIndex: 1 });
});

test('Start, Scapes, Start and back shows Scapes', () => {
  const { open, go } = browser();
  open('scapes'); open('start'); go(-1);
  assert.equal(studioOverviewRoom(), 'scapes');
});

test('the room that shows is not another step, and an open window does not come along', () => {
  const { history, open } = browser();
  const before = history.state;
  open('start');
  assert.equal(history.state, before);
  history.pushState({ ...before, inscapeWindow: 1 });
  open('profile');
  assert.deepEqual(history.state, { inscapeIndex: 2, inscapeWindow: 0, inscapeStudioRoom: 'profile' });
});

test('only a phone has a room for the Profile page; a computer shows Start', () => {
  assert.equal(shownStudioRoom('profile', true), 'profile');
  assert.equal(shownStudioRoom('profile', false), 'start');
  assert.equal(shownStudioRoom('scapes', false), 'scapes');
});

test('the Profile page chosen elsewhere is asked of Studio once', () => {
  let opened = 0, heard = 0;
  const stop = subscribeStudioRoom(() => { heard += 1; });
  overviewRoomOpeners(() => { opened += 1; }).onProfile();
  assert.equal(askedOfStudio(), 'edit-page');
  assert.equal(opened, 1);
  assert.ok(heard > 0, 'an open overview hears it');
  askStudio(null);
  stop();
  assert.equal(askedOfStudio(), null);
});
