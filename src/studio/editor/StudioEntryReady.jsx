import { observeInitialArtwork } from '../../app/navigation/initialArtworkPaint.js';
import { useStartupDestinationReady } from '../../signIn/StartupDestinationContext.jsx';
import { useLayoutEffect, useState } from 'react';
import { useSpaceCamera } from './SpaceCamera.jsx';
import '../../gallery/compositionOverview.css';

// The camera and the lazy artwork modules have separate lifecycles. Release the
// outgoing screen once the fitted plane can paint its visible content or recovery.
function useStudioEntryPaint(hostRef, fitted) {
  const [painted, setPainted] = useState(false);
  useLayoutEffect(() => {
    if (!fitted) {
      setPainted(false);
      return;
    }
    const plane = hostRef.current?.querySelector('.space-canvas-content:not([data-suspended])');
    if (!plane) return;
    return observeInitialArtwork(plane, () => setPainted(true));
  }, [hostRef, fitted]);
  return fitted && painted;
}

// Tells the page around the Studio that its canvas is framed and painted.
export default function StudioEntryReady({ hostRef }) {
  const { entryFramed } = useSpaceCamera();
  useStartupDestinationReady(useStudioEntryPaint(hostRef, entryFramed));
  return null;
}
