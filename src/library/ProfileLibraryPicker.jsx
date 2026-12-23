import { createPortal } from 'react-dom';
import { useCanvasArea } from '../studio/editor/CanvasAreaContext.jsx';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { libraryPickerOpened } from './libraryPickerSignal.js';
import LibraryWorkspace from '../studio/editor/EditorLibraryWorkspace.jsx';
import ToolPanel from '../studio/editor/SpaceToolPanel.jsx';
import useProfileSource from './useProfileSource.js';
import '../studio/studioWindow.css';
import './profileLibraryPicker.css';

const subscribeNone = () => () => {};

// The picker opens beside the area it fills (a grid cell), on the side with
// more room, so it never covers that area. Without one it opens at the left.
function pickerLeft(width, avoid, room) {
  if (!avoid) return 16;
  const right = avoid.left + avoid.width;
  if (room - right >= avoid.left) return Math.max(16, Math.min(room - width - 16, right + 16));
  return Math.max(16, avoid.left - width - 16);
}

// Where the picker looked last, until Inscape is opened again.
let lastSource = null;

const SOURCES = [
  { id: 'profile', label: 'On your profile' },
  { id: 'library', label: 'In your Library' },
];

function PickerSources({ source, count, onChange }) {
  return <div className="library-picker-sources">
    <div className="studio-window-segments" role="group" aria-label="Where to pick from">
      {SOURCES.map(({ id, label }) => <button key={id} type="button" aria-pressed={source === id} onClick={() => onChange(id)}>
        {label}{id === 'library' && <span>{count}</span>}
      </button>)}
    </div>
    {source === 'profile' && <p>Pick a work. It is placed here and kept in your Library.</p>}
  </div>;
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

// The host supplies explicit receivers. Browsing, click/drag threshold, fading,
// cancellation and asynchronous destination capture are the Space's path.
export default function ProfileLibraryPicker({ library, onClose, placementScope, placementTargetRef, preferences, framePreferences, boundsRef, initialTop = 16, avoid = null, active = true, onActivate, onPlacingChange, label = 'Add a work' }) {
  const { canvasHost } = useCanvasArea();
  const [localFrames, setLocalFrames] = useState({}), [placing, setPlacing] = useState(false);
  const frames = useSyncExternalStore(framePreferences?.subscribe || subscribeNone, framePreferences?.getSnapshot || (() => localFrames));
  const [initial] = useState(() => {
    const width = Math.min(480, Math.max(300, (boundsRef?.current?.clientWidth || innerWidth) * .4));
    const room = boundsRef?.current?.clientHeight || innerHeight;
    return { left: pickerLeft(width, avoid, boundsRef?.current?.clientWidth || innerWidth), top: initialTop, width,
      height: Math.min(640, room - initialTop - 16, Math.max(300, room * .72)) };
  });
  const updateFrame = change => {
    const update = current => ({ ...current, library: typeof change === 'function' ? change(current.library || initial) : change });
    if (framePreferences) framePreferences.update(update); else setLocalFrames(update);
  };
  useEffect(libraryPickerOpened, []);
  const { curatedPicker: offersProfile, workspaceReady, assets } = library.libraryData;
  const held = assets.length;
  const [chosen, setChosen] = useState(lastSource);
  const setSource = next => { lastSource = next; setChosen(next); };
  const source = chosen || (workspaceReady && !held ? 'profile' : 'library');
  // Someone who starts with an empty Library keeps seeing their profile, also
  // once the first works they picked are in the Library.
  useEffect(() => { if (offersProfile && workspaceReady) lastSource ||= source; }, [offersProfile, workspaceReady, source]);
  const handlePlacing = useCallback(next => { setPlacing(next); onPlacingChange?.(next); }, [onPlacingChange]);
  const workspaceProps = { className: 'composition-library', label, phase: 'open', resizable: false, overlayPlacement: true, embedded: true,
    placementScope, placementTargetRef, preferenceStore: preferences, pickOnClick: true, onPlacingChange: handlePlacing };
  const libraryData = { ...library.libraryData, onOpenCuration: () => setSource('profile') };
  const panel = <ToolPanel dockId="Library" title={label} label={label} closeLabel="Close Library" onClose={onClose} chrome="flat"
    data-workflow-material="tactile" data-workflow-finish="flat" data-space-selection-tools
    data-source={offersProfile ? source : undefined}
    className={`composition-library-window space-tool-controls${placing ? ' is-placing' : ''}`}
    frame={frames.library || initial} onFrameChange={updateFrame} boundsRef={boundsRef} active={active} onActivate={onActivate}
    minimumWidth={280} minimumHeight={300}>
    {renderHeader => <>{renderHeader()}
      {offersProfile && <PickerSources source={source} count={held} onChange={setSource} />}
      {offersProfile && source === 'profile'
        ? <ProfileWorks profileAddress={library.libraryData.ownerContext} {...workspaceProps} />
        : <LibraryWorkspace {...workspaceProps} data={libraryData} categoryCommands={library.categoryCommands} />}</>}
  </ToolPanel>;
  // The picker is a screen tool, outside clipped/non-interactive artwork planes.
  return canvasHost?.parentElement ? createPortal(panel, canvasHost.parentElement) : panel;
}
