// Whether the Camera points panel is open and where it sits. This is an
// editor preference on this device, kept per profile; it is never published.
const DEFAULT = Object.freeze({ open: false, frame: Object.freeze({ left: 24, top: 80, width: 300, height: 200 }) });
const listeners = new Set();
const cache = new Map();
const key = profile => 'inscape:camera-points-panel:' + String(profile || 'anonymous').toLowerCase();
const validFrame = frame => frame && ['left', 'top', 'width', 'height'].every(name => Number.isFinite(frame[name]))
  && frame.width >= 240 && frame.width <= 1200 && frame.height >= 180 && frame.height <= 2000;

export function readCameraPointsPanel(profile) {
  if (cache.has(profile)) return cache.get(profile);
  let value = DEFAULT;
  try {
    const stored = JSON.parse(globalThis.localStorage?.getItem(key(profile)) || 'null');
    if (stored && typeof stored.open === 'boolean' && validFrame(stored.frame)) value = Object.freeze({ open: stored.open, frame: stored.frame });
  } catch { /* A broken preference falls back to the default. */ }
  cache.set(profile, value);
  return value;
}
export function updateCameraPointsPanel(profile, change) {
  const next = Object.freeze({ ...readCameraPointsPanel(profile), ...change });
  cache.set(profile, next);
  try { globalThis.localStorage?.setItem(key(profile), JSON.stringify(next)); } catch { /* Kept for this session only. */ }
  listeners.forEach(listener => listener());
}
export function subscribeCameraPointsPanel(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
