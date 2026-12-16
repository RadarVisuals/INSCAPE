import { useCallback, useLayoutEffect, useRef, useState } from 'react';
import ImageArtwork from '../image/ImageArtwork.jsx';
import { artworkFittedRectangle } from '../image/artworkFit.js';
import { useCompositionRoom } from './compositionMorph.js';
import '../image/imageModule.css';
import './composition.css';

function useBounds(ref) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const measure = useCallback(() => {
    const node = ref.current;
    if (!node) return;
    // Rendering owns layout pixels. Inspection/camera transforms change screen
    // bounds, but must never feed a second scale into the media projection.
    const style = getComputedStyle(node), width = parseFloat(style.width), height = parseFloat(style.height);
    setSize(previous => previous.width === width && previous.height === height ? previous : { width, height });
  }, [ref]);
  useLayoutEffect(measure, [measure]);
  useLayoutEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new ResizeObserver(measure); observer.observe(node); return () => observer.disconnect();
  }, [ref, measure]);
  return size;
}

// In a morph the picture is its own Motion box at its whole, uncropped size:
// it keeps its proportions while the box around it changes shape, and starts
// and ends exactly where the resting crop shows it.
function MorphArtwork({ morph, artwork, alignment, size, recoveryHost, onRecoverFocus }) {
  const fitted = artworkFittedRectangle(artwork, { left: 0, top: 0, ...size }, alignment);
  return <morph.m.div className="composition-morph-artwork" layout layoutDependency={morph.key} transition={morph.layout}
    style={{ left: fitted.left, top: fitted.top, width: fitted.width, height: fitted.height }}>
    <ImageArtwork artwork={artwork} alignment={alignment} crop={null} rectangle={{ left: 0, top: 0, width: fitted.width, height: fitted.height }}
      recoveryHost={recoveryHost} onRecoverFocus={onRecoverFocus} htmlSvgViewport /></morph.m.div>;
}

export function CompositionImage({ record, alignment, onRecoverFocus, decorative = false, size: given }) {
  const morph = useCompositionRoom()?.morph;
  const node = useRef(null), measured = useBounds(node), [recoveryHost, setRecoveryHost] = useState(null);
  // A morph needs the new size in the same render as the new layout, not a
  // frame later from the resize observer.
  const size = morph && given ? { width: given.width, height: given.height } : measured;
  const artwork = record?.artwork;
  return <div className="composition-image" ref={node} data-morph={morph ? '' : undefined}>
    <div className="composition-artwork" role={decorative ? undefined : 'img'} aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : record?.name || artwork?.asset?.name || 'Artwork'} aria-description={decorative ? undefined : artwork?.asset?.description || undefined}>
      {artwork && size.width > 0 && (morph ? <MorphArtwork {...{ morph, artwork, alignment, size, recoveryHost, onRecoverFocus }} />
        : <ImageArtwork artwork={artwork} alignment={alignment} crop={artwork.crop}
          rectangle={{ left: 0, top: 0, ...size }} recoveryHost={recoveryHost} onRecoverFocus={onRecoverFocus} htmlSvgViewport />)}
    </div>
    <div ref={setRecoveryHost} className="composition-media-status" />
  </div>;
}
