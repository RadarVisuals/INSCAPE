// A heavy living work can make the whole page stop responding in some browsers.
// So a page notes which works run in it, and that it is still alive. A note that
// nobody kept up belongs to a page that hung or crashed: next time that work
// waits for a press, and the rest of the page opens as usual.
const STORAGE_KEY = 'inscape.running-works';
export const SIGN_OF_LIFE_MS = 3000;
const HUNG_AFTER_MS = 10_000;
const FORGET_AFTER_MS = 24 * 60 * 60_000;
const MOST_NOTES = 24;
const LONG_ADDRESS = 4096;

// An on-chain work is its own address, up to megabytes of it.
function shortKey(src) {
  const text = src.length > LONG_ADDRESS ? src.slice(0, LONG_ADDRESS / 2) + src.length + src.slice(-LONG_ADDRESS / 2) : src;
  let hash = 0;
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash, 31) + text.charCodeAt(index) | 0;
  return (hash >>> 0).toString(36);
}

export function createRunningWorks({ storage = () => globalThis.localStorage, page = globalThis.document,
  view = globalThis, now = Date.now } = {}) {
  const running = new Map();
  let timer = null;

  function change(edit) {
    try {
      const stored = JSON.parse(storage().getItem(STORAGE_KEY)) || {};
      const known = Object.entries(stored).filter(([, at]) => Number.isFinite(at) && Math.abs(now() - at) < FORGET_AFTER_MS);
      const notes = new Map(known);
      const answer = edit(notes);
      const kept = [...notes].sort(([, left], [, right]) => right - left).slice(0, MOST_NOTES);
      if (kept.length) storage().setItem(STORAGE_KEY, JSON.stringify(Object.fromEntries(kept)));
      else storage().removeItem(STORAGE_KEY);
      return answer;
    } catch { return undefined; /* Without storage a work simply starts. */ }
  }
  const noteAll = () => change(notes => running.forEach((_, key) => notes.set(key, now())));
  const eraseAll = () => change(notes => running.forEach((_, key) => notes.delete(key)));

  // A page out of sight may be closed by the browser at any moment, without a word.
  function follow() {
    view.clearInterval(timer);
    timer = null;
    if (!running.size) return;
    if (page.visibilityState === 'hidden') { eraseAll(); return; }
    noteAll();
    timer = view.setInterval(noteAll, SIGN_OF_LIFE_MS);
  }
  function leave() {
    view.clearInterval(timer);
    timer = null;
    if (running.size) eraseAll();
  }
  page?.addEventListener('visibilitychange', follow);
  view.addEventListener?.('pagehide', leave);
  view.addEventListener?.('pageshow', follow);

  return {
    hungBefore(src) {
      const key = shortKey(src);
      if (running.has(key)) return false;
      return Boolean(change(notes => notes.has(key) && Math.abs(now() - notes.get(key)) > HUNG_AFTER_MS));
    },
    // Call this before the work starts. Returns how to say that it is gone.
    start(src) {
      const key = shortKey(src);
      running.set(key, (running.get(key) || 0) + 1);
      follow();
      let started = true;
      return () => {
        if (!started) return;
        started = false;
        const left = running.get(key) - 1;
        if (left) { running.set(key, left); return; }
        running.delete(key);
        change(notes => notes.delete(key));
        follow();
      };
    },
  };
}

export const runningWorks = createRunningWorks();
