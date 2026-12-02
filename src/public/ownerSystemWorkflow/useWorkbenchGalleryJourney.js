import { useGalleryStudioEndpoint } from '../../navigation/galleryStudioMotion.js';
import { rememberGalleryView } from '../../navigation/galleryViewMemory.js';
import { workbenchArea } from '../../systemWorkflow/domain/workbenchArea.js';
import CanvasJourney from '../workbenchOverview/CanvasJourney.jsx';
import { workbenchPublicationState } from './workbenchPublicationState.js';

// This endpoint lends only the current frame to Gallery. Published artwork is
// resolved by Gallery; an unsaved editor draft never crosses that boundary.
export default function useWorkbenchGalleryJourney({
  profileAddress,
  compositionId,
  resolution,
  workbench,
  workspaceMotion,
  workspaceRef,
}) {
  const state = workbenchPublicationState(resolution, profileAddress, compositionId);
  const incoming = useGalleryStudioEndpoint(
    'editor',
    profileAddress,
    id => {
      if (!state.published || (id && id !== compositionId)) return null;
      rememberGalleryView(profileAddress, { selectedId: compositionId });
      const model = { area: workbenchArea(workbench) };
      const moving = workspaceMotion.current?.captureActive(model, '', compositionId);
      const frame = moving || workspaceMotion.current?.captureEditor(model, '', compositionId);
      return (
        frame && {
          id: compositionId,
          frame: frame.frame,
          paint: frame.paint,
          fitPublished: !moving,
          radius: frame.radius,
          background: frame.background,
        }
      );
    },
    workspaceRef,
    CanvasJourney
  );
  return {
    journey: incoming?.source.id === compositionId ? incoming : null,
    publicationState: state.label,
  };
}
