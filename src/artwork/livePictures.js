import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { lsp8CollectionMetadataResolver } from '../library/data/lsp8TokenMetadataResolver.js';
import { selectImageUrls } from '../library/data/resolveContentUrl.js';
import { rememberArtworkPreview } from '../library/data/libraryImagePreview.js';
import { isLivePictureUrl, keptMedia, parseLivePictureUrl } from '../publication/domain/livePicture.js';
import { resolvePublishedAssetUrl } from '../publication/domain/publishedAssetUrl.js';
import { lighterSvg } from './lighterSvg.js';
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
      pictures.set(url, { url, shown: WAITING, listeners: new Set(), stored: false, reading: null, readAt: -Infinity, failures: 0, timer: null });
    }
    return pictures.get(url);
  }
  function show(picture, shown) {
    picture.stored = false;
    picture.shown = Object.freeze(shown);
    for (const listener of picture.listeners) listener();
  }
  async function readNewest(url) {
    const { contractAddress, tokenId } = parseLivePictureUrl(url);
    const found = (await resolver.resolve(contractAddress, [{ tokenId }], { strict: true })).get(tokenId);
    const { originalImageUrl, imageUrl, width, height } = selectImageUrls(found?.images);
    const src = lighterSvg(resolvePublishedAssetUrl(originalImageUrl || imageUrl));
    if (!src || isLivePictureUrl(src)) throw new Error('The work has no picture.');
    const attributes = found.attributes.map(({ key, value, attributeType }) => ({ key, value, type: attributeType }));
    return { src, width, height, attributes };
  }
  async function showLastSeen(picture) {
    const seen = await cache.read(picture.url).catch(() => null);
    const src = lighterSvg(resolvePublishedAssetUrl(seen?.src));
    if (!src || picture.shown.src && !picture.stored) return;
    show(picture, { ...seen, src, attributes: seen.attributes || null, failed: false });
  }
  function read(picture) {
    clearTimeout(picture.timer);
    picture.reading ??= (async () => {
      const lastSeen = picture.shown.src && !picture.stored ? null : showLastSeen(picture);
      try {
        const { src, width, height, attributes } = await readNewest(picture.url);
        picture.failures = 0;
        picture.readAt = now();
        const before = picture.shown;
        // The version on screen stays until the new one is ready to paint.
        if (before.src && before.src !== src) rememberArtworkPreview(src, before.src, width, height);
        const changed = before.src !== src || JSON.stringify(before.attributes) !== JSON.stringify(attributes);
        if (changed || before.failed) show(picture, { src, width, height, attributes, failed: false });
        if (changed) await cache.write(picture.url, { src, width, height, attributes }).catch(() => {});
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
    // A copy that came with the page, the draft or the Library: shown until a
    // newer version is read. Views call this while they render, so it is silent.
    offer(url, src) {
      const picture = pictureOf(url);
      if (picture.shown.src || !src || isLivePictureUrl(src)) return;
      picture.shown = Object.freeze({ src: lighterSvg(src), attributes: null, failed: false });
      picture.stored = true;
    },
  };
}

export const livePictures = createLivePictures();

// Where a view reads the picture of a work.
export function assetPictureUrl(asset) {
  const stored = resolvePublishedAssetUrl(asset?.media?.url);
  if (!stored) return null;
  const url = resolvePublishedAssetUrl(keptMedia(asset).url);
  if (isLivePictureUrl(url)) livePictures.offer(url, stored);
  return url;
}

const nothing = () => () => {};
// `src` is what an <img> can load: any other address passes through as it is.
export function useLivePicture(address) {
  const url = isLivePictureUrl(address) ? address : null;
  const subscribe = useCallback(listener => url ? livePictures.subscribe(url, listener) : nothing(), [url]);
  const snapshot = () => url ? livePictures.snapshot(url) : WAITING;
  const live = useSyncExternalStore(subscribe, snapshot, snapshot);
  return { ...live, src: url ? live.src : address, live: Boolean(url), retry: () => url && livePictures.retry(url) };
}

// How long a picture may be read before a view shows something in its place.
const READING_MS = 2_000;
// Whether there is nothing to show for `picture` (from useLivePicture): it
// cannot be read, or it takes too long. It can still arrive later.
export function useMissingPicture({ live, src, failed }) {
  const reading = live && !src && !failed;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!reading) return undefined;
    const timer = setTimeout(() => setSlow(true), READING_MS);
    return () => clearTimeout(timer);
  }, [reading]);
  return failed || reading && slow;
}
