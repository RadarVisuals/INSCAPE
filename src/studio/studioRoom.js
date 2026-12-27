// Start, Scapes and the Profile page live on the Studio overview. It opens on
// the room chosen last, also when the choice was made from the Library or Writing.
// Only a phone shows the Profile page as a room: on a computer it opens in the
// editor at once, from Start.
const STORAGE_KEY = 'inscape.studioRoom';
const ROOMS = ['start', 'scapes', 'profile'];
let overviewRoom = null;
const listeners = new Set();

const browserStorage = () => {
  try { return globalThis.localStorage; } catch { return undefined; }
};

export const studioOverviewRoom = () => overviewRoom;
export function rememberStudioRoom(room, storage = browserStorage()) {
  overviewRoom = room;
  try { storage?.setItem(STORAGE_KEY, room); } catch { /* full or blocked */ }
  listeners.forEach(listener => listener());
}
export function subscribeStudioRoom(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// What another page asks of the overview, answered once it can: open the
// Profile page in the editor ('edit-page') or take it offline ('unpublish-page').
let asked = null;
export const askedOfStudio = () => asked;
export function askStudio(what) {
  asked = what;
  listeners.forEach(listener => listener());
}

// The scape whose editor opened Publish, to go back there afterwards.
let publishedFrom = null;
export function publishFromEditor(compositionId) { publishedFrom = compositionId; }
export function takePublishingEditor() {
  const from = publishedFrom;
  publishedFrom = null;
  return from;
}

// Each room is a step in the browser's history, at the same address, so that
// back returns to the room before it. The step keeps its room in its state.
const roomOf = history => (ROOMS.includes(history.state?.inscapeStudioRoom) ? history.state.inscapeStudioRoom : null);

// The room that shows now, however it was opened.
export function markStudioRoom(room, history = globalThis.history) {
  if (roomOf(history) !== room) history.replaceState({ ...history.state, inscapeStudioRoom: room }, '');
}
export function openStudioRoom(room, history = globalThis.history, storage = browserStorage()) {
  if (roomOf(history) === room) return;
  // What was open over the room before does not come along (windowHistory.js).
  history.pushState({ ...history.state, inscapeWindow: 0, inscapeStudioRoom: room }, '');
  rememberStudioRoom(room, storage);
}
export function followStudioRoomHistory(host, storage = browserStorage()) {
  overviewRoom = roomOf(host.history);
  host.addEventListener('popstate', () => {
    const room = roomOf(host.history);
    if (room && room !== overviewRoom) rememberStudioRoom(room, storage);
  });
}
if (typeof window !== 'undefined') followStudioRoomHistory(window);

// The room of an earlier visit in this browser.
export function lastVisitedRoom(storage = browserStorage()) {
  try {
    const room = storage?.getItem(STORAGE_KEY);
    return ROOMS.includes(room) ? room : null;
  } catch { return null; }
}

// Before a room is chosen in this visit, Studio opens on Start until the
// Profile page is published. After that it opens where the maker left off.
export function defaultStudioRoom(chosen, profilePagePublished, lastVisited = null) {
  if (chosen) return chosen;
  return profilePagePublished === false ? 'start' : lastVisited || 'start';
}

export const shownStudioRoom = (room, small) => (!small && room === 'profile' ? 'start' : room);

// From the Library, Writing or a menu, open the Studio overview on one of its rooms.
export const overviewRoomOpeners = openStudio => {
  if (!openStudio) return openStudio;
  const opener = room => () => { rememberStudioRoom(room); openStudio(); };
  const openPage = () => { askStudio('edit-page'); opener('profile')(); };
  return { onStart: opener('start'), onScapes: opener('scapes'), onProfile: openPage };
};
