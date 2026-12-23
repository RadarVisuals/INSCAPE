import { useLayoutEffect, useMemo, useState } from 'react';
import { Check } from 'lucide-react';
import LibraryArtworkImage from '../artwork/LibraryArtworkImage.jsx';
import { curatedAssetIds, curatedDisplayAssets } from '../library/curationStore.js';
import { useLibraryStore } from '../library/state/useLibraryStore.js';
import { useProfileIdentity } from '../profile/identity/state/useProfileIdentity.js';
import './studioStart.css';

const SHELF_SIZE = 9;
const EXAMPLES = 3;

// The first works of the maker's own Library, to draw the cards with.
function useLibraryPictures(profileAddress) {
  const profile = profileAddress.toLowerCase();
  useLayoutEffect(() => {
    useLibraryStore.getState().setProfileAddress(profileAddress);
  }, [profileAddress]);
  const workspace = useLibraryStore(state => (state.workspace?.profileAddress === profile ? state.workspace : null));
  return useMemo(() => {
    if (!workspace) return [];
    return curatedDisplayAssets(workspace, curatedAssetIds(workspace))
      .filter(asset => asset.previewCandidates?.length)
      .slice(0, SHELF_SIZE)
      .map(asset => ({ sources: asset.previewCandidates, fileType: asset.mediaFileType }));
  }, [workspace]);
}

// The work at one place of the Library. While the Library is empty, a few
// drawn examples show what will come there; the other places stay empty.
function Work({ works, place, children }) {
  const [attempt, setAttempt] = useState(0);
  const work = works[place];
  const source = work?.sources[attempt];
  const example = !works.length && place < EXAMPLES;
  return (
    <span className="studio-start-work" data-empty={!source || undefined} data-example={example ? place : undefined}>
      {source && (
        <LibraryArtworkImage key={source} src={source} fileType={work.fileType} alt="" draggable={false}
          onError={() => setAttempt(current => current + 1)} />
      )}
      {(source || example) && children}
    </span>
  );
}

// A grid of tiles that each have their own size, with room for more.
function PagePicture({ works, name }) {
  return (
    <span className="studio-start-page">
      <span>{name}</span>
      <Work works={works} place={0} />
      <Work works={works} place={1} />
      <Work works={works} place={2} />
      <i />
      <i />
    </span>
  );
}

// One canvas on which works, a shape and text lie over each other. The front
// work is selected, as in the editor.
function ScapePicture({ works, name }) {
  return (
    <span className="studio-start-scape">
      <Work works={works} place={1} />
      <i />
      <Work works={works} place={0} />
      <span className="studio-start-selected">
        <Work works={works} place={2} />
        <i /><i /><i /><i />
      </span>
      <span>{name}</span>
    </span>
  );
}

function ArticlePicture() {
  return (
    <span className="studio-start-article">
      <span>Your story</span>
      {[96, 100, 90, 98, 58].map(width => <i key={width} style={{ width: `${width}%` }} />)}
    </span>
  );
}

function ShelfPicture({ works }) {
  return (
    <span className="studio-start-shelf">
      {Array.from({ length: SHELF_SIZE }, (_, index) => (
        <Work key={index} works={works} place={index}>
          <b><Check size={13} strokeWidth={3} /></b>
        </Work>
      ))}
    </span>
  );
}

const cards = [
  { key: 'profile', name: 'Profile page', text: 'Fill a grid of tiles, each in its own size. Visitors see it first.', Picture: PagePicture },
  { key: 'scapes', name: 'Scapes', text: 'Layer your works, text and colour on one canvas.', Picture: ScapePicture },
  { key: 'writing', name: 'Writing', text: 'Write a story about your work.', Picture: ArticlePicture },
  { key: 'library', name: 'Library', text: 'Choose which of your works you want to use here.', Picture: ShelfPicture },
];

// The Start room: what you can do in Studio, one card for each other room.
export default function StudioStart({ profileAddress, onProfile, onScapes, onWriting, onLibrary }) {
  const open = { profile: onProfile, scapes: onScapes, writing: onWriting, library: onLibrary };
  const works = useLibraryPictures(profileAddress);
  const name = useProfileIdentity(profileAddress)?.name || 'Your name';
  return (
    <section className="studio-start" aria-labelledby="studio-start-heading">
      <h2 id="studio-start-heading">What do you want to do?</h2>
      <ul>
        {cards.map(({ key, name: room, text, Picture }) => (
          <li key={key}>
            <button type="button" disabled={!open[key]} onClick={open[key]}>
              <span className="studio-start-picture" aria-hidden="true"><Picture works={works} name={name} /></span>
              <span className="studio-start-name">{room}</span>
              <span className="studio-start-text">{text}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
