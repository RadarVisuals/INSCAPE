import { useCallback, useSyncExternalStore } from 'react';
import { svgViewportSource } from './svgSource.js';
import { createSvgFirstPaintPool, decodeSvgFirstPaint } from './svgFirstPaint.js';

const previews = createSvgFirstPaintPool(async (src, signal, viewport) =>
  decodeSvgFirstPaint(await svgViewportSource(src, viewport, signal), signal)
);

export function useSvgFirstPaint(src, enabled, { width, height }) {
  const subscribe = useCallback(
    listener => (enabled ? previews.subscribe(src, listener, { width, height }) : () => {}),
    [src, enabled, width, height]
  );
  const snapshot = useCallback(
    () => (enabled ? previews.get(src, { width, height }) : null),
    [src, enabled, width, height]
  );
  return useSyncExternalStore(subscribe, snapshot, () => null);
}
