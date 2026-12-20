import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import { ArtworkEntryContext } from './ArtworkEntry.jsx';
import { pressTravelled } from './artworkEntryStage.js';
import ImageArtwork from '../image/ImageArtwork.jsx';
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
    window.addEventListener('keydown', key);
    window.addEventListener('blur', blur);
    return () => {
      document.removeEventListener('pointerdown', away, true);
      window.removeEventListener('keydown', key);
      window.removeEventListener('blur', blur);
    };
  }, [live, node, release]);
}

const cellBox = node => {
  const box = node.getBoundingClientRect();
  return { left: box.left, top: box.top, width: box.width, height: box.height };
};

// `visible` is the part of a free image that the canvas does not cut off.
export function CompositionImage({ record, alignment, visible, onRecoverFocus, decorative = false }) {
  const node = useRef(null), size = useBounds(node), [recoveryHost, setRecoveryHost] = useState(null);
  const artwork = record?.artwork;
  // On a visitor's page a work can be entered. A click on a live SVG wakes
  // it in its own cell: the pointer, wheel and keys then go to the work
  // itself, right there in the bento, and the corner button takes it full
  // screen. Any other work opens full screen at once.
  const enter = useContext(ArtworkEntryContext);
  const enterable = Boolean(enter && artwork?.asset && !decorative);
  const [live, setLive] = useState(false);
  const press = useRef(null);
  const release = useCallback(() => setLive(false), []);
  useWakeRelease(live, node, release);
  const open = () => {
    setLive(false);
    enter({ artwork, from: cellBox(node.current) });
  };
  const click = event => {
    const travelled = pressTravelled(press.current, { x: event.clientX, y: event.clientY });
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
  const label = decorative ? undefined : record?.name || artwork?.asset?.name || 'Artwork';
  const description = decorative ? undefined : artwork?.asset?.description || undefined;
  return <div className="composition-image" ref={node} data-live={live || undefined}
    style={visible && { '--visible-top': `${visible.top}px`, '--visible-left': `${visible.left}px`,
      '--visible-right': `${size.width - visible.left - visible.width}px`, '--visible-bottom': `${size.height - visible.top - visible.height}px` }}>
    <div className="composition-artwork" role={decorative ? undefined : 'img'} aria-hidden={decorative || undefined}
      aria-label={label} aria-description={description} data-enterable={enterable || undefined}
      onPointerDown={enterable ? event => { press.current = { x: event.clientX, y: event.clientY }; } : undefined}
      onClick={enterable ? click : undefined}>
      {artwork && size.width > 0 && <ImageArtwork artwork={artwork} alignment={alignment} crop={artwork.crop}
        rectangle={{ left: 0, top: 0, ...size }} visible={visible} recoveryHost={recoveryHost} onRecoverFocus={onRecoverFocus} htmlSvgViewport />}
    </div>
    <div ref={setRecoveryHost} className="composition-media-status" />
    {live && <button type="button" className="composition-artwork-expand" onClick={expand} aria-label="Full screen">
      <Maximize2 aria-hidden="true" />
    </button>}
  </div>;
}
