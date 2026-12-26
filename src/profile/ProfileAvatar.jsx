import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import LibraryArtworkImage from '../artwork/LibraryArtworkImage.jsx';
import { useLivePicture } from '../artwork/livePictures.js';
import { avatarSource } from './identity/domain/avatarSource.js';

// Every profile picture: header, menus and the profile tile. It measures the
// box it fills on screen (zoom included) and asks for a copy of that size.
// The previous copy stays until the new one has loaded. Without any picture
// it shows fallback.
const PRELOAD = { position: 'absolute', width: 1, height: 1, opacity: 0, pointerEvents: 'none' };
// How long a picture on the blockchain may take before fallback stands in for it.
const READING_MS = 2_000;
export default function ProfileAvatar({ candidates: sizes, url: address, alt = '', fallback = null }) {
  const box = useRef(null);
  // A picture on the blockchain has one size, and is read first.
  const { src: url, live, failed: unread } = useLivePicture(address);
  const candidates = live ? undefined : sizes;
  const reading = live && !url && !unread;
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (!reading) return undefined;
    const timer = setTimeout(() => setSlow(true), READING_MS);
    return () => clearTimeout(timer);
  }, [reading]);
  const [pixels, setPixels] = useState(0), [failed, setFailed] = useState([]), [shown, setShown] = useState(null);
  useLayoutEffect(() => {
    const node = box.current?.parentElement;
    if (!node) return undefined;
    let timer = 0;
    const measure = () => {
      const { width, height } = node.getBoundingClientRect();
      setPixels(Math.ceil(Math.max(width, height, 1) * (window.devicePixelRatio || 1)));
    };
    // Zoom moves no layout, so a wheel or key press checks the size again.
    const later = () => { clearTimeout(timer); timer = setTimeout(measure, 160); };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener('resize', measure); window.addEventListener('wheel', later, { passive: true });
    window.addEventListener('keyup', later); window.addEventListener('pointerup', later);
    return () => {
      clearTimeout(timer); observer.disconnect();
      window.removeEventListener('resize', measure); window.removeEventListener('wheel', later);
      window.removeEventListener('keyup', later); window.removeEventListener('pointerup', later);
    };
  }, []);
  const src = pixels ? avatarSource(candidates, url, pixels, failed) : null;
  const waiting = src && shown && shown !== src && !failed.includes(shown);
  return <>
    <span ref={box} hidden />
    {waiting && <LibraryArtworkImage key={shown} src={shown} alt={alt} />}
    {src ? <LibraryArtworkImage key={src} src={src} alt={waiting ? '' : alt} style={waiting ? PRELOAD : undefined}
      onLoad={() => setShown(src)}
      onError={() => setFailed(previous => previous.includes(src) ? previous : [...previous, src])} />
      : (pixels && (!reading || slow) ? fallback : null)}
  </>;
}
