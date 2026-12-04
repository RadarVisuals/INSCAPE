import { useEffect, useState } from 'react';
import { renderedStudioCssTransform } from '../../studio/saving/studioTransform.js';
import { projectFocusMediaMotion } from './focusArtworkMotion.js';
import './focusArtwork.css';
import DisplayArtworkSurface from '../../studio/editor/DisplayArtworkSurface.jsx';
import useSvgArtwork from '../useSvgArtwork.js';

export default function FocusArtwork({ entry, motion, onArtworkReady }) {
  const [failed, setFailed] = useState(false);
  useEffect(() => setFailed(false), [entry.media.src]);
  const dimensions = entry.focusDimensions;
  const svg = useSvgArtwork(entry.media.src);
  const mediaMotion = projectFocusMediaMotion(entry.placement, dimensions, motion);
  const mediaStyle = { ...mediaMotion.rectangle, transform: renderedStudioCssTransform(mediaMotion) };
  const fallbackMedia = !failed && <img alt={entry.accessibleLabel} className="focus-artwork__media" onError={() => setFailed(true)} referrerPolicy="no-referrer" src={entry.media.src} style={mediaStyle} />;
  return <div className="focus-artwork">
    <span className="focus-artwork__opening" style={{ inset: 0 }}>
      {svg ? <DisplayArtworkSurface src={entry.media.src} onReady={onArtworkReady} width={motion.currentRectangle.width} height={motion.currentRectangle.height}
        dimensions={dimensions} mediaStyle={mediaStyle}>{fallbackMedia}</DisplayArtworkSurface> : fallbackMedia}
    </span>
    {failed && !svg && <span className="focus-artwork__unavailable">Artwork unavailable</span>}
  </div>;
}
