const KEY = 'inscape.partReload.v1';
const ONCE_PER_MS = 10 * 60_000;

// A page from before a release asks for parts that no longer exist, and a
// reload brings the new ones. If a part still fails after that, reloading again
// is no help and the page itself has to say so. Without storage, a page that
// was just reloaded counts as having had its turn.
export function mayReloadForPart(host = window, now = Date.now()) {
  try {
    const last = Number(host.sessionStorage.getItem(KEY));
    if (last && now - last < ONCE_PER_MS) return false;
    host.sessionStorage.setItem(KEY, String(now));
    return true;
  } catch {
    return host.performance?.getEntriesByType?.('navigation')[0]?.type === 'navigate';
  }
}

export function reloadForNewVersion(host = window) {
  let reloading = false;
  host.addEventListener('vite:preloadError', event => {
    if (!reloading && !mayReloadForPart(host)) return;
    event.preventDefault();
    if (reloading) return;
    reloading = true;
    host.location.reload();
  });
}
