import { createPortal } from 'react-dom';
import { useCanvasArea } from '../studio/editor/CanvasAreaContext.jsx';
import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { libraryPickerOpened } from './libraryPickerSignal.js';
import LibraryWorkspace from '../studio/editor/EditorLibraryWorkspace.jsx';
import ToolPanel from '../studio/editor/SpaceToolPanel.jsx';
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

// The host supplies explicit receivers. Browsing, click/drag threshold, fading,
// cancellation and asynchronous destination capture are the Space's path.
export default function ProfileLibraryPicker({ library, onClose, placementScope, placementTargetRef, preferences, framePreferences, boundsRef, initialTop = 16, avoid = null, active = true, onActivate, onPlacingChange, label = 'Choose Profile image' }) {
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
  const handlePlacing = useCallback(next => { setPlacing(next); onPlacingChange?.(next); }, [onPlacingChange]);
  const panel = <ToolPanel title="Library" label="Library" closeLabel="Close Library" onClose={onClose} chrome="flat"
    data-workflow-material="tactile" data-workflow-finish="flat" data-space-selection-tools
    className={`composition-library-window space-tool-controls${placing ? ' is-placing' : ''}`}
    frame={frames.library || initial} onFrameChange={updateFrame} boundsRef={boundsRef} active={active} onActivate={onActivate}
    minimumWidth={280} minimumHeight={300}>
    {renderHeader => <>{renderHeader()}<LibraryWorkspace className="composition-library" label={label} phase="open" resizable={false} overlayPlacement embedded
      data={library.libraryData} categoryCommands={library.categoryCommands}
      placementScope={placementScope} placementTargetRef={placementTargetRef} preferenceStore={preferences}
      pickOnClick onPlacingChange={handlePlacing} /></>}
  </ToolPanel>;
  // The picker is a screen tool, outside clipped/non-interactive artwork planes.
  return canvasHost?.parentElement ? createPortal(panel, canvasHost.parentElement) : panel;
}
