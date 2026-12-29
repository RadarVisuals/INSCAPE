import { UP_IMAGE_SERVICE_URL } from '../config.js';
import { resolvePublishedAssetUrl } from '../../publication/domain/publishedAssetUrl.js';

export function libraryFileFormat(url, fileType) {
  const mime = String(fileType || '').split(';')[0].toLowerCase();
  const formats = { 'image/svg+xml': 'SVG', 'image/jpeg': 'JPG', 'text/plain': 'TXT', 'text/html': 'HTML' };
  const extension = String(url || '').split(/[?#]/)[0].match(/\.([a-z0-9]{2,5})$/i)?.[1];
  return (formats[mime] || extension || mime.split('/')[1] || 'FILE').toUpperCase();
}

// Only public IPFS resources use the UP image service. Original URLs remain
// untouched; SVG (and GIF, unless keepAnimation is false) keep their original
// instead of acquiring a raster proxy.
export function libraryPreviewUrl(source, width = 256, fileType, keepAnimation = true) {
  const resolved = resolvePublishedAssetUrl(source);
  const format = libraryFileFormat(source, fileType);
  if (!resolved || format === 'SVG' || keepAnimation && format === 'GIF') return resolved;
  const url = imageServiceAddress(resolved);
  url?.searchParams.set('width', String(Math.min(1024, Math.max(64, Math.ceil(width)))));
  return url?.href || resolved;
}

// The same picture at the UP image service, or null when it does not serve it.
export function imageServiceAddress(resolved) {
  try {
    const url = new URL(resolved);
    if (!['api.universalprofile.cloud', 'ipfs.io', 'dweb.link'].includes(url.hostname)) return null;
    const path = url.pathname.match(/^\/(?:ipfs|image)\/(.+)$/)?.[1];
    if (!path) return null;
    const service = new URL(UP_IMAGE_SERVICE_URL);
    url.host = service.host; url.protocol = service.protocol; url.pathname = service.pathname + path;
    url.searchParams.delete('dpr'); url.searchParams.delete('height');
    return url;
  } catch { return null; }
}

// Public gateways rate-limit (429) and block (CORP) browser image requests.
// Their IPFS paths are served from the configured gateway instead.
const PUBLIC_IPFS_GATEWAYS = ['ipfs.io', 'dweb.link'];
export function canonicalLibraryImageUrl(value) {
  const resolved = resolvePublishedAssetUrl(value);
  if (!resolved) return null;
  try {
    const url = new URL(resolved);
    const publicGateway = PUBLIC_IPFS_GATEWAYS.includes(url.hostname.toLowerCase());
    if (!publicGateway || !url.pathname.startsWith('/ipfs/')) return resolved;
    return resolvePublishedAssetUrl(`ipfs://${url.pathname.slice('/ipfs/'.length)}`) || resolved;
  } catch {
    return resolved;
  }
}

function ipfsOriginal(url) {
  if (!url.startsWith(UP_IMAGE_SERVICE_URL) || isResizedLibraryPreview(url)) return url;
  const path = url.slice(UP_IMAGE_SERVICE_URL.length).split(/[?#]/)[0];
  return resolvePublishedAssetUrl(`ipfs://${path}`) || url;
}

export function libraryPreviewCandidates(group, size = 150, dpr = 1) {
  const target = Math.min(1024, Math.ceil(size * Math.min(3, Math.max(1, dpr))));
  const width = [128, 180, 256, 320, 512, 640, 1024].find(value => value >= target) || 1024;
  const variants = (group?.variants || []).filter(v => v.url && v.width > 0).slice().sort((a, b) => a.width - b.width);
  const chosen = variants.find(v => v.width >= width) || variants.at(-1);
  const source = canonicalLibraryImageUrl(
    chosen?.url || group?.thumbnailUrl || group?.originalImageUrl || group?.imageUrl || group?.variants?.[0]?.url
  );
  const candidates = [
    // Library tiles show a still preview: a grid of full animated GIFs keeps
    // the browser redrawing (and the fan running) all the time.
    libraryPreviewUrl(source, width, chosen?.fileType || group?.fileType, false),
    source,
    group?.thumbnailUrl,
    group?.imageUrl,
    group?.originalImageUrl,
    ...(group?.variants || []).map(v => v.url),
  ].map(canonicalLibraryImageUrl).filter(Boolean);
  // The indexer's full-size /image/ URL is the same file as the /ipfs
  // original; asking for both only doubles the wait when it is gone.
  const fallbacks = candidates.map((url, index) => index === 0 ? url : ipfsOriginal(url));
  return [...new Set(fallbacks)];
}

// A resized preview that is slow usually stays slow; the original is often
// fast. Other sources only get a limit so a hanging request ends.
// Works stored on chain (Burnt Pix) are already here: they only take time to
// draw, never time out and never count as dead.
const onchain = source => source.startsWith('data:');
export function libraryPreviewTimeout(source) {
  if (onchain(source)) return 0;
  return isResizedLibraryPreview(source) ? 6000 : 15000;
}

// Sources that loaded once show at once when their tile comes back into view.
const loadedPreviews = new Set();
export function rememberLoadedPreview(source) {
  if (source) loadedPreviews.add(source);
}
export const previewLoaded = source => loadedPreviews.has(source);

// Sources that failed are skipped by every tile, also after a reload, so
// scrolling back, reopening Library or restarting the Studio never waits on
// them again. A dropped connection looks the same as a dead NFT image (an
// unpinned IPFS file, a closed marketplace). So a first failure counts for a
// minute, and each next one 60 times as long, up to a month. Retry and Show
// clear them at once.
const FAILED_PREVIEWS_KEY = 'inscape:library-failed-previews-v2';
const FIRST_PAUSE_MS = 60_000;
const LONGEST_PAUSE_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_FAILED_PREVIEWS = 2000;

function previewStorage() {
  try { return globalThis.window?.localStorage || null; } catch { return null; }
}

function readFailedPreviews() {
  const oldest = Date.now() - LONGEST_PAUSE_MS;
  try {
    const saved = JSON.parse(previewStorage()?.getItem(FAILED_PREVIEWS_KEY) || '[]');
    return new Map(saved.filter(([url, time]) => typeof url === 'string' && !onchain(url) && time > oldest)
      .map(([url, time, times]) => [url, { time, times: times || 1 }]));
  } catch {
    return new Map();
  }
}

function saveFailedPreviews() {
  try {
    previewStorage()?.setItem(FAILED_PREVIEWS_KEY, JSON.stringify(
      [...failedPreviews].map(([url, { time, times }]) => [url, time, times])));
  } catch { /* Memory still works for this page. */ }
}

const failedPreviews = readFailedPreviews();
function skipsPreview(source) {
  const failure = failedPreviews.get(source);
  return Boolean(failure) && Date.now() < failure.time + Math.min(LONGEST_PAUSE_MS, FIRST_PAUSE_MS * 60 ** (failure.times - 1));
}
export function rememberFailedPreview(source) {
  if (!source || onchain(source) || skipsPreview(source)) return;
  failedPreviews.set(source, { time: Date.now(), times: (failedPreviews.get(source)?.times || 0) + 1 });
  if (failedPreviews.size > MAX_FAILED_PREVIEWS) failedPreviews.delete(failedPreviews.keys().next().value);
  saveFailedPreviews();
}
export function firstLivePreview(candidates, from = 0) {
  let index = from;
  while (index < candidates.length && !onchain(candidates[index]) && skipsPreview(candidates[index])) index += 1;
  return index;
}
export function forgetFailedPreviews() {
  failedPreviews.clear();
  saveFailedPreviews();
}

// Disposable decoded previews bridge Library and canvas. They never enter a
// document. Bound by URL and count; a new successful preview replaces the old one.
const previews = new Map();
export function rememberArtworkPreview(original, preview, width, height) {
  if (!original || !preview || !(width > 0 && height > 0)) return;
  previews.delete(original); previews.set(original, { url: preview, width, height });
  if (previews.size > 128) previews.delete(previews.keys().next().value);
}
export const artworkPreview = original => previews.get(original) || null;

export function libraryFilename(source) {
  const name = String(source || '').split(/[?#]/)[0].split('/').at(-1);
  try { return decodeURIComponent(name); } catch { return name; }
}

export function isResizedLibraryPreview(source) {
  try { const url = new URL(source); return url.origin === new URL(UP_IMAGE_SERVICE_URL).origin && url.pathname.startsWith('/image/') && url.searchParams.has('width'); } catch { return false; }
}
