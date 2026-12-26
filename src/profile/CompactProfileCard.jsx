import { assetPictureUrl } from '../artwork/livePictures.js';
import { useLayoutEffect, useRef, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import LibraryArtworkImage from '../artwork/LibraryArtworkImage.jsx';
import { libraryPreviewUrl } from '../library/data/libraryImagePreview.js';
import { cardSlots } from './cardSlots.js';
import { worksLabel } from './doors.js';
import './compactProfileCard.css';

const PREVIEW_WIDTH = 640;
const NARROW = 240;
// Smaller pictures have no room for a name; pointing at one shows it above them.
const NAMED = { width: 70, height: 56 };

function DoorImage({ artwork }) {
  const { media } = artwork.asset, type = media.fileType || media.mimeType;
  const { x, y } = artwork.crop || { x: .5, y: .5 }, { quarterTurns, mirrorX, mirrorY } = artwork.transform;
  return <LibraryArtworkImage src={libraryPreviewUrl(assetPictureUrl(artwork.asset), PREVIEW_WIDTH, type)} fileType={type} alt="" draggable="false"
    data-turned={quarterTurns % 2 === 1 || undefined}
    style={{ objectPosition: `${x * 100}% ${y * 100}%`,
      transform: `translate(-50%, -50%) scale(${mirrorX ? -1 : 1}, ${mirrorY ? -1 : 1}) rotate(${quarterTurns * 90}deg)` }} />;
}

function useSize(ref) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useLayoutEffect(() => {
    const node = ref.current;
    const measure = () => setSize({ width: node.clientWidth, height: node.clientHeight });
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}

// The profile card behind a door: where you are, the way back to the Profile
// page, and every other door as a small picture. Without `onOpen`, as in the
// editor, it only shows.
export default function CompactProfileCard({ name, doors, current, onOpen }) {
  const room = useRef(null), { width, height } = useSize(room);
  const [pointed, setPointed] = useState(null);
  const here = doors.find(door => door.id === current);
  const shown = doors.find(door => door.id === pointed) || here;
  const slots = cardSlots(width, height, doors.length, width < NARROW ? 8 : 10);
  const Part = onOpen ? 'button' : 'span';
  return <nav className="compact-card" aria-label="Pages of this profile">
    <Part className="compact-card-back" {...(onOpen && { type: 'button', onClick: () => onOpen(null), 'aria-label': `Back to ${name}` })}>
      <b><ChevronLeft aria-hidden="true" /><span>{name}</span></b>
      <i>{shown.name}<small>{worksLabel(shown.count)}</small></i>
    </Part>
    <div ref={room} className="compact-card-doors" onPointerLeave={() => setPointed(null)}>
      {slots.map((slot, index) => {
        const door = doors[index], active = door.id === current;
        const point = () => setPointed(door.id);
        // A picture that arrives under a resting pointer is not pointed at.
        const move = event => { if (event.pointerType !== 'touch' && (event.movementX || event.movementY)) point(); };
        return <Part key={door.id} className="compact-card-door" data-card-door={door.id} style={slot}
          {...(onOpen && { type: 'button', 'aria-label': door.name, 'aria-current': active ? 'page' : undefined, title: door.name,
            onPointerMove: move, onFocus: point, onBlur: () => setPointed(null),
            onClick: () => { if (!active) onOpen(door.id); } })}
          data-active={active || undefined}>
          <DoorImage artwork={door.work.artwork} />
          {slot.width >= NAMED.width && slot.height >= NAMED.height && <span>{door.name}</span>}
        </Part>;
      })}
    </div>
  </nav>;
}
