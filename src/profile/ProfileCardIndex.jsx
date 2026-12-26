import { assetPictureUrl } from '../artwork/livePictures.js';
import { useLayoutEffect, useRef, useState } from 'react';
import { Folder, Home } from 'lucide-react';
import LibraryArtworkImage from '../artwork/LibraryArtworkImage.jsx';
import { libraryPreviewUrl } from '../library/data/libraryImagePreview.js';
import { indexLayout } from './cardIndex.js';
import { worksLabel } from './doors.js';
import './profileCardIndex.css';

const PREVIEW_WIDTH = 240;
// Around the icons, as in profileCardIndex.css.
const AROUND = { across: 28, down: 20 };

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

// The profile card in a folder: home, which is the Profile page, and every folder
// on it as an icon with its cover, the one you are in marked. Without `onOpen`,
// as in the editor, it only shows.
export default function ProfileCardIndex({ name, doors, current, onOpen }) {
  const room = useRef(null), { width, height } = useSize(room);
  const places = [{ id: null, name: 'Home' }, ...doors];
  const layout = indexLayout(width - AROUND.across, height - AROUND.down, places.length);
  const here = doors.find(door => door.id === current);
  // Among many, the folder you are in is in view.
  useLayoutEffect(() => {
    const place = room.current.querySelector('[data-current]');
    if (place) room.current.scrollTop = place.offsetTop + place.offsetHeight - room.current.clientHeight;
  }, [current, width, height, doors.length]);
  const Part = onOpen ? 'button' : 'span';
  const pressing = place => onOpen && { type: 'button', 'aria-label': place.id ? place.name : `Home, the Profile page of ${name}`,
    'aria-current': place.id === current ? 'page' : undefined, title: place.name,
    onClick: () => { if (place.id !== current) onOpen(place.id); } };
  return <nav className="card-index" aria-label="Pages of this profile">
    <p><b>{name}</b><span><i>{here.name}</i><small>{worksLabel(here.count)}</small></span></p>
    <div ref={room} className="card-index-places">
      {layout && <div style={{ '--icon': `${layout.icon}px`, gridTemplateColumns: `repeat(${layout.columns}, var(--icon))`, gap: `${layout.down}px ${layout.across}px` }}>
        {places.map(place => <Part key={place.id || 'home'} className="card-index-place" data-place={place.id || ''}
          data-current={place.id === current || undefined} {...pressing(place)}>
          <span className="card-index-icon" data-card-door={place.id || undefined}>
            {place.work ? <DoorImage artwork={place.work.artwork} /> : place.id ? <Folder aria-hidden="true" /> : <Home aria-hidden="true" />}</span>
          {layout.named && <span className="card-index-name">{place.name}</span>}
        </Part>)}
      </div>}
    </div>
  </nav>;
}
