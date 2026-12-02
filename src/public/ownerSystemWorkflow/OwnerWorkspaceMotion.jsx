import { observeInitialArtwork } from '../../navigation/initialArtworkPaint.js';
import { useStartupDestinationReady } from '../../startveil/StartupDestinationContext.jsx';
import { useContext, useLayoutEffect, useState } from 'react';
import { GalleryStudioMotion, useGalleryStudioDestination } from '../../navigation/galleryStudioMotion.js';
import { fitCanvasRegion } from '../workbenchOverview/fitCanvasRegion.js';
import { useWorkbenchCamera } from './WorkbenchCamera.jsx';
import { captureOverviewCanvas } from '../workbenchOverview/overviewCanvasFrame.js';
import '../workbenchOverview/workbenchOverview.css';

// The camera and the lazy artwork modules have separate lifecycles. Release the
// outgoing screen once the fitted plane can paint its visible content or recovery.
function useStudioEntryPaint(hostRef, fitted) {
  const [painted, setPainted] = useState(false);
  useLayoutEffect(() => {
    if (!fitted) { setPainted(false); return; }
    const plane = hostRef.current?.querySelector('.workbench-canvas-content:not([data-suspended])');
    if (!plane) return;
    return observeInitialArtwork(plane, () => setPainted(true));
  }, [hostRef, fitted]);
  return fitted && painted;
}

// A temporary read-only paint surface joins the two existing views. It never
// changes the editor camera, authored geometry, or the overview's crop.
export default function OwnerWorkspaceMotion({ hostRef, motionRef, journey }) {
  const { getCamera, entryFramed } = useWorkbenchCamera();
  const entryPainted = useStudioEntryPaint(hostRef, entryFramed);
  useStartupDestinationReady(entryPainted);
  const routeMotion = useContext(GalleryStudioMotion);
  const publicSurface = routeMotion?.surface;
  useLayoutEffect(() => {
    const captureActive = (model, name, id) => {
      const active = publicSurface?.current;
      return active?.dataset.canvasId === id ? captureOverviewCanvas(active, model, name, id) : null;
    };
    const capture = (model, name, id) => {
      const host = hostRef.current.getBoundingClientRect(), camera = getCamera();
      // Close the preview's empty margins around the actual canvas. A full-screen
      // destination would stretch those margins over the prepared editor tools.
      const frame = { left: host.left + camera.offset.x + model.area.left * camera.scale,
        top: host.top + camera.offset.y + model.area.top * camera.scale,
        width: model.area.width * camera.scale, height: model.area.height * camera.scale };
      return { model, name, id, frame, radius: 0, background: 'var(--interface-environment)',
        paint: { scale: camera.scale, left: 0, top: 0 } };
    };
    motionRef.current = { captureEditor: capture, captureActive };
    return () => { motionRef.current = null; };
  }, [getCamera, hostRef, motionRef, publicSurface]);
  const routeTrip = journey?.address ? journey : null;
  const layers = () => hostRef.current.querySelectorAll('.workbench-canvas-content:not([data-suspended])');
  useGalleryStudioDestination(routeTrip, entryPainted ? routeTrip : null, hostRef, source => {
    const plane = hostRef.current.querySelector('.workbench-canvas-content:not([data-suspended])');
    if (!plane) return null;
    const style = plane.style, host = hostRef.current.getBoundingClientRect();
    const size = key => parseFloat(style.getPropertyValue('--canvas-' + key));
    const frame = { left: host.left + size('left'), top: host.top + size('top'), width: size('width'), height: size('height') };
    if (!(frame.width > 0 && frame.height > 0)) return null;
    return { frame, paint: fitCanvasRegion(source.model.area, source.model.area, frame, 0), radius: 0,
      background: getComputedStyle(hostRef.current).backgroundColor };
  }, layers);
  return null;
}
