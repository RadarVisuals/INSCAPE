import { createContext, createElement, useCallback, useContext, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react';
import { imageServiceAddress, libraryFileFormat } from '../../library/data/libraryImagePreview.js';

// Around a page of small tiles. Only there a phone asks for pictures at the size
// they are seen; a work that is opened always loads the original.
const Tiles = createContext(null);
export function TilePictures({ children }) {
  const [tiles] = useState(() => matchMedia('(pointer: coarse)').matches ? createTiles() : null);
  return createElement(Tiles.Provider, { value: tiles }, children);
}

// How many pixels wide each picture is needed, by the largest tile that shows
// it, so that a page never downloads one picture twice. It never goes down: a
// tile that shrinks keeps the picture it has.
export function createTiles() {
  const widest = new Map(), listeners = new Set();
  return {
    pixels: source => widest.get(source) || 0,
    need(source, pixels) {
      if (!source || pixels <= (widest.get(source) || 0)) return;
      widest.set(source, pixels);
      listeners.forEach(listener => listener());
    },
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  };
}
const NO_TILES = { pixels: () => 0, need: () => {}, subscribe: () => () => {} };

// A few fixed widths, so that visitors share the copies the image service keeps.
const WIDTHS = [480, 800, 1200, 1400, 1600];
// Beside the original, at the size of a tile, this shows no difference.
const QUALITY = 92;
// An original that is hardly larger than its copy is shown itself.
const WORTH_IT = 1.25;
// The browser's own pinch can enlarge a tile past what its copy holds.
const ZOOMED = 1.05;

// The address of a copy at least `pixels` wide, or `source` itself when there is
// no copy that keeps its quality. The service leaves moving pictures moving.
export function fittingPictureUrl(source, pixels, ownWidth) {
  const width = WIDTHS.find(step => step >= pixels);
  if (!source?.startsWith('https:') || !width || ownWidth > 0 && ownWidth < width * WORTH_IT) return source;
  if (['GIF', 'SVG'].includes(libraryFileFormat(source))) return source;
  const url = imageServiceAddress(source);
  if (!url) return source;
  url.search = new URLSearchParams({ width, format: 'avif', quality: QUALITY });
  return url.href;
}

// True once a visitor zooms the page in with this picture in view.
function useZoomedIn(node, watching) {
  const [zoomed, setZoomed] = useState(false);
  useEffect(() => {
    const view = window.visualViewport;
    if (!watching || zoomed || !view) return undefined;
    const look = () => {
      const box = view.scale > ZOOMED && node.current?.getBoundingClientRect();
      if (box && box.right > view.offsetLeft && box.left < view.offsetLeft + view.width
        && box.bottom > view.offsetTop && box.top < view.offsetTop + view.height) setZoomed(true);
    };
    look();
    view.addEventListener('resize', look);
    view.addEventListener('scroll', look);
    return () => { view.removeEventListener('resize', look); view.removeEventListener('scroll', look); };
  }, [node, watching, zoomed]);
  return zoomed;
}

// What to load for a picture drawn `width` CSS pixels wide, null until every
// tile has said what it needs, and a way back to the original when its copy
// does not come.
export function useFittingPicture(source, { node, width, ownWidth }) {
  const tiles = useContext(Tiles);
  const { pixels, need, subscribe } = tiles || NO_TILES;
  const [missing, setMissing] = useState(false);
  const zoomed = useZoomedIn(node, Boolean(tiles) && !missing);
  const widest = useSyncExternalStore(subscribe, () => pixels(source));
  useLayoutEffect(() => need(source, width * devicePixelRatio), [need, source, width]);
  const giveUp = useCallback(() => setMissing(true), []);
  if (!tiles || missing || zoomed) return { shown: source, giveUp };
  return { shown: widest ? fittingPictureUrl(source, widest, ownWidth) : null, giveUp };
}
