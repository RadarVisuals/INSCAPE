// Start, Scapes and the Profile page live on the Studio overview. It opens on
// the room chosen last, also when the choice was made from the Library or Writing.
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

// From the Library, Writing or a menu, open the Studio overview on one of its rooms.
export const overviewRoomOpeners = openStudio => {
  if (!openStudio) return openStudio;
  const opener = room => () => { rememberStudioRoom(room); openStudio(); };
  return { onStart: opener('start'), onScapes: opener('scapes'), onProfile: opener('profile') };
};
