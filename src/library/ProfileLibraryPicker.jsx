import { useEffect, useState } from 'react';
import LibraryWorkspace from '../studio/editor/EditorLibraryWorkspace.jsx';
import ToolPanel from '../studio/editor/SpaceToolPanel.jsx';
import './profileLibraryPicker.css';

const MARGIN = 16;
// Clear of the header, which lies over it and would cover its title and Close.
const TOP = 60;
function firstFrame(side) {
  // On the right it stays narrower, beside the page being written.
  const width = Math.min(480, Math.max(300, innerWidth * (side === 'right' ? .23 : .4)));
  return { left: side === 'right' ? innerWidth - MARGIN - width : MARGIN, top: TOP, width,
    height: Math.min(640, innerHeight - TOP - MARGIN, Math.max(300, innerHeight * .72)) };
}

// The Library in a window of its own, for the Studio pages that have no docked
// one. In the editor a work is chosen in the docked Library (LibraryChoice).
export default function ProfileLibraryPicker({ library, onClose, placementScope, placementTargetRef, label, side = 'left' }) {
  const [frame, setFrame] = useState(() => firstFrame(side)), [placing, setPlacing] = useState(false);
  useEffect(() => {
    // The text editor marks every Escape as handled, so that says nothing here.
    // The Library keeps an Escape it uses itself, for a menu or a selection.
    const escape = event => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [onClose]);
  // Closing it gives the keyboard back to where the writer was.
  useEffect(() => {
    const opener = document.activeElement;
    return () => { if (document.activeElement === document.body) opener?.focus?.({ preventScroll: true }); };
  }, []);
  return <ToolPanel title="Library" label="Library" closeLabel="Close Library" onClose={onClose} chrome="flat"
    data-workflow-material="tactile" data-workflow-finish="flat" data-space-selection-tools
    className={`composition-library-window space-tool-controls${placing ? ' is-placing' : ''}`}
    frame={frame} onFrameChange={setFrame} active minimumWidth={280} minimumHeight={300}>
    {renderHeader => <>{renderHeader()}<LibraryWorkspace className="composition-library" label={label} phase="open" resizable={false} embedded
      data={library.libraryData} categoryCommands={library.categoryCommands}
      placementScope={placementScope} placementTargetRef={placementTargetRef}
      pickOnClick onPlacingChange={setPlacing} /></>}
  </ToolPanel>;
}
