import { cropFocusBounds } from '../../artwork/focus/focusCrop.js';

const DEAD_ZONE = 10;
export const STUDIO_DEFAULT_CROP = Object.freeze({ x: 0.5, y: 0.5, zoom: 1 });

const clamp = (value, minimum, maximum) => Math.min(maximum, Math.max(minimum, value));

export function createStudioCropPanGesture(session, point) {
  const bounds = cropFocusBounds(session.mask, session.media, session.previewCrop.zoom);
  return {
    origin: { ...point },
    startCrop: { ...session.previewCrop },
    previewCrop: { ...session.previewCrop },
    bounds,
    activated: false,
  };
}

export function updateStudioCropPanGesture(gesture, point) {
  const delta = { x: point.x - gesture.origin.x, y: point.y - gesture.origin.y };
  const activated = gesture.activated || Math.hypot(delta.x, delta.y) >= DEAD_ZONE;
  if (!activated) return { ...gesture, activated: false };
  return {
    ...gesture,
    activated: true,
    previewCrop: {
      x: clamp(
        gesture.startCrop.x - (delta.x / gesture.bounds.renderedSize.width),
        gesture.bounds.x.minimum,
        gesture.bounds.x.maximum,
      ),
      y: clamp(
        gesture.startCrop.y - (delta.y / gesture.bounds.renderedSize.height),
        gesture.bounds.y.minimum,
        gesture.bounds.y.maximum,
      ),
      zoom: gesture.startCrop.zoom,
    },
  };
}
