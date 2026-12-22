import { createContext, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import ArtworkSvgDocument from '../../artwork/ArtworkSvgDocument.jsx';
import { useArtworkMediaType } from '../../artwork/useSvgArtwork.js';
import { resolvePublishedAssetUrl } from '../../publication/domain/publishedAssetUrl.js';
import useMediaQuery from '../../ui/useMediaQuery.js';
import ArtworkJoystick from './ArtworkJoystick.jsx';
import { artworkEntryReturn, artworkEntryStage } from './artworkEntryStage.js';
import useArtworkZoom from './useArtworkZoom.js';
import './artworkEntry.css';

// A visitor's bento hands its works in this way: { artwork, from } opens one.
export const ArtworkEntryContext = createContext(null);

const MOTION_MS = 340;
const viewport = () => ({ width: globalThis.innerWidth, height: globalThis.innerHeight });
const reducedMotion = () => Boolean(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

// One work entered from the bento: it grows out of its cell to fill the
// screen, and there it is the work itself, not a picture of it. A live SVG
// runs in its own sandbox and takes the pointer, the wheel and the keys; a
// still work can be zoomed into and looked around in.
// Escape, the close button or a press beside the work takes it back into
// its cell.
export default function ArtworkEntry({ entry, onClose }) {
  const { artwork, from } = entry;
  const media = artwork.asset?.media;
  const src = resolvePublishedAssetUrl(media?.url);
  const { svg, pending } = useArtworkMediaType(src, media?.mimeType);
  const name = artwork.asset?.name || 'Artwork';
  const [screen, setScreen] = useState(viewport), [followsWindow, setFollowsWindow] = useState(false);
  const stage = useMemo(() => artworkEntryStage(media, screen, followsWindow), [media, screen, followsWindow]);
  const [phase, setPhase] = useState('opening');
  const [steer, setSteer] = useState(null), touch = useMediaQuery('(pointer: coarse)');
  const backdrop = useRef(null), figure = useRef(null), close = useRef(null);
  const closing = useRef(false);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  const leave = () => {
    if (closing.current) return;
    closing.current = true;
    setPhase('closing');
    setTimeout(() => closeRef.current(), reducedMotion() ? 0 : MOTION_MS);
  };
  const leaveRef = useRef(leave);
  leaveRef.current = leave;
  const still = !pending && !svg;
  const [naturalWidth, setNaturalWidth] = useState(0);
  const { place, draggable, eased } = useArtworkZoom({ layer: backdrop, still, enabled: still && phase !== 'closing',
    stage, screen, naturalWidth, onClose: leave });

  useEffect(() => {
    const key = event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      leaveRef.current();
    };
    // The page underneath stays where it was while a work is entered.
    const hold = event => event.preventDefault();
    const layer = backdrop.current;
    // The layer itself, not the window: a phone that is turned, or that hides
    // its address bar, reports the new window size too early.
    const resized = new ResizeObserver(() => setScreen({ width: layer.clientWidth, height: layer.clientHeight }));
    resized.observe(layer);
    window.addEventListener('keydown', key);
    layer.addEventListener('wheel', hold, { passive: false });
    // A pinch belongs to the work: Safari must not zoom the page with it.
    for (const type of ['gesturestart', 'gesturechange']) document.addEventListener(type, hold);
    const previous = document.activeElement;
    close.current?.focus({ preventScroll: true });
    return () => {
      resized.disconnect();
      window.removeEventListener('keydown', key);
      layer.removeEventListener('wheel', hold);
      for (const type of ['gesturestart', 'gesturechange']) document.removeEventListener(type, hold);
      previous?.focus?.({ preventScroll: true });
    };
  }, []);

  // From the cell's place and size to the stage, and back on leaving. Only a
  // change of phase moves the work; a resize places it at once.
  const places = useRef(null);
  places.current = { from, place };
  useLayoutEffect(() => {
    const node = figure.current;
    if (!node || reducedMotion()) {
      setPhase(current => current === 'opening' ? 'open' : current);
      return undefined;
    }
    const inCell = artworkEntryReturn(places.current.from, places.current.place);
    if (phase === 'opening') {
      const motion = node.animate(
        [{ transform: inCell, opacity: .6 }, { transform: 'none', opacity: 1 }],
        { duration: MOTION_MS, easing: 'cubic-bezier(.2, .8, .2, 1)' });
      motion.finished
        .then(() => setPhase(current => current === 'opening' ? 'open' : current))
        .catch(() => {});
      return () => motion.cancel();
    }
    if (phase === 'closing') {
      node.animate(
        [{ transform: 'none', opacity: 1 }, { transform: inCell, opacity: 0 }],
        { duration: MOTION_MS, easing: 'cubic-bezier(.4, 0, .6, 1)', fill: 'forwards' });
    }
    return undefined;
  }, [phase]);

  const work = svg
    ? <ArtworkSvgDocument src={src} title={name} className="artwork-entry__document"
      onViewport={(_size, follows) => setFollowsWindow(follows)} onReady={controls => {
        controls.beginInspection?.();
        setSteer(() => controls.steer);
      }} />
    : <img className="artwork-entry__image" src={src} alt={name} draggable={false}
      onLoad={event => setNaturalWidth(event.currentTarget.naturalWidth)}
      referrerPolicy="no-referrer" />;
  return createPortal(
    <div ref={backdrop} className="artwork-entry" data-phase={phase} data-draggable={draggable || undefined}
      role="dialog" aria-modal="true" aria-label={name}
      onPointerDown={event => { if (!still && event.target === event.currentTarget) leave(); }}>
      <figure ref={figure} className="artwork-entry__work" data-fills-screen={followsWindow || undefined}
        data-still={still || undefined} data-eased={eased || undefined} style={place}>
        {!pending && work}
      </figure>
      {touch && steer && <ArtworkJoystick onSteer={steer} />}
      <button ref={close} type="button" className="artwork-entry__close" onClick={leave}
        aria-label="Back to the page">
        <X aria-hidden="true" />
      </button>
    </div>,
    document.body);
}
