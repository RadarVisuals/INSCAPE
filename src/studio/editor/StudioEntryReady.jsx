import { observeInitialArtwork } from '../../app/navigation/initialArtworkPaint.js';
import { useStartupDestinationReady } from '../../signIn/StartupDestinationContext.jsx';
import { useLayoutEffect, useState } from 'react';
import { useSpaceCamera } from './SpaceCamera.jsx';
import '../../gallery/compositionOverview.css';

// Broken NFTs on the canvas can take 15 s or more to give up. Open the Studio
// after this wait anyway; such an artwork shows its own loading state.
const STARTUP_ARTWORK_WAIT_MS = 3000;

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
    return observeInitialArtwork(plane, () => setPainted(true), { maxWaitMs: STARTUP_ARTWORK_WAIT_MS });
  }, [hostRef, fitted]);
  return fitted && painted;
}

// Tells the page around the Studio that its canvas is framed and painted.
export default function StudioEntryReady({ hostRef }) {
  const { entryFramed } = useSpaceCamera();
  useStartupDestinationReady(useStudioEntryPaint(hostRef, entryFramed));
  return null;
}
