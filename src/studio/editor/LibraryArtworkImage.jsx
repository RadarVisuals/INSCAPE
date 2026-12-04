import { useEffect, useRef, useState } from 'react';

import { svgPreview } from '../../artwork/svgSource.js';

// Correct a gateway's XML media type only for the inert thumbnail. Callers
// retain the original source URL for placement, metadata and persistence.
export default function LibraryArtworkImage({ src, fileType, onError, ...props }) {
  const [recovering, setRecovering] = useState(null);
  const [preview, setPreview] = useState(null);
  const errorRef = useRef(onError); errorRef.current = onError;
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
  return <img {...props} src={preview?.source === src ? preview.url : src} onError={event => {
    const svg = /^(image\/svg\+xml|svg)$/i.test(fileType || '') || /\.svg(?:[?#]|$)/i.test(src);
    if (svg && recovering !== src) setRecovering(src);
    else onError?.(event);
  }} />;
}
