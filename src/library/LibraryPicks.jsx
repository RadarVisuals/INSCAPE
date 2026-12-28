import { useEffect, useState } from 'react';
import LibraryWorkspace from '../studio/editor/EditorLibraryWorkspace.jsx';
import useProfileSource from './useProfileSource.js';
import '../studio/studioWindow.css';
import './libraryPicks.css';

// Where a work was picked from last, until Inscape is opened again.
let lastSource = null;

const SOURCES = [
  { id: 'profile', label: 'On your profile' },
  { id: 'library', label: 'In your Library' },
];

const HINTS = {
  cell: { profile: 'Pick a work. It is placed here and kept in your Library.' },
  canvas: {
    profile: 'Click a work to place it, or drag it to its spot. It is also kept in your Library.',
    library: 'Click a work to place it, or drag it to its spot.',
  },
};

function PickerSources({ source, count, onChange, onCanvas }) {
  const hint = HINTS[onCanvas ? 'canvas' : 'cell'][source];
  return (
    <div className="library-picker-sources">
      <div className="studio-window-segments" role="group" aria-label="Where to pick from">
        {SOURCES.map(({ id, label }) => (
          <button key={id} type="button" aria-pressed={source === id} onClick={() => onChange(id)}>
            {label}{id === 'library' && <span>{count}</span>}
          </button>
        ))}
      </div>
      {hint && <p>{hint}</p>}
    </div>
  );
}

// The works on the profile, to pick from directly. What is picked is placed by
// the host and also added to the Library, where Studio keeps what it uses.
function ProfileWorks({ profileAddress, ...props }) {
  const { data, ids, change } = useProfileSource(profileAddress);
  const keep = asset => {
    const id = asset.stableAssetId || asset.id;
    const image = asset.selectedMedia?.url;
    if (image || !ids.includes(id)) change('add', [id], null, image);
  };
  return <LibraryWorkspace {...props} data={{ ...data, onPicked: keep }} />;
}

// The Library in Studio. While a work is being picked, the maker can also pick
// from everything on their profile, so a first page needs no Library first.
// The Library itself stays mounted meanwhile and keeps its place.
export default function LibraryPicks({ picking, onCanvas = false, header, data, categoryCommands, open = true, ...props }) {
  const [chosen, setChosen] = useState(null);
  const held = data.assets.length;
  const source = chosen || lastSource || (data.workspaceReady && !held ? 'profile' : 'library');
  const setSource = next => {
    lastSource = next;
    setChosen(next);
  };
  // Someone who starts with an empty Library keeps seeing their profile, also
  // once the first works they picked are in the Library.
  useEffect(() => {
    if (picking && data.workspaceReady) lastSource ||= source;
  }, [picking, data.workspaceReady, source]);

  const fromProfile = picking && source === 'profile';
  const top = picking
    ? <div>{header}<PickerSources source={source} count={held} onChange={setSource} onCanvas={onCanvas} /></div>
    : header;
  const phase = visible => (visible ? 'open' : 'closed');
  return (
    <>
      <div className="library-picks-library" hidden={fromProfile}>
        <LibraryWorkspace {...props} header={top} categoryCommands={categoryCommands}
          data={picking ? { ...data, onOpenCuration: () => setSource('profile') } : data}
          open={open && !fromProfile} phase={phase(open && !fromProfile)} />
      </div>
      {fromProfile && (
        <ProfileWorks {...props} className={`${props.className || ''} library-picks-profile`} header={top}
          profileAddress={data.ownerContext} open={open} phase={phase(open)} />
      )}
    </>
  );
}
