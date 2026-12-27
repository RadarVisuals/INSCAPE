import { useEffect, useRef, useState } from 'react';

import { useLivePicture } from './livePictures.js';
import { inlineSvgShape, isRecovering, svgPreview } from './svgSource.js';

const VISIBLE_MARGIN = '300px';

// An SVG thumbnail is redrawn from its vector source every time its area
// repaints; on-chain art such as Burnt Pix holds thousands of shapes, so a
// grid of them makes hovering and dragging heavy. Tiles show a bitmap copy.
const RASTER_LIMIT = 200, RASTER_MAX_SIDE = 512;
const rasters = new Map();
const isSvg = (src, fileType) => /^(image\/svg\+xml|svg)$/i.test(fileType || '')
  || /^data:image\/svg\+xml/i.test(src || '') || /\.svg(?:[?#]|$)/i.test(src || '');
function rasterize(image, src) {
  if (rasters.has(src)) return Promise.resolve(rasters.get(src));
  const shape = inlineSvgShape(src) || { width: image.naturalWidth, height: image.naturalHeight };
  const { width, height } = shape;
  const scale = RASTER_MAX_SIDE / Math.max(width, height);
  const canvas = document.createElement('canvas');
  // Only vector sources are copied, so a small viewBox may grow.
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise(resolve => canvas.toBlob(blob => {
    if (!blob) return resolve(null);
    // The copy keeps the artwork's own size, which placement relies on.
    const copy = { url: URL.createObjectURL(blob), width, height };
    rasters.set(src, copy);
    if (rasters.size > RASTER_LIMIT) {
      const [oldest, old] = rasters.entries().next().value;
      rasters.delete(oldest); URL.revokeObjectURL(old.url);
    }
    resolve(copy);
  }, 'image/webp', 0.9));
}

// Wait until the image is near the screen before asking for it.
function useNearScreen(imageRef, enabled) {
  const [near, setNear] = useState(!enabled || typeof IntersectionObserver !== 'function');
  useEffect(() => {
    const node = imageRef.current;
    if (near || !node) return undefined;
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setNear(true);
      observer.disconnect();
    }, { rootMargin: VISIBLE_MARGIN });
    observer.observe(node);
    return () => observer.disconnect();
  }, [imageRef, near]);
  return near;
}

// Correct a gateway's XML media type only for the inert thumbnail. Callers
// retain the original source URL for placement, metadata and persistence.
// With loadTimeoutMs, a source that has not loaded in time is reported as
// onError({ timedOut: true }), so the caller can try another source without
// treating a slow source as gone.
export default function LibraryArtworkImage({
  src: address,
  fileType,
  onError,
  onLoad,
  deferUntilVisible = false,
  loadTimeoutMs = 0,
  ...props
}) {
  const { src } = useLivePicture(address);
  const [recovering, setRecovering] = useState(null);
  const [preview, setPreview] = useState(null);
  const [painted, setPainted] = useState(null);
  const [raster, setRaster] = useState(() => (rasters.has(src) ? { source: src, ...rasters.get(src) } : null));
  const reported = useRef(null);
  const errorRef = useRef(onError);
  errorRef.current = onError;
  const imageRef = useRef(null);
  const settledRef = useRef(false);
  const near = useNearScreen(imageRef, deferUntilVisible);

  useEffect(() => {
    settledRef.current = false;
    if (!near || !src || !(loadTimeoutMs > 0) || recovering === src) return undefined;
    const timer = setTimeout(() => {
      if (settledRef.current) return;
      settledRef.current = true;
      errorRef.current?.({ timedOut: true });
    }, loadTimeoutMs);
    return () => clearTimeout(timer);
  }, [near, src, loadTimeoutMs, recovering]);

  useEffect(() => {
    if (!isRecovering(src, recovering)) return undefined;
    const controller = new AbortController();
    let disposed = false, objectUrl;
    const timer = setTimeout(() => controller.abort(), 15000);
    svgPreview(src, controller.signal).then(blob => {
      if (disposed || controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob); setPreview({ source: src, url: objectUrl });
    }).catch(() => { if (!disposed) errorRef.current?.(); })
      .finally(() => clearTimeout(timer));
    return () => { disposed = true; controller.abort(); clearTimeout(timer); if (objectUrl) URL.revokeObjectURL(objectUrl); };
  }, [src, recovering]);

  const shown = raster?.source === src ? raster.url : preview?.source === src ? preview.url : src;
  const imageProps = deferUntilVisible ? { ...props, loading: undefined } : props;
  // data-loaded lets a grid fade each image in, instead of tiles popping.
  return <img {...imageProps} ref={imageRef} src={near && shown || undefined}
    data-loaded={painted && (painted === shown || painted === src) || undefined}
    onLoad={event => {
      settledRef.current = true;
      const image = event.currentTarget;
      setPainted(image.getAttribute('src'));
      const copy = raster?.source === src ? raster : null;
      if (reported.current !== src) {
        reported.current = src;
        // The artwork's own size, which decides how large it is placed.
        const own = copy || inlineSvgShape(src);
        onLoad?.(own ? { currentTarget: { naturalWidth: own.width, naturalHeight: own.height } } : event);
      }
      if (copy || !isSvg(src, fileType) || !image.naturalWidth || !image.naturalHeight) return;
      Promise.resolve().then(() => rasterize(image, src)).then(made => { if (made) setRaster({ source: src, ...made }); })
        .catch(() => { /* A tainted or unreadable SVG keeps showing as a vector. */ });
    }}
    onError={event => {
      if (settledRef.current) return;
      const svg = /^(image\/svg\+xml|svg)$/i.test(fileType || '') || /\.svg(?:[?#]|$)/i.test(src);
      if (svg && recovering !== src) {
        setRecovering(src);
        return;
      }
      settledRef.current = true;
      onError?.(event);
    }} />;
}
