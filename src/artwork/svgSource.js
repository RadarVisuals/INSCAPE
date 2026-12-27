import { inspectOnchainSvgDataUri } from '../library/data/onchainDataUri.js';
import { svgFollowsViewport } from './svgDocumentViewport.js';

const MAX_SVG_BYTES = 8 * 1024 * 1024;

export async function readSvgArtwork(source, signal, onProgress) {
  if (signal?.aborted) throw new DOMException('Artwork read aborted', 'AbortError');
  // Canonical embedded artwork already contains its bytes. Other SVG sources,
  // including scripted data URLs, retain the ordinary isolated-document reader.
  let text = inspectOnchainSvgDataUri(source)?.svg;
  if (!text) {
    const response = await fetch(source, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok || Number(response.headers.get('content-length')) > MAX_SVG_BYTES)
      throw new Error('SVG unavailable');
    const reader = response.body.getReader(),
      chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        onProgress?.();
        size += value.byteLength;
        if (size > MAX_SVG_BYTES) throw new Error('SVG too large');
        chunks.push(value);
      }
    } finally {
      await reader.cancel();
    }
    const bytes = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
    text = new TextDecoder().decode(bytes);
  }
  if (signal?.aborted) throw new DOMException('Artwork read aborted', 'AbortError');
  // Common vector-editor exports include the standard SVG 1.1 declaration.
  // Remove only that inert declaration before parsing; never resolve a DTD or
  // accept internal subsets, custom declarations or entity expansion.
  const sourceText = text.replace(
    /<!DOCTYPE\s+svg\s+PUBLIC\s+(["'])-\/\/W3C\/\/DTD SVG 1\.1\/\/EN\1\s+(["'])https?:\/\/www\.w3\.org\/Graphics\/SVG\/1\.1\/DTD\/svg11\.dtd\2\s*>/i,
    ''
  );
  if (/<!DOCTYPE/i.test(sourceText)) throw new Error('Unsupported SVG document');
  const document = new DOMParser().parseFromString(sourceText, 'image/svg+xml');
  const svg = document.documentElement;
  if (
    document.querySelector('parsererror') ||
    svg.localName !== 'svg' ||
    svg.namespaceURI !== 'http://www.w3.org/2000/svg'
  )
    throw new Error('Invalid SVG');
  return svg;
}

export async function svgPreview(source, signal) {
  const svg = await readSvgArtwork(source, signal);
  // Percentage-sized standalone documents still need intrinsic preview dimensions.
  const box = svg
    .getAttribute('viewBox')
    ?.trim()
    .split(/[\s,]+/)
    .map(Number);
  if (
    box?.length === 4 &&
    box.every(Number.isFinite) &&
    box[2] > 0 &&
    box[3] > 0 &&
    (!svg.getAttribute('width') || svg.getAttribute('width').includes('%')) &&
    (!svg.getAttribute('height') || svg.getAttribute('height').includes('%'))
  ) {
    svg.setAttribute('width', String(box[2]));
    svg.setAttribute('height', String(box[3]));
  }
  return new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' });
}

// First paint occupies the same native viewport as the projected live document.
// Library thumbnails keep their independent intrinsic sizing above.
// The Gallery decoder owns the inert image input for this serialized markup.
export async function svgViewportSource(source, { width, height }, signal) {
  if (!(width > 0 && height > 0 && Number.isFinite(width + height)))
    throw new Error('Invalid SVG preview viewport');
  const svg = await readSvgArtwork(source, signal);
  svg.setAttribute('width', String(width));
  svg.setAttribute('height', String(height));
  if (!svgFollowsViewport(svg)) svg.setAttribute('preserveAspectRatio', 'none');
  return new XMLSerializer().serializeToString(svg);
}

// An inline SVG may give only a viewBox and no size of its own (Burnt Pix
// does); the browser then reports a stand-in size such as 150 px. Its
// viewBox gives the real shape.
const SVG_HEAD = 4096;
export function inlineSvgShape(src) {
  const match = /^data:image\/svg\+xml(;base64)?(?:;[^,]*)?,/iu.exec(src || '');
  if (!match) return null;
  let head = src.slice(match[0].length, match[0].length + SVG_HEAD);
  try {
    head = match[1] ? globalThis.atob(head.slice(0, head.length - head.length % 4)) : decodeURIComponent(head);
  } catch { return null; }
  const root = /<svg\b[^>]*>/iu.exec(head)?.[0];
  if (!root || /\swidth\s*=/iu.test(root) && /\sheight\s*=/iu.test(root)) return null;
  const box = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/iu.exec(root);
  const width = Number(box?.[1]), height = Number(box?.[2]);
  return width > 0 && height > 0 ? { width, height } : null;
}

// Whether an image that failed to load is being read as an SVG file instead.
// One that has no source yet did not fail: its picture is still being read.
export const isRecovering = (src, failedSrc) => Boolean(src) && src === failedSrc;
