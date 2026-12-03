import { useGalleryStudioEndpoint } from '../../app/navigation/galleryStudioMotion.js';
import { rememberGalleryView } from '../../app/navigation/galleryViewMemory.js';
import { canvasArea } from '../saving/domain/canvasArea.js';
import CanvasJourney from '../../gallery/CanvasJourney.jsx';
import { spacePublicationState } from './spacePublicationState.js';

// This endpoint lends only the current frame to Gallery. Published artwork is
// resolved by Gallery; an unsaved editor draft never crosses that boundary.
export default function useSpaceGalleryJourney({
  profileAddress,
  compositionId,
  resolution,
  canvas: canvas,
  workspaceMotion,
  workspaceRef,
}) {
  const state = spacePublicationState(resolution, profileAddress, compositionId);
  const incoming = useGalleryStudioEndpoint(
    'editor',
    profileAddress,
    id => {
      if (!state.published || (id && id !== compositionId)) return null;
      rememberGalleryView(profileAddress, { selectedId: compositionId });
      const model = { area: canvasArea(canvas) };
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
