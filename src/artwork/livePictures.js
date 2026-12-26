import { useCallback, useSyncExternalStore } from 'react';
import { lsp8CollectionMetadataResolver } from '../library/data/lsp8TokenMetadataResolver.js';
import { selectImageUrls } from '../library/data/resolveContentUrl.js';
import { rememberArtworkPreview } from '../library/data/libraryImagePreview.js';
import { isLivePictureUrl, parseLivePictureUrl } from '../publication/domain/livePicture.js';
import { resolvePublishedAssetUrl } from '../publication/domain/publishedAssetUrl.js';
import { browserPictureCache } from './livePictureCache.js';

// Reads the newest version of a work that is stored on the blockchain
// (livePicture.js). The last version this browser saw shows first, so there is
// a picture at once, and also while the blockchain does not answer.

const RETRY_MS = [3_000, 15_000, 60_000];
// Coming back to the page reads again, but not more often than this.
const FRESH_MS = 60_000;
const WAITING = Object.freeze({ src: null, attributes: null, failed: false });

export function createLivePictures({ resolver = lsp8CollectionMetadataResolver, cache = browserPictureCache, now = Date.now,
  later = (run, ms) => setTimeout(run, ms), page = globalThis.document } = {}) {
  const pictures = new Map();

  function pictureOf(url) {
    if (!pictures.has(url)) {
      pictures.set(url, { url, shown: WAITING, listeners: new Set(), reading: null, readAt: -Infinity, failures: 0, timer: null });
    }
    return pictures.get(url);
  }
  function show(picture, shown) {
    picture.shown = Object.freeze(shown);
    for (const listener of picture.listeners) listener();
  }
  async function readNewest(url) {
    const { contractAddress, tokenId } = parseLivePictureUrl(url);
    const found = (await resolver.resolve(contractAddress, [{ tokenId }], { strict: true })).get(tokenId);
    const { originalImageUrl, imageUrl, width, height } = selectImageUrls(found?.images);
    const src = resolvePublishedAssetUrl(originalImageUrl || imageUrl);
    if (!src || isLivePictureUrl(src)) throw new Error('The work has no picture.');
    const attributes = found.attributes.map(({ key, value, attributeType }) => ({ key, value, type: attributeType }));
    return { src, width, height, attributes };
  }
  async function showLastSeen(picture) {
    const seen = await cache.read(picture.url).catch(() => null);
    const src = resolvePublishedAssetUrl(seen?.src);
    if (src && !picture.shown.src) show(picture, { src, attributes: seen.attributes || null, failed: false });
  }
  function read(picture) {
    clearTimeout(picture.timer);
    picture.reading ??= (async () => {
      const lastSeen = picture.shown.src ? null : showLastSeen(picture);
      try {
        const { src, width, height, attributes } = await readNewest(picture.url);
        picture.failures = 0;
        picture.readAt = now();
        const before = picture.shown;
        // The version on screen stays until the new one is ready to paint.
        if (before.src && before.src !== src) rememberArtworkPreview(src, before.src, width, height);
        const changed = before.src !== src || JSON.stringify(before.attributes) !== JSON.stringify(attributes);
        if (changed || before.failed) show(picture, { src, attributes, failed: false });
        if (changed) await cache.write(picture.url, { src, attributes }).catch(() => {});
      } catch {
        await lastSeen;
        if (!picture.shown.src) show(picture, { ...picture.shown, failed: true });
        const wait = RETRY_MS[picture.failures];
        picture.failures += 1;
        if (wait && picture.listeners.size) picture.timer = later(() => { if (picture.listeners.size) read(picture); }, wait);
      } finally { picture.reading = null; }
    })();
    return picture.reading;
  }
  const isStale = picture => now() - picture.readAt > FRESH_MS;

  page?.addEventListener('visibilitychange', () => {
    if (page.visibilityState !== 'visible') return;
    for (const picture of pictures.values()) if (picture.listeners.size && isStale(picture)) read(picture);
  });

  return {
    snapshot: url => pictures.get(url)?.shown || WAITING,
    subscribe(url, listener) {
      const picture = pictureOf(url);
      picture.listeners.add(listener);
      if (isStale(picture)) read(picture);
      return () => {
        picture.listeners.delete(listener);
        if (!picture.listeners.size) clearTimeout(picture.timer);
      };
    },
    retry(url) {
      const picture = pictureOf(url);
      picture.failures = 0;
      if (picture.shown.failed) show(picture, WAITING);
      return read(picture);
    },
    // The Library already holds the picture of a work that is being placed.
    offer(url, src) {
      const picture = pictureOf(url);
      if (!picture.shown.src && !isLivePictureUrl(src)) show(picture, { src, attributes: null, failed: false });
    },
  };
}

export const livePictures = createLivePictures();

const nothing = () => () => {};
// `src` is what an <img> can load: any other address passes through as it is.
export function useLivePicture(address) {
  const url = isLivePictureUrl(address) ? address : null;
  const subscribe = useCallback(listener => url ? livePictures.subscribe(url, listener) : nothing(), [url]);
  const snapshot = () => url ? livePictures.snapshot(url) : WAITING;
  const live = useSyncExternalStore(subscribe, snapshot, snapshot);
  return { ...live, src: url ? live.src : address, live: Boolean(url), retry: () => url && livePictures.retry(url) };
}
