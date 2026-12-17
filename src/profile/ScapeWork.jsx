import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import ImageArtwork from '../studio/image/ImageArtwork.jsx';
import { artworkFittedRectangle } from '../studio/image/artworkFit.js';

// The part of the screen a work may fill, with room left for its name.
const screenRoom = () => ({ left: 0, top: 0, width: window.innerWidth * 0.86, height: window.innerHeight * 0.8 });

// One work from a cell, whole and as large as the screen allows, over the room.
export default function ScapeWork({ record, trigger, onClose }) {
  const dialog = useRef(null);
  const [room, setRoom] = useState(screenRoom);
  useLayoutEffect(() => {
    const node = dialog.current;
    node.showModal();
    return () => { node.close(); trigger?.focus(); };
  }, [trigger]);
  // A phone turned or a window resized leaves the work other room.
  useEffect(() => {
    const fit = () => setRoom(screenRoom());
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);
  const fitted = artworkFittedRectangle(record.artwork, room, null, null);
  const size = { width: Math.round(fitted.width), height: Math.round(fitted.height) };
  const asset = record.artwork.asset;
  return <dialog ref={dialog} className="scape-work" aria-label={asset.name || record.name || 'Work'}
    onCancel={event => { event.preventDefault(); onClose(); }} onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
    <figure>
      <div className="scape-work-picture" style={size}>
        <ImageArtwork artwork={record.artwork} crop={null} rectangle={{ left: 0, top: 0, ...size }} htmlSvgViewport />
      </div>
      {(asset.name || asset.collectionName) && <figcaption>{asset.name}{asset.collectionName && <span>{asset.collectionName}</span>}</figcaption>}
    </figure>
    <button type="button" className="scape-work-close" autoFocus onClick={onClose}>Close</button>
  </dialog>;
}
