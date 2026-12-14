import { useEffect, useRef, useState } from 'react';

import { svgPreview } from './svgSource.js';

const VISIBLE_MARGIN = '300px';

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
  src,
  fileType,
  onError,
  onLoad,
  deferUntilVisible = false,
  loadTimeoutMs = 0,
  ...props
}) {
  const [recovering, setRecovering] = useState(null);
  const [preview, setPreview] = useState(null);
  const [painted, setPainted] = useState(null);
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
    if (recovering !== src) return undefined;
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

  const shown = preview?.source === src ? preview.url : src;
  const imageProps = deferUntilVisible ? { ...props, loading: undefined } : props;
  // data-loaded lets a grid fade each image in, instead of tiles popping.
  return <img {...imageProps} ref={imageRef} src={near ? shown : undefined}
    data-loaded={painted === shown || undefined}
    onLoad={event => {
      settledRef.current = true;
      setPainted(event.currentTarget.getAttribute('src'));
      onLoad?.(event);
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
