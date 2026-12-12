import { useEffect, useMemo, useState } from 'react';
import { isSafeOnchainSvgDataUri } from '../library/data/onchainDataUri.js';

// Detection belongs here for both ordinary rendering and transitions that must
// wait for the right renderer (extensionless IPFS URLs can contain SVGs).
export function useArtworkMediaType(src, fileType) {
  const [detected, setDetected] = useState(null);
  let path = '';
  try { path = new URL(src, globalThis.location?.href).pathname; } catch { /* Unresolved source. */ }
  // A safe on-chain SVG has no script, events or external references, so it
  // cannot do anything a live document adds. It paints as an ordinary image:
  // pixel-grid works such as Burnt Pix (4,096 shapes) then pan without jank.
  const staticSvg = useMemo(() => isSafeOnchainSvgDataUri(src), [src]);
  const knownSvg = !staticSvg && (
    /^image\/svg\+xml(?:;|$)/i.test(fileType || '')
    || /\.svg$/i.test(path)
    || /^data:image\/svg\+xml[;,]/i.test(src || '')
  );
  const knownRaster = staticSvg
    || /\.(png|jpe?g|gif|webp|avif)$/i.test(path)
    || /^image\/(png|jpeg|gif|webp|avif)$/i.test(fileType || '');
  useEffect(() => {
    if (!src || knownSvg || knownRaster) return undefined;
    let active = true;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 10000);
    fetch(src, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: controller.signal })
      .then(async response => {
        await response.body?.cancel();
        if (!controller.signal.aborted) setDetected({ src,
          svg: response.ok && response.headers.get('content-type')?.split(';')[0].trim().toLowerCase() === 'image/svg+xml' });
      }).catch(() => { if (active) setDetected({ src, svg: false }); }).finally(() => clearTimeout(timeout));
    return () => { active = false; controller.abort(); clearTimeout(timeout); };
  }, [src, knownSvg, knownRaster]);
  return { svg: Boolean(knownSvg || detected && detected.src === src && detected.svg),
    pending: Boolean(src && !knownSvg && !knownRaster && detected?.src !== src) };
}

export default function useSvgArtwork(src, fileType) {
  return useArtworkMediaType(src, fileType).svg;
}
