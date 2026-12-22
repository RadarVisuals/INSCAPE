import { useEffect, useRef, useState } from 'react';
import { closestScale, panWork, toggleWork, WHOLE_WORK, workPlace, zoomWork } from './artworkZoom.js';
import { listenToArtworkZoom } from './artworkZoomInput.js';

// Lets a visitor zoom into a still work and look around in it.
export default function useArtworkZoom({ layer, still, enabled, stage, screen, naturalWidth, onClose }) {
  const [{ view, eased }, setZoom] = useState({ view: WHOLE_WORK, eased: null });
  const latest = useRef(null);
  latest.current = { stage, screen, closest: closestScale(stage, naturalWidth), onClose };
  useEffect(() => {
    if (!enabled) return undefined;
    // A step glides on the stage it was made for; a resized window places the work at once.
    const show = (next, glide = false) => {
      const now = latest.current;
      setZoom(current => ({ view: next(current.view, now), eased: glide ? now.stage : null }));
    };
    return listenToArtworkZoom(layer.current, {
      pan: (move, glide) => show((view, { stage, screen }) => panWork(view, stage, screen, move), glide),
      zoom: (factor, point, glide) => show((view, { stage, screen, closest }) => zoomWork(view, stage, screen, factor, closest, point), glide),
      toggle: point => show((view, { stage, screen, closest }) => toggleWork(view, stage, screen, closest, point), true),
      whole: () => show(() => WHOLE_WORK, true),
      close: () => latest.current.onClose(),
    });
  }, [layer, enabled]);
  if (!still) return { place: stage, draggable: false, eased: false };
  const place = workPlace(view, stage, screen);
  return { place, draggable: place.width > screen.width + 1 || place.height > screen.height + 1, eased: eased === stage };
}
