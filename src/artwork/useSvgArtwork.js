import { useEffect, useMemo, useState } from 'react';
import { isSafeOnchainSvgDataUri } from '../library/data/onchainDataUri.js';

// Whether a source is certainly a living SVG or certainly a picture, from its
// address or file type alone. Neither: only its server can tell (servesSvg).
function artworkMediaType(src, fileType) {
  // A safe on-chain SVG has no script, events or external references, so it
  // cannot do anything a live document adds. It paints as an ordinary image:
  // pixel-grid works such as Burnt Pix (4,096 shapes) then pan without jank.
  if (isSafeOnchainSvgDataUri(src)) return { svg: false, raster: true };
  let path = '';
  try { path = new URL(src, globalThis.location?.href).pathname; } catch { /* Unresolved source. */ }
  return {
    svg: /^image\/svg\+xml(?:;|$)/i.test(fileType || '')
      || /\.svg$/i.test(path)
      || /^data:image\/svg\+xml[;,]/i.test(src || ''),
    raster: /\.(png|jpe?g|gif|webp|avif)$/i.test(path)
      || /^image\/(png|jpeg|gif|webp|avif)$/i.test(fileType || ''),
  };
}

async function servesSvg(src, signal) {
  const response = await fetch(src, { credentials: 'omit', referrerPolicy: 'no-referrer', signal });
  // Only the type is needed. Ending the rest can take long, so nothing waits for it.
  response.body?.cancel().catch(() => {});
  return response.ok && response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'image/svg+xml';
}

// Whether a source paints as an ordinary picture, for loading it ahead.
export async function isPictureSource(src) {
  const { svg, raster } = artworkMediaType(src);
  if (svg || raster) return !svg;
  return !await servesSvg(src, AbortSignal.timeout(10000));
}

// Detection belongs here for both ordinary rendering and transitions that must
// wait for the right renderer (extensionless IPFS URLs can contain SVGs).
export function useArtworkMediaType(src, fileType) {
  const [detected, setDetected] = useState(null);
  const { svg: knownSvg, raster: knownRaster } = useMemo(() => artworkMediaType(src, fileType), [src, fileType]);
  useEffect(() => {
    if (!src || knownSvg || knownRaster) return undefined;
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    servesSvg(src, controller.signal)
      .catch(() => false)
      .then(svg => { if (active) setDetected({ src, svg }); })
      .finally(() => clearTimeout(timeout));
    return () => { active = false; controller.abort(); clearTimeout(timeout); };
  }, [src, knownSvg, knownRaster]);
  return { svg: Boolean(knownSvg || detected && detected.src === src && detected.svg),
    pending: Boolean(src && !knownSvg && !knownRaster && detected?.src !== src) };
}

export default function useSvgArtwork(src, fileType) {
  return useArtworkMediaType(src, fileType).svg;
}
