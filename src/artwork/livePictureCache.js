// The last version of each on-chain picture this browser saw. The browser's
// own cache storage holds them: they are too large for localStorage, and a
// browser may clear them without harm.
const CACHE = 'inscape-live-pictures-1';
const KEPT = 60;
const entry = url => `/live-pictures/${encodeURIComponent(url)}`;
const open = () => globalThis.caches ? globalThis.caches.open(CACHE) : Promise.reject(new Error('No cache storage'));

export const browserPictureCache = {
  async read(url) {
    const found = await (await open()).match(entry(url));
    return found ? found.json() : null;
  },
  async write(url, picture) {
    const cache = await open();
    await cache.delete(entry(url));
    await cache.put(entry(url), new Response(JSON.stringify(picture), { headers: { 'content-type': 'application/json' } }));
    const kept = await cache.keys();
    await Promise.all(kept.slice(0, Math.max(0, kept.length - KEPT)).map(old => cache.delete(old)));
  },
};
