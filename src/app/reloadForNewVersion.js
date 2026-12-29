const KEY = 'inscape.partReload.v1';
const ONCE_PER_MS = 10 * 60_000;
const LEAVING_MS = 5000;
const MOMENT_MS = 500;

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

// Safari and Firefox also fail every part that is still on its way when someone
// leaves the page. A reload would then bring them back to where they were. An
// iPhone does not tell that the page is left, so the reload waits a moment too:
// by then such a page is usually gone.
export function reloadForNewVersion(host = window) {
  let reloading = false;
  let leftAt = -Infinity;
  host.addEventListener('beforeunload', () => { leftAt = Date.now(); });
  host.addEventListener('vite:preloadError', event => {
    if (!reloading && Date.now() - leftAt < LEAVING_MS) return;
    if (!reloading && !mayReloadForPart(host)) return;
    event.preventDefault();
    if (reloading) return;
    reloading = true;
    host.setTimeout(() => host.location.reload(), MOMENT_MS);
  });
}
