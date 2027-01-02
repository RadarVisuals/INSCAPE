import { useLayoutEffect, useRef } from 'react';
import { ChevronLeft, Folder, UserRound } from 'lucide-react';
import { assetPictureUrl } from '../artwork/livePictures.js';
import LibraryArtworkImage from '../artwork/LibraryArtworkImage.jsx';
import { libraryPreviewUrl } from '../library/data/libraryImagePreview.js';
import { useProfileIdentity } from './identity/state/useProfileIdentity.js';
import { ProfileCardPortrait, profileCardName } from './ProfileCardContent.jsx';
import './folderMenu.css';

const PREVIEW_WIDTH = 240;

function DoorImage({ artwork }) {
  const { media } = artwork.asset, type = media.fileType || media.mimeType;
  const { x, y } = artwork.crop || { x: .5, y: .5 }, { quarterTurns, mirrorX, mirrorY } = artwork.transform;
  return <LibraryArtworkImage src={libraryPreviewUrl(assetPictureUrl(artwork.asset), PREVIEW_WIDTH, type)} fileType={type} alt="" draggable="false"
    data-turned={quarterTurns % 2 === 1 || undefined}
    style={{ objectPosition: `${x * 100}% ${y * 100}%`,
      transform: `translate(-50%, -50%) scale(${mirrorX ? -1 : 1}, ${mirrorY ? -1 : 1}) rotate(${quarterTurns * 90}deg)` }} />;
}

// The menu of a folder, one row above its works: the maker's picture leads back
// to the Profile page, and every folder on that page is an icon with its cover.
// The one you are in is bright with a dot under it. No text stands on it; names
// show on hover. Back always goes to that page, also for a visitor who came
// straight to the folder.
export default function FolderMenu({ address, model, doors, current, onOpen, disabled }) {
  const row = useRef(null), identity = useProfileIdentity(address);
  // Among many, the folder you are in is in view.
  useLayoutEffect(() => {
    const places = row.current, place = places.querySelector('[aria-current]');
    if (place) places.scrollLeft = place.offsetLeft - (places.clientWidth - place.offsetWidth) / 2;
  }, [current, doors.length]);
  const back = model ? `Back to the Profile page of ${profileCardName(model)}` : 'Back to the Profile page';
  return <nav className="folder-menu" aria-label="Pages of this profile">
    <button type="button" className="folder-menu-home" aria-label={back} title={back} disabled={disabled} onClick={() => onOpen?.(null)}>
      <ChevronLeft aria-hidden="true" />
      {model ? <ProfileCardPortrait identity={identity} model={model} />
        : <span className="visitor-portrait"><UserRound aria-hidden="true" /></span>}
    </button>
    <div ref={row} className="folder-menu-places">
      {doors.map(place => <button type="button" key={place.id} className="folder-menu-place" aria-label={place.name} title={place.name}
        aria-current={place.id === current ? 'page' : undefined} disabled={disabled}
        onClick={() => { if (place.id !== current) onOpen?.(place.id); }}>
        <span className="folder-menu-icon" data-card-door={place.id}>
          <span className="folder-menu-ground" data-door-ground />
          {place.work ? <DoorImage artwork={place.work.artwork} /> : <Folder aria-hidden="true" />}
        </span>
      </button>)}
    </div>
  </nav>;
}
