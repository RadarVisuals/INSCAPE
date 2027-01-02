import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { overlap } from '../../gallery/workPlaces.js';
import { pressTravelled } from '../../canvas/press.js';
import { workName } from '../../library/workName.js';
import ImageArtwork, { paintedArtworkMedia, placedArtwork } from '../image/ImageArtwork.jsx';
import '../image/imageModule.css';
import './composition.css';
import './compositionImage.css';

// On a visitor's page a work can be opened in the viewer (CompositionSources).
export const OpenArtwork = createContext(null);

function useBounds(ref) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const measure = useCallback(() => {
    const node = ref.current;
    if (!node) return;
    // Rendering owns layout pixels. Inspection/camera transforms change screen
    // bounds, but must never feed a second scale into the media projection.
    const style = getComputedStyle(node);
    let width = parseFloat(style.width), height = parseFloat(style.height);
    // A box that is flat still has no room for a work: it waits for a real size.
    if (!(width > 0 && height > 0)) width = height = 0;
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

// A live work stays awake in its cell until the visitor presses elsewhere,
// presses Escape on the page, or leaves the page.
function useWakeRelease(live, node, release) {
  useEffect(() => {
    if (!live) return undefined;
    const away = event => { if (!node.current?.contains(event.target)) release(); };
    const key = event => { if (event.key === 'Escape') release(); };
    // Focus moving into the work's own frame also blurs the page: not leaving.
    const blur = () => setTimeout(() => {
      if (!node.current?.contains(document.activeElement)) release();
    });
    document.addEventListener('pointerdown', away, true);
    // In the Gallery the drag keeps the press to itself; its click still comes.
    document.addEventListener('click', away, true);
    window.addEventListener('keydown', key);
    window.addEventListener('blur', blur);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      document.removeEventListener('click', away, true);
      window.removeEventListener('keydown', key);
      window.removeEventListener('blur', blur);
    };
  }, [live, node, release]);
}

// What its cell shows of a work, on the screen: the whole work (`media`), the
// `frame` that shows, and that frame's corners.
function screenPlace(node, { width, height }, visible, fitted) {
  const box = node.getBoundingClientRect(), scale = { x: box.width / width, y: box.height / height };
  const onScreen = rect => ({ left: box.left + rect.left * scale.x, top: box.top + rect.top * scale.y,
    width: rect.width * scale.x, height: rect.height * scale.y });
  const whole = onScreen(visible || { left: 0, top: 0, width, height }), media = onScreen(fitted);
  const clipped = node.closest('.composition-document-layer')?.style.clipPath;
  const cell = clipped && node.closest('.composition-cell-group')?.querySelector(':scope > .composition-document-cell');
  if (!cell) return { media, frame: whole, radius: 0 };
  return { media, frame: overlap(whole, cell.getBoundingClientRect()), radius: parseFloat(getComputedStyle(cell).borderTopLeftRadius) || 0 };
}

// `visible` is the part of a free image that the canvas does not cut off.
export function CompositionImage({ record, alignment, visible, grain, caption, onRecoverFocus, decorative = false }) {
  const node = useRef(null), size = useBounds(node), [recoveryHost, setRecoveryHost] = useState(null);
  const artwork = record?.artwork;
  // On a visitor's page a work can be entered. A click on a live SVG wakes
  // it in its own cell: the pointer, wheel and keys then go to the work
  // itself, right there in the bento, and the corner button takes it full
  // screen. Any other work opens full screen at once.
  const enter = useContext(OpenArtwork);
  const enterable = Boolean(enter && artwork?.asset && !decorative);
  const [live, setLive] = useState(false);
  const press = useRef(null);
  const release = useCallback(() => setLive(false), []);
  useWakeRelease(live, node, release);
  const open = () => {
    setLive(false);
    const media = paintedArtworkMedia(artwork), living = Boolean(node.current.querySelector('[data-interactive-svg]'));
    const place = () => {
      const box = getComputedStyle(node.current), frame = { left: 0, top: 0, width: parseFloat(box.width), height: parseFloat(box.height) };
      return screenPlace(node.current, frame, visible, placedArtwork(artwork, media, frame, artwork.crop, alignment).fitted);
    };
    enter({ artwork, caption, media, live: living, node: node.current, place, grain });
  };
  const click = event => {
    // A surface around the work that can be dragged (useSpacePan) takes the press,
    // and lets only a click through that did not move.
    const travelled = press.current && pressTravelled(press.current, { x: event.clientX, y: event.clientY });
    press.current = null;
    if (live || travelled || event.defaultPrevented) return;
    // On a phone a cell is too small to play in, and an awake work would hold
    // the page still under the finger: there it opens full screen at once.
    const phone = matchMedia('(pointer: coarse)').matches;
    if (!phone && node.current.querySelector('[data-interactive-svg]')) setLive(true);
    else open();
  };
  const expand = event => {
    event.stopPropagation();
    open();
  };
  // The keyboard always opens the work full screen: there a live work gets the
  // keys, and Escape leads back.
  const keyDown = event => {
    if (event.target !== event.currentTarget || event.repeat || !['Enter', ' '].includes(event.key)) return;
    event.preventDefault();
    open();
  };
  const label = decorative ? undefined : artwork?.asset ? workName(artwork.asset, caption) : record?.name || 'Artwork';
  const description = decorative ? undefined : artwork?.asset?.description || undefined;
  return <div className="composition-image" ref={node} data-live={live || undefined}
    style={visible && { '--visible-top': `${visible.top}px`, '--visible-left': `${visible.left}px`,
      '--visible-right': `${size.width - visible.left - visible.width}px`, '--visible-bottom': `${size.height - visible.top - visible.height}px` }}>
    <div className="composition-artwork" role={decorative ? undefined : enterable ? 'button' : 'img'} tabIndex={enterable ? 0 : undefined} aria-hidden={decorative || undefined}
      aria-label={label} aria-description={description} data-enterable={enterable || undefined}
      onPointerDown={enterable ? event => { press.current = { x: event.clientX, y: event.clientY }; } : undefined}
      onClick={enterable ? click : undefined} onKeyDown={enterable ? keyDown : undefined}>
      {artwork && size.width > 0 && <ImageArtwork artwork={artwork} alignment={alignment} crop={artwork.crop}
        rectangle={{ left: 0, top: 0, ...size }} visible={visible} recoveryHost={recoveryHost} onRecoverFocus={onRecoverFocus} htmlSvgViewport />}
    </div>
    <div ref={setRecoveryHost} className="composition-media-status" />
    {live && <button type="button" className="composition-artwork-expand" onClick={expand} aria-label="Full screen">
      <Maximize2 aria-hidden="true" />
    </button>}
  </div>;
}
