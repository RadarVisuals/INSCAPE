import { useCanvasGroupScene, CanvasGroupStacks } from './CanvasGroupScene.jsx';
import './canvasGroups.css';

// The Visitor receives a validated publication, with no store or authoring
// callbacks. Navigation derives the same temporary presentation as the owner.
export default function PublishedCanvasGroups({ view, content, hostRef, navigation, sceneRef, disabled, locked, positionArtwork }) {
  const scene = useCanvasGroupScene({ view, content, navigation, sceneRef, disabled });
  return <CanvasGroupStacks {...{ content, hostRef, scene, locked, positionArtwork }} />;
}
